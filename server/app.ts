import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import type { AuthContext } from "atproto-identity";
import { handleAuthRequest } from "atproto-identity/server";
import { pdsStatus } from "./pds.ts";
import { listAnnouncements } from "./routes/announcements.ts";
import { listKnowledge } from "./routes/knowledge.ts";
import { createInfoCards } from "./routes/info.ts";
import { readBlob } from "./routes/blob.ts";
import { publishBoardPost } from "./routes/publish.ts";
import { EVENT_CONTEXT } from "./event.ts";
import type { RoleId } from "./user-roles.ts";

const MAX_POST_BODY = 4 * 1024;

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

export function createApp(
  options: {
    publicDir?: string;
    revision?: string;
    pdsUrl?: string;
    announcementsRepo?: string;
    knowledgeRepos?: readonly string[];
    /** Pilot DID → role map. Admins (arrangor) may publish board posts; all
     *  roles are used for audience filtering on the client. */
    userRoles?: ReadonlyMap<string, RoleId>;
    auth?: AuthContext;
  } = {},
) {
  const publicDir = resolve(options.publicDir ?? "dist/client");
  const auth = options.auth;
  const getInfoCards = createInfoCards();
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
        const role: RoleId | null = session
          ? (options.userRoles?.get(session.did) ?? null)
          : null;

        if (url.pathname === "/api/me" && method === "GET") {
          json(200, { did: session?.did ?? null, role });
          return;
        }

        if (url.pathname === "/api/announcements" && method === "POST") {
          if (!auth || !session || role !== "arrangor") {
            json(403, { error: "Not allowed" });
            return;
          }
          try {
            const body = await readJsonBody<{ text?: unknown }>(req);
            const text = typeof body.text === "string" ? body.text.trim() : "";
            if (!text || text.length > 2000) {
              json(400, { error: "Text must be 1..2000 characters" });
              return;
            }
            const result = await publishBoardPost(auth, session.did, text);
            json(201, result);
          } catch (err) {
            console.error("publishBoardPost failed:", err);
            json(502, { error: "Could not publish to the PDS" });
          }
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
        const did = url.searchParams.get("did") ?? "";
        const cid = url.searchParams.get("cid") ?? "";
        try {
          const blob = await readBlob(options.pdsUrl, did, cid);
          if (blob.body === null) {
            res.writeHead(blob.status);
            res.end();
            return;
          }
          res.writeHead(blob.status, blob.headers);
          res.end(blob.body);
        } catch {
          json(502, { error: "Could not reach the PDS" });
        }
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
