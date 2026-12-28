// The whole screen for someone not signed in. The app is closed (LOFT-261):
// every tab needs a login, so there are no tabs here, only the way in.

import {
  Alert,
  Button,
  Card,
  Heading,
  Paragraph,
  ValidationMessage,
} from "@digdir/designsystemet-react";
import { useState } from "react";
import { EVENT_DATES, EVENT_NAME, EVENT_VENUE } from "../../server/event.ts";
import { useOnline } from "../ui/live.ts";
import { useAuth } from "./auth.tsx";
import { LoginChoices } from "./Login.tsx";
import styles from "./SignInPage.module.css";

export function SignInPage() {
  const { state } = useAuth();
  const online = useOnline();
  return (
    <main className={styles.screen} data-color-scheme="dark">
      <div className={styles.panel}>
        <img
          src="/icons/icon.svg"
          alt=""
          width={64}
          height={64}
          className={styles.logo}
        />
        <Heading level={1} data-size="lg" className={styles.title}>
          {EVENT_NAME}
        </Heading>
        <p className={styles.meta}>
          {EVENT_DATES} · {EVENT_VENUE}
        </p>

        {/* Light, on the navy screen. */}
        <Card className={styles.card} data-color-scheme="light">
          {!online && (
            <Alert role="status" data-color="warning" data-size="sm">
              Du er frakoblet. Du må være på nett for å logge inn.
            </Alert>
          )}
          {state.kind === "onboarding" ? (
            <FinishAccount
              provider={state.provider}
              handle={state.suggestedHandle}
            />
          ) : (
            <LoginChoices />
          )}
        </Card>
      </div>
    </main>
  );
}

/** Someone who has logged in with a provider, but has no account here yet. */
function FinishAccount({
  provider,
  handle,
}: {
  provider: string;
  handle?: string;
}) {
  const { refresh } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const create = async (chosen: string) => {
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const r = await fetch("/auth/gateway/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: chosen }),
      });
      if (!r.ok) throw new Error();
      await refresh();
    } catch {
      setError("Kontoen kunne ikke lages. Prøv igjen om litt.");
      setPending(false);
    }
  };

  return (
    <>
      <Heading level={2} data-size="xs">
        Fullfør kontoen din
      </Heading>
      <Paragraph>
        Du er logget inn med {provider}.{" "}
        {handle
          ? `Kontoen din i appen får navnet ${handle}.`
          : "Vi fant ikke noe navn til kontoen din. Kontakt arrangøren."}
      </Paragraph>
      {handle && (
        <Button
          type="button"
          className={styles.action}
          onClick={() => void create(handle)}
          loading={pending}
        >
          {pending ? "Lager konto…" : "Fullfør"}
        </Button>
      )}
      {error && <ValidationMessage role="alert">{error}</ValidationMessage>}
    </>
  );
}
