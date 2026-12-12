import { createAuth, OidcProvider } from "atproto-identity";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid PORT");
const host = process.env.HOST ?? "127.0.0.1";

// LOFT-251: Idrettens ID (NIF) OIDC. See server/dev.ts for details.
const origin = process.env.APP_ORIGIN;
const oidcProviders =
  origin && process.env.NIF_OIDC_ISSUER && process.env.NIF_OIDC_CLIENT_ID
    ? [
        new OidcProvider(
          {
            id: "idrettens-id",
            label: "Idrettens ID",
            issuer: process.env.NIF_OIDC_ISSUER,
            clientId: process.env.NIF_OIDC_CLIENT_ID,
            clientSecret: process.env.NIF_OIDC_CLIENT_SECRET,
            clientAuth: process.env.NIF_OIDC_CLIENT_SECRET
              ? "client_secret_post"
              : "none",
            scopes: process.env.NIF_OIDC_SCOPES ?? "openid profile email",
            acrValues: process.env.NIF_OIDC_ACR_VALUES,
          },
          {
            origin,
            fetch: globalThis.fetch,
            allowHttp: origin.startsWith("http://"),
          },
        ),
      ]
    : [];

const auth = origin
  ? createAuth({
      origin,
      storePath: process.env.AUTH_STORE_PATH ?? "./private-auth-data",
      encryptionKey: process.env.AUTH_ENCRYPTION_KEY,
      pdsUrl: process.env.PDS_URL,
      plcUrl: process.env.PLC_URL,
      oidcProviders,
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
