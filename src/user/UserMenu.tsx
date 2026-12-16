// User menu backed by atproto-identity. Idrettens ID (NIF) is the only
// login method; AT Protocol OAuth is deliberately not exposed here, except
// under `pnpm dev`, to sign in as a test account (server/dev-auth.ts).
// Falls back to a demo placeholder when auth is not configured
// (SHOW_PLACEHOLDERS) — useful for screenshots and offline demos.

import { useCallback, useEffect, useState } from "react";
import { SHOW_PLACEHOLDERS, useDemo } from "../demo/DemoContext.tsx";
import { exampleUsers } from "../demo/exampleData.ts";
import styles from "./UserMenu.module.css";

type AuthState =
  | { kind: "loading" }
  | { kind: "disabled" }
  | { kind: "anonymous" }
  | { kind: "onboarding"; provider: string; suggestedHandle?: string }
  | { kind: "signed-in"; did: string };

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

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
  const demo = useDemo();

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

  const loginTestAccount = async (identifier: string) => {
    setError(null);
    try {
      const r = await fetch("/auth/atproto/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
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

  if (state.kind === "loading") return null;

  // Auth not configured — fall back to the demo placeholder.
  if (state.kind === "disabled") {
    if (!SHOW_PLACEHOLDERS) return null;
    const user = exampleUsers[demo.role];
    if (user === undefined) {
      return (
        <button
          type="button"
          className={styles.login}
          disabled
          title="Kommer: innlogging med Idrettens ID"
        >
          Logg inn
        </button>
      );
    }
    return (
      <div className={styles.user} title="Demo-bruker">
        <span className={styles.avatar} aria-hidden="true">
          {initials(user.name)}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{user.name}</span>
          <span className={styles.detail}>{user.detail}</span>
        </span>
      </div>
    );
  }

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

  // Under pnpm dev without Idrettens ID: sign in as a test account. Vite
  // leaves this out of the production build.
  if (import.meta.env.DEV && !idrettensIdAvailable) {
    return (
      <form
        className={styles.user}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void loginTestAccount(String(data.get("identifier")));
        }}
      >
        <input
          name="identifier"
          className={styles.identifier}
          aria-label="Testbruker"
          defaultValue="alice.test"
          required
        />
        <button type="submit" className={styles.login}>
          Logg inn (test)
        </button>
        {error && <span role="alert">{error}</span>}
      </form>
    );
  }

  // Anonymous. Idrettens ID is the only login method; if the provider isn't
  // configured yet (no NIF_OIDC_* env), show a disabled placeholder so devs
  // notice the config is missing instead of seeing a silent empty header.
  if (!idrettensIdAvailable) {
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
      <button type="button" className={styles.login} onClick={loginIdrettensId}>
        Logg inn med Idrettens ID
      </button>
      {error && <span>{error}</span>}
    </>
  );
}
