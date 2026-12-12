// Dev entry: starts the API server next to Vite's dev server.
// Vite handles the frontend; this handles API routes.
import { createAuth, OidcProvider } from "atproto-identity";
import { createApp } from "./app.ts";

const port = Number(process.env.API_PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

// LOFT-251: Idrettens ID (NIF) OIDC. Reads NIF_OIDC_* env vars; provider is
// omitted until credentials arrive, so UI hides the button and routes 404.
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
  announcementsRepo: process.env.ANNOUNCEMENTS_REPO,
  auth,
});

server.listen(port, host, () =>
  console.log(`API dev server on http://${host}:${port}`),
);
