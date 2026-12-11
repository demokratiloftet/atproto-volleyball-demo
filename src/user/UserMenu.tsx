// Who is logged in, in the header. A placeholder until atproto-identity
// (login with Idrettens ID) and attestations (role and team) are in place.

import { SHOW_PLACEHOLDERS, useDemo } from "../demo/DemoContext.tsx";
import { exampleUsers } from "../demo/exampleData.ts";
import styles from "./UserMenu.module.css";

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function UserMenu() {
  const demo = useDemo();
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
    <div className={styles.user} title="Kommer: profil, varsler og utlogging">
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
