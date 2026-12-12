// User menu backed by atproto-identity. Falls back to a demo placeholder
// when auth is not configured (SHOW_PLACEHOLDERS).
//
// TEMP: Handle-input og "Logg inn med AT Protocol"-knappen fjernes når
// Idrettens ID (NIF) er wired up.

import { useCallback, useEffect, useState } from "react";
import { SHOW_PLACEHOLDERS, useDemo } from "../demo/DemoContext.tsx";
import { exampleUsers } from "../demo/exampleData.ts";
import styles from "./UserMenu.module.css";

type AuthState =
  | { kind: "loading" }
  | { kind: "disabled" }
  | { kind: "anonymous" }
  | { kind: "signed-in"; did: string };

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function UserMenu() {
  const [state, setState] = useState<AuthState>({ kind: "loading" });
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [idrettensIdAvailable, setIdrettensIdAvailable] = useState(false);
  const demo = useDemo();

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/auth/state");
      if (r.status === 404) return setState({ kind: "disabled" });
      if (!r.ok) throw new Error();
      const body: {
        user: { did: string } | null;
        providers?: { id: string }[];
      } = await r.json();
      setIdrettensIdAvailable(
        !!body.providers?.some((p) => p.id === "idrettens-id"),
      );
      setState(
        body.user
          ? { kind: "signed-in", did: body.user.did }
          : { kind: "anonymous" },
      );
    } catch {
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
      if (!r.ok) throw new Error(body.detail ?? body.error ?? "Login failed");
      window.location.assign(body.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    }
  };

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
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

  const logout = async () => {
    await fetch("/auth/logout", { method: "POST" });
    await refresh();
  };

  if (state.kind === "loading") return null;

  // Auth not configured — keep existing demo placeholder behaviour.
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

  if (state.kind === "signed-in") {
    return (
      <div className={styles.user}>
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

  return (
    <form onSubmit={login}>
      {idrettensIdAvailable && (
        <button
          type="button"
          className={styles.login}
          onClick={loginIdrettensId}
        >
          Logg inn med Idrettens ID
        </button>
      )}
      {/* TEMP: Handle-input + AT Protocol-knapp fjernes når Idrettens ID (NIF) er
          eneste innloggingsmetode. Beholdes nå for dev mot sandbox. */}
      <input
        type="text"
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
        placeholder="alice.test"
        aria-label="Handle eller DID"
        required
      />
      <button type="submit" className={styles.login}>
        Logg inn med AT Protocol
      </button>
      {error && <span>{error}</span>}
      {/* TEMP: Dev-hint fjernes når Idrettens ID erstatter sandbox-innlogging. */}
      {import.meta.env.DEV && (
        <p>
          Dev — brukernavn: alice.test / bob.test / carol.test, passord:
          local-sandbox-only
        </p>
      )}
    </form>
  );
}
