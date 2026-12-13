import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { pdsStatus } from "./pds.ts";
import { listAnnouncements } from "./routes/announcements.ts";
import { createInfoCards } from "./routes/info.ts";
import { EVENT_CONTEXT } from "./event.ts";

export function createApp(
  options: {
    publicDir?: string;
    appName?: string;
    revision?: string;
    pdsUrl?: string;
    announcementsRepo?: string;
  } = {},
) {
  const publicDir = resolve(options.publicDir ?? "dist/client");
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
      const code = (error as NodeJS.ErrnoException).code;
      json(
        error instanceof URIError
          ? 400
          : code === "ENOENT" || code === "EISDIR"
            ? 404
            : 500,
        {
          error:
            error instanceof URIError
              ? "Invalid URL"
              : code === "ENOENT" || code === "EISDIR"
                ? "Not found"
                : "Request failed",
        },
      );
    }
  });
}
