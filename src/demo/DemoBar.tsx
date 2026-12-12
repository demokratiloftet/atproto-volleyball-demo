import { useDemo, type View } from "./DemoContext.tsx";
import { ROLES, isRoleId } from "./roles.ts";
import styles from "./Demo.module.css";

const VIEWS: { id: View; label: string }[] = [
  { id: "content", label: "Innhold" },
  { id: "loading", label: "Laster" },
  { id: "error", label: "Feil" },
  { id: "empty", label: "Tomt" },
];

/** Demo settings, at the bottom of the page. Only shown with placeholders. */
export function DemoBar() {
  const demo = useDemo();

  return (
    <div className={styles.bar}>
      <div className={`container ${styles.barInner}`}>
        <strong className={styles.barTitle}>Demo</strong>

        <label className={styles.control}>
          Vis som
          <select
            value={demo.role}
            onChange={(e) => {
              if (isRoleId(e.target.value))
                demo.update({ role: e.target.value });
            }}
          >
            {ROLES.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.control}>
          Tilstand
          <select
            value={demo.view}
            onChange={(e) => {
              const view = VIEWS.find((v) => v.id === e.target.value);
              if (view) demo.update({ view: view.id });
            }}
          >
            {VIEWS.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.control}>
          <input
            type="checkbox"
            checked={demo.exampleData}
            onChange={(e) => demo.update({ exampleData: e.target.checked })}
          />
          Eksempeldata
        </label>
      </div>
    </div>
  );
}

/** Says that the page shows made-up content. */
export function ExampleDataBanner() {
  const demo = useDemo();
  if (!demo.exampleData) return null;
  return (
    <p className={styles.banner}>
      <strong>Eksempeldata.</strong> Innholdet er oppdiktet og viser hvordan
      siden kan se ut. Slå det av under «Demo» nederst på siden.
    </p>
  );
}
