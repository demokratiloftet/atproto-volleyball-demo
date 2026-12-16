import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import type { AuthContext } from "atproto-identity";
import { handleAuthRequest } from "atproto-identity/server";
import { pdsStatus } from "./pds.ts";
import { listAnnouncements } from "./routes/announcements.ts";
import { listKnowledge } from "./routes/knowledge.ts";
import { createInfoCards } from "./routes/info.ts";
import { type BoardAccess, postMessage, readTeam } from "./routes/team.ts";
import { EVENT_CONTEXT } from "./event.ts";
import { postToBoard, readBoard } from "./lib/group-board.ts";
import { type GroupConfig, createGroupConnection } from "./lib/groups.ts";

export function createApp(
  options: {
    publicDir?: string;
    revision?: string;
    pdsUrl?: string;
    announcementsRepo?: string;
    group?: GroupConfig;
    knowledgeRepo?: string;
    auth?: AuthContext;
  } = {},
) {
  const publicDir = resolve(options.publicDir ?? "dist/client");
  const auth = options.auth;
  const getInfoCards = createInfoCards();
  const team = createGroupConnection(options.group ?? {});
  const boardAccess: BoardAccess = {
    viewer: (req) => auth?.service.current(req)?.did,
    account: (did) => auth!.atproto.client.restore(did),
    read: readBoard,
    post: postToBoard,
  };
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

    if (req.method === "POST" && req.url === "/api/team/messages") {
      const { status, body } = await postMessage(team, boardAccess, req);
      json(status, body);
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      json(405, { error: "Method not allowed" });
      return;
    }

    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (url.pathname === "/health") {
        json(200, { status: "ok", revision: options.revision ?? "local" });
        return;
      }

      if (
        url.pathname.startsWith("/api/") &&
        auth &&
        !auth.service.current(req)
      ) {
        json(401, { error: "Authentication required" });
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
          json(200, await listKnowledge(options.pdsUrl, options.knowledgeRepo));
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

      if (url.pathname === "/api/team") {
        try {
          const body = await readTeam(team, boardAccess, req);
          if (body) json(200, body);
          else json(401, { error: "Authentication required" });
        } catch {
          json(502, { error: "Could not reach the group" });
        }
        return;
      }

      // An admin of the team group approves the app at the group's host,
      // which sends the browser back to the callback.
      if (url.pathname === "/api/team/connect" && team.canConnect) {
        try {
          res.writeHead(302, { Location: String(await team.authorizeUrl()) });
          res.end();
        } catch {
          json(502, { error: "Could not reach the group" });
        }
        return;
      }

      if (url.pathname === "/api/team/callback" && team.canConnect) {
        try {
          await team.callback(url.searchParams);
          res.writeHead(302, { Location: "/#lag" });
          res.end();
        } catch {
          json(403, { error: "Could not connect to the group" });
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
