import { useEffect, useState } from "react";
import type { Announcement } from "../../server/api.ts";
import { useDemo } from "../demo/DemoContext.tsx";
import { exampleAnnouncements } from "../demo/exampleData.ts";
import type { Loadable } from "../ui/loadable.ts";
import { AudienceTag, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
import { Card, Heading, Paragraph } from "@digdir/designsystemet-react";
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

function useAnnouncements(enabled: boolean): Loadable<BoardItem[]> {
  const [state, setState] = useState<Loadable<BoardItem[]>>({
    status: "loading",
  });

  useEffect(() => {
    if (!enabled) return;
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
  }, [enabled]);

  return state;
}

/** Announcements from the organiser: pinned first, then newest first. */
export function Board() {
  const demo = useDemo();
  const real = useAnnouncements(!demo.exampleData);
  const state = demo.present(real, exampleAnnouncements, []);

  return (
    <section>
      <PageHeader
        title="Oppslagstavle"
        intro="Beskjeder fra arrangøren, nyeste først."
      />

      {state.status === "loading" ? (
        <Notice kind="loading">Henter kunngjøringer…</Notice>
      ) : state.status === "error" ? (
        <Notice kind="error">Kunne ikke hente kunngjøringer</Notice>
      ) : (
        <Posts
          items={state.data.filter((item) => demo.canSee(item.audience))}
          viewerRole={demo.role}
        />
      )}
    </section>
  );
}

function Posts({
  items,
  viewerRole,
}: {
  items: BoardItem[];
  viewerRole: string;
}) {
  if (items.length === 0)
    return (
      <Notice kind="empty">
        Ingen kunngjøringer ennå. Beskjeder fra arrangøren dukker opp her.
      </Notice>
    );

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
        <Post key={item.uri} item={item} viewerRole={viewerRole} />
      ))}
    </div>
  );
}

function Post({ item, viewerRole }: { item: BoardItem; viewerRole: string }) {
  return (
    <Card asChild className={item.important ? styles.important : undefined}>
      <article>
        {(item.pinned === true ||
          item.important === true ||
          (item.audience?.length ?? 0) > 0) && (
          <div className={styles.tags}>
            {item.pinned && <Tag tone="pinned">Festet</Tag>}
            {item.important && <Tag tone="important">Viktig</Tag>}
            <AudienceTag audience={item.audience} viewerRole={viewerRole} />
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
