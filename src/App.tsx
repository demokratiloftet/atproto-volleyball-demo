import { useEffect, useState } from "react";
import { Board } from "./board/Board.tsx";
import { DemoBar, ExampleDataBanner } from "./demo/DemoBar.tsx";
import { DemoProvider, SHOW_PLACEHOLDERS } from "./demo/DemoContext.tsx";
import { InfoTab } from "./info/InfoTab.tsx";
import { KnowledgeTab } from "./knowledge/KnowledgeTab.tsx";
import { PdsStatus } from "./PdsStatus.tsx";
import { QuestionsPage } from "./questions/QuestionsPage.tsx";
import { TeamPage } from "./team/TeamPage.tsx";
import { UserMenu } from "./user/UserMenu.tsx";
import styles from "./App.module.css";

// `built: false` tabs are placeholders, shown only with SHOW_PLACEHOLDERS.
// `exampleData: true` tabs can show made-up content (the "Eksempeldata" switch);
// set it to false when a tab only shows real data.
const ALL_TABS = [
  { id: "tavle", label: "Oppslagstavle", built: true, exampleData: true },
  { id: "kunnskap", label: "Kunnskapsbasen", built: true, exampleData: true },
  { id: "info", label: "Praktisk info", built: true, exampleData: false },
  {
    id: "sporsmal",
    label: "Spørsmål og svar",
    built: false,
    exampleData: true,
  },
  { id: "lag", label: "Mitt lag", built: false, exampleData: true },
] as const;

type TabId = (typeof ALL_TABS)[number]["id"];

const TABS = ALL_TABS.filter((tab) => tab.built || SHOW_PLACEHOLDERS);

// The selected tab is kept in the URL (#tavle, #info), so a tab can be linked to.
function tabFromHash(): TabId {
  const hash = window.location.hash.slice(1);
  return TABS.find((tab) => tab.id === hash)?.id ?? TABS[0].id;
}

export function App() {
  return (
    <DemoProvider>
      <Shell />
    </DemoProvider>
  );
}

function Shell() {
  const [tab, setTab] = useState<TabId>(tabFromHash);

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash());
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
        {TABS.find(({ id }) => id === tab)?.exampleData && (
          <ExampleDataBanner />
        )}
        {tab === "tavle" && <Board />}
        {tab === "kunnskap" && <KnowledgeTab />}
        {tab === "info" && <InfoTab />}
        {tab === "sporsmal" && <QuestionsPage />}
        {tab === "lag" && <TeamPage />}
      </main>

      <footer className={styles.footer}>
        <div className={`container ${styles.footerInner}`}>
          <span>Pilot v0.1 · Demokratiløftet</span>
          <PdsStatus />
        </div>
      </footer>

      {SHOW_PLACEHOLDERS && <DemoBar />}
    </>
  );
}
