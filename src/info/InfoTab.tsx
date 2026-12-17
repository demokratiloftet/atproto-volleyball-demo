// Connects the "Praktisk info" page to its data: the event's info cards from
// the PDS, through the server's /api/info and atproto-info's useInfoForContext,
// which filters them by role and groups them into sections.

import type { InfoCard, InfoSection } from "atproto-info";
import { type LoadInfoCards, useInfoForContext } from "atproto-info/client";
import { useDemo } from "../demo/DemoContext.tsx";
import { roleLabel } from "../demo/roles.ts";
import type { Loadable } from "../ui/loadable.ts";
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
 * Puts the cards meant for the viewer's role in a section of their own at the
 * top, so a player finds Fysio and Garderober without reading every section.
 * Sections left empty are dropped.
 */
function viewerFirst(sections: InfoSection[], role: string): InfoSection[] {
  const isForViewer = (card: InfoCard) =>
    card.value.audience?.includes(role) ?? false;
  const mine = sections.flatMap(({ cards }) => cards.filter(isForViewer));
  if (mine.length === 0) return sections;
  const rest = sections
    .map(({ section, cards }) => ({
      section,
      cards: cards.filter((card) => !isForViewer(card)),
    }))
    .filter(({ cards }) => cards.length > 0);
  return [
    { section: `For deg som ${roleLabel(role).toLowerCase()}`, cards: mine },
    ...rest,
  ];
}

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
  const demo = useDemo();
  const { sections, loading, error } = useInfoForContext(EVENT_CONTEXT, {
    load: loadInfoCards,
    hasRole: demo.hasRole,
    sectionOrder: SECTION_ORDER,
  });

  const real: Loadable<InfoSection[]> = loading
    ? { status: "loading" }
    : error !== undefined
      ? { status: "error" }
      : { status: "ready", data: sections };

  // The demo bar's "Tilstand" can still force a state. Example data does not
  // apply: these cards always come from the PDS.
  const state = demo.override(real, []);

  return (
    <InfoPage
      sections={
        state.status === "ready" ? viewerFirst(state.data, demo.role) : []
      }
      loading={state.status === "loading"}
      error={state.status === "error"}
      roleLabel={roleLabel}
      addressOf={addressOf}
    />
  );
}
