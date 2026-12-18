// Small building blocks shared by the tab pages.
import {
  Alert,
  Heading,
  Paragraph,
  Spinner,
  Tag as DsTag,
} from "@digdir/designsystemet-react";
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
        <Heading level={2} data-size="md">
          {title}
        </Heading>
        <Paragraph className={styles.intro}>{intro}</Paragraph>
      </div>
      {action !== undefined && (
        <div className={styles.headerAction}>{action}</div>
      )}
    </div>
  );
}

/**
 * A message in place of content. Each kind looks different, so "wait",
 * "nothing here yet" and "something went wrong" are not mistaken for each
 * other.
 */
export function Notice({
  kind,
  children,
}: {
  kind: "loading" | "empty" | "error";
  children: ReactNode;
}) {
  if (kind === "loading") {
    return (
      <div className={styles.loading} role="status">
        <Spinner aria-hidden data-size="sm" />
        <span>{children}</span>
      </div>
    );
  }
  if (kind === "error") {
    return (
      <Alert data-color="warning" className={styles.alert}>
        <Heading level={3} data-size="2xs">
          {children}
        </Heading>
        <Paragraph>
          Sjekk at du er på nett, og last inn siden på nytt for å prøve igjen.
        </Paragraph>
      </Alert>
    );
  }
  return <Paragraph className={styles.empty}>{children}</Paragraph>;
}

// "Viktig" is the only solid tag, so it stands out from the light blue role
// tags. Orange is kept for warnings, such as a page that could not load.
const TONES = {
  role: { color: "accent", variant: "default", solid: false },
  important: { color: "info", variant: "default", solid: true },
  pinned: { color: "neutral", variant: "outline", solid: false },
  neutral: { color: "neutral", variant: "default", solid: false },
  success: { color: "success", variant: "default", solid: false },
  waiting: { color: "neutral", variant: "outline", solid: false },
} as const;

/** A short label on a post or card. */
export function Tag({
  children,
  tone = "role",
}: {
  children: ReactNode;
  tone?: keyof typeof TONES;
}) {
  const { color, variant, solid } = TONES[tone];
  return (
    <DsTag
      data-color={color}
      variant={variant}
      data-size="sm"
      className={solid ? `${styles.tag} ${styles.solid}` : styles.tag}
    >
      {children}
    </DsTag>
  );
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
