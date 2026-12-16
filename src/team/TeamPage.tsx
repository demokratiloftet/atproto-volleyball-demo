// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. The team is a group on a group host, read through the
// server's /api/team (LOFT-129): its name, and its members once an admin of
// the group has connected the app. Messages are still to come; membership
// will come from club role attestations.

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
  /**
   * Real groups only: where an admin connects the app to the group, while it
   * isn't connected and so can't read the members.
   */
  connectUrl?: string;
};

/** The team group as the page shows it. No messages yet. */
function toTeam(team: TeamResponse): Team | undefined {
  if (team.name === null) return undefined;
  return {
    name: team.name,
    memberCount: team.members.length,
    messages: [],
    members: team.members.map((member) => ({
      name: member.handle ?? member.did,
      role:
        member.roles.join(", ") + (member.confirmed ? "" : " (ikke bekreftet)"),
    })),
    connectUrl:
      !team.connected && team.canConnect ? "/api/team/connect" : undefined,
  };
}

/** The team group from the server. `undefined` when none is configured. */
function useTeam(): Loadable<Team | undefined> {
  const [state, setState] = useState<Loadable<Team | undefined>>({
    status: "loading",
  });
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/team", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load team: ${res.status}`);
        const team: TeamResponse = await res.json();
        setState({ status: "ready", data: toTeam(team) });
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
  const state = demo.present<Team | undefined>(team, exampleTeam, {
    ...exampleTeam,
    messages: [],
  });

  const header = (
    <PageHeader
      title="Mitt lag"
      intro="Lukket gruppe for laget ditt. Bare medlemmer ser innholdet."
    />
  );

  if (!TEAM_ROLES.some(demo.hasRole)) {
    return (
      <section>
        {header}
        <Notice>
          Du er ikke med i et lag. Lagsiden vises for spillere og trenere som er
          knyttet til et lag.
        </Notice>
      </section>
    );
  }

  return (
    <section>
      {header}
      {state.status === "loading" ? (
        <Notice>Laster…</Notice>
      ) : state.status === "error" ? (
        <Notice>Kunne ikke hente laget. Prøv igjen senere.</Notice>
      ) : state.data === undefined ? (
        <ComingSoon>Lagsiden lages når grupper er på plass.</ComingSoon>
      ) : (
        <TeamContent team={state.data} canPost={demo.hasRole("trener")} />
      )}
    </section>
  );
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

        {team.connectUrl !== undefined && (
          <Notice>
            Demoen er ikke koblet til laget ennå, så medlemmene vises ikke.{" "}
            <a href={team.connectUrl}>Koble til laget</a> (krever at du er admin
            i gruppa).
          </Notice>
        )}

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
