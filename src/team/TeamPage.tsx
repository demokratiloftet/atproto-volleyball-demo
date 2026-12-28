// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. The team is a group on a group host, read through the
// server's /api/team, which shows it only to its members (LOFT-133). Membership
// will come from club role attestations.

import {
  Button,
  Card,
  Checkbox,
  Details,
  Field,
  Heading,
  Label,
  Paragraph,
  Textarea,
} from "@digdir/designsystemet-react";
import { type SubmitEvent, useCallback, useEffect, useState } from "react";
import type { PostMessageRequest, TeamResponse } from "../../server/api.ts";
import type { Loadable } from "../ui/loadable.ts";
import { useReturnFocus } from "../ui/focus.ts";
import { reportSignedOut, signOut } from "../user/auth.tsx";
import { EmptyState, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
import styles from "./TeamPage.module.css";

type TeamMessage = {
  uri: string;
  text: string;
  author: string;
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

/** The team `chosen`, or else the user's first, from the server. */
function useTeam(
  chosen: string | undefined,
): [Loadable<TeamState>, reload: () => void] {
  const [state, setState] = useState<Loadable<TeamState>>({
    status: "loading",
  });
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const query = chosen ? `?${new URLSearchParams({ team: chosen })}` : "";
    fetch(`/api/team${query}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          // Signed out after all: the app shows the way in instead of this
          // page. Still signed in as far as the app knows, but the server
          // disagrees: this page says so, and offers to log in again.
          reportSignedOut();
          setState({ status: "ready", data: { status: "session-ended" } });
          return;
        }
        if (!res.ok) throw new Error(`Failed to load team: ${res.status}`);
        const body: TeamResponse = await res.json();
        setState({ status: "ready", data: toState(body) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [chosen, loads]);
  return [state, useCallback(() => setLoads((n) => n + 1), [])];
}

async function postMessage(message: PostMessageRequest): Promise<void> {
  const res = await fetch("/api/team/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  if (!res.ok) throw new Error(`Failed to post: ${res.status}`);
}

/** `chosen` is the DID of the team to show, for someone on several. */
export function TeamPage({ chosen }: { chosen?: string }) {
  const [state, reload] = useTeam(chosen);
  const post = async (message: PostMessageRequest) => {
    await postMessage(message);
    reload();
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
      {state.status === "loading" ? (
        <Notice kind="loading">Henter laget…</Notice>
      ) : state.status === "error" ? (
        <Notice kind="error">Kunne ikke hente laget</Notice>
      ) : (
        <TeamView state={state.data} post={post} />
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
  post,
  onDone,
}: { team: string; onDone: () => void } & Compose) {
  const [status, setStatus] = useState<"idle" | "sending" | "failed">("idle");
  const disabled = status === "sending";

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    try {
      await post({
        team,
        text: String(data.get("text")),
        important: data.has("important"),
      });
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
            <Button type="submit" disabled={disabled}>
              {disabled ? "Publiserer…" : "Publiser til laget"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onDone}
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
  const [composing, setComposing] = useState(false);
  const newButton = useReturnFocus<HTMLButtonElement>(composing);

  return (
    <div className={styles.layout}>
      <div>
        <div className={styles.teamHead}>
          <div>
            <Heading level={3} data-size="xs">
              {team.name}
            </Heading>
            <p className={styles.teamMeta}>
              Du er medlem · {team.members.length} personer ·{" "}
              <Tag tone="neutral">Lukket gruppe</Tag>
            </p>
          </div>
          {canPost && !composing && (
            <Button
              ref={newButton}
              data-size="sm"
              onClick={() => setComposing(true)}
            >
              Ny beskjed
            </Button>
          )}
        </div>

        {canPost && composing && (
          <ComposeForm
            team={team.did}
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
                  {message.important && <Tag tone="important">Viktig</Tag>}
                  <Paragraph className={styles.messageText}>
                    {message.text}
                  </Paragraph>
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

      <Members members={team.members} />
    </div>
  );
}

/**
 * The member list, folded away on phones, where it sits below the messages,
 * and open beside them on wider screens.
 */
function Members({ members }: Pick<Team, "members">) {
  const [wide] = useState(
    () => window.matchMedia("(min-width: 721px)").matches,
  );
  return (
    <Card asChild>
      <aside aria-label="Medlemmer">
        <Details defaultOpen={wide}>
          <Details.Summary>Medlemmer ({members.length})</Details.Summary>
          <Details.Content>
            <ul className={styles.memberList}>
              {members.map((member) => (
                <li key={member.did} className={styles.member}>
                  <span className={styles.memberName}>{member.name}</span>
                  {member.role !== undefined && (
                    <span className={styles.memberRole}>{member.role}</span>
                  )}
                </li>
              ))}
            </ul>
          </Details.Content>
        </Details>
      </aside>
    </Card>
  );
}
