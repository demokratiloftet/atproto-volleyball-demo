import { useCallback, useEffect, useState } from "react";

type AuthState =
  | { kind: "loading" }
  | { kind: "disabled" }
  | { kind: "anonymous" }
  | { kind: "signed-in"; did: string };

export function AuthBar() {
  const [state, setState] = useState<AuthState>({ kind: "loading" });
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/auth/state");
      if (r.status === 404) return setState({ kind: "disabled" });
      if (!r.ok) throw new Error();
      const body: { user: { did: string } | null } = await r.json();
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

  if (state.kind === "loading" || state.kind === "disabled") return null;

  if (state.kind === "signed-in")
    return (
      <div>
        <span>
          Logget inn som <code>{state.did}</code>
        </span>
        <button type="button" onClick={logout}>
          Logg ut
        </button>
      </div>
    );

  return (
    <form onSubmit={login}>
      {/* TEMP: Handle-input og AT Protocol-knapp fjernes når Idrettens ID (NIF) er wired up. */}
      <label>
        Handle eller DID
        <input
          type="text"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="alice.test"
          required
        />
      </label>
      <button type="submit">Logg inn med AT Protocol</button>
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
