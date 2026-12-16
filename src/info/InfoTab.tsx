// Connects the "Praktisk info" page to its data: the event's info cards from
// the PDS, through the server's /api/info and atproto-info's useInfoForContext,
// which filters them by role and groups them into sections.

import { type LoadInfoCards, useInfoForContext } from "atproto-info/client";
import { roleLabel } from "../roles.ts";
import { useMe } from "../useMe.ts";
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

export function InfoTab() {
  const me = useMe();
  const { sections, loading, error } = useInfoForContext(EVENT_CONTEXT, {
    load: loadInfoCards,
    hasRole: (role) => role === me?.role,
    sectionOrder: SECTION_ORDER,
  });

  return (
    <InfoPage
      sections={sections}
      loading={loading}
      error={error !== undefined}
      roleLabel={roleLabel}
    />
  );
}
