// The "Praktisk info" page. It only draws the sections it is given: `InfoTab`
// gets them from atproto-info's `useInfoForContext`, already filtered by role
// and grouped.

import { Button, Card, Heading, Paragraph } from "@digdir/designsystemet-react";
import { useState } from "react";
import type { InfoCard as InfoCardData, InfoSection } from "atproto-info";
import { Notice, PageHeader, Tag } from "../ui/Page.tsx";
import styles from "./InfoPage.module.css";

type Props = {
  sections: InfoSection[];
  loading?: boolean;
  error?: boolean;
  /** Turns a role name from a card's `audience` into a label for the role tag. */
  roleLabel?: (role: string) => string;
  /** The address a card's "Kopier adresse" button copies, if it has one. */
  addressOf?: (card: InfoCardData) => string | undefined;
};

export function InfoPage({
  sections,
  loading = false,
  error = false,
  roleLabel = (role) => role,
  addressOf = () => undefined,
}: Props) {
  return (
    <section>
      <PageHeader
        title="Praktisk informasjon"
        intro="Adkomst, fasiliteter og praktiske opplysninger."
      />

      {loading ? (
        <Notice kind="loading">Henter praktisk informasjon…</Notice>
      ) : error ? (
        <Notice kind="error">Kunne ikke hente praktisk informasjon</Notice>
      ) : sections.length === 0 ? (
        <Notice kind="empty">Ingen praktisk informasjon ennå.</Notice>
      ) : (
        sections.map(({ section, cards }) => (
          <section key={section} className={styles.group}>
            <Heading level={3} data-size="xs" className={styles.groupHead}>
              {section}
            </Heading>
            <div className={styles.grid}>
              {cards.map((card) => (
                <InfoCard
                  key={card.uri}
                  card={card}
                  roleLabel={roleLabel}
                  address={addressOf(card)}
                />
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
  address,
}: {
  card: InfoCardData;
  roleLabel: (role: string) => string;
  address: string | undefined;
}) {
  const { title, description, facts, links, audience } = value;
  return (
    <Card asChild className={styles.card}>
      <article>
        <div className={styles.cardHead}>
          <Heading level={4} data-size="2xs">
            {title}
          </Heading>
          {audience !== undefined && audience.length > 0 && (
            <Tag>
              Kun for {audience.map(roleLabel).join(", ").toLowerCase()}
            </Tag>
          )}
        </div>

        {description !== undefined && (
          <Paragraph className={styles.lede}>{description}</Paragraph>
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

        {((links !== undefined && links.length > 0) ||
          address !== undefined) && (
          <div className={styles.links}>
            {(links ?? []).map(({ label, url }, i) => (
              <Button
                key={i}
                asChild
                variant="secondary"
                data-color="accent"
                data-size="sm"
              >
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {label}
                  <span className="visually-hidden"> (åpnes i ny fane)</span>
                </a>
              </Button>
            ))}
            {address !== undefined && <CopyButton text={address} />}
          </div>
        )}
      </article>
    </Card>
  );
}

/** Copies `text`, for pasting an address into a taxi or maps app. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard access (an old browser, or not https): the address is
      // still on the card to copy by hand.
    }
  };
  return (
    <>
      <Button
        variant="secondary"
        data-color="accent"
        data-size="sm"
        onClick={copy}
      >
        {copied ? "Kopiert" : "Kopier adresse"}
      </Button>
      <span className="visually-hidden" aria-live="polite">
        {copied ? "Adressen er kopiert" : ""}
      </span>
    </>
  );
}
