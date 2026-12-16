// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. The team is a group on a group host, read through the
// server's /api/team, which shows it only to its members (LOFT-133). Membership
// will come from club role attestations.

import { type FormEvent, useCallback, useEffect, useState } from "react";
import type { PostMessageRequest, TeamResponse } from "../../server/api.ts";
import { useDemo } from "../demo/DemoContext.tsx";
import { exampleTeam } from "../demo/exampleData.ts";
import type { RoleId } from "../demo/roles.ts";
import type { Loadable } from "../ui/loadable.ts";
import { ComingSoon, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
import styles from "./TeamPage.module.css";

export type TeamMessage = {
  uri: string;
  title?: string;
  text: string;
  author: string;
  createdAt: string;
  important?: boolean;
};

export type Team = {
  name: string;
  memberCount: number;
  messages: TeamMessage[];
  /** Some of the members; the rest are counted in `memberCount`. */
  members: { name: string; role?: string; isYou?: RoleId }[];
};

/** What it takes to post. Without `post`, the form shows but is switched off. */
type Compose = { post?: (message: PostMessageRequest) => Promise<void> };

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
      name: body.name ?? "Laget ditt",
      memberCount: body.members.length,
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

/** The team group from the server. */
function useTeam(): [Loadable<TeamState>, reload: () => void] {
  const [state, setState] = useState<Loadable<TeamState>>({
    status: "loading",
  });
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/team", { signal: controller.signal })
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
  }, [loads]);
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

const TEAM_ROLES: readonly string[] = ["spiller", "trener"];

export function TeamPage() {
  const demo = useDemo();
  const [team, reload] = useTeam();
  const example = (messages: TeamMessage[]): TeamState => ({
    status: "member",
    team: { ...exampleTeam, messages },
    canPost: demo.hasRole("trener"),
    hasBoard: true,
  });
  const state = demo.present<TeamState>(
    team,
    // The example team follows the role picked in the demo settings. Who sees
    // the real one is for the server to say.
    TEAM_ROLES.some(demo.hasRole)
      ? example(exampleTeam.messages)
      : { status: "not-member" },
    example([]),
  );
  // There is no posting to the example team.
  const post = demo.exampleData
    ? undefined
    : async (message: PostMessageRequest) => {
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
        <Notice>Laster…</Notice>
      ) : state.status === "error" ? (
        <Notice>Kunne ikke hente laget. Prøv igjen senere.</Notice>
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
      return <Notice>Logg inn for å se laget ditt.</Notice>;
    case "not-member":
      return (
        <Notice>
          Du er ikke med i et lag. Lagsiden vises for spillere og trenere som er
          knyttet til et lag.
        </Notice>
      );
    case "not-connected":
      return (
        <Notice>
          Demoen er ikke koblet til {state.name ?? "laget"} ennå, så lagsiden
          kan ikke vises.
          {state.canConnect && (
            <>
              {" "}
              <a href="/api/team/connect">Koble til laget</a> (krever at du er
              admin i gruppa).
            </>
          )}
        </Notice>
      );
    case "member":
      return <TeamContent {...state} post={post} />;
  }
}

function ComposeForm({ post }: Compose) {
  const [status, setStatus] = useState<"idle" | "sending" | "failed">("idle");
  const disabled = post === undefined || status === "sending";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (post === undefined) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    try {
      await post({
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
    <form className={styles.compose} onSubmit={submit}>
      <label htmlFor="team-message" className={styles.composeLabel}>
        Ny beskjed til laget
      </label>
      <textarea
        id="team-message"
        name="text"
        className={styles.composeInput}
        rows={3}
        maxLength={2000}
        required
        disabled={disabled}
      />
      <div className={styles.composeRow}>
        <label>
          <input type="checkbox" name="important" disabled={disabled} /> Marker
          som viktig
        </label>
        <button
          type="submit"
          className={styles.composeButton}
          disabled={disabled}
        >
          Publiser til laget
        </button>
      </div>
      {status === "failed" && (
        <p role="alert">Kunne ikke publisere beskjeden. Prøv igjen.</p>
      )}
    </form>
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
  const demo = useDemo();
  const others = team.memberCount - team.members.length;

  return (
    <div className={styles.layout}>
      <div>
        <div className={styles.teamHead}>
          <h3 className={styles.teamName}>{team.name}</h3>
          <p className={styles.teamMeta}>
            Du er medlem · {team.memberCount} personer ·{" "}
            <Tag tone="neutral">Lukket gruppe</Tag>
          </p>
        </div>

        {canPost && <ComposeForm post={post} />}

        {!hasBoard ? (
          <Notice>Kunne ikke hente beskjedene til laget.</Notice>
        ) : team.messages.length === 0 ? (
          <Notice>Ingen beskjeder til laget ennå.</Notice>
        ) : (
          [...team.messages]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((message) => (
              <article
                key={message.uri}
                className={`${styles.message} ${message.important ? styles.important : ""}`}
              >
                {message.important && <Tag tone="important">Viktig</Tag>}
                {message.title !== undefined && (
                  <h4 className={styles.messageTitle}>{message.title}</h4>
                )}
                <p className={styles.messageText}>{message.text}</p>
                <p className={styles.messageMeta}>
                  <strong>{message.author}</strong> ·{" "}
                  <TimeAgo iso={message.createdAt} />
                </p>
              </article>
            ))
        )}
      </div>

      <aside className={styles.members} aria-labelledby="members-heading">
        <h3 id="members-heading" className={styles.membersHead}>
          Medlemmer
        </h3>
        <ul className={styles.memberList}>
          {team.members.map((member) => (
            <li key={member.name} className={styles.member}>
              <span>
                {member.name}
                {member.isYou === demo.role && " (deg)"}
              </span>
              {member.role !== undefined && (
                <span className={styles.memberRole}>{member.role}</span>
              )}
            </li>
          ))}
          {others > 0 && <li className={styles.more}>og {others} til</li>}
        </ul>
        <p className={styles.sync}>
          Medlemskap hentes automatisk fra klubbens rolleattester.
        </p>
      </aside>
    </div>
  );
}
