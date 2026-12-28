// User menu backed by atproto-identity: who is signed in, and the way out.
// Anyone not signed in sees SignInPage instead of the app, so there is no
// way in here.

import { Avatar, Dropdown } from "@digdir/designsystemet-react";
import { displayName, initials, signOut, useAuth } from "./auth.tsx";
import styles from "./UserMenu.module.css";

export function UserMenu() {
  const { state } = useAuth();

  if (state.kind !== "signed-in") return null;

  // The avatar opens a menu with who is signed in and "Logg ut", so the header
  // stays one short line on a phone.
  const name = displayName(state);
  // The handle under the name, when there is a name to put it under.
  const handle = state.me?.name !== undefined ? state.me.handle : undefined;
  return (
    <Dropdown.TriggerContext>
      <Dropdown.Trigger
        variant="tertiary"
        icon
        aria-label={name ? `Brukermeny for ${name}` : "Brukermeny"}
      >
        <Avatar aria-hidden data-size="sm" data-color="accent">
          {initials(state) || undefined}
        </Avatar>
      </Dropdown.Trigger>
      {/* Light, though it opens from the dark header. */}
      <Dropdown placement="bottom-end" data-color-scheme="light">
        <Dropdown.Heading>
          <span className={styles.who}>
            <span className={styles.menuLabel}>Logget inn som</span>
            {name ?? "deg"}
            {handle !== undefined && (
              <span className={styles.menuDetail}>{handle}</span>
            )}
          </span>
        </Dropdown.Heading>
        <Dropdown.List>
          <Dropdown.Item>
            <Dropdown.Button onClick={() => void signOut()}>
              Logg ut
            </Dropdown.Button>
          </Dropdown.Item>
        </Dropdown.List>
      </Dropdown>
    </Dropdown.TriggerContext>
  );
}
