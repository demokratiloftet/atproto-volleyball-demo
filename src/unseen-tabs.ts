// Which tabs have posts the viewer has not seen: the board and their team,
// whose posts are often about the day. Marked with a dot on the tab. Checked
// in the background while another tab is open, as often as the board itself.

import { useEffect, useRef, useState } from "react";
import { type Dated, hasUnseen, onSeenChange } from "./ui/seen.ts";

export type Watched = "tavle" | "lag";

const CHECK_MS = 60_000;

/** The posts at a place, as last fetched. */
type Fetched = { place: string; items: Dated[] };

/** Only entries with a time and an author: the rest cannot be new. */
function datedList(
  list: unknown,
  author: "author" | "authorDid",
): Dated[] | undefined {
  if (!Array.isArray(list)) return undefined;
  return list.flatMap((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return [];
    const { createdAt, [author]: did } = entry as Record<string, unknown>;
    return typeof createdAt === "string" && typeof did === "string"
      ? [{ createdAt, authorDid: did }]
      : [];
  });
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/** The board's posts. Their `author` is the DID. */
async function fetchTavle(signal: AbortSignal): Promise<Fetched | undefined> {
  const items = datedList(
    await fetchJson("/api/announcements", signal),
    "author",
  );
  return items && { place: "tavle", items };
}

/** The messages of the viewer's team, the one Mitt lag opens on. */
async function fetchLag(signal: AbortSignal): Promise<Fetched | undefined> {
  const body = await fetchJson("/api/team", signal);
  if (typeof body !== "object" || body === null) return undefined;
  const { status, did, board } = body as Record<string, unknown>;
  if (status !== "member" || typeof did !== "string") return undefined;
  const messages =
    typeof board === "object" && board !== null
      ? (board as Record<string, unknown>).messages
      : undefined;
  const items = datedList(messages, "authorDid");
  return items && { place: `lag:${did}`, items };
}

const FETCH: Record<
  Watched,
  (signal: AbortSignal) => Promise<Fetched | undefined>
> = { tavle: fetchTavle, lag: fetchLag };

/**
 * For each watched tab, whether it has posts by others that `user` has not
 * seen. Never for the tab that is open: its page marks what it shows as seen.
 */
export function useUnseenTabs(
  user: string | undefined,
  open: string,
): Record<Watched, boolean> {
  const [unseen, setUnseen] = useState<Record<Watched, boolean>>({
    tavle: false,
    lag: false,
  });
  const fetched = useRef<Partial<Record<Watched, Fetched>>>({});

  useEffect(() => {
    if (user === undefined) return;
    const controller = new AbortController();
    const watched = (Object.keys(FETCH) as Watched[]).filter(
      (tab) => tab !== open,
    );

    // From what was fetched last, without fetching again: for when the
    // open page has just marked its posts as seen.
    const recount = () =>
      setUnseen({
        tavle: false,
        lag: false,
        ...Object.fromEntries(
          watched.map((tab) => {
            const last = fetched.current[tab];
            return [
              tab,
              last ? hasUnseen(user, last.place, last.items) : false,
            ];
          }),
        ),
      });

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      await Promise.all(
        watched.map(async (tab) => {
          try {
            fetched.current[tab] = await FETCH[tab](controller.signal);
          } catch {
            // Offline, or signed out: keep what was fetched before.
          }
        }),
      );
      if (!controller.signal.aborted) recount();
    };

    recount();
    void check();
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    const stop = onSeenChange(recount);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      stop();
    };
  }, [user, open]);

  return unseen;
}
