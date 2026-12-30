import { useEffect, useId, useRef, useState } from "react";
import type { Announcement } from "../../server/api.ts";
import { useReturnFocus } from "../ui/focus.ts";
import { currentRoles } from "../roles.ts";
import { useLive } from "../ui/live.ts";
import { useNewPosts } from "../ui/seen.ts";
import { hasDraft, useDraft } from "../ui/draft.ts";
import { DiscardDialog } from "../ui/DiscardDialog.tsx";
import { reportSignedOut, useAuth } from "../user/auth.tsx";
import {
  AudienceTag,
  LiveStatus,
  Notice,
  PageHeader,
  Tag,
  TimeAgo,
} from "../ui/Page.tsx";
import { hasRole } from "atproto-roles";
import { useGrants } from "atproto-roles/client";
import {
  Button,
  Card,
  Dialog,
  Field,
  Heading,
  Label,
  Paragraph,
  Textarea,
  ValidationMessage,
} from "@digdir/designsystemet-react";
import { ImageIcon, TrashIcon } from "../ui/icons.tsx";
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

/** The server's announcements, as the board shows them. */
function toBoardItems(body: unknown): BoardItem[] {
  if (!Array.isArray(body)) throw new Error("Expected a list of announcements");
  return (body as Announcement[]).map((a) => ({
    ...a,
    displayAuthor: "Arrangør",
  }));
}

/**
 * Announcements from the organiser: pinned first, then newest first. They
 * update while the board is open, since they are often about changes on the
 * day.
 */
export function Board() {
  const { state, updatedAt, offline, refreshing, refresh } = useLive(
    "/api/announcements",
    toBoardItems,
    { onUnauthorized: reportSignedOut },
  );
  const { state: auth } = useAuth();
  const { grants } = useGrants();
  const isAdmin =
    auth.kind === "signed-in" && grants
      ? hasRole(grants, { subject: auth.did, role: "arrangor" })
      : false;
  // A post started earlier, and left to check something on another tab,
  // opens again where it was.
  const draftKey = `${auth.kind === "signed-in" ? auth.did : ""}:tavle`;
  const [composing, setComposing] = useState(() => hasDraft(draftKey));
  const viewerRoles = currentRoles(
    grants,
    auth.kind === "signed-in" ? auth.did : undefined,
  );

  const newButton = useReturnFocus<HTMLButtonElement>(composing);

  // Posts by others since the viewer was last here are marked "Ny".
  const isNew = useNewPosts(
    auth.kind === "signed-in" ? auth.did : undefined,
    "tavle",
    state.status === "ready" ? state.data.map(dated) : undefined,
  );

  // Posts deleted here: gone at once, before the board is read again. The
  // delete button that had focus is gone with its post, so focus goes to the
  // post that took its place, to delete several in a row, or else to the
  // heading.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [afterDelete, setAfterDelete] = useState<{ next?: string }>();
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (afterDelete === undefined) return;
    const next =
      afterDelete.next === undefined
        ? null
        : section.current?.querySelector<HTMLElement>(
            `[data-post="${CSS.escape(afterDelete.next)}"]`,
          );
    (next ?? heading.current)?.focus();
  }, [afterDelete]);
  const onDeleted = (uri: string, next?: string) => {
    setRemoved((shown) => new Set(shown).add(uri));
    setAfterDelete({ next });
    refresh();
  };

  return (
    <section ref={section}>
      <PageHeader
        title="Oppslagstavle"
        intro="Beskjeder fra arrangøren, nyeste først."
        headingRef={heading}
        action={
          isAdmin && !composing ? (
            <Button
              ref={newButton}
              // The navy of the page header, so the main action matches it.
              data-color="brand1"
              onClick={() => setComposing(true)}
            >
              Ny beskjed
            </Button>
          ) : undefined
        }
      />

      {isAdmin && composing && (
        <PublishForm
          draftKey={draftKey}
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
        <>
          <LiveStatus
            updatedAt={updatedAt}
            offline={offline}
            refreshing={refreshing}
            onRefresh={refresh}
          />
          <Posts
            items={state.data.filter((item) => !removed.has(item.uri))}
            isAdmin={isAdmin}
            viewerRoles={viewerRoles}
            isNew={(item) => isNew(dated(item))}
            onDeleted={onDeleted}
          />
        </>
      )}
    </section>
  );
}

/** An announcement's author is its DID. */
const dated = (item: BoardItem) => ({
  createdAt: item.createdAt,
  authorDid: item.author,
});

const MAX_IMAGE_BYTES = 2_000_000;
const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

/**
 * What went wrong with a publish or an image upload, in Norwegian, from the
 * server's answer. The server's own error text is English, for developers.
 */
class PublishError extends Error {
  constructor(status: number) {
    super(
      status === 413
        ? "Bildet er større enn 2 MB. Velg et mindre bilde."
        : status === 415
          ? "Bildet må være JPG, PNG eller WebP."
          : status === 401
            ? "Du er ikke logget inn lenger. Logg inn på nytt for å publisere."
            : status === 403
              ? "Du har ikke lov til å publisere på oppslagstavla."
              : "Kunne ikke publisere beskjeden. Prøv igjen om litt.",
    );
  }
}

const OFFLINE_TEXT =
  "Fikk ikke kontakt med serveren. Sjekk at du er på nett, og prøv igjen.";

function PublishForm({
  draftKey,
  onPublished,
  onCancel,
}: {
  /** Where the text is kept until it is published or thrown away. */
  draftKey: string;
  onPublished: () => void;
  onCancel: () => void;
}) {
  const [text, setText, clearText] = useDraft(draftKey);
  const [discarding, setDiscarding] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // `field: "alt"` when it is the image description that is missing: shown
  // at that field, which gets focus. Other errors are announced as they come.
  const [error, setError] = useState<{ text: string; field?: "alt" } | null>(
    null,
  );

  const chooseImage = (file: File | null) => {
    setError(null);
    if (file && file.size > MAX_IMAGE_BYTES) {
      setError({ text: "Bildet er større enn 2 MB. Velg et mindre bilde." });
      return;
    }
    setImage(file);
    if (!file) setAlt("");
  };

  const submit = async () => {
    const value = text.trim();
    if (!value || submitting) return;
    if (image && alt.trim().length === 0) {
      setError({
        text: "Skriv hva bildet viser, for dem som ikke ser det.",
        field: "alt",
      });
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
        if (!upload.ok) throw new PublishError(upload.status);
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
      if (!r.ok) throw new PublishError(r.status);
      clearText();
      setImage(null);
      setAlt("");
      onPublished();
    } catch (e) {
      // A failed fetch, rather than an answer: no network, most likely.
      setError({ text: e instanceof PublishError ? e.message : OFFLINE_TEXT });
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
        <Field>
          <Label>Melding</Label>
          <Field.Description>Synlig for alle i appen.</Field.Description>
          <Textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            rows={4}
            maxLength={2000}
            placeholder="Skriv en melding til deltakerne…"
            // Opened by "Ny beskjed": writing is what comes next.
            autoFocus
          />
        </Field>

        {image ? (
          <ImagePreview
            file={image}
            alt={alt}
            altError={error?.field === "alt" ? error : undefined}
            onAltChange={(value) => {
              setAlt(value);
              setError(null);
            }}
            onRemove={() => chooseImage(null)}
          />
        ) : (
          <ImagePicker onChoose={chooseImage} />
        )}

        {error && error.field === undefined && (
          <ValidationMessage role="alert">{error.text}</ValidationMessage>
        )}

        <div className={styles.publishActions}>
          <Button
            type="submit"
            data-color="brand1"
            disabled={!text.trim()}
            loading={submitting}
          >
            {submitting ? "Publiserer…" : "Publiser"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              text.trim() || image ? setDiscarding(true) : onCancel()
            }
          >
            Avbryt
          </Button>
        </div>
        <DiscardDialog
          open={discarding}
          onKeep={() => setDiscarding(false)}
          onDiscard={() => {
            setDiscarding(false);
            clearText();
            setImage(null);
            setAlt("");
            onCancel();
          }}
        />
      </form>
    </Card>
  );
}

/**
 * A button that opens the phone's photo picker. The file input is hidden; the
 * button is what people see and tab to.
 */
function ImagePicker({ onChoose }: { onChoose: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.imagePicker}>
      <Button
        type="button"
        variant="secondary"
        data-size="sm"
        onClick={() => input.current?.click()}
      >
        <ImageIcon />
        Legg til bilde
      </Button>
      <span className={styles.hint}>
        Valgfritt. JPG, PNG eller WebP, maks 2 MB.
      </span>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES}
        hidden
        onChange={(e) => {
          onChoose(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** The chosen image, its description, and a way to remove it. */
function ImagePreview({
  file,
  alt,
  altError,
  onAltChange,
  onRemove,
}: {
  file: File;
  alt: string;
  /** Why the description will not do, if it will not. A new object for each
   *  failed try, so each one moves focus here again. */
  altError?: { text: string };
  onAltChange: (value: string) => void;
  onRemove: () => void;
}) {
  // To the field that needs fixing: screen readers then read its label and
  // the error with it.
  const altInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (altError !== undefined) altInput.current?.focus();
  }, [altError]);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className={styles.preview}>
      {url && <img src={url} alt="" className={styles.previewImage} />}
      <div className={styles.previewFields}>
        <Field>
          <Label>Hva viser bildet?</Label>
          <Field.Description>
            Leses opp for dem som ikke ser bildet.
          </Field.Description>
          <Textarea
            ref={altInput}
            value={alt}
            onChange={(e) => onAltChange(e.target.value)}
            rows={2}
            maxLength={1000}
            aria-invalid={altError !== undefined || undefined}
          />
          {altError !== undefined && (
            <ValidationMessage>{altError.text}</ValidationMessage>
          )}
        </Field>
        <Button
          type="button"
          variant="tertiary"
          data-size="sm"
          data-color="danger"
          onClick={onRemove}
        >
          Fjern bilde
        </Button>
      </div>
    </div>
  );
}

function Posts({
  items,
  isAdmin,
  viewerRoles,
  isNew,
  onDeleted,
}: {
  items: BoardItem[];
  isAdmin: boolean;
  viewerRoles: readonly string[];
  isNew: (item: BoardItem) => boolean;
  /** `next` is the post shown after it, or else before it, if any. */
  onDeleted: (uri: string, next?: string) => void;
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
          viewerRoles={viewerRoles}
          isNew={isNew(item)}
          onDeleted={(uri) => {
            const at = sorted.findIndex((post) => post.uri === uri);
            onDeleted(uri, (sorted[at + 1] ?? sorted[at - 1])?.uri);
          }}
        />
      ))}
    </div>
  );
}

function Post({
  item,
  isAdmin,
  viewerRoles,
  isNew,
  onDeleted,
}: {
  item: BoardItem;
  isAdmin: boolean;
  viewerRoles: readonly string[];
  /** Not seen by the viewer before. */
  isNew: boolean;
  onDeleted: (uri: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <Card asChild className={item.important ? styles.important : undefined}>
      {/* Focusable from code only: where focus goes after a delete. */}
      <article data-post={item.uri} tabIndex={-1}>
        {(isNew ||
          item.pinned === true ||
          item.important === true ||
          (item.audience?.length ?? 0) > 0) && (
          <div className={styles.tags}>
            {isNew && <Tag tone="new">Ny</Tag>}
            {item.pinned && <Tag tone="pinned">Festet</Tag>}
            {item.important && <Tag tone="important">Viktig</Tag>}
            <AudienceTag audience={item.audience} viewerRoles={viewerRoles} />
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
              data-color="neutral"
              data-size="sm"
              icon
              onClick={() => setConfirming(true)}
              aria-label={`Slett beskjed: ${excerpt(item.text)}`}
              className={styles.deleteButton}
            >
              <TrashIcon />
            </Button>
          )}
        </div>
        {/* On the page for as long as the delete button, opened and closed:
            closing it (unlike removing it) gives focus back to the button. */}
        {isAdmin && (
          <DeleteDialog
            open={confirming}
            uri={item.uri}
            onDeleted={() => onDeleted(item.uri)}
            onClose={() => setConfirming(false)}
          />
        )}
      </article>
    </Card>
  );
}

/** The start of `text`, to tell posts apart in a label. */
function excerpt(text: string, max = 40): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max).trimEnd()}…`;
}

/** Asks before a post is deleted for everyone, and deletes it. */
function DeleteDialog({
  open,
  uri,
  onDeleted,
  onClose,
}: {
  open: boolean;
  uri: string;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<"idle" | "deleting" | "failed">("idle");
  const headingId = useId();
  // Opened again after a failure: it starts afresh.
  const close = () => {
    setStatus("idle");
    onClose();
  };

  const del = async () => {
    setStatus("deleting");
    try {
      const r = await fetch(
        `/api/announcements?uri=${encodeURIComponent(uri)}`,
        { method: "DELETE" },
      );
      if (!r.ok) throw new Error("delete failed");
      close();
      onDeleted();
    } catch {
      setStatus("failed");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      closedby="any"
      aria-labelledby={headingId}
    >
      <Heading id={headingId} level={2} data-size="xs">
        Slette beskjeden?
      </Heading>
      <Paragraph>Den forsvinner for alle. Dette kan ikke angres.</Paragraph>
      {status === "failed" && (
        <ValidationMessage role="alert">
          Kunne ikke slette beskjeden. Prøv igjen.
        </ValidationMessage>
      )}
      <div className={styles.dialogActions}>
        <Button
          data-color="danger"
          onClick={del}
          loading={status === "deleting"}
        >
          Slett
        </Button>
        <Button variant="secondary" onClick={close}>
          Avbryt
        </Button>
      </div>
    </Dialog>
  );
}
