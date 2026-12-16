// The team group for /api/team. Only a member of the group gets to see it.

import type { TeamResponse } from "../api.ts";
import type { GroupConnection } from "../lib/groups.ts";

/**
 * What `viewer`, the DID of the signed-in user, may see of the team.
 * `undefined` when nobody is signed in and there is a team to ask about.
 */
export async function readTeam(
  team: Pick<GroupConnection, "configured" | "canConnect" | "read">,
  viewer: string | undefined,
): Promise<TeamResponse | undefined> {
  if (!team.configured) return { status: "none" };
  if (viewer === undefined) return undefined;
  const group = await team.read(viewer);
  switch (group?.status) {
    case undefined:
      return { status: "none" };
    case "not-connected":
      return {
        status: "not-connected",
        name: group.name ?? null,
        canConnect: team.canConnect,
      };
    case "not-member":
      return { status: "not-member" };
    case "member":
      return {
        status: "member",
        name: group.name ?? null,
        members: group.members,
      };
  }
}
