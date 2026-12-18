// Small building blocks shared by the tab pages.
import type { ReactNode } from "react";
import { roleLabel } from "../roles.ts";
import styles from "./Page.module.css";

/** The heading and short introduction at the top of a tab. */
export function PageHeader({
  title,
  intro,
  action,
}: {
  title: string;
  intro: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <h2>{title}</h2>
        <p className={styles.intro}>{intro}</p>
      </div>
      {action !== undefined && (
        <div className={styles.headerAction}>{action}</div>
      )}
    </div>
  );
}

/** A message in place of content: loading, empty or an error. */
export function Notice({ children }: { children: ReactNode }) {
  return <p className={styles.notice}>{children}</p>;
}

/** A short label on a post or card. */
export function Tag({
  children,
  tone = "role",
}: {
  children: ReactNode;
  tone?: "role" | "important" | "pinned" | "neutral" | "success" | "waiting";
}) {
  return <span className={`${styles.tag} ${styles[tone]}`}>{children}</span>;
}

/** "Kun for …", for content with an `audience`. Nothing if it is for everyone. */
export function AudienceTag({ audience }: { audience?: readonly string[] }) {
  if (audience === undefined || audience.length === 0) return null;
  return <Tag>Kun for {audience.map(roleLabel).join(", ").toLowerCase()}</Tag>;
}

/** Marks a part of the app that is shown but not built yet. */
export function ComingSoon({ children }: { children: ReactNode }) {
  return (
    <p className={styles.comingSoon}>
      <Tag tone="neutral">Kommer</Tag> {children}
    </p>
  );
}

const relative = new Intl.RelativeTimeFormat("nb-NO", { numeric: "auto" });
const absolute = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** A time, as "for 13 minutter siden" within a day and as a date after that. */
export function TimeAgo({ iso }: { iso: string }) {
  const date = new Date(iso);
  const minutes = Math.round((date.getTime() - Date.now()) / 60_000);
  const hours = Math.round(minutes / 60);
  const text =
    minutes > -60
      ? relative.format(minutes, "minute")
      : hours > -24
        ? relative.format(hours, "hour")
        : absolute.format(date);
  return (
    <time dateTime={iso} title={absolute.format(date)}>
      {text}
    </time>
  );
}
