// Connects the "Praktisk info" page to its data: the event's info cards from
// the PDS, through the server's /api/info and atproto-info's useInfoForContext,
// which filters them by role and groups them into sections.

import type { InfoCard } from "atproto-info";
import { type LoadInfoCards, useInfoForContext } from "atproto-info/client";
import { useGrants } from "atproto-roles/client";
import { currentRoles, roleLabel } from "../roles.ts";
import { reportSignedOut, useAuth } from "../user/auth.tsx";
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
  if (res.status === 401) reportSignedOut();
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

export function InfoTab() {
  const { grants } = useGrants();
  const { state: auth } = useAuth();
  // Only roles held now: an expired grant neither shows a card nor says
  // "For deg som …".
  const viewerRoles = currentRoles(
    grants,
    auth.kind === "signed-in" ? auth.did : undefined,
  );
  const { sections, loading, error } = useInfoForContext(EVENT_CONTEXT, {
    load: loadInfoCards,
    hasRole: (role) => viewerRoles.includes(role),
    sectionOrder: SECTION_ORDER,
  });

  return (
    <InfoPage
      sections={sections}
      loading={loading}
      error={error !== undefined}
      roleLabel={roleLabel}
      viewerRoles={viewerRoles}
      addressOf={addressOf}
    />
  );
}
