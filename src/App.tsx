import { useEffect, useRef, useState } from "react";
import { Board } from "./board/Board.tsx";
import { InfoTab } from "./info/InfoTab.tsx";
import { KnowledgeTab } from "./knowledge/KnowledgeTab.tsx";
import { PdsStatus } from "./PdsStatus.tsx";
import { TeamPage } from "./team/TeamPage.tsx";
import { UserMenu } from "./user/UserMenu.tsx";
import { SignInPage } from "./user/SignInPage.tsx";
import { useAuth } from "./user/auth.tsx";
import { Notice } from "./ui/Page.tsx";
import { BellIcon, BookIcon, InfoIcon, UsersIcon } from "./ui/icons.tsx";
import { Alert, Heading } from "@digdir/designsystemet-react";
import { useOnline } from "./ui/live.ts";
import { type Watched, useUnseenTabs } from "./unseen-tabs.ts";
import styles from "./App.module.css";

// On phones the tabs are a bar at the bottom of the screen, with an icon and
// the short label, so all four fit and are in reach of a thumb.
const TABS = [
  { id: "tavle", label: "Oppslagstavle", short: "Tavle", Icon: BellIcon },
  { id: "info", label: "Praktisk info", short: "Info", Icon: InfoIcon },
  {
    id: "kunnskap",
    label: "Kunnskapsbasen",
    short: "Kunnskap",
    Icon: BookIcon,
  },
  { id: "lag", label: "Mitt lag", short: "Mitt lag", Icon: UsersIcon },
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
  const online = useOnline();
  const { state: auth } = useAuth();
  const unseen = useUnseenTabs(
    auth.kind === "signed-in" ? auth.did : undefined,
    tab,
  );

  useEffect(() => {
    const onHashChange = () => setPlace(placeFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // A new tab starts at its top. The browser only changes the hash, so it would
  // otherwise keep the old tab's scroll position.
  const place = detail === undefined ? tab : `${tab}/${detail}`;
  const shown = useRef(place);
  useEffect(() => {
    if (shown.current === place) return;
    shown.current = place;
    window.scrollTo(0, 0);
  }, [place]);

  // The app is closed (LOFT-261): every tab needs a login. Until we know who
  // this is, nothing is drawn, so the tabs never flash up for someone who then
  // has to log in.
  if (auth.kind === "loading") {
    return (
      <main className={`container ${styles.main}`}>
        <Notice kind="loading">Laster…</Notice>
      </main>
    );
  }
  if (auth.kind === "anonymous" || auth.kind === "onboarding") {
    return (
      <>
        <SignInPage />
        <Footer />
      </>
    );
  }

  return (
    <>
      {/* Navy header. The dark colour scheme gives the buttons
          and text in it light colours that read on navy. */}
      <header className={styles.header} data-color-scheme="dark">
        <div className={`container ${styles.headerInner}`}>
          <div>
            <p className={styles.eyebrow}>Norgesmesterskap</p>
            <Heading level={1} data-size="sm" className={styles.title}>
              NM Regionlag <span className={styles.titleLong}>Volleyball </span>
              2027
            </Heading>
          </div>
          <UserMenu />
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Seksjoner">
        <ul className={`container ${styles.tabList}`}>
          {TABS.map(({ id, label, short, Icon }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={tab === id ? "page" : undefined}
                className={styles.tab}
              >
                <Icon className={styles.tabIcon} />
                <span className={styles.tabLabel}>{label}</span>
                {/* Only one label is displayed, so only it is read out. */}
                <span className={styles.tabShort}>{short}</span>
                {unseen[id as Watched] && (
                  <>
                    <span className={styles.newDot} aria-hidden="true" />
                    <span className="visually-hidden">, nye beskjeder</span>
                  </>
                )}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <main className={`container ${styles.main}`}>
        {!online && (
          <Alert
            role="status"
            data-color="warning"
            data-size="sm"
            className={styles.offline}
          >
            Du er frakoblet. Du ser det som sist ble hentet.
          </Alert>
        )}
        {tab === "tavle" && <Board />}
        {tab === "kunnskap" && <KnowledgeTab />}
        {tab === "info" && <InfoTab />}
        {tab === "lag" && <TeamPage chosen={detail} />}
      </main>

      <Footer />
    </>
  );
}

function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.footerInner}`}>
        <span>Pilot v0.1 · Demokratiløftet</span>
        <PdsStatus />
      </div>
    </footer>
  );
}
