// The "Praktisk info" page. It only draws what it is given: where the sections
// come from (atproto-info's useInfoForContext, LOFT-166) is decided by the caller.
//
// The prop types describe only what this page reads. atproto-info's
// `InfoSection[]` has this shape, so it can be passed in directly once the
// package is installed, and these types can then be replaced by its own.

import { Notice, PageHeader } from "../ui/Page.tsx";
import styles from "./InfoPage.module.css";

type Fact = { label: string; value: string };
type Link = { label: string; url: string };

type Card = {
  uri: string;
  value: {
    title: string;
    description?: string;
    facts?: Fact[];
    links?: Link[];
    audience?: string[];
  };
};

export type InfoSection = { section: string; cards: Card[] };

type Props = {
  sections: InfoSection[];
  loading?: boolean;
  error?: boolean;
  /** Turns a role name from a card's `audience` into a label for the role tag. */
  roleLabel?: (role: string) => string;
};

export function InfoPage({
  sections,
  loading = false,
  error = false,
  roleLabel = (role) => role,
}: Props) {
  return (
    <section>
      <PageHeader
        title="Praktisk informasjon"
        intro="Adkomst, fasiliteter og praktiske opplysninger."
      />

      {loading ? (
        <Notice>Laster…</Notice>
      ) : error ? (
        <Notice>
          Kunne ikke hente praktisk informasjon. Prøv igjen senere.
        </Notice>
      ) : sections.length === 0 ? (
        <Notice>Ingen praktisk informasjon ennå.</Notice>
      ) : (
        sections.map(({ section, cards }) => (
          <section key={section} className={styles.group}>
            <h3 className={styles.groupHead}>{section}</h3>
            <div className={styles.grid}>
              {cards.map((card) => (
                <InfoCard key={card.uri} card={card} roleLabel={roleLabel} />
              ))}
            </div>
          </section>
        ))
      )}
    </section>
  );
}

function InfoCard({
  card: { value },
  roleLabel,
}: {
  card: Card;
  roleLabel: (role: string) => string;
}) {
  const { title, description, facts, links, audience } = value;
  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <h4 className={styles.cardTitle}>{title}</h4>
        {audience !== undefined && audience.length > 0 && (
          <span className={styles.roleTag}>
            Kun for {audience.map(roleLabel).join(", ").toLowerCase()}
          </span>
        )}
      </div>

      {description !== undefined && (
        <p className={styles.lede}>{description}</p>
      )}

      {facts !== undefined && facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map(({ label, value }, i) => (
            <div key={i} className={styles.fact}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {links !== undefined && links.length > 0 && (
        <div className={styles.links}>
          {links.map(({ label, url }, i) => (
            <a
              key={i}
              href={url}
              className={styles.link}
              target="_blank"
              rel="noopener noreferrer"
            >
              {label}
              <span className="visually-hidden"> (åpnes i ny fane)</span>
            </a>
          ))}
        </div>
      )}
    </article>
  );
}
