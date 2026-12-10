import { useEffect, useState } from "react";
import type { Announcement } from "../../server/api.ts";
import { Notice, PageHeader } from "../ui/Page.tsx";
import styles from "./Board.module.css";

/** Announcements from the organiser, newest first. */
export function Board() {
  const [announcements, setAnnouncements] = useState<
    Announcement[] | "error" | null
  >(null);

  useEffect(() => {
    fetch("/api/announcements")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setAnnouncements)
      .catch(() => setAnnouncements("error"));
  }, []);

  return (
    <section>
      <PageHeader
        title="Oppslagstavle"
        intro="Beskjeder fra arrangøren, nyeste først."
      />

      {announcements === null ? (
        <Notice>Laster…</Notice>
      ) : announcements === "error" ? (
        <Notice>Kunne ikke hente kunngjøringer. Prøv igjen senere.</Notice>
      ) : announcements.length === 0 ? (
        <Notice>Ingen kunngjøringer ennå.</Notice>
      ) : (
        announcements.map((a) => (
          <article key={a.uri} className={styles.post}>
            <div className={styles.meta}>
              <span className={styles.author}>Arrangør</span>
              <time dateTime={a.createdAt}>
                {new Date(a.createdAt).toLocaleString("nb-NO", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </div>
            <p className={styles.text}>{a.text}</p>
          </article>
        ))
      )}
    </section>
  );
}
