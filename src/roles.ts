// The roles a user can have in the pilot. Until atproto-roles-client exists,
// the role is picked in the demo settings instead of read from attestations.

import { type RoleGrant, rolesOf } from "atproto-roles";

export const ROLES = [
  { id: "publikum", label: "Publikum" },
  { id: "spiller", label: "Spiller" },
  { id: "trener", label: "Trener/lagleder" },
  { id: "dommer", label: "Dommer" },
  { id: "arrangor", label: "Arrangør" },
] as const;

export type RoleId = (typeof ROLES)[number]["id"];

export function isRoleId(value: unknown): value is RoleId {
  return ROLES.some((role) => role.id === value);
}

/** The label for a role name, as used in an `audience` list. */
export function roleLabel(role: string): string {
  return ROLES.find((r) => r.id === role)?.label ?? role;
}

/**
 * The roles `did` holds right now, each once: expired grants, and grants for
 * someone else, are left out. Empty when there are no grants yet.
 */
export function currentRoles(
  grants: readonly RoleGrant[] | null | undefined,
  did: string | undefined,
): string[] {
  if (!grants || did === undefined) return [];
  return [...new Set(rolesOf(grants, did).map(({ role }) => role))];
}
