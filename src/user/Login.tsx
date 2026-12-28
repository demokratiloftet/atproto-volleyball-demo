// The ways to log in. Idrettens ID (NIF) is the intended login method. While
// NIF credentials are pending we expose an AT Protocol OAuth fallback behind
// VITE_ALLOW_AT_LOGIN so developers can log into the pilot PDS with a
// handle + password. Remove the fallback when Idrettens ID is live in prod
// (LOFT-251).

import {
  Button,
  Field,
  Input,
  Label,
  ValidationMessage,
} from "@digdir/designsystemet-react";
import { useEffect, useId, useRef, useState } from "react";
import { rememberPlace, useAuth } from "./auth.tsx";
import styles from "./Login.module.css";

export const ALLOW_AT_LOGIN = import.meta.env.VITE_ALLOW_AT_LOGIN === "true";

/** Starts a login at `path`, and goes to the page it answers with. */
async function startLogin(path: string, body?: object): Promise<void> {
  const r = await fetch(path, {
    method: "POST",
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const answer: unknown = await r.json().catch(() => null);
  const url =
    answer && typeof answer === "object" && "url" in answer
      ? answer.url
      : undefined;
  if (!r.ok || typeof url !== "string") {
    const error =
      answer && typeof answer === "object" && "error" in answer
        ? String(answer.error)
        : "";
    throw new LoginError(error);
  }
  rememberPlace();
  window.location.assign(url);
}

/** A login that could not start. `reason` is the server's own words. */
class LoginError extends Error {
  constructor(readonly reason: string) {
    super(reason || "Login failed");
  }
}

/** The server's English error, said in Norwegian for the person logging in. */
function loginErrorText(e: unknown, handle?: string): string {
  const reason = e instanceof LoginError ? e.reason : "";
  if (handle !== undefined && /resolve identity/i.test(reason)) {
    return `Fant ingen bruker som heter «${handle}». Sjekk at det er skrevet riktig, for eksempel navn.test.`;
  }
  if (!(e instanceof LoginError)) {
    return "Fikk ikke kontakt med serveren. Sjekk at du er på nett, og prøv igjen.";
  }
  return "Innloggingen kunne ikke starte. Prøv igjen om litt.";
}

/**
 * The login choices, stacked. Idrettens ID is always shown, as the way in;
 * until it is set up it is disabled and says so. The dev login is under it,
 * if it is on.
 */
export function LoginChoices() {
  const { idrettensIdAvailable } = useAuth();
  const [error, setError] = useState<{
    text: string;
    field: boolean;
  } | null>(null);
  // Which login is starting. Its button shows a spinner but stays enabled:
  // a disabled button loses focus, and with it where the user was.
  const [pending, setPending] = useState<"idrettens-id" | "atproto" | null>(
    null,
  );
  const [atHandle, setAtHandle] = useState("");
  const soonId = useId();

  // A handle that will not do: to its field, so it can be fixed straight
  // away. Each error is a new object, so a second failure moves focus again.
  const handleInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (error?.field) handleInput.current?.focus();
  }, [error]);

  const login = async (path: string, handle?: string) => {
    if (pending) return;
    setError(null);
    setPending(handle === undefined ? "idrettens-id" : "atproto");
    try {
      await startLogin(
        path,
        handle === undefined ? undefined : { identifier: handle },
      );
    } catch (e) {
      setError({
        text: loginErrorText(e, handle),
        field: handle !== undefined,
      });
      setPending(null);
    }
  };

  return (
    <div className={styles.login}>
      <div className={styles.primary}>
        <Button
          type="button"
          className={styles.wide}
          onClick={() => void login("/auth/oidc/idrettens-id/start")}
          disabled={!idrettensIdAvailable}
          loading={pending === "idrettens-id"}
          aria-describedby={idrettensIdAvailable ? undefined : soonId}
        >
          Logg inn med Idrettens ID
        </Button>
        {!idrettensIdAvailable && (
          <p id={soonId} className={styles.note}>
            Idrettens ID er ikke klar ennå.
          </p>
        )}
      </div>
      {ALLOW_AT_LOGIN && (
        <p className={styles.divider}>
          <span>eller</span>
        </p>
      )}
      {ALLOW_AT_LOGIN && (
        <form
          className={styles.devLogin}
          onSubmit={(e) => {
            e.preventDefault();
            void login("/auth/atproto/start", atHandle.trim());
          }}
        >
          <Field className={styles.handleField}>
            <Label>Brukernavn</Label>
            <Input
              ref={handleInput}
              type="text"
              value={atHandle}
              onChange={(e) => {
                setAtHandle(e.target.value);
                if (error?.field) setError(null);
              }}
              aria-invalid={error?.field || undefined}
              placeholder="navn.test"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
            {/* Announced too: after Enter in the field, focus is already
                there, so moving it there says nothing. */}
            {error?.field && (
              <ValidationMessage role="alert">{error.text}</ValidationMessage>
            )}
          </Field>
          <Button
            type="submit"
            variant="secondary"
            disabled={!atHandle.trim()}
            loading={pending === "atproto"}
          >
            {pending === "atproto" ? "Logger inn…" : "Logg inn"}
          </Button>
        </form>
      )}
      {error && !error.field && (
        <ValidationMessage role="alert">{error.text}</ValidationMessage>
      )}
    </div>
  );
}
