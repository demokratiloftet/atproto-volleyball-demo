import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type PdsState = "loading" | "available" | "unavailable" | "not-configured";

function App() {
  const [pds, setPds] = useState<PdsState>("loading");
  const [announcements, setAnnouncements] = useState<
    { uri: string; text: string; createdAt: string }[] | null
  >(null);

  useEffect(() => {
    fetch("/api/announcements")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setAnnouncements)
      .catch(() => setAnnouncements([]));
  }, []);

  useEffect(() => {
    fetch("/api/pds")
      .then((r) => r.json())
      .then((data) => {
        if (!data.configured) setPds("not-configured");
        else setPds(data.available ? "available" : "unavailable");
      })
      .catch(() => setPds("unavailable"));
  }, []);

  return (
    <main>
      <h1>AT Protocol starter</h1>
      <p>
        Your app is running. Edit <code>src/main.tsx</code> to get started.
      </p>
      <p className="status">
        PDS: <strong>{pds}</strong>
      </p>{" "}
      <h2>Kunngjøringer</h2>
      {announcements === null ? (
        <p>Laster…</p>
      ) : announcements.length === 0 ? (
        <p>Ingen kunngjøringer ennå.</p>
      ) : (
        <ul>
          {announcements.map((a) => (
            <li key={a.uri}>
              <p>{a.text}</p>
              <small>{new Date(a.createdAt).toLocaleString("nb-NO")}</small>
            </li>
          ))}
        </ul>
      )}
      {pds === "not-configured" && (
        <p className="hint">
          Set <code>PDS_URL</code> in <code>.env</code> to connect to a Personal
          Data Server.
        </p>
      )}
    </main>
  );
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
