// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. The team is a group on a group host, read through the
// server's /api/team, which shows it only to its members (LOFT-133). Membership
// will come from club role attestations.

import {
  Button,
  Card,
  Checkbox,
  Field,
  Heading,
  Label,
  Paragraph,
  Textarea,
} from "@digdir/designsystemet-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import type { PostMessageRequest, TeamResponse } from "../../server/api.ts";
import type { Loadable } from "../ui/loadable.ts";
import { ComingSoon, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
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
  members: { name: string; role?: string }[];
};

/** What it takes to post. */
type Compose = { post: (message: PostMessageRequest) => Promise<void> };

/** What the page shows: a team, or why there is none to show. */
type TeamState =
  | { status: "member"; team: Team; canPost: boolean; hasBoard: boolean }
  | { status: "signed-out" }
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
        name: member.handle ?? member.did,
        role:
          member.roles.join(", ") +
          (member.confirmed ? "" : " (ikke bekreftet)"),
      })),
    },
  };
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
          setState({ status: "ready", data: { status: "signed-out" } });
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
      return <ComingSoon>Lagsiden lages når grupper er på plass.</ComingSoon>;
    case "signed-out":
      return <Notice kind="empty">Logg inn for å se laget ditt.</Notice>;
    case "not-member":
      return (
        <Notice kind="empty">
          Du er ikke med i et lag. Lagsiden vises for spillere og trenere som er
          knyttet til et lag.
        </Notice>
      );
    case "member":
      return (
        <>
          <TeamPicker did={state.team.did} teams={state.team.teams} />
          <TeamContent {...state} post={post} />
        </>
      );
  }
}

function ComposeForm({ team, post }: { team: string } & Compose) {
  const [status, setStatus] = useState<"idle" | "sending" | "failed">("idle");
  const disabled = status === "sending";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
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
          />
        </Field>
        <div className={styles.composeRow}>
          <Checkbox
            name="important"
            value="important"
            label="Marker som viktig"
            disabled={disabled}
          />
          <Button type="submit" disabled={disabled}>
            {disabled ? "Publiserer…" : "Publiser til laget"}
          </Button>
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
  return (
    <div className={styles.layout}>
      <div>
        <div className={styles.teamHead}>
          <Heading level={3} data-size="xs">
            {team.name}
          </Heading>
          <p className={styles.teamMeta}>
            Du er medlem · {team.members.length} personer ·{" "}
            <Tag tone="neutral">Lukket gruppe</Tag>
          </p>
        </div>

        {canPost && <ComposeForm key={team.did} team={team.did} post={post} />}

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

      <Card asChild>
        <aside aria-labelledby="members-heading">
          <Heading id="members-heading" level={3} data-size="2xs">
            Medlemmer
          </Heading>
          <ul className={styles.memberList}>
            {team.members.map((member) => (
              <li key={member.name} className={styles.member}>
                <span className={styles.memberName}>{member.name}</span>
                {member.role !== undefined && (
                  <span className={styles.memberRole}>{member.role}</span>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </Card>
    </div>
  );
}
