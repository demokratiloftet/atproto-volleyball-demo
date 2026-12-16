// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. The team is a group on a group host, read through the
// server's /api/team, which shows it only to its members (LOFT-133). Messages
// are still to come; membership will come from club role attestations.

import { useEffect, useState } from "react";
import type { TeamResponse } from "../../server/api.ts";
import { useDemo } from "../demo/DemoContext.tsx";
import { exampleTeam } from "../demo/exampleData.ts";
import type { RoleId } from "../demo/roles.ts";
import type { Loadable } from "../ui/loadable.ts";
import { ComingSoon, Notice, PageHeader, Tag, TimeAgo } from "../ui/Page.tsx";
import styles from "./TeamPage.module.css";

export type TeamMessage = {
  uri: string;
  title: string;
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

/** What the page shows: a team, or why there is none to show. */
type TeamState =
  | { status: "member"; team: Team }
  | { status: "signed-out" }
  | Exclude<TeamResponse, { status: "member" }>;

/** The team group as the page shows it. No messages yet. */
function toState(body: TeamResponse): TeamState {
  if (body.status !== "member") return body;
  return {
    status: "member",
    team: {
      name: body.name ?? "Laget ditt",
      memberCount: body.members.length,
      messages: [],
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
function useTeam(): Loadable<TeamState> {
  const [state, setState] = useState<Loadable<TeamState>>({
    status: "loading",
  });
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
  }, []);
  return state;
}

const TEAM_ROLES: readonly string[] = ["spiller", "trener"];

export function TeamPage() {
  const demo = useDemo();
  const team = useTeam();
  const state = demo.present<TeamState>(
    team,
    // The example team follows the role picked in the demo settings. Who sees
    // the real one is for the server to say.
    TEAM_ROLES.some(demo.hasRole)
      ? { status: "member", team: exampleTeam }
      : { status: "not-member" },
    { status: "member", team: { ...exampleTeam, messages: [] } },
  );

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
        <TeamView state={state.data} canPost={demo.hasRole("trener")} />
      )}
    </section>
  );
}

function TeamView({ state, canPost }: { state: TeamState; canPost: boolean }) {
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
      return <TeamContent team={state.team} canPost={canPost} />;
  }
}

function TeamContent({ team, canPost }: { team: Team; canPost: boolean }) {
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

        {canPost && (
          <form className={styles.compose} onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="team-message" className={styles.composeLabel}>
              Ny beskjed til laget
            </label>
            <textarea
              id="team-message"
              className={styles.composeInput}
              rows={3}
              disabled
            />
            <div className={styles.composeRow}>
              <label>
                <input type="checkbox" disabled /> Marker som viktig
              </label>
              <button type="submit" className={styles.composeButton} disabled>
                Publiser til laget
              </button>
            </div>
            <ComingSoon>Bare trenere og lagledere kan skrive her.</ComingSoon>
          </form>
        )}

        {team.messages.length === 0 ? (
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
                <h4 className={styles.messageTitle}>{message.title}</h4>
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
