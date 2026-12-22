// User menu backed by atproto-identity. Idrettens ID (NIF) is the intended
// login method. While NIF credentials are pending we expose an AT Protocol
// OAuth fallback behind VITE_ALLOW_AT_LOGIN so developers can log into the
// pilot PDS with a handle + password. Remove the fallback when Idrettens ID
// is live in prod (LOFT-251).

import { Avatar, Button, Dropdown, Input } from "@digdir/designsystemet-react";
import { useCallback, useEffect, useState } from "react";
import { clearOfflineData } from "../pwa.ts";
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
    await clearOfflineData();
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

  // The avatar opens a menu with who is signed in and "Logg ut", so the header
  // stays one short line on a phone.
  if (state.kind === "signed-in") {
    return (
      <Dropdown.TriggerContext>
        <Dropdown.Trigger variant="tertiary" icon aria-label="Brukermeny">
          {/* Placeholder avatar: last two chars of DID. Replaced with real
              initials once we fetch NIF profile data (LOFT-247). */}
          <Avatar aria-hidden data-size="sm" data-color="accent">
            {state.did.slice(-2).toUpperCase()}
          </Avatar>
        </Dropdown.Trigger>
        {/* Light, though it opens from the dark header. */}
        <Dropdown placement="bottom-end" data-color-scheme="light">
          <Dropdown.Heading>
            <span className={styles.who}>
              Logget inn
              <span className={styles.menuDetail}>{state.did}</span>
            </span>
          </Dropdown.Heading>
          <Dropdown.List>
            <Dropdown.Item>
              <Dropdown.Button onClick={logout}>Logg ut</Dropdown.Button>
            </Dropdown.Item>
          </Dropdown.List>
        </Dropdown>
      </Dropdown.TriggerContext>
    );
  }

  // Anonymous. Idrettens ID is the intended login method; if the provider
  // isn't configured yet (no NIF_OIDC_* env) and the dev fallback is off,
  // show a disabled placeholder so devs notice the config is missing instead
  // of seeing a silent empty header.
  if (!idrettensIdAvailable && !ALLOW_AT_LOGIN) {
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
      {idrettensIdAvailable && (
        <Button
          type="button"
          variant="secondary"
          data-color="accent"
          data-size="sm"
          onClick={loginIdrettensId}
        >
          Logg inn med Idrettens ID
        </Button>
      )}
      {ALLOW_AT_LOGIN && (
        <form
          className={styles.devLogin}
          onSubmit={(e) => {
            e.preventDefault();
            void loginAt();
          }}
        >
          <Input
            data-size="sm"
            type="text"
            value={atHandle}
            onChange={(e) => setAtHandle(e.target.value)}
            placeholder="handle.example"
            aria-label="AT Protocol handle"
            autoComplete="username"
          />
          <Button
            type="submit"
            variant="secondary"
            data-color="accent"
            data-size="sm"
            disabled={!atHandle}
          >
            Dev-login
          </Button>
        </form>
      )}
      {error && <span role="alert">{error}</span>}
    </>
  );
}
