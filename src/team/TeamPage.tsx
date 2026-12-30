// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. The team is a group on a group host, read through the
// server's /api/team, which shows it only to its members (LOFT-133). Membership
// will come from club role attestations.

import {
  Avatar,
  Button,
  Card,
  Checkbox,
  Details,
  Dialog,
  Field,
  Heading,
  Label,
  Paragraph,
  Textarea,
} from "@digdir/designsystemet-react";
import { type SubmitEvent, useEffect, useId, useState } from "react";
import type { PostMessageRequest, TeamResponse } from "../../server/api.ts";
import { useReturnFocus } from "../ui/focus.ts";
import { useLive } from "../ui/live.ts";
import { useNewPosts } from "../ui/seen.ts";
import { hasDraft, useDraft } from "../ui/draft.ts";
import { DiscardDialog } from "../ui/DiscardDialog.tsx";
import { ExpandableText } from "../ui/ExpandableText.tsx";
import {
  nameInitials,
  reportSignedOut,
  signOut,
  useAuth,
} from "../user/auth.tsx";
import {
  EmptyState,
  LiveStatus,
  Notice,
  PageHeader,
  Tag,
  TimeAgo,
} from "../ui/Page.tsx";
import styles from "./TeamPage.module.css";

type TeamMessage = {
  uri: string;
  text: string;
  author: string;
  authorDid: string;
  createdAt: string;
  important?: boolean;
};

type Team = {
  did: string;
  name: string;
  /** Every team the user is on, to choose between. */
  teams: { did: string; name: string }[];
  /** Newest first, as the server sends them. */
  messages: TeamMessage[];
  members: { did: string; name: string; role?: string }[];
};

/** What it takes to post. */
type Compose = { post: (message: PostMessageRequest) => Promise<void> };

/** What the page shows: a team, or why there is none to show. */
type TeamState =
  | { status: "member"; team: Team; canPost: boolean; hasBoard: boolean }
  /** The server no longer takes the login the page has. */
  | { status: "session-ended" }
  | Exclude<TeamResponse, { status: "member" }>;

/** The team group as the page shows it. */
function toState(body: TeamResponse): TeamState {
  if (body.status !== "member") return body;
  return {
    status: "member",
    canPost: body.board?.canPost ?? false,
    hasBoard: body.board !== null,
    team: {
      did: body.did,
      name: body.name,
      teams: body.teams,
      messages: body.board?.messages ?? [],
      members: body.members.map((member) => ({
        did: member.did,
        name: member.name ?? member.handle ?? member.did,
        role: roleText(member.roles, member.confirmed),
      })),
    },
  };
}

// The group host names its roles in English. Others are shown as they are.
const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  member: "Medlem",
};

/**
 * A member's roles as the list shows them: "Administrator", not "Admin,
 * Member", since everyone on the list is a member. Someone the team has added
 * who has not said yes in their own account yet is marked, so a list that
 * looks complete is not taken for one.
 */
function roleText(roles: readonly string[], confirmed: boolean): string {
  const labels = roles.map((role) => ROLE_LABELS[role.toLowerCase()] ?? role);
  const shown =
    labels.length > 1 ? labels.filter((label) => label !== "Medlem") : labels;
  const text = shown.join(", ");
  if (confirmed) return text;
  return text ? `${text} · har ikke bekreftet ennå` : "Har ikke bekreftet ennå";
}

/** The server's answer, as the page shows it. */
const parseTeam = (body: unknown) => toState(body as TeamResponse);

async function postMessage(message: PostMessageRequest): Promise<void> {
  const res = await fetch("/api/team/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  if (!res.ok) throw new Error(`Failed to post: ${res.status}`);
}

/**
 * `chosen` is the DID of the team to show, for someone on several. It keeps
 * itself up to date while open, as the board does: team messages are often
 * about the day, such as when the bus leaves.
 */
export function TeamPage({ chosen }: { chosen?: string }) {
  const url = chosen
    ? `/api/team?${new URLSearchParams({ team: chosen })}`
    : "/api/team";
  // Signed out after all: the app shows the way in instead of this page.
  // Still signed in as far as the app knows, but the server disagrees: this
  // page says so, and offers to log in again.
  const [ended, setEnded] = useState(false);
  const { state, updatedAt, offline, refreshing, refresh } = useLive(
    url,
    parseTeam,
    {
      onUnauthorized: () => {
        setEnded(true);
        reportSignedOut();
      },
    },
  );
  useEffect(() => {
    if (updatedAt !== undefined) setEnded(false);
  }, [updatedAt]);
  const post = async (message: PostMessageRequest) => {
    await postMessage(message);
    refresh();
  };

  const header = (
    <PageHeader
      title="Mitt lag"
      intro="Lukket gruppe for laget ditt. Bare medlemmer ser innholdet."
    />
  );

  return (
    <section>
      {header}
      {ended ? (
        <TeamView state={{ status: "session-ended" }} post={post} />
      ) : state.status === "loading" ? (
        <Notice kind="loading">Henter laget…</Notice>
      ) : state.status === "error" ? (
        <Notice kind="error">Kunne ikke hente laget</Notice>
      ) : (
        <>
          {state.data.status === "member" && (
            <LiveStatus
              updatedAt={updatedAt}
              offline={offline}
              refreshing={refreshing}
              onRefresh={refresh}
            />
          )}
          <TeamView state={state.data} post={post} />
        </>
      )}
    </section>
  );
}

function TeamView({ state, post }: { state: TeamState } & Compose) {
  switch (state.status) {
    case "none":
      return (
        <EmptyState title="Lagsiden kommer">
          Her vil du se beskjeder fra laget ditt og hvem som er med.
        </EmptyState>
      );
    case "session-ended":
      return (
        <EmptyState
          title="Du må logge inn på nytt"
          action={
            <Button variant="secondary" onClick={() => void signOut()}>
              Logg inn på nytt
            </Button>
          }
        >
          Innloggingen din gjelder ikke lenger, så laget ditt kan ikke vises.
        </EmptyState>
      );
    case "not-member":
      return (
        <EmptyState title="Du er ikke med på et lag">
          Her ser spillere og trenere beskjeder fra laget sitt og hvem som er
          med. Er du spiller eller trener, kan lagleder legge deg til laget. Har
          du spørsmål, kan du gå til sekretariatet, som du finner under{" "}
          <a href="#info">Praktisk info</a>.
        </EmptyState>
      );
    case "member":
      return (
        <>
          <TeamPicker did={state.team.did} teams={state.team.teams} />
          {/* Another team starts afresh, with the form closed. */}
          <TeamContent key={state.team.did} {...state} post={post} />
        </>
      );
  }
}

function ComposeForm({
  team,
  draftKey,
  post,
  onDone,
}: {
  team: string;
  /** Where the text is kept until it is published or thrown away. */
  draftKey: string;
  onDone: () => void;
} & Compose) {
  const [status, setStatus] = useState<"idle" | "sending" | "failed">("idle");
  const disabled = status === "sending";
  const [text, setText, clearText] = useDraft(draftKey);
  const [discarding, setDiscarding] = useState(false);

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    try {
      await post({ team, text, important: data.has("important") });
      clearText();
      form.reset();
      setStatus("idle");
      onDone();
    } catch {
      setStatus("failed");
    }
  };

  return (
    <Card asChild className={styles.compose}>
      <form onSubmit={submit}>
        <Field>
          <Label>Ny beskjed til laget</Label>
          <Textarea
            name="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            maxLength={2000}
            required
            disabled={disabled}
            // Opened by "Ny beskjed": writing is what comes next.
            autoFocus
          />
        </Field>
        <div className={styles.composeRow}>
          <Checkbox
            name="important"
            value="important"
            label="Marker som viktig"
            disabled={disabled}
          />
          <div className={styles.composeActions}>
            <Button type="submit" data-color="brand1" disabled={disabled}>
              {disabled ? "Publiserer…" : "Publiser til laget"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => (text.trim() ? setDiscarding(true) : onDone())}
              disabled={disabled}
            >
              Avbryt
            </Button>
          </div>
        </div>
        {status === "failed" && (
          <Paragraph role="alert" className={styles.composeError}>
            Kunne ikke publisere beskjeden. Prøv igjen.
          </Paragraph>
        )}
        <DiscardDialog
          open={discarding}
          onKeep={() => setDiscarding(false)}
          onDiscard={() => {
            setDiscarding(false);
            clearText();
            onDone();
          }}
        />
      </form>
    </Card>
  );
}

/** Links to the teams of someone on more than one. */
function TeamPicker({ did, teams }: Pick<Team, "did" | "teams">) {
  if (teams.length < 2) return null;
  return (
    <nav aria-label="Lagene dine">
      <ul className={styles.picker}>
        {teams.map((team) => (
          <li key={team.did}>
            <Button
              asChild
              data-size="sm"
              data-color="accent"
              variant={team.did === did ? "primary" : "secondary"}
            >
              <a
                href={`#lag/${team.did}`}
                aria-current={team.did === did ? "page" : undefined}
              >
                {team.name}
              </a>
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function TeamContent({
  team,
  canPost,
  hasBoard,
  post,
}: {
  team: Team;
  canPost: boolean;
  hasBoard: boolean;
} & Compose) {
  // The form opens from a button, so on a phone the messages are what shows
  // first, not an empty form.
  const { state: auth } = useAuth();
  const user = auth.kind === "signed-in" ? auth.did : undefined;
  // A message started earlier opens again where it was.
  const draftKey = `${user ?? ""}:lag:${team.did}`;
  const [composing, setComposing] = useState(() => hasDraft(draftKey));
  const newButton = useReturnFocus<HTMLButtonElement>(composing);
  // Messages by others since the viewer was last on this team's page.
  const isNew = useNewPosts(
    user,
    `lag:${team.did}`,
    hasBoard ? team.messages : undefined,
  );

  return (
    <div className={styles.layout}>
      <div className={styles.teamHead}>
        <div>
          <Heading level={3} data-size="xs">
            {team.name}
          </Heading>
          {/* "Lukket gruppe" is in the page's introduction above. */}
          <p className={styles.teamMeta}>
            Du er medlem
            <span className={styles.memberCount}>
              {" "}
              · {team.members.length} personer
            </span>
          </p>
          <MemberFaces members={team.members} />
        </div>
        {canPost && !composing && (
          <Button
            ref={newButton}
            data-size="sm"
            // The navy of the page header, so the main action matches it.
            data-color="brand1"
            onClick={() => setComposing(true)}
          >
            Ny beskjed
          </Button>
        )}
      </div>

      {/* Beside the messages on wider screens. On phones the faces under
          the team name open the list instead, so nothing comes between the
          team name and the messages. */}
      <Members members={team.members} />

      <div className={styles.main}>
        {canPost && composing && (
          <ComposeForm
            team={team.did}
            draftKey={draftKey}
            post={post}
            onDone={() => setComposing(false)}
          />
        )}

        {!hasBoard ? (
          <Notice kind="error">Kunne ikke hente beskjedene til laget</Notice>
        ) : team.messages.length === 0 ? (
          <Notice kind="empty">Ingen beskjeder til laget ennå.</Notice>
        ) : (
          <div className={styles.messages}>
            {team.messages.map((message) => (
              <Card
                asChild
                key={message.uri}
                className={message.important ? styles.important : undefined}
              >
                <article>
                  {(isNew(message) || message.important) && (
                    <div className={styles.tags}>
                      {isNew(message) && <Tag tone="new">Ny</Tag>}
                      {message.important && <Tag tone="important">Viktig</Tag>}
                    </div>
                  )}
                  {/* Long messages are cut with "Les mer", as in the
                      knowledge base, so one does not fill a phone screen. */}
                  <ExpandableText>{message.text}</ExpandableText>
                  <div className={styles.messageMeta}>
                    <span className={styles.author}>{message.author}</span>
                    <TimeAgo iso={message.createdAt} />
                  </div>
                </article>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** The member list beside the messages, on wider screens. */
function Members({ members }: Pick<Team, "members">) {
  return (
    <Card asChild className={styles.members}>
      <aside aria-label="Medlemmer">
        <Details defaultOpen>
          <Details.Summary>Medlemmer ({members.length})</Details.Summary>
          <Details.Content>
            <MemberList members={members} />
          </Details.Content>
        </Details>
      </aside>
    </Card>
  );
}

// Faces shown before the count; the rest are a "+N".
const FACES = 3;

/**
 * On phones: the first members' initials and the count, under the team name.
 * They open the member list in a panel from the bottom of the screen.
 */
function MemberFaces({ members }: Pick<Team, "members">) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  if (members.length === 0) return null;
  const rest = members.length - FACES;
  return (
    <>
      <Button
        variant="tertiary"
        data-size="sm"
        className={styles.faces}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span className={styles.faceStack} aria-hidden="true">
          {members.slice(0, FACES).map((member) => (
            <Avatar
              key={member.did}
              aria-hidden
              data-size="xs"
              data-color="accent"
              className={styles.face}
            >
              {nameInitials(member.name) || undefined}
            </Avatar>
          ))}
          {rest > 0 && <span className={styles.faceMore}>+{rest}</span>}
        </span>
        Se alle {members.length} medlemmer
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        closedby="any"
        placement="bottom"
        aria-labelledby={headingId}
        className={styles.sheet}
      >
        <Heading id={headingId} level={2} data-size="xs">
          Medlemmer ({members.length})
        </Heading>
        <MemberList members={members} />
      </Dialog>
    </>
  );
}

function MemberList({ members }: Pick<Team, "members">) {
  return (
    <ul className={styles.memberList}>
      {members.map((member) => (
        <li key={member.did} className={styles.member}>
          <Avatar aria-hidden data-size="xs" data-color="accent">
            {nameInitials(member.name) || undefined}
          </Avatar>
          <span className={styles.memberText}>
            <span className={styles.memberName}>{member.name}</span>
            {member.role !== undefined && (
              <span className={styles.memberRole}>{member.role}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
