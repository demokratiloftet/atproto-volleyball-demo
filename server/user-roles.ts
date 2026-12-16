// Pilot role assignment: an env-based DID → role map. Temporary stand-in for
// role claims from NIF (LOFT-247). The valid role ids match `src/roles.ts`
// — duplicated here because the server cannot import from `src/`.

export const ROLE_IDS = [
  "publikum",
  "spiller",
  "trener",
  "dommer",
  "arrangor",
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

export function isRoleId(value: unknown): value is RoleId {
  return (
    typeof value === "string" && (ROLE_IDS as readonly string[]).includes(value)
  );
}

/**
 * Parse `PILOT_USER_ROLES=did1=role1,did2=role2`. Silently drops entries
 * that are malformed or use an unknown role.
 */
export function parseUserRoles(value: string | undefined): Map<string, RoleId> {
  const map = new Map<string, RoleId>();
  if (!value) return map;
  for (const pair of value.split(",")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const did = pair.slice(0, eq).trim();
    const role = pair.slice(eq + 1).trim();
    if (did && isRoleId(role)) map.set(did, role);
  }
  return map;
}
