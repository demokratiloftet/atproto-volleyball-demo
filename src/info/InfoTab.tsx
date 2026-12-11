// Connects the "Praktisk info" page to its data.
//
// LOFT-204 replaces the example data here with atproto-info's
// `useInfoForContext(context, { load, hasRole, sectionOrder })`, which loads,
// filters and groups the cards. Until then, the cards are filtered here with
// the same rule as atproto-info's `filterByAudience`.

import { useDemo } from "../demo/DemoContext.tsx";
import { exampleInfo } from "../demo/exampleData.ts";
import { roleLabel } from "../demo/roles.ts";
import type { Loadable } from "../ui/loadable.ts";
import { InfoPage, type InfoSection } from "./InfoPage.tsx";

// No real data source yet: without example data, the page is empty.
const NO_DATA: Loadable<InfoSection[]> = { status: "ready", data: [] };

export function InfoTab() {
  const demo = useDemo();
  const state = demo.present(NO_DATA, exampleInfo, []);

  const sections =
    state.status === "ready"
      ? state.data
          .map(({ section, cards }) => ({
            section,
            cards: cards.filter((card) => demo.canSee(card.value.audience)),
          }))
          .filter(({ cards }) => cards.length > 0)
      : [];

  return (
    <InfoPage
      sections={sections}
      loading={state.status === "loading"}
      error={state.status === "error"}
      roleLabel={roleLabel}
    />
  );
}
