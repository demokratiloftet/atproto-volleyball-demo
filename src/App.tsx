import { useEffect, useState } from "react";
import { Board } from "./board/Board.tsx";
import { InfoTab } from "./info/InfoTab.tsx";
import { KnowledgeTab } from "./knowledge/KnowledgeTab.tsx";
import { PdsStatus } from "./PdsStatus.tsx";
import { TeamPage } from "./team/TeamPage.tsx";
import { UserMenu } from "./user/UserMenu.tsx";
import styles from "./App.module.css";

const TABS = [
  { id: "tavle", label: "Oppslagstavle" },
  { id: "info", label: "Praktisk info" },
  { id: "kunnskap", label: "Kunnskapsbasen" },
  { id: "lag", label: "Mitt lag" },
] as const;

type TabId = (typeof TABS)[number]["id"];

// The selected tab is kept in the URL (#tavle, #info), so a tab can be linked to.
// What comes after a slash is the tab's own: #lag/<DID> is one of your teams.
function placeFromHash(): { tab: TabId; detail?: string } {
  const [id, detail] = window.location.hash.slice(1).split("/");
  const tab = TABS.find((tab) => tab.id === id)?.id ?? TABS[0].id;
  return { tab, detail };
}

export function App() {
  const [{ tab, detail }, setPlace] = useState(placeFromHash);

  useEffect(() => {
    const onHashChange = () => setPlace(placeFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return (
    <>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <div>
            <p className={styles.eyebrow}>Norgesmesterskap</p>
            <h1 className={styles.title}>NM Regionlag Volleyball 2027</h1>
            <p className={styles.meta}>
              <time dateTime="2027-01-15">15.</time>–
              <time dateTime="2027-01-17">17. januar 2027</time>
              <span aria-hidden="true"> · </span>
              Fjellhamarhallen, Lørenskog
            </p>
          </div>
          <UserMenu />
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Seksjoner">
        <ul className={`container ${styles.tabList}`}>
          {TABS.map(({ id, label }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={tab === id ? "page" : undefined}
                className={styles.tab}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <main className={`container ${styles.main}`}>
        {tab === "tavle" && <Board />}
        {tab === "kunnskap" && <KnowledgeTab />}
        {tab === "info" && <InfoTab />}
        {tab === "lag" && <TeamPage chosen={detail} />}
      </main>

      <footer className={styles.footer}>
        <div className={`container ${styles.footerInner}`}>
          <span>Pilot v0.1 · Demokratiløftet</span>
          <PdsStatus />
        </div>
      </footer>
    </>
  );
}
