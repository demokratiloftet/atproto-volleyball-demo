// Data that keeps itself up to date while the app is open, and says when it
// could not: for messages such as "Bane 2 er forsinket", which are only useful
// if they are current.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CACHED_AT_HEADER } from "../sw/shared.ts";
import type { Loadable } from "./loadable.ts";

export type Live<T> = {
  state: Loadable<T>;
  /** When the data shown came from the server. */
  updatedAt?: Date;
  /** The last refresh did not reach the server: the data shown is older. */
  offline: boolean;
  refreshing: boolean;
  refresh: () => void;
};

/**
 * Fetches `url`, then again every `intervalMs` while the page is visible, when
 * it becomes visible (the phone is unlocked, the app brought back) and when the
 * device comes back online. A failed refresh keeps the data shown.
 *
 * `parse` checks the response body. Pass a function that does not change
 * between renders, such as one declared at module level. `onUnauthorized` is
 * called when the server answers 401, such as when the session has ended.
 */
export function useLive<T>(
  url: string,
  parse: (body: unknown) => T,
  {
    intervalMs = 60_000,
    onUnauthorized,
  }: { intervalMs?: number; onUnauthorized?: () => void } = {},
): Live<T> {
  const [state, setState] = useState<Loadable<T>>({ status: "loading" });
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<AbortController | null>(null);
  // The latest one, without fetching again when it changes.
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => {
    unauthorized.current = onUnauthorized;
  });

  const load = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setRefreshing(true);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (response.status === 401) unauthorized.current?.();
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      const data = parse(await response.json());
      // Set by the service worker when it answered from its cache.
      const cachedAt = dateOrUndefined(response.headers.get(CACHED_AT_HEADER));
      setState({ status: "ready", data });
      setUpdatedAt(cachedAt ?? new Date());
      setOffline(cachedAt !== undefined);
    } catch {
      if (controller.signal.aborted) return;
      setState((shown) =>
        shown.status === "ready" ? shown : { status: "error" },
      );
      setOffline(true);
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }, [url, parse]);

  useEffect(() => {
    void load();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = setInterval(refreshIfVisible, intervalMs);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
      current.current?.abort();
    };
  }, [load, intervalMs]);

  return {
    state,
    updatedAt,
    offline,
    refreshing,
    refresh: useCallback(() => void load(), [load]),
  };
}

function dateOrUndefined(value: string | null): Date | undefined {
  if (value === null) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function subscribeToOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Whether the device has a network. True does not mean the server can be
 * reached, so `useLive` also says when a refresh failed.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeToOnline, () => navigator.onLine);
}
