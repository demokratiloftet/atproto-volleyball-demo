import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import {
  type AuthContext,
  type GrantsSource,
  publicFetch,
} from "atproto-identity";
import { handleAuthRequest } from "atproto-identity/server";
import { hasRole, type RoleGrant } from "atproto-roles-client";
import { pdsStatus } from "./pds.ts";
import { listAnnouncements } from "./routes/announcements.ts";
import { listKnowledge } from "./routes/knowledge.ts";
import { createInfoCards } from "./routes/info.ts";
import {
  type BoardAccess,
  postMessage,
  readTeam,
  teamFinder,
} from "./routes/team.ts";
import { createBlobProxy } from "atproto-blob-proxy";
import { createNodeAdapter } from "atproto-blob-proxy/node";
import {
  publishBoardPost,
  uploadBoardImage,
  deleteBoardPost,
  POST_COLLECTION,
  type BoardPostImage,
} from "./routes/publish.ts";
import { EVENT_CONTEXT } from "./event.ts";
import { createGroupHost, postToBoard, readBoard } from "atproto-groups";

const MAX_POST_BODY = 4 * 1024;
// Lexicon caps blob at 2 MB; cap the request body at the same size so we
// reject oversized uploads before touching the PDS.
const MAX_IMAGE_BODY = 2_000_000;
const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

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

/** Extracts the DID and rkey from an `at://did/collection/rkey` announcement
 *  URI. Accepts the fixed board post collection only, so a crafted URI cannot
 *  be used to delete records in another collection. */
function parseAnnouncementUri(
  raw: string | null,
): { did: string; rkey: string } | undefined {
  if (!raw) return undefined;
  const escaped = POST_COLLECTION.replace(/\./g, "\\.");
  const match = new RegExp(
    `^at://(did:(?:plc|web):[^/]+)/${escaped}/([A-Za-z0-9_.:-]+)$`,
  ).exec(raw);
  if (!match) return undefined;
  return { did: match[1], rkey: match[2] };
}

/** Returns the session when the user holds the `arrangor` role, otherwise
 *  writes a 403 response and returns `undefined`. Shaped to let the caller
 *  skip optional-chaining on `session` after an allow:
 *    const admin = await requireAdmin(...); if (!admin) return; use(admin.did) */
async function requireAdmin<T extends { did: string }>(
  session: T | undefined,
  grantsSource: GrantsSource | undefined,
  respond: (status: number, body: unknown) => void,
): Promise<T | undefined> {
  if (!session) {
    respond(403, { error: "Not allowed" });
    return undefined;
  }
  const grants = (await Promise.resolve(
    grantsSource?.(session.did) ?? [],
  )) as RoleGrant[];
  if (!hasRole(grants, { subject: session.did, role: "arrangor" })) {
    respond(403, { error: "Not allowed" });
    return undefined;
  }
  return session;
}

/** `undefined` → no image; `"invalid"` → malformed; a `BoardPostImage` → ok.
 *  Only shape-checks: the blob ref is whatever the PDS returned from a prior
 *  upload-image call, and the PDS will reject an invented one. */
function parseImageField(raw: unknown): BoardPostImage | undefined | "invalid" {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object") return "invalid";
  const { blob, alt } = raw as { blob?: unknown; alt?: unknown };
  if (typeof alt !== "string" || alt.length === 0 || alt.length > 1000)
    return "invalid";
  if (blob === null || typeof blob !== "object") return "invalid";
  return { blob: blob as BoardPostImage["blob"], alt };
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
    /** Produces a user's role grants. Served to the client via /auth/me
     *  (by atproto-identity) and used server-side for admin checks. */
    grantsSource?: GrantsSource;
    auth?: AuthContext;
  } = {},
) {
  const publicDir = resolve(options.publicDir ?? "dist/client");
  const auth = options.auth;
  const grantsSource = options.grantsSource;
  const getInfoCards = createInfoCards();
  const findTeams = options.groupHost
    ? teamFinder(
        createGroupHost(
          { url: options.groupHost, plcUrl: options.plcUrl },
          publicFetch,
        ),
      )
    : undefined;
  const boardAccess: BoardAccess = {
    viewer: (req) => auth?.service.current(req)?.did,
    account: (did) => auth!.atproto.client.restore(did),
    read: readBoard,
    post: postToBoard,
  };
  const serveBlob = options.pdsUrl
    ? createNodeAdapter(createBlobProxy({ pds: options.pdsUrl }))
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

    if (auth && (await handleAuthRequest(auth, req, res, { grantsSource })))
      return;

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
          if (!auth) {
            json(403, { error: "Not allowed" });
            return;
          }
          const admin = await requireAdmin(session, grantsSource, json);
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
            const image = parseImageField(body.image);
            if (image === "invalid") {
              json(400, { error: "Invalid image attachment" });
              return;
            }
            const result = await publishBoardPost(auth, admin.did, text, image);
            json(201, result);
          } catch (err) {
            console.error("publishBoardPost failed:", err);
            json(502, { error: "Could not publish to the PDS" });
          }
          return;
        }

        if (
          url.pathname === "/api/announcements/upload-image" &&
          method === "POST"
        ) {
          if (!auth) {
            json(403, { error: "Not allowed" });
            return;
          }
          const admin = await requireAdmin(session, grantsSource, json);
          if (!admin) return;
          const mimeType = (req.headers["content-type"] ?? "")
            .split(";")[0]
            .trim()
            .toLowerCase();
          if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
            json(415, { error: "Unsupported image type" });
            return;
          }
          let bytes: Buffer;
          try {
            bytes = await readRawBody(req, MAX_IMAGE_BODY);
          } catch {
            json(413, { error: "Image too large (max 2 MB)" });
            return;
          }
          try {
            const blob = await uploadBoardImage(
              auth,
              admin.did,
              bytes,
              mimeType,
            );
            json(201, { blob });
          } catch (err) {
            console.error("uploadBoardImage failed:", err);
            json(502, { error: "Could not upload to the PDS" });
          }
          return;
        }

        if (url.pathname === "/api/announcements" && method === "DELETE") {
          if (!auth) {
            json(403, { error: "Not allowed" });
            return;
          }
          const admin = await requireAdmin(session, grantsSource, json);
          if (!admin) return;
          const parsed = parseAnnouncementUri(url.searchParams.get("uri"));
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
            await deleteBoardPost(auth, admin.did, parsed.rkey);
            json(200, { ok: true });
          } catch (err) {
            console.error("deleteBoardPost failed:", err);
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
        json(200, await pdsStatus(options.pdsUrl));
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
            await listKnowledge(options.pdsUrl, options.knowledgeRepos),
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
        try {
          json(
            200,
            await getInfoCards(
              context,
              options.pdsUrl,
              options.announcementsRepo,
            ),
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
