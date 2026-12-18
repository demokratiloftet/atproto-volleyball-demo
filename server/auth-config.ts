// Auth-layer wiring for both the prod entry (server/index.ts) and the dev
// API entry (server/dev.ts). Returns undefined when APP_ORIGIN is unset —
// the app runs without auth in that case.
//
// atproto-identity's `buildAuth` handles the universal env parsing + HTTPS
// safety checks; this file layers the NIF (Idrettens ID) OIDC provider and
// the PDS provisioner on top, both env-gated so the auth system still
// starts when NIF_OIDC_* is unset.

import { buildAuth, createPdsProvisioner } from "atproto-identity";
import { BOARD_SCOPE, GROUP_SCOPE } from "atproto-groups";

export function buildPilotAuth() {
  const issuer = process.env.NIF_OIDC_ISSUER;
  const clientId = process.env.NIF_OIDC_CLIENT_ID;
  const pdsUrl = process.env.PDS_URL;
  const nifConfigured = Boolean(issuer && clientId);

  return buildAuth({
    env: process.env,
    // AT Protocol OAuth scope: identity + broad repo write access. Matches
    // the community norm (Bluesky, statusphere, smoke-signal) while
    // fine-grained `repo:<nsid>?action=*` scopes mature. Authorization for
    // who gets to write what happens server-side via role checks.
    // `transition:generic` covers no spaces, so with a group host configured
    // we also ask to read the team and its board, and to post there.
    scope: [
      "atproto transition:generic",
      ...(process.env.GROUP_HOST ? [GROUP_SCOPE, BOARD_SCOPE] : []),
    ].join(" "),
    providers: nifConfigured
      ? [
          {
            id: "idrettens-id",
            label: "Idrettens ID",
            issuer: issuer!,
            clientId: clientId!,
            clientSecret: process.env.NIF_OIDC_CLIENT_SECRET,
            scopes: process.env.NIF_OIDC_SCOPES ?? "openid profile email",
            acrValues: process.env.NIF_OIDC_ACR_VALUES,
          },
        ]
      : [],
    // Auto-provisjonerer DIDs ved første NIF-innlogging. Dev: sandbox-PDS med
    // .test-handles. Prod venter på hostet PDS (LOFT-212).
    provisioner:
      nifConfigured && pdsUrl
        ? createPdsProvisioner({
            pdsUrl,
            handleDomain: process.env.HANDLE_DOMAIN ?? "test",
          })
        : undefined,
  });
}
