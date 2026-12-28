// Who is signed in, for the header: their name and handle instead of a DID.

import type { MeResponse } from "../api.ts";
import type { ProfileNames } from "../lib/profile-names.ts";

export type MeSources = {
  names: ProfileNames;
  /** The handle of `did`, from their PDS. */
  handle: (did: string) => Promise<string | undefined>;
};

/**
 * The signed-in user `did`, with whatever of their name and handle can be
 * found. A lookup that fails leaves its field out: the DID is always there.
 */
export async function readMe(
  did: string,
  sources: MeSources,
): Promise<MeResponse> {
  const [names, handle] = await Promise.all([
    sources.names([did]),
    sources.handle(did).catch(() => undefined),
  ]);
  return {
    did,
    ...(names[did] ? { name: names[did] } : {}),
    ...(handle ? { handle } : {}),
  };
}
