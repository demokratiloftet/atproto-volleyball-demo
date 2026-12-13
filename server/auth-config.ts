// Shared auth-layer wiring for both the prod entry (server/index.ts) and the
// dev API entry (server/dev.ts). Returns undefined when APP_ORIGIN is unset —
// the app runs without auth in that case.
//
// LOFT-198: Idrettens ID (NIF) OIDC + auto-provisjonering av DID. Provider og
// provisioner er env-gated; UI skjuler knappen når NIF_OIDC_* ikke er satt.

import {
  createAuth,
  OidcProvider,
  createPdsProvisioner,
  type AuthContext,
} from "atproto-identity";

export function buildAuth(): AuthContext | undefined {
  const origin = process.env.APP_ORIGIN;
  if (!origin) return undefined;

  const oidcProviders =
    process.env.NIF_OIDC_ISSUER && process.env.NIF_OIDC_CLIENT_ID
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

  // Auto-provisjonerer DIDs ved første NIF-innlogging. Dev: sandbox-PDS med
  // .test-handles. Prod venter på hostet PDS (LOFT-212).
  const provisioner =
    process.env.PDS_URL && oidcProviders.length > 0
      ? createPdsProvisioner({
          pdsUrl: process.env.PDS_URL,
          handleDomain: process.env.HANDLE_DOMAIN ?? "test",
        })
      : undefined;

  return createAuth({
    origin,
    storePath: process.env.AUTH_STORE_PATH ?? "./private-auth-data",
    encryptionKey: process.env.AUTH_ENCRYPTION_KEY,
    pdsUrl: process.env.PDS_URL,
    plcUrl: process.env.PLC_URL,
    oidcProviders,
    provisioner,
  });
}
