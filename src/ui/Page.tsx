// Small building blocks shared by the tab pages.
import type { ReactNode } from "react";
import styles from "./Page.module.css";

/** The heading and short introduction at the top of a tab. */
export function PageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <div className={styles.header}>
      <h2>{title}</h2>
      <p className={styles.intro}>{intro}</p>
    </div>
  );
}

/** A message in place of content: loading, empty or an error. */
export function Notice({ children }: { children: ReactNode }) {
  return <p className={styles.notice}>{children}</p>;
}
