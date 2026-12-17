import { Card, Paragraph } from "@digdir/designsystemet-react";
import { useEffect, useState } from "react";
import {
  displayNameFor,
  parsePost,
  parseProfile,
  type Post,
  type PostImage,
  type Profile,
} from "atproto-posts";
import type { KnowledgeResponse } from "../../server/api.ts";
import type { Loadable } from "../ui/loadable.ts";
import { Notice, PageHeader, TimeAgo } from "../ui/Page.tsx";
import styles from "./KnowledgeTab.module.css";

/**
 * Chronological feed of knowledge posts. Reads from `/api/knowledge-base`,
 * which returns posts and author profiles for display-name resolution. Image
 * blobs are fetched through `/api/blob` so the browser never touches the PDS
 * directly.
 */
export function KnowledgeTab() {
  const state = useKnowledgeResponse();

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
      ) : state.data.posts.length === 0 ? (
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
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function useKnowledgeResponse(): Loadable<KnowledgeResponse> {
  const [state, setState] = useState<Loadable<KnowledgeResponse>>({
    status: "loading",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/knowledge-base", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body: unknown) => {
        if (!controller.signal.aborted)
          setState({ status: "ready", data: parseKnowledgeResponse(body) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  return state;
}

function FeedPost({
  post,
  profile,
}: {
  post: Post;
  profile: Profile | undefined;
}) {
  const header = (
    <header className={styles.header}>
      <span className={styles.author} title={post.author}>
        {displayNameFor(profile, post.author)}
      </span>
      <span className={styles.dot} aria-hidden="true">
        ·
      </span>
      <TimeAgo iso={post.value.createdAt} />
    </header>
  );
  const text = <Paragraph>{post.value.text}</Paragraph>;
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
  const b = body as { posts?: unknown; profiles?: unknown };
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
  return { posts, profiles };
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
