import type { InfoCard } from "atproto-info";
import { listInfoCards } from "atproto-info/server";
import { atprotoClient } from "../atproto.ts";

/**
 * Creates a function that fetches info cards from the PDS, with a cache in
 * front. `listInfoCards` reads the whole collection on every call, so the
 * cache keeps the PDS from being asked on every page view. Create it once per
 * server: each call gets its own cache.
 *
 * Cards are kept for `ttlMs` (default one minute), so a change in the PDS can
 * take that long to show. Errors are not cached: the next call tries again.
 * `now` is for tests, so they can move time forward.
 */
export function createInfoCards(
  options: { ttlMs?: number; now?: () => number } = {},
) {
  const ttlMs = options.ttlMs ?? 60_000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { cards: InfoCard[]; expiresAt: number }>();

  /**
   * The info cards for `context` in `repo`'s PDS repo. Returns an empty list
   * when the PDS or repo is not configured. Throws if the PDS cannot be read.
   */
  return async function getInfoCards(
    context: string,
    pdsUrl?: string,
    repo?: string,
  ): Promise<InfoCard[]> {
    if (!pdsUrl || !repo) return [];

    const key = `${pdsUrl} ${repo} ${context}`;
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now()) {
      return cached.cards;
    }

    const cards = await listInfoCards(atprotoClient(pdsUrl), { repo, context });
    cache.set(key, {
      cards,
      expiresAt: now() + ttlMs,
    });
    return cards;
  };
}
