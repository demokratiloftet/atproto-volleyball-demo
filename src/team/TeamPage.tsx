// "Mitt lag": the closed group for the user's team, with internal messages and
// the member list. A placeholder until atproto-groups and membership-sync
// exist: membership will come from club role attestations.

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

// No real data source yet.
const NO_DATA: Loadable<Team | undefined> = {
  status: "ready",
  data: undefined,
};

const TEAM_ROLES: readonly string[] = ["spiller", "trener"];

export function TeamPage() {
  const demo = useDemo();
  const state = demo.present<Team | undefined>(NO_DATA, exampleTeam, {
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
        <Notice kind="empty">
          {demo.role === "publikum"
            ? "Logg inn for å se laget ditt. Lagsiden er for spillere og trenere."
            : "Du er ikke med i et lag. Lagsiden vises for spillere og trenere som er knyttet til et lag."}
        </Notice>
      </section>
    );
  }

  return (
    <section>
      {header}
      {state.status === "loading" ? (
        <Notice kind="loading">Henter laget…</Notice>
      ) : state.status === "error" ? (
        <Notice kind="error">Kunne ikke hente laget</Notice>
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
          <Notice kind="empty">Ingen beskjeder til laget ennå.</Notice>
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
          Klubben bestemmer hvem som er med. Feil lag? Spør laglederen din.
        </p>
      </aside>
    </div>
  );
}
