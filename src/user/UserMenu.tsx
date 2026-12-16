// User menu backed by atproto-identity. Idrettens ID (NIF) is the only
// login method; AT Protocol OAuth is deliberately not exposed here.
// Falls back to a demo placeholder when auth is not configured
// (SHOW_PLACEHOLDERS) — useful for screenshots and offline demos.

import { Avatar, Button } from "@digdir/designsystemet-react";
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
    await refresh();
  };

  if (state.kind === "loading") return null;

  // Auth not configured — fall back to the demo placeholder.
  if (state.kind === "disabled") {
    if (!SHOW_PLACEHOLDERS) return null;
    const user = exampleUsers[demo.role];
    if (user === undefined) {
      return (
        <Button
          type="button"
          variant="secondary"
          data-color="accent"
          data-size="sm"
          disabled
          title="Kommer: innlogging med Idrettens ID"
        >
          Logg inn
        </Button>
      );
    }
    return (
      <div className={styles.user} title="Demo-bruker">
        <Avatar aria-hidden data-size="sm" data-color="accent">
          {initials(user.name)}
        </Avatar>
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
        <Button
          type="button"
          variant="secondary"
          data-color="accent"
          data-size="sm"
          onClick={() =>
            state.suggestedHandle && createAccount(state.suggestedHandle)
          }
          disabled={!state.suggestedHandle}
        >
          Fullfør
        </Button>
        {error && <span role="alert">{error}</span>}
      </div>
    );
  }

  if (state.kind === "signed-in") {
    return (
      <div className={styles.user}>
        {/* Placeholder avatar: last two chars of DID. Replaced with real
            initials once we fetch NIF profile data (LOFT-247). */}
        <Avatar aria-hidden data-size="sm" data-color="accent">
          {state.did.slice(-2).toUpperCase()}
        </Avatar>
        <span className={styles.who}>
          <span className={styles.name}>Logget inn</span>
          <span className={styles.detail}>{state.did}</span>
        </span>
        <Button
          type="button"
          variant="secondary"
          data-color="accent"
          data-size="sm"
          onClick={logout}
        >
          Logg ut
        </Button>
      </div>
    );
  }

  // Anonymous. Idrettens ID is the only login method; if the provider isn't
  // configured yet (no NIF_OIDC_* env), show a disabled placeholder so devs
  // notice the config is missing instead of seeing a silent empty header.
  if (!idrettensIdAvailable) {
    return (
      <Button
        type="button"
        variant="secondary"
        data-color="accent"
        data-size="sm"
        disabled
        title="Idrettens ID er ikke konfigurert (NIF_OIDC_* env mangler)"
      >
        Logg inn
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        data-color="accent"
        data-size="sm"
        onClick={loginIdrettensId}
      >
        Logg inn med Idrettens ID
      </Button>
      {error && <span>{error}</span>}
    </>
  );
}
