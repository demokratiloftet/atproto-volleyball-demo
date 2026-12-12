// Dev entry: starts the API server next to Vite's dev server.
// Vite handles the frontend; this handles API routes.
import { createAuth } from "atproto-identity";
import { createApp } from "./app.ts";

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

const auth = process.env.APP_ORIGIN
  ? createAuth({
      origin: process.env.APP_ORIGIN,
      storePath: process.env.AUTH_STORE_PATH ?? "./private-auth-data",
      encryptionKey: process.env.AUTH_ENCRYPTION_KEY,
      pdsUrl: process.env.PDS_URL,
      plcUrl: process.env.PLC_URL,
    })
  : undefined;

const server = createApp({
  pdsUrl: process.env.PDS_URL,
  appName: process.env.APP_NAME,
  announcementsRepo: process.env.ANNOUNCEMENTS_REPO,
  auth,
});

server.listen(port, host, () =>
  console.log(`API dev server on http://${host}:${port}`),
);
