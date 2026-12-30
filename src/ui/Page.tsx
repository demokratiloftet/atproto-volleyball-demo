// Small building blocks shared by the tab pages.
import {
  Alert,
  Button,
  Heading,
  Paragraph,
  Spinner,
  Tag as DsTag,
} from "@digdir/designsystemet-react";
import type { ReactNode, Ref } from "react";
import { roleLabel } from "../roles.ts";
import { useOnline } from "./live.ts";
import { RefreshIcon } from "./icons.tsx";
import styles from "./Page.module.css";

/** The heading and short introduction at the top of a tab. */
export function PageHeader({
  title,
  intro,
  action,
  headingRef,
}: {
  title: string;
  intro: string;
  action?: ReactNode;
  /** To move focus to the heading, such as when what had it is gone. */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <Heading
          level={2}
          data-size="md"
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className={headingRef ? styles.focusTarget : undefined}
        >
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
  /** A post the viewer has not seen before. */
  new: { color: "success", variant: "default", solid: false },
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

/**
 * Who content with an `audience` is for, from the viewer's side: "For deg som
 * spiller" when the viewer has one of the roles, so it does not read as a
 * restriction, and "Bare for …" otherwise. Nothing if it is for everyone.
 */
export function audienceText(
  audience: readonly string[] | undefined,
  viewerRoles: readonly string[] = [],
  label: (role: string) => string = roleLabel,
): string | undefined {
  if (audience === undefined || audience.length === 0) return undefined;
  const own = audience.find((role) => viewerRoles.includes(role));
  if (own !== undefined) return `For deg som ${label(own).toLowerCase()}`;
  return `Bare for ${audience.map(label).join(", ").toLowerCase()}`;
}

/** A tag with `audienceText`. Nothing if the content is for everyone. */
export function AudienceTag({
  audience,
  viewerRoles,
  label,
}: {
  audience?: readonly string[];
  viewerRoles?: readonly string[];
  label?: (role: string) => string;
}) {
  const text = audienceText(audience, viewerRoles, label);
  return text === undefined ? null : <Tag>{text}</Tag>;
}

/**
 * In place of content there is none of yet, or that the viewer cannot see:
 * what is missing, and what the place is for. Calm, like the "empty" Notice.
 */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  /** What the viewer can do about it, such as a button. */
  action?: ReactNode;
}) {
  return (
    <div className={styles.emptyState}>
      <Heading level={3} data-size="2xs">
        {title}
      </Heading>
      <Paragraph data-size="sm" className={styles.emptyText}>
        {children}
      </Paragraph>
      {action !== undefined && (
        <div className={styles.emptyAction}>{action}</div>
      )}
    </div>
  );
}

const relative = new Intl.RelativeTimeFormat("nb-NO", { numeric: "auto" });
const clock = new Intl.DateTimeFormat("nb-NO", {
  hour: "2-digit",
  minute: "2-digit",
});
const weekday = new Intl.DateTimeFormat("nb-NO", { weekday: "short" });
const absolute = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Whole calendar days from `date` to `now`, in local time: 0 is today. */
function daysAgo(date: Date, now: Date): number {
  const start = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(now) - start(date)) / 86_400_000);
}

/**
 * A time as people at the event read it: "for 13 minutter siden" within the
 * hour, then the clock time with the day ("i dag 09:12", "i går 09:12",
 * "fre. 09:12"), and a full date after a week.
 */
export function TimeAgo({ iso }: { iso: string }) {
  const date = new Date(iso);
  const now = new Date();
  const minutes = Math.round((date.getTime() - now.getTime()) / 60_000);
  const days = daysAgo(date, now);
  const text =
    minutes > -60 && minutes <= 0
      ? relative.format(minutes, "minute")
      : days === 0
        ? `i dag ${clock.format(date)}`
        : days === 1
          ? `i går ${clock.format(date)}`
          : days > 1 && days < 7
            ? `${weekday.format(date)} ${clock.format(date)}`
            : absolute.format(date);
  return (
    <time dateTime={iso} title={absolute.format(date)}>
      {text}
    </time>
  );
}

/** When live data was last fetched: "kl. 14:52" today, else with the day. */
function updatedText(date: Date): string {
  const days = daysAgo(date, new Date());
  return days === 0
    ? `kl. ${clock.format(date)}`
    : days === 1
      ? `i går ${clock.format(date)}`
      : absolute.format(date);
}

/**
 * When live content was last updated, and a button to update it now. When the
 * server could not be reached it says so, so old content is not taken for
 * current. When the device has no network at all the app's banner already
 * says "Du er frakoblet", so this only says when it was updated.
 */
export function LiveStatus({
  updatedAt,
  offline,
  refreshing,
  onRefresh,
}: {
  updatedAt?: Date;
  offline: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const online = useOnline();
  const time = updatedAt === undefined ? "" : ` ${updatedText(updatedAt)}`;
  const unreachable = offline && online;
  return (
    <div className={styles.live}>
      <Paragraph
        data-size="sm"
        className={unreachable ? styles.liveOffline : styles.liveText}
      >
        {unreachable
          ? `Frakoblet · sist oppdatert${time}`
          : offline
            ? `Sist oppdatert${time}`
            : `Oppdatert${time}`}
      </Paragraph>
      <Button
        variant="tertiary"
        data-size="sm"
        onClick={onRefresh}
        loading={refreshing}
      >
        {!refreshing && <RefreshIcon />}
        Oppdater
      </Button>
    </div>
  );
}
