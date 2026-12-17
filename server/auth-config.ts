// Auth-layer wiring for both the prod entry (server/index.ts) and the dev
// API entry (server/dev.ts). Returns undefined when APP_ORIGIN is unset —
// the app runs without auth in that case.
//
// Idrettens ID (NIF) OIDC + auto-provisjonering av DID. Provider og
// provisioner er env-gated; UI skjuler knappen når NIF_OIDC_* ikke er satt.

import {
  createAuth,
  createPdsProvisioner,
  type AuthContext,
} from "atproto-identity";
import { BOARD_SCOPE } from "./lib/group-board.ts";
import { GROUP_SCOPE } from "./lib/groups.ts";

export function buildAuth(): AuthContext | undefined {
  const origin = process.env.APP_ORIGIN;
  if (!origin) return undefined;

  const encryptionKey = process.env.AUTH_ENCRYPTION_KEY;
  // atproto-identity auto-generates and persists an encryption key when the
  // env is unset. That is fine in dev, but in prod the key must come from a
  // secrets manager so sessions survive container restarts / volume wipes.
  if (origin.startsWith("https://") && !encryptionKey) {
    throw new Error(
      "AUTH_ENCRYPTION_KEY is required in production. Generate with `openssl rand -hex 32` and inject via your secrets manager.",
    );
  }

  const issuer = process.env.NIF_OIDC_ISSUER;
  const clientId = process.env.NIF_OIDC_CLIENT_ID;
  const pdsUrl = process.env.PDS_URL;

  return createAuth({
    origin,
    storePath: process.env.AUTH_STORE_PATH ?? "./private-auth-data",
    encryptionKey,
    // AT Protocol OAuth scope: identity + broad repo write access. Matches
    // the community norm (Bluesky, statusphere, smoke-signal) while
    // fine-grained `repo:<nsid>?action=*` scopes mature. Authorization for
    // who gets to write what happens server-side via role checks.
    // `transition:generic` covers no spaces, so with a team group configured
    // we also ask to read the team and its board, and to post there.
    scope: [
      "atproto transition:generic",
      ...(process.env.GROUP ? [GROUP_SCOPE, BOARD_SCOPE] : []),
    ].join(" "),
    pdsUrl,
    plcUrl: process.env.PLC_URL,
    providers:
      issuer && clientId
        ? [
            {
              id: "idrettens-id",
              label: "Idrettens ID",
              issuer,
              clientId,
              clientSecret: process.env.NIF_OIDC_CLIENT_SECRET,
              scopes: process.env.NIF_OIDC_SCOPES ?? "openid profile email",
              acrValues: process.env.NIF_OIDC_ACR_VALUES,
            },
          ]
        : [],
    // Auto-provisjonerer DIDs ved første NIF-innlogging. Dev: sandbox-PDS med
    // .test-handles. Prod venter på hostet PDS (LOFT-212).
    provisioner:
      issuer && clientId && pdsUrl
        ? createPdsProvisioner({
            pdsUrl,
            handleDomain: process.env.HANDLE_DOMAIN ?? "test",
          })
        : undefined,
  });
}
