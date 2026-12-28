import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { type AuthContext, publicFetch } from "atproto-identity";
import { handleAuthRequest } from "atproto-identity/server";
import {
  createGrantsHandler,
  requireRole,
  type GrantsSource,
} from "atproto-roles/server";
import { listAnnouncements } from "./routes/announcements.ts";
import { listKnowledge } from "./routes/knowledge.ts";
import { readMe } from "./routes/me.ts";
import { profileNames } from "./lib/profile-names.ts";
import { repoHandle } from "./lib/repo-handles.ts";
import {
  type BoardAccess,
  postMessage,
  readTeam,
  teamFinder,
} from "./routes/team.ts";
import { createBlobProxy } from "atproto-blob-proxy";
import { createNodeAdapter } from "atproto-blob-proxy/node";
import { createAtprotoClient, pdsStatus } from "atproto-client";
import { listInfoCards } from "atproto-info/server";
import { parsePostImage, parsePostUri } from "atproto-posts";
import { publishPost, deletePost } from "atproto-posts/server";
import { sessionFor } from "atproto-identity";
import { BOARD_CONTEXT } from "./routes/announcements.ts";
import { EVENT_CONTEXT } from "./event.ts";
import { createGroupHost, postToBoard, readBoard } from "atproto-groups";

const MAX_POST_BODY = 4 * 1024;
// Lexicon caps blob at 2 MB.
const MAX_IMAGE_BYTES = 2_000_000;
const ALLOWED_IMAGE_MIME: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    total += (chunk as Buffer).length;
    if (total > MAX_POST_BODY) throw new Error("payload too large");
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
}

async function readRawBody(
  req: IncomingMessage,
  maxBytes: number,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    total += (chunk as Buffer).length;
    if (total > maxBytes) throw new Error("payload too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export function createApp(
  options: {
    publicDir?: string;
    revision?: string;
    pdsUrl?: string;
    announcementsRepo?: string;
    /** The group host that teams are on. Without it, there are no teams. */
    groupHost?: string;
    /** The PLC directory teams' DIDs are in. Defaults to plc.directory. */
    plcUrl?: string;
    knowledgeRepos?: readonly string[];
    /** Produces a user's role grants. Served to the browser via
     *  `/api/me/grants` (by atproto-roles' createGrantsHandler) and used
     *  server-side for admin checks. */
    grantsSource?: GrantsSource;
    auth?: AuthContext;
  } = {},
) {
  const publicDir = resolve(options.publicDir ?? "dist/client");
  const auth = options.auth;
  const grantsSource = options.grantsSource;
  const findTeams = options.groupHost
    ? teamFinder(
        createGroupHost(
          { url: options.groupHost, plcUrl: options.plcUrl },
          publicFetch,
        ),
      )
    : undefined;
  const serveBlob = options.pdsUrl
    ? createNodeAdapter(createBlobProxy({ pds: options.pdsUrl }))
    : undefined;
  // Bind atproto-client to the PDS once; each request-handler restores the
  // user's session via sessionFor and passes it to publishPost/deletePost/
  // uploadBlob directly — no app-side wrapper needed.
  const atproto = options.pdsUrl
    ? createAtprotoClient({ url: options.pdsUrl })
    : undefined;
  const names = atproto ? profileNames(atproto) : async () => ({});
  const boardAccess: BoardAccess = {
    viewer: (req) => auth?.service.current(req)?.did,
    account: (did) => auth!.atproto.client.restore(did),
    read: readBoard,
    post: postToBoard,
    names,
  };
  const handleOf = options.pdsUrl
    ? repoHandle(options.pdsUrl)
    : async () => undefined;
  // GET /api/me/grants: serves whatever `grantsSource` produces for the
  // signed-in user. The browser's useGrants() hook calls this. Mounted only
  // when both auth and a grants source are configured.
  const serveGrants =
    auth && grantsSource
      ? createGrantsHandler({
          getSubject: (req) => auth.service.current(req)?.did,
          source: grantsSource,
        })
      : undefined;
  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );

    const json = (status: number, body: unknown) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(body));
    };

    if (auth && (await handleAuthRequest(auth, req, res))) return;

    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const method = req.method ?? "GET";

      if (
        url.pathname === "/health" &&
        (method === "GET" || method === "HEAD")
      ) {
        json(200, { status: "ok", revision: options.revision ?? "local" });
        return;
      }

      if (url.pathname.startsWith("/api/")) {
        const session = auth?.service.current(req);
        if (auth && !session) {
          json(401, { error: "Authentication required" });
          return;
        }

        if (url.pathname === "/api/announcements" && method === "POST") {
          if (!auth || !atproto) {
            json(403, { error: "Not allowed" });
            return;
          }
          const admin = await requireRole(
            session,
            grantsSource,
            "arrangor",
            json,
          );
          if (!admin) return;
          try {
            const body = await readJsonBody<{
              text?: unknown;
              image?: unknown;
            }>(req);
            const text = typeof body.text === "string" ? body.text.trim() : "";
            if (!text || text.length > 2000) {
              json(400, { error: "Text must be 1..2000 characters" });
              return;
            }
            const image = parsePostImage(body.image);
            if (image === "invalid") {
              json(400, { error: "Invalid image attachment" });
              return;
            }
            const userSession = await sessionFor(auth, admin.did);
            const { uri } = await publishPost(atproto, userSession, {
              text,
              context: BOARD_CONTEXT,
              ...(image ? { image } : {}),
            });
            json(201, { uri });
          } catch (err) {
            console.error("publishPost failed:", err);
            json(502, { error: "Could not publish to the PDS" });
          }
          return;
        }

        if (
          url.pathname === "/api/announcements/upload-image" &&
          method === "POST"
        ) {
          if (!auth || !atproto) {
            json(403, { error: "Not allowed" });
            return;
          }
          const admin = await requireRole(
            session,
            grantsSource,
            "arrangor",
            json,
          );
          if (!admin) return;
          const mimeType = (req.headers["content-type"] ?? "")
            .split(";")[0]
            .trim()
            .toLowerCase();
          let bytes: Buffer;
          try {
            // Bound memory before uploadBlob gets the bytes — a malicious
            // client could otherwise stream GBs before any check fires.
            bytes = await readRawBody(req, MAX_IMAGE_BYTES);
          } catch {
            json(413, { error: "Image too large (max 2 MB)" });
            return;
          }
          try {
            const userSession = await sessionFor(auth, admin.did);
            const blob = await atproto.uploadBlob(
              bytes,
              mimeType,
              userSession,
              {
                allowedMimeTypes: ALLOWED_IMAGE_MIME,
                maxBytes: MAX_IMAGE_BYTES,
              },
            );
            json(201, { blob });
          } catch (err) {
            // atproto-client already maps 415 (bad mime) and 413 (oversize)
            // into .status; surface those directly rather than collapsing
            // every failure to 502.
            const status =
              err &&
              typeof err === "object" &&
              "status" in err &&
              typeof err.status === "number"
                ? err.status
                : 502;
            if (status === 415) {
              json(415, { error: "Unsupported image type" });
              return;
            }
            if (status === 413) {
              json(413, { error: "Image too large (max 2 MB)" });
              return;
            }
            console.error("uploadBlob failed:", err);
            json(502, { error: "Could not upload to the PDS" });
          }
          return;
        }

        if (url.pathname === "/api/announcements" && method === "DELETE") {
          if (!auth || !atproto) {
            json(403, { error: "Not allowed" });
            return;
          }
          const admin = await requireRole(
            session,
            grantsSource,
            "arrangor",
            json,
          );
          if (!admin) return;
          const parsed = parsePostUri(url.searchParams.get("uri"));
          if (!parsed) {
            json(400, { error: "Invalid or missing uri" });
            return;
          }
          // OAuth scope would reject cross-repo deletes anyway; fail earlier
          // so the UI gets a clear 403 instead of a 502 from the PDS.
          if (parsed.did !== admin.did) {
            json(403, { error: "Cannot delete posts in another repo" });
            return;
          }
          try {
            const userSession = await sessionFor(auth, admin.did);
            await deletePost(atproto, userSession, { rkey: parsed.rkey });
            json(200, { ok: true });
          } catch (err) {
            console.error("deletePost failed:", err);
            json(502, { error: "Could not delete from the PDS" });
          }
          return;
        }

        if (url.pathname === "/api/team/messages" && method === "POST") {
          const { status, body } = await postMessage(
            findTeams,
            boardAccess,
            req,
          );
          json(status, body);
          return;
        }
      }

      if (method !== "GET" && method !== "HEAD") {
        res.setHeader("Allow", "GET, HEAD");
        json(405, { error: "Method not allowed" });
        return;
      }

      if (url.pathname === "/api/pds") {
        // atproto-client's pdsStatus is only invoked when configured; the
        // "configured" wrapper is app-level (the UI distinguishes "no PDS"
        // from "PDS down").
        if (!options.pdsUrl) {
          json(200, { configured: false, available: false });
          return;
        }
        json(200, { configured: true, ...(await pdsStatus(options.pdsUrl)) });
        return;
      }

      if (url.pathname === "/api/me") {
        const session = auth?.service.current(req);
        if (!session) {
          json(401, { error: "Authentication required" });
          return;
        }
        json(200, await readMe(session.did, { names, handle: handleOf }));
        return;
      }

      if (url.pathname === "/api/me/grants") {
        if (!serveGrants) {
          json(501, { error: "Grants not configured" });
          return;
        }
        await serveGrants(req, res);
        return;
      }

      if (url.pathname === "/api/announcements") {
        try {
          json(
            200,
            await listAnnouncements(options.pdsUrl, options.announcementsRepo),
          );
        } catch {
          json(502, { error: "Could not reach the PDS" });
        }
        return;
      }

      if (url.pathname === "/api/knowledge-base") {
        try {
          json(
            200,
            await listKnowledge(
              options.pdsUrl,
              options.knowledgeRepos,
              grantsSource,
            ),
          );
        } catch {
          json(502, { error: "Could not reach the PDS" });
        }
        return;
      }

      if (url.pathname === "/api/blob") {
        if (!serveBlob) {
          json(502, { error: "PDS is not configured" });
          return;
        }
        await serveBlob(req, res);
        return;
      }

      if (url.pathname === "/api/info") {
        const context = url.searchParams.get("context");
        if (context !== EVENT_CONTEXT) {
          json(400, { error: "Unknown context" });
          return;
        }
        if (!atproto || !options.announcementsRepo) {
          json(200, []);
          return;
        }
        try {
          json(
            200,
            await listInfoCards(atproto, {
              repo: options.announcementsRepo,
              context,
            }),
          );
        } catch {
          json(502, { error: "Could not reach the PDS" });
        }
        return;
      }

      if (url.pathname === "/api/team") {
        try {
          const body = await readTeam(
            findTeams,
            boardAccess,
            req,
            url.searchParams.get("team"),
          );
          if (body) json(200, body);
          else json(401, { error: "Authentication required" });
        } catch {
          json(502, { error: "Could not reach the group" });
        }
        return;
      }

      const pathname = decodeURIComponent(url.pathname);
      const file = resolve(
        publicDir,
        "." + (pathname === "/" ? "/index.html" : pathname),
      );
      if (
        !file.startsWith(publicDir + sep) ||
        pathname.split("/").some((part) => part.startsWith("."))
      ) {
        json(404, { error: "Not found" });
        return;
      }
      const mime: Record<string, string> = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".webmanifest": "application/manifest+json",
      };
      if (!mime[extname(file)]) {
        json(404, { error: "Not found" });
        return;
      }
      const body = await readFile(file);
      res.writeHead(200, {
        "Content-Type": mime[extname(file)],
        "Cache-Control": "no-cache",
      });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch (error) {
      if (error instanceof URIError) {
        json(400, { error: "Invalid URL" });
        return;
      }
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "EISDIR") {
        json(404, { error: "Not found" });
        return;
      }
      json(500, { error: "Request failed" });
    }
  });
}
