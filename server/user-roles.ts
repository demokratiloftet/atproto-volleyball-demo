// Pilot role assignment: env-based DID→role map parsed into a GrantsSource.
// Temporary stand-in for real role claims from NIF (LOFT-247) or signed
// attestations. Thin wrapper around atproto-roles' envGrantsSource — the
// only app-local concern is the allow-list of role IDs the pilot uses.

import { envGrantsSource } from "atproto-roles/server";

const ALLOWED_ROLES = ["publikum", "spiller", "trener", "dommer", "arrangor"];

export function pilotGrantsSource(value: string | undefined) {
  return envGrantsSource(value, { allowedRoles: ALLOWED_ROLES });
}
