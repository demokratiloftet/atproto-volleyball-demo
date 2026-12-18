// Pilot role assignment: parses an env-based DID→role map into the
// GrantsSource shape createGrantsHandler expects. Temporary stand-in for
// real role claims from NIF (LOFT-247) or signed attestations.

import type { RoleGrant } from "atproto-roles";
import type { GrantsSource } from "atproto-roles/server";

const ROLE_IDS = new Set([
  "publikum",
  "spiller",
  "trener",
  "dommer",
  "arrangor",
]);

/**
 * Parse `PILOT_USER_ROLES=did1=role1,did2=role2` into a GrantsSource that
 * returns a single-role grants array per user. Unknown roles and malformed
 * pairs are silently dropped.
 */
export function pilotGrantsSource(value: string | undefined): GrantsSource {
  const map = new Map<string, RoleGrant[]>();
  if (!value) return () => [];
  for (const pair of value.split(",")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const subject = pair.slice(0, eq).trim();
    const role = pair.slice(eq + 1).trim();
    if (!subject || !ROLE_IDS.has(role)) continue;
    const existing = map.get(subject) ?? [];
    existing.push({ subject, role });
    map.set(subject, existing);
  }
  return (did) => map.get(did) ?? [];
}
