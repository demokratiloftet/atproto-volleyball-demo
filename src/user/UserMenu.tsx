// User menu backed by atproto-identity. Idrettens ID (NIF) is the intended
// login method. While NIF credentials are pending we expose an AT Protocol
// OAuth fallback behind VITE_ALLOW_AT_LOGIN so developers can log into the
// pilot PDS with a handle + password. Remove the fallback when Idrettens ID
// is live in prod (LOFT-251).

import { useCallback, useEffect, useState } from "react";
import styles from "./UserMenu.module.css";

const ALLOW_AT_LOGIN = import.meta.env.VITE_ALLOW_AT_LOGIN === "true";

type AuthState =
  | { kind: "loading" }
  | { kind: "disabled" }
  | { kind: "anonymous" }
  | { kind: "onboarding"; provider: string; suggestedHandle?: string }
  | { kind: "signed-in"; did: string };

interface AuthStateResponse {
  user: { did: string } | null;
  providers?: { id: string; label: string }[];
  onboarding?: {
    provider: string;
    canCreate: boolean;
    suggestions?: { handle: string }[];
  } | null;
}

export function UserMenu() {
  const [state, setState] = useState<AuthState>({ kind: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [idrettensIdAvailable, setIdrettensIdAvailable] = useState(false);
  const [atHandle, setAtHandle] = useState("");

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/auth/state");
      if (r.status === 404) return setState({ kind: "disabled" });
      if (!r.ok) throw new Error();
      const body: AuthStateResponse = await r.json();
      setIdrettensIdAvailable(
        !!body.providers?.some((p) => p.id === "idrettens-id"),
      );
      if (body.user) {
        setState({ kind: "signed-in", did: body.user.did });
      } else if (body.onboarding?.canCreate) {
        setState({
          kind: "onboarding",
          provider: body.onboarding.provider,
          suggestedHandle: body.onboarding.suggestions?.[0]?.handle,
        });
      } else {
        setState({ kind: "anonymous" });
      }
    } catch (e) {
      if (import.meta.env.DEV) console.error("auth-state fetch failed:", e);
      setState({ kind: "disabled" });
    }
  }, []);

  useEffect(() => void refresh(), [refresh]);

  const loginIdrettensId = async () => {
    setError(null);
    try {
      const r = await fetch("/auth/oidc/idrettens-id/start", {
        method: "POST",
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? "Login failed");
      window.location.assign(body.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    }
  };

  // Temporary dev fallback: AT Protocol OAuth against the pilot PDS. Only
  // visible with VITE_ALLOW_AT_LOGIN=true. Remove once Idrettens ID is live.
  const loginAt = async () => {
    setError(null);
    try {
      const r = await fetch("/auth/atproto/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: atHandle }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? "Login failed");
      window.location.assign(body.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    }
  };

  const createAccount = async (handle: string) => {
    setError(null);
    try {
      const r = await fetch("/auth/gateway/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? "Account creation failed");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Account creation failed");
    }
  };

  const logout = async () => {
    await fetch("/auth/logout", { method: "POST" });
    // Leaves nothing on the page that only the signed-in user may see.
    window.location.reload();
  };

  if (state.kind === "loading" || state.kind === "disabled") return null;

  if (state.kind === "onboarding") {
    return (
      <div className={styles.user}>
        <span className={styles.who}>
          <span className={styles.name}>Oppretter konto…</span>
          <span className={styles.detail}>via {state.provider}</span>
        </span>
        <button
          type="button"
          className={styles.login}
          onClick={() =>
            state.suggestedHandle && createAccount(state.suggestedHandle)
          }
          disabled={!state.suggestedHandle}
        >
          Fullfør
        </button>
        {error && <span role="alert">{error}</span>}
      </div>
    );
  }

  if (state.kind === "signed-in") {
    return (
      <div className={styles.user}>
        {/* Placeholder avatar: last two chars of DID. Replaced with real
            initials once we fetch NIF profile data (LOFT-247). */}
        <span className={styles.avatar} aria-hidden="true">
          {state.did.slice(-2).toUpperCase()}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>Logget inn</span>
          <span className={styles.detail}>{state.did}</span>
        </span>
        <button type="button" className={styles.login} onClick={logout}>
          Logg ut
        </button>
      </div>
    );
  }

  // Anonymous. Idrettens ID is the intended login method; if the provider
  // isn't configured yet (no NIF_OIDC_* env) and the dev fallback is off,
  // show a disabled placeholder so devs notice the config is missing instead
  // of seeing a silent empty header.
  if (!idrettensIdAvailable && !ALLOW_AT_LOGIN) {
    return (
      <button
        type="button"
        className={styles.login}
        disabled
        title="Idrettens ID er ikke konfigurert (NIF_OIDC_* env mangler)"
      >
        Logg inn
      </button>
    );
  }

  return (
    <>
      {idrettensIdAvailable && (
        <button
          type="button"
          className={styles.login}
          onClick={loginIdrettensId}
        >
          Logg inn med Idrettens ID
        </button>
      )}
      {ALLOW_AT_LOGIN && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loginAt();
          }}
        >
          <input
            type="text"
            value={atHandle}
            onChange={(e) => setAtHandle(e.target.value)}
            placeholder="handle.example"
            aria-label="AT Protocol handle"
            autoComplete="username"
          />
          <button type="submit" className={styles.login} disabled={!atHandle}>
            Dev-login
          </button>
        </form>
      )}
      {error && <span role="alert">{error}</span>}
    </>
  );
}
