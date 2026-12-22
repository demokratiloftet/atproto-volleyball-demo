import { useCallback, useEffect, useState } from "react";
import type { Announcement } from "../../server/api.ts";
import type { Loadable } from "../ui/loadable.ts";
import { AudienceTag, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
import { useSession } from "atproto-identity/client";
import { hasRole } from "atproto-roles";
import { useGrants } from "atproto-roles/client";
import {
  Button,
  Card,
  Heading,
  Paragraph,
  Textarea,
} from "@digdir/designsystemet-react";
import styles from "./Board.module.css";

/**
 * One post on the board. The real announcements have `text`, `uri`, `author`
 * (DID), optional `image` and `createdAt` so far; the rest is what the design
 * needs, and the data model still has to be decided.
 */
export type BoardItem = Announcement & {
  title?: string;
  /** How to render the author on the card, as a role: "Arrangør",
   *  "Sportslig leder". `Announcement.author` carries the DID; this is the
   *  human-readable label the UI picks. */
  displayAuthor?: string;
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
          data: data.map((a) => ({ ...a, displayAuthor: "Arrangør" })),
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
  const { grants } = useGrants();
  const isAdmin =
    session && grants
      ? hasRole(grants, { subject: session.did, role: "arrangor" })
      : false;
  const [composing, setComposing] = useState(false);

  return (
    <section>
      <PageHeader
        title="Oppslagstavle"
        intro="Beskjeder fra arrangøren, nyeste først."
        action={
          isAdmin && !composing ? (
            <Button onClick={() => setComposing(true)}>Ny beskjed</Button>
          ) : undefined
        }
      />

      {isAdmin && composing && (
        <PublishForm
          onPublished={() => {
            setComposing(false);
            refresh();
          }}
          onCancel={() => setComposing(false)}
        />
      )}

      {state.status === "loading" ? (
        <Notice kind="loading">Henter kunngjøringer…</Notice>
      ) : state.status === "error" ? (
        <Notice kind="error">Kunne ikke hente kunngjøringer</Notice>
      ) : (
        <Posts items={state.data} isAdmin={isAdmin} onDeleted={refresh} />
      )}
    </section>
  );
}

const MAX_IMAGE_BYTES = 2_000_000;

function PublishForm({
  onPublished,
  onCancel,
}: {
  onPublished: () => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const value = text.trim();
    if (!value || submitting) return;
    if (image && alt.trim().length === 0) {
      setError("Alt-tekst er påkrevd for bilder.");
      return;
    }
    if (image && image.size > MAX_IMAGE_BYTES) {
      setError("Bildet er større enn 2 MB.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let imagePayload: { blob: unknown; alt: string } | undefined;
      if (image) {
        const upload = await fetch("/api/announcements/upload-image", {
          method: "POST",
          headers: { "Content-Type": image.type },
          body: image,
        });
        if (!upload.ok) {
          const body = (await upload.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(body.error ?? "Bildeopplasting feilet");
        }
        const { blob } = (await upload.json()) as { blob: unknown };
        imagePayload = { blob, alt: alt.trim() };
      }
      const r = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: value,
          ...(imagePayload ? { image: imagePayload } : {}),
        }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Publisering feilet");
      }
      setText("");
      setImage(null);
      setAlt("");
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
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          rows={3}
          maxLength={2000}
          placeholder="Skriv en melding til deltakerne…"
        />
        <label className={styles.imagePicker}>
          <span>Bilde (valgfritt, maks 2 MB)</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              setImage(e.target.files?.[0] ?? null);
              setError(null);
            }}
          />
        </label>
        {image && (
          <Textarea
            aria-label="Alt-tekst for bildet"
            value={alt}
            onChange={(e) => {
              setAlt(e.target.value);
              setError(null);
            }}
            rows={2}
            maxLength={1000}
            placeholder="Beskriv bildet for skjermlesere"
          />
        )}
        <div className={styles.publishActions}>
          <Button type="submit" disabled={!text.trim() || submitting}>
            {submitting ? "Publiserer…" : "Publiser"}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Avbryt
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

function Posts({
  items,
  isAdmin,
  onDeleted,
}: {
  items: BoardItem[];
  isAdmin: boolean;
  onDeleted: () => void;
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
        <Post
          key={item.uri}
          item={item}
          isAdmin={isAdmin}
          onDeleted={onDeleted}
        />
      ))}
    </div>
  );
}

/** Feather-style trash icon. Inline so we avoid pulling in an icon library
 *  for a single glyph. `aria-hidden` because the button carries the label. */
function TrashIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function Post({
  item,
  isAdmin,
  onDeleted,
}: {
  item: BoardItem;
  isAdmin: boolean;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);

  const del = async () => {
    if (deleting) return;
    if (!window.confirm("Slette denne beskjeden?")) return;
    setDeleting(true);
    try {
      const r = await fetch(
        `/api/announcements?uri=${encodeURIComponent(item.uri)}`,
        { method: "DELETE" },
      );
      if (!r.ok) throw new Error("delete failed");
      onDeleted();
    } catch {
      setDeleting(false);
      window.alert("Kunne ikke slette beskjeden. Prøv igjen senere.");
    }
  };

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
        {item.image !== undefined && (
          <figure className={styles.figure}>
            <img
              src={`/api/blob?did=${encodeURIComponent(item.author)}&cid=${encodeURIComponent(item.image.blob.ref.$link)}`}
              alt={item.image.alt}
              className={styles.image}
            />
          </figure>
        )}
        <Paragraph>{item.text}</Paragraph>
        <div className={styles.meta}>
          <span className={styles.author}>
            {item.displayAuthor ?? "Arrangør"}
          </span>
          <TimeAgo iso={item.createdAt} />
          {isAdmin && (
            <Button
              variant="tertiary"
              data-color="danger"
              data-size="sm"
              onClick={del}
              disabled={deleting}
              aria-label={deleting ? "Sletter beskjed" : "Slett beskjed"}
              title="Slett"
              className={styles.deleteButton}
            >
              <TrashIcon />
            </Button>
          )}
        </div>
      </article>
    </Card>
  );
}
