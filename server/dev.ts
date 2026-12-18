// Dev entry: starts the API server next to Vite's dev server.
// Vite handles the frontend; this handles API routes.
import { createApp } from "./app.ts";
import { buildAuth } from "./auth-config.ts";
import { pilotGrantsSource } from "./user-roles.ts";

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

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
  knowledgeRepos: parseRepos(process.env.KNOWLEDGE_REPOS),
  group: {
    group: process.env.GROUP,
    plcUrl: process.env.GROUP_PLC_URL,
    handleResolver: process.env.GROUP_HANDLE_RESOLVER,
    loopbackHost: process.env.GROUP_LOOPBACK_HOST,
  },
  grantsSource: pilotGrantsSource(process.env.PILOT_USER_ROLES),
  auth: buildAuth(),
});

server.listen(port, host, () =>
  console.log(`API dev server on http://${host}:${port}`),
);
