import { useCallback, useEffect, useState } from "react";
import type { Announcement } from "../../server/api.ts";
import type { Loadable } from "../ui/loadable.ts";
import { AudienceTag, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
import { useSession } from "atproto-identity/client";
import {
  Button,
  Card,
  Heading,
  Paragraph,
  Textarea,
} from "@digdir/designsystemet-react";
import styles from "./Board.module.css";

/**
 * One post on the board. The real announcements only have `text`, `uri` and
 * `createdAt` so far; the rest is what the design needs, and the data model
 * still has to be decided.
 */
export type BoardItem = Announcement & {
  title?: string;
  /** Who posted it, as a role: "Arrangør", "Sportslig leder". */
  author?: string;
  /** Roles the post is for. Missing or empty means everyone. */
  audience?: string[];
  /** Kept at the top by the organiser. */
  pinned?: boolean;
  important?: boolean;
};

function useAnnouncements(): [Loadable<BoardItem[]>, () => void] {
  const [state, setState] = useState<Loadable<BoardItem[]>>({
    status: "loading",
  });
  const [nonce, setNonce] = useState(0);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/announcements", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: Announcement[]) =>
        setState({
          status: "ready",
          data: data.map((a) => ({ ...a, author: "Arrangør" })),
        }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [nonce]);

  return [state, refresh];
}

/** Announcements from the organiser: pinned first, then newest first. */
export function Board() {
  const [state, refresh] = useAnnouncements();
  const session = useSession();
  const isAdmin = session?.grants.some((g) => g.role === "arrangor") ?? false;

  return (
    <section>
      <PageHeader
        title="Oppslagstavle"
        intro="Beskjeder fra arrangøren, nyeste først."
      />

      {isAdmin && <PublishForm onPublished={refresh} />}

      {state.status === "loading" ? (
        <Notice>Laster…</Notice>
      ) : state.status === "error" ? (
        <Notice>Kunne ikke hente kunngjøringer. Prøv igjen senere.</Notice>
      ) : (
        <Posts items={state.data} />
      )}
    </section>
  );
}

function PublishForm({ onPublished }: { onPublished: () => void }) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const value = text.trim();
    if (!value || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Publisering feilet");
      }
      setText("");
      onPublished();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publisering feilet");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card asChild className={styles.publish}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Heading level={3} data-size="xs">
          Ny beskjed
        </Heading>
        <Textarea
          aria-label="Ny beskjed, synlig for alle"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Skriv en melding til deltakerne…"
        />
        <div className={styles.publishActions}>
          <Button type="submit" disabled={!text.trim() || submitting}>
            {submitting ? "Publiserer…" : "Publiser"}
          </Button>
          {error && (
            <Paragraph role="alert" className={styles.publishError}>
              {error}
            </Paragraph>
          )}
        </div>
      </form>
    </Card>
  );
}

function Posts({ items }: { items: BoardItem[] }) {
  if (items.length === 0) return <Notice>Ingen kunngjøringer ennå.</Notice>;

  // Pinning is the organiser's choice, not ranking: the rest stays
  // chronological.
  const sorted = [...items].sort(
    (a, b) =>
      Number(b.pinned ?? false) - Number(a.pinned ?? false) ||
      b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <div className={styles.posts}>
      {sorted.map((item) => (
        <Post key={item.uri} item={item} />
      ))}
    </div>
  );
}

function Post({ item }: { item: BoardItem }) {
  return (
    <Card asChild className={item.important ? styles.important : undefined}>
      <article>
        {(item.pinned === true ||
          item.important === true ||
          (item.audience?.length ?? 0) > 0) && (
          <div className={styles.tags}>
            {item.pinned && <Tag tone="pinned">Festet</Tag>}
            {item.important && <Tag tone="important">Viktig</Tag>}
            <AudienceTag audience={item.audience} />
          </div>
        )}
        {item.title !== undefined && (
          <Heading level={3} data-size="xs">
            {item.title}
          </Heading>
        )}
        <Paragraph>{item.text}</Paragraph>
        <div className={styles.meta}>
          <span className={styles.author}>{item.author ?? "Arrangør"}</span>
          <TimeAgo iso={item.createdAt} />
        </div>
      </article>
    </Card>
  );
}
