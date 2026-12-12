import { createAuth } from "atproto-identity";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid PORT");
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
  revision: process.env.APP_REVISION,
  announcementsRepo: process.env.ANNOUNCEMENTS_REPO,
  auth,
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
