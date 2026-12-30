// Who is signed in, shared by the header and the page: the API only answers
// those who are, so the page shows a way in instead of errors to anyone else.
// Backed by atproto-identity's /auth routes.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MeResponse } from "../../server/api.ts";
import { clearOfflineData } from "../pwa.ts";
import { clearDrafts } from "../ui/draft.ts";

export type AuthState =
  | { kind: "loading" }
  /** No login on this server (no /auth routes), or it could not be asked,
   *  such as offline: the page is shown as it is. */
  | { kind: "disabled" }
  | { kind: "anonymous" }
  | { kind: "onboarding"; provider: string; suggestedHandle?: string }
  | { kind: "signed-in"; did: string; me?: MeResponse };

type Auth = {
  state: AuthState;
  idrettensIdAvailable: boolean;
  refresh: () => Promise<void>;
};

interface AuthStateResponse {
  user: { did: string } | null;
  providers?: { id: string; label: string }[];
  onboarding?: {
    provider: string;
    canCreate: boolean;
    suggestions?: { handle: string }[];
  } | null;
}

const AuthContext = createContext<Auth | null>(null);

const SIGNED_OUT_EVENT = "auth:signed-out";

// One object each, so asking again and getting the same answer leaves the
// state as it is.
const DISABLED: AuthState = { kind: "disabled" };
const ANONYMOUS: AuthState = { kind: "anonymous" };

/**
 * Call when the API answers 401: the user is not signed in after all, and the
 * page shows the way in instead of an error.
 */
export function reportSignedOut(): void {
  window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ kind: "loading" });
  const [idrettensIdAvailable, setIdrettensIdAvailable] = useState(false);

  // One check at a time: several requests can answer 401 together, and
  // checks that overlap could finish out of order and leave a stale state.
  const inFlight = useRef<Promise<void> | null>(null);

  const check = useCallback(async () => {
    try {
      const r = await fetch("/auth/state");
      if (r.status === 404) return setState(DISABLED);
      if (!r.ok) throw new Error();
      const body: AuthStateResponse = await r.json();
      setIdrettensIdAvailable(
        !!body.providers?.some((p) => p.id === "idrettens-id"),
      );
      if (body.user) {
        const did = body.user.did;
        // Still the same user: keep their name, so the header does not
        // blink while it is read again.
        setState((shown) =>
          shown.kind === "signed-in" && shown.did === did
            ? shown
            : { kind: "signed-in", did },
        );
        const me = await readMe();
        if (me?.did === did) {
          // Unchanged, the state is kept as it is, so nothing re-renders.
          setState((shown) =>
            shown.kind === "signed-in" &&
            shown.did === did &&
            !sameMe(shown.me, me)
              ? { kind: "signed-in", did, me }
              : shown,
          );
        }
      } else if (body.onboarding?.canCreate) {
        setState({
          kind: "onboarding",
          provider: body.onboarding.provider,
          suggestedHandle: body.onboarding.suggestions?.[0]?.handle,
        });
      } else {
        setState(ANONYMOUS);
      }
    } catch (e) {
      if (import.meta.env.DEV) console.error("auth-state fetch failed:", e);
      setState(DISABLED);
    }
  }, []);

  const refresh = useCallback(() => {
    inFlight.current ??= check().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [check]);

  useEffect(() => void refresh(), [refresh]);

  // The session can end while the page is open: logged out in another tab,
  // or expired. The API then answers 401, and the page asks again.
  useEffect(() => {
    const recheck = () => void refresh();
    window.addEventListener(SIGNED_OUT_EVENT, recheck);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, recheck);
  }, [refresh]);

  // The same object until something in it changes, so a check that finds
  // nothing new does not re-render everything that reads it.
  const auth = useMemo(
    () => ({ state, idrettensIdAvailable, refresh }),
    [state, idrettensIdAvailable, refresh],
  );

  return <AuthContext value={auth}>{children}</AuthContext>;
}

function sameMe(a: MeResponse | undefined, b: MeResponse): boolean {
  return (
    a !== undefined &&
    a.did === b.did &&
    a.name === b.name &&
    a.handle === b.handle
  );
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth needs an AuthProvider");
  return auth;
}

/**
 * Logs out, removes what the app kept for offline use and any unsent drafts,
 * and reloads, so nothing that only the signed-in user may see is left on the
 * page.
 */
export async function signOut(): Promise<void> {
  await fetch("/auth/logout", { method: "POST" }).catch(() => undefined);
  await clearOfflineData();
  clearDrafts();
  window.location.reload();
}

/** The signed-in user's name and handle, or nothing if they can't be read. */
async function readMe(): Promise<MeResponse | undefined> {
  try {
    const r = await fetch("/api/me");
    if (!r.ok) return undefined;
    const body: unknown = await r.json();
    if (body === null || typeof body !== "object") return undefined;
    const { did, name, handle } = body as Record<string, unknown>;
    if (typeof did !== "string") return undefined;
    return {
      did,
      ...(typeof name === "string" && name ? { name } : {}),
      ...(typeof handle === "string" && handle ? { handle } : {}),
    };
  } catch {
    return undefined;
  }
}

/** How the signed-in user is named: their name, else their handle. */
export function displayName(state: AuthState): string | undefined {
  if (state.kind !== "signed-in") return undefined;
  return state.me?.name ?? state.me?.handle;
}

/**
 * Up to two letters for an avatar: the initials of a name ("Alice Arrangør"
 * is "AA"), or the first letter of a handle ("bob.test" is "B"). Empty when
 * neither is known: the avatar then shows its own person icon.
 */
export function initials(state: AuthState): string {
  if (state.kind !== "signed-in") return "";
  const name = state.me?.name;
  if (name) {
    const letters = nameInitials(name);
    if (letters) return letters;
  }
  return (state.me?.handle?.[0] ?? "").toUpperCase();
}

/**
 * The first letters of the first and last word of `name`, in capitals:
 * "Alice Arrangør" is "AA", "bob.test" is "B". Empty for an empty name.
 */
export function nameInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => word?.[0])
    .join("")
    .toUpperCase();
}

// Where the user was when they went to log in, so they come back there. The
// login goes through other pages and returns to "/", which would lose the tab
// in the hash.
const RETURN_KEY = "login-return-to";
const RETURN_FOR_MS = 15 * 60_000;

/** Remembers the current tab, before leaving the page to log in. */
export function rememberPlace(): void {
  try {
    sessionStorage.setItem(
      RETURN_KEY,
      JSON.stringify({ hash: window.location.hash, at: Date.now() }),
    );
  } catch {
    // No storage (private mode): the login still works, from the first tab.
  }
}

/**
 * After a login, back to the tab the user left from. Call before the app
 * reads the hash. Only a recent place, and only one that looks like a tab.
 */
export function restorePlace(): void {
  let saved: unknown;
  try {
    saved = JSON.parse(sessionStorage.getItem(RETURN_KEY) ?? "null");
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    return;
  }
  if (saved === null || typeof saved !== "object") return;
  const { hash, at } = saved as { hash?: unknown; at?: unknown };
  if (
    typeof hash !== "string" ||
    typeof at !== "number" ||
    Date.now() - at > RETURN_FOR_MS ||
    !/^#[\w\-/:.%]+$/.test(hash) ||
    window.location.hash !== ""
  ) {
    return;
  }
  history.replaceState(null, "", hash);
}
