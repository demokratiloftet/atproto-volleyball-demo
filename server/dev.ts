// Dev entry: starts the API server next to Vite's dev server.
// Vite handles the frontend; this handles API routes.
import { createApp } from "./app.ts";
import { buildAuth } from "./auth-config.ts";
import { buildDevAuth } from "./dev-auth.ts";

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";
// Vite's dev server, which passes /api and /auth on to this one.
const origin = `http://127.0.0.1:${process.env.DEV_PORT ?? 5173}`;

function parseRepos(value: string | undefined): string[] | undefined {
  if (!value) return undefined;
  const list = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

const server = createApp({
  pdsUrl: process.env.PDS_URL,
  announcementsRepo: process.env.ANNOUNCEMENTS_REPO,
  group: {
    group: process.env.GROUP,
    plcUrl: process.env.GROUP_PLC_URL,
    handleResolver: process.env.GROUP_HANDLE_RESOLVER,
    loopbackHost: process.env.GROUP_LOOPBACK_HOST,
  },
  auth: buildDevAuth(origin) ?? buildAuth(),
  knowledgeRepos: parseRepos(process.env.KNOWLEDGE_REPOS),
});

server.listen(port, host, () =>
  console.log(`API dev server on http://${host}:${port}`),
);
