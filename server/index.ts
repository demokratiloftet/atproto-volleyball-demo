import { createApp } from "./app.js";
import { buildPilotAuth } from "./auth-config.js";
import { pilotGrantsSource } from "./user-roles.js";

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid PORT");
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
  revision: process.env.APP_REVISION,
  announcementsRepo: process.env.ANNOUNCEMENTS_REPO,
  groupHost: process.env.GROUP_HOST,
  plcUrl: process.env.PLC_URL,
  knowledgeRepos: parseRepos(process.env.KNOWLEDGE_REPOS),
  grantsSource: pilotGrantsSource(process.env.PILOT_USER_ROLES),
  auth: buildPilotAuth(),
});

server.listen(port, host, () =>
  console.log(`App listening on ${host}:${port}`),
);

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
