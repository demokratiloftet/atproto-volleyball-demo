import { Card } from "@digdir/designsystemet-react";
import {
  displayNameFor,
  parsePost,
  parseProfile,
  type Post,
  type PostImage,
  type Profile,
} from "atproto-posts";
import type { KnowledgeResponse } from "../../server/api.ts";
import { roleLabel } from "../roles.ts";
import { useLive } from "../ui/live.ts";
import { reportSignedOut } from "../user/auth.tsx";
import { ExpandableText } from "../ui/ExpandableText.tsx";
import { CheckIcon } from "../ui/icons.tsx";
import { LiveStatus, Notice, PageHeader, TimeAgo } from "../ui/Page.tsx";
import styles from "./KnowledgeTab.module.css";

// Posts here are advice, not news: checked every few minutes, not every one.
const REFRESH_MS = 5 * 60_000;

/**
 * Chronological feed of knowledge posts. Reads from `/api/knowledge-base`,
 * which returns posts and author profiles for display-name resolution. Image
 * blobs are fetched through `/api/blob` so the browser never touches the PDS
 * directly.
 */
export function KnowledgeTab() {
  const { state, updatedAt, offline, refreshing, refresh } = useLive(
    "/api/knowledge-base",
    parseKnowledgeResponse,
    { intervalMs: REFRESH_MS, onUnauthorized: reportSignedOut },
  );

  return (
    <section>
      <PageHeader
        title="Kunnskapsbasen"
        intro="Råd om ernæring, restitusjon og mental trening fra trenere, fysioterapeuter og idrettspsykologer."
      />

      {state.status === "loading" ? (
        <Notice kind="loading">Henter innlegg…</Notice>
      ) : state.status === "error" ? (
        <Notice kind="error">Kunne ikke hente innlegg</Notice>
      ) : (
        <div className={styles.column}>
          <LiveStatus
            updatedAt={updatedAt}
            offline={offline}
            refreshing={refreshing}
            onRefresh={refresh}
          />
          {state.data.posts.length === 0 ? (
            <Notice kind="empty">
              Ingen innlegg ennå. Råd fra fagfolk dukker opp her.
            </Notice>
          ) : (
            <ol className={styles.feed}>
              {state.data.posts.map((post) => (
                <li key={post.uri} className={styles.item}>
                  <FeedPost
                    post={post}
                    profile={state.data.profiles[post.author]}
                    roles={state.data.roles[post.author] ?? []}
                  />
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}

function FeedPost({
  post,
  profile,
  roles,
}: {
  post: Post;
  profile: Profile | undefined;
  roles: readonly string[];
}) {
  const header = (
    <header className={styles.header}>
      <span className={styles.author} title={post.author}>
        {displayNameFor(profile, post.author)}
      </span>
      {/* The roles the app has given the author: who is giving the advice. */}
      {roles.length > 0 && (
        <span className={styles.role}>
          <CheckIcon className={styles.roleIcon} />
          <span className="visually-hidden">Bekreftet rolle: </span>
          {roles.map(roleLabel).join(", ")}
        </span>
      )}
      <span className={styles.dot} aria-hidden="true">
        ·
      </span>
      <TimeAgo iso={post.value.createdAt} />
    </header>
  );
  const text = <ExpandableText>{post.value.text}</ExpandableText>;
  const image = post.value.image;

  if (image === undefined) {
    return (
      <Card asChild>
        <article>
          {header}
          {text}
        </article>
      </Card>
    );
  }

  // Three blocks, so the image can reach the card's edges: a Card.Block that
  // holds only a figure is drawn without padding.
  return (
    <Card asChild className={styles.withImage}>
      <article>
        <Card.Block className={styles.top}>{header}</Card.Block>
        <Card.Block>
          <figure className={styles.figure}>
            <img
              src={blobSrc(post.author, image)}
              alt={image.alt}
              className={styles.image}
            />
          </figure>
        </Card.Block>
        <Card.Block className={styles.bottom}>{text}</Card.Block>
      </article>
    </Card>
  );
}

function blobSrc(did: string, image: PostImage): string {
  return `/api/blob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(image.blob.ref.$link)}`;
}

function parseKnowledgeResponse(body: unknown): KnowledgeResponse {
  if (body === null || typeof body !== "object") {
    throw new Error("Expected a knowledge-base response object");
  }
  const b = body as { posts?: unknown; profiles?: unknown; roles?: unknown };
  const posts = Array.isArray(b.posts)
    ? b.posts.flatMap(parsePostEnvelope)
    : [];
  const profiles: Record<string, Profile> = {};
  if (b.profiles !== null && typeof b.profiles === "object") {
    for (const [did, profile] of Object.entries(
      b.profiles as Record<string, unknown>,
    )) {
      if (
        profile !== null &&
        typeof profile === "object" &&
        "uri" in profile &&
        "value" in profile
      ) {
        const value = parseProfile((profile as { value: unknown }).value);
        if (value === undefined) continue;
        profiles[did] = {
          uri: String((profile as { uri: unknown }).uri),
          value,
        };
      }
    }
  }
  const roles: Record<string, string[]> = {};
  if (b.roles !== null && typeof b.roles === "object") {
    for (const [did, list] of Object.entries(
      b.roles as Record<string, unknown>,
    )) {
      if (!Array.isArray(list)) continue;
      const names = list.filter(
        (role): role is string => typeof role === "string" && role !== "",
      );
      if (names.length > 0) roles[did] = names;
    }
  }
  return { posts, profiles, roles };
}

function parsePostEnvelope(item: unknown): Post[] {
  if (
    item === null ||
    typeof item !== "object" ||
    !("uri" in item) ||
    !("author" in item) ||
    !("value" in item)
  )
    return [];
  const value = parsePost((item as { value: unknown }).value);
  if (value === undefined) return [];
  return [
    {
      uri: String((item as { uri: unknown }).uri),
      author: String((item as { author: unknown }).author),
      value,
    },
  ];
}
