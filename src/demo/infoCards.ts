// The example info cards, shared by the app's example data and the seed
// script (`pnpm seed`), which writes them to a local PDS. All content is made
// up. No imports, so the seed script can use this file outside the browser.
//
// The shape is atproto-info's `InfoSection`: once LOFT-204 connects
// "Praktisk info" to the PDS, the app shows the seeded cards instead, and this
// file is only used by the seed script.

export type ExampleInfoCard = {
  title: string;
  description?: string;
  facts?: { label: string; value: string }[];
  links?: { label: string; url: string }[];
  /** Roles the card is for. Missing means everyone. */
  audience?: string[];
};

export type ExampleInfoSection = {
  section: string;
  cards: { uri: string; value: ExampleInfoCard }[];
};

let count = 0;
function card(value: ExampleInfoCard) {
  count += 1;
  return { uri: `at://did:plc:example/example.info/${count}`, value };
}

export const exampleInfo: ExampleInfoSection[] = [
  {
    section: "Arena og adkomst",
    cards: [
      card({
        title: "Fjellhamarhallen",
        description: "Fjellhamarveien 70, 1472 Lørenskog",
        facts: [
          { label: "Åpent", value: "Fre–lør 08–22 · søn 08–18" },
          {
            label: "Inngang",
            value: "Hovedinngang vest · billettsjekk ved inngang A",
          },
        ],
        links: [
          { label: "Kart", url: "https://example.org/kart" },
          { label: "Plantegning", url: "https://example.org/plantegning" },
        ],
      }),
      card({
        title: "Transport",
        description: "Kollektivtransport anbefales – begrenset parkering.",
        facts: [
          { label: "Tog", value: "L1 til Fjellhamar · 5 min gange" },
          { label: "Buss", value: "Rute 100/110 · stopp «Fjellhamar skole»" },
          { label: "Sykkel", value: "Sykkelparkering ved inngang B" },
        ],
        links: [
          { label: "Ruteplanlegger", url: "https://example.org/reiseplan" },
        ],
      }),
      card({
        title: "Parkering",
        description: "Om lag 40 plasser – ofte fullt før kl. 09:00.",
        facts: [
          { label: "Pris", value: "Gratis i 2 timer, deretter 30 kr/t" },
          { label: "HC", value: "4 reserverte plasser ved inngang A" },
          {
            label: "Alternativ",
            value: "Innfartsparkering ved Fjellhamar stasjon",
          },
        ],
      }),
    ],
  },
  {
    section: "På arenaen",
    cards: [
      card({
        title: "Mat og drikke",
        description: "Kiosk i foajeen.",
        facts: [
          { label: "Åpent", value: "08:30–21:00" },
          { label: "Varmmat", value: "11:00–14:00" },
          { label: "Betaling", value: "Vipps og kort – ikke kontanter" },
          { label: "Allergier", value: "Glutenfritt og vegetar" },
        ],
      }),
      card({
        title: "Fysio og førstehjelp",
        description: "Medisinsk støtte hele arrangementet.",
        facts: [
          { label: "Fysio", value: "Rom 110 · 08–19 · drop-in" },
          { label: "Førstehjelp", value: "Inngang B · hele dagen" },
          { label: "Kontakt", value: "Medisinsk ansvarlig i sekretariatet" },
        ],
        audience: ["spiller", "trener", "dommer"],
      }),
      card({
        title: "Trådløst nett",
        facts: [
          { label: "Nettverk", value: "Fjellhamar-Gjest" },
          { label: "Passord", value: "Står på oppslag ved inngangene" },
        ],
      }),
      card({
        title: "Sekretariat og hittegods",
        facts: [
          { label: "Hvor", value: "Ved siden av hovedinngangen" },
          { label: "Åpent", value: "Hele arrangementet" },
        ],
      }),
    ],
  },
  {
    section: "Fasiliteter for din rolle",
    cards: [
      card({
        title: "Garderober",
        facts: [
          { label: "Hvor", value: "Garderobe A–D i kjelleren" },
          { label: "Nøkkel", value: "Hentes av lagleder i sekretariatet" },
          { label: "Verdisaker", value: "Låsbare skap mot depositum" },
        ],
        audience: ["spiller", "trener"],
      }),
      card({
        title:
          "Informasjon til lagledere om innsjekk, akkreditering og utdeling av nøkler",
        description:
          "Lagleder sjekker inn laget i sekretariatet før første kamp, henter akkreditering for alle spillere og støtteapparat, og kvitterer for garderobenøkkel. Nøkkelen leveres tilbake etter siste kamp.",
        audience: ["trener"],
      }),
      card({
        title: "Dommerrom",
        description: "Rom 204, 2. etasje.",
        facts: [
          { label: "Åpent", value: "07:30–22:00" },
          { label: "Dommermøte", value: "Daglig kl. 08:30" },
        ],
        audience: ["dommer"],
      }),
      card({
        title: "Driftssentral",
        description: "Rom 101 – bemannet hele arrangementet.",
        facts: [
          { label: "Radiokanal", value: "Kanal 3" },
          { label: "Kontakt", value: "Driftsleder på radio" },
        ],
        audience: ["arrangor"],
      }),
    ],
  },
];
