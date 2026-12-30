// What is new to the viewer on a tab: posts by others since the newest they
// had seen there. Kept on this device only, per user and place ("tavle",
// "lag:<team DID>"), as the time of that newest post: post times, not the
// device's clock, so a clock that is off does not hide or repeat posts.
// It only marks posts; the order stays chronological.

import { useEffect, useState } from "react";

/** What a post needs for this: when it was posted, and by whom. */
export type Dated = { createdAt: string; authorDid: string };

const PREFIX = "seen:";
const CHANGED = "seen-changed";

const keyOf = (user: string, place: string) => `${PREFIX}${user}:${place}`;

/** The time of the newest post `user` has seen at `place`, if any. */
export function lastSeen(user: string, place: string): string | undefined {
  try {
    return localStorage.getItem(keyOf(user, place)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Remembers `newest` as seen at `place`, unless a later post already is. */
export function markSeen(user: string, place: string, newest: string): void {
  const seen = lastSeen(user, place);
  if (seen !== undefined && seen >= newest) return;
  try {
    localStorage.setItem(keyOf(user, place), newest);
  } catch {
    // Private mode or full storage: nothing is marked new, which is the
    // same as today.
    return;
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** The time of the newest of `items`, if there are any. */
export function newestOf(items: readonly Dated[]): string | undefined {
  let newest: string | undefined;
  for (const { createdAt } of items) {
    if (newest === undefined || createdAt > newest) newest = createdAt;
  }
  return newest;
}

/**
 * Whether any of `items` is new to `user` at `place`. The first time, when
 * nothing is remembered yet, the newest post becomes the starting point and
 * nothing is new: someone opening the app for the first time is not told
 * that everything is.
 */
export function hasUnseen(
  user: string,
  place: string,
  items: readonly Dated[],
): boolean {
  const seen = lastSeen(user, place);
  if (seen === undefined) {
    const newest = newestOf(items);
    if (newest !== undefined) markSeen(user, place, newest);
    return false;
  }
  return items.some((item) => item.authorDid !== user && item.createdAt > seen);
}

/** Calls `onChange` when a place is marked seen, in this tab or another. */
export function onSeenChange(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(PREFIX)) onChange();
  };
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * For a page that shows the posts at `place`: which of them are new. What
 * counts as new is fixed when the page opens, so the marks stay for the
 * visit, and posts that come in while it is open are marked too. Everything
 * shown is remembered as seen, so the next visit starts from here.
 *
 * Returns whether a post is new. Never true for the viewer's own posts.
 */
export function useNewPosts(
  user: string | undefined,
  place: string,
  items: readonly Dated[] | undefined,
): (item: Dated) => boolean {
  // `null` until the posts have been read once. Empty when there were none
  // then: everything that comes in during the visit is new.
  const [since, setSince] = useState<string | null>(null);
  const loaded = items !== undefined;
  const newest = loaded ? newestOf(items) : undefined;

  useEffect(() => {
    if (user === undefined || !loaded) return;
    // Read before it is marked below. The first time here: from the newest
    // post, as in `hasUnseen`.
    const start = lastSeen(user, place) ?? newest ?? "";
    setSince((shown) => shown ?? start);
    if (newest !== undefined) markSeen(user, place, newest);
  }, [user, place, loaded, newest]);

  return (item) =>
    since !== null && item.authorDid !== user && item.createdAt > since;
}
