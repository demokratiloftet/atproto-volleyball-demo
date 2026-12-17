// Connects the "Praktisk info" page to its data: the event's info cards from
// the PDS, through the server's /api/info and atproto-info's useInfoForContext,
// which filters them by role and groups them into sections.

import type { InfoCard } from "atproto-info";
import { type LoadInfoCards, useInfoForContext } from "atproto-info/client";
import { roleLabel } from "../roles.ts";
import { InfoPage } from "./InfoPage.tsx";
import type { InfoResponse } from "../../server/api.ts";
import { EVENT_CONTEXT } from "../../server/event.ts";

const SECTION_ORDER = [
  "Arena og adkomst",
  "På arenaen",
  "Fasiliteter for din rolle",
];

const loadInfoCards: LoadInfoCards = async (context, signal) => {
  const res = await fetch(`/api/info?context=${encodeURIComponent(context)}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(
      `Failed to load info cards: ${res.status} ${res.statusText}`,
    );
  }
  const data: InfoResponse = await res.json();
  return data;
};

/**
 * The text a card's "Kopier adresse" button copies. The cards have no address
 * field, so a card with a "Kart" link is taken to be a place, and its
 * description its address.
 */
function addressOf(card: InfoCard): string | undefined {
  const { links, description } = card.value;
  const isPlace = links?.some((link) => link.label === "Kart") ?? false;
  return isPlace ? description : undefined;
}

// Role filtering is disabled until NIF roles land (LOFT-247). Audience-
// restricted cards are hidden; everyone sees what is for everyone.
const hasNoRole = () => false;

export function InfoTab() {
  const { sections, loading, error } = useInfoForContext(EVENT_CONTEXT, {
    load: loadInfoCards,
    hasRole: hasNoRole,
    sectionOrder: SECTION_ORDER,
  });

  return (
    <InfoPage
      sections={sections}
      loading={loading}
      error={error !== undefined}
      roleLabel={roleLabel}
      addressOf={addressOf}
    />
  );
}
