// Display names for DIDs, from their profile records, so people are shown by
// name instead of by handle or DID.

import {
  resolveProfiles,
  type ResolveProfileClient,
} from "atproto-posts/server";

/** The display names it can find for `dids`, by DID. */
export type ProfileNames = (
  dids: readonly string[],
) => Promise<Record<string, string>>;

/**
 * Reads the profiles of `dids` through `client`. A DID without a profile, or
 * with no display name in it, is left out, and so is one whose profile could
 * not be read: names are a nicety, never a reason to fail.
 */
export function profileNames(client: ResolveProfileClient): ProfileNames {
  return async (dids) => {
    if (dids.length === 0) return {};
    try {
      const { profiles } = await resolveProfiles(client, { repos: dids });
      const names: Record<string, string> = {};
      for (const [did, profile] of Object.entries(profiles)) {
        const name = profile.value.displayName?.trim();
        if (name) names[did] = name;
      }
      return names;
    } catch {
      return {};
    }
  };
}
