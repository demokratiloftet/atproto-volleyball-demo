// Example content for reviewing the design before real data exists. All names,
// teams and messages are made up. Shapes match what the real data will have:
// info cards are atproto-info's `InfoSection`s.
//
// No phone numbers or passwords, even made-up ones: info cards and posts are
// public records in a PDS, readable by anyone, whoever the app shows them to.

import type { BoardItem } from "../board/Board.tsx";
import type { InfoSection } from "../info/InfoPage.tsx";
import type { Question } from "../questions/QuestionsPage.tsx";
import type { Team } from "../team/TeamPage.tsx";
import type { RoleId } from "./roles.ts";

/** A time `minutes` before now, so the example data always looks recent. */
function ago(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

let uriCount = 0;
function uri(): string {
  uriCount += 1;
  return `at://did:plc:example/example.record/${uriCount}`;
}

// --- Header --------------------------------------------------------------

/** Who the user is shown as for each role. Publikum is not logged in. */
export const exampleUsers: Partial<
  Record<RoleId, { name: string; detail: string }>
> = {
  spiller: { name: "Emma Haug", detail: "Spiller · Region Øst" },
  trener: { name: "Morten Strand", detail: "Trener · Region Øst" },
  dommer: { name: "Per Olsen", detail: "Dommer" },
  arrangor: { name: "Kari Nordmann", detail: "Arrangør" },
};

// --- Oppslagstavle ---------------------------------------------------------

export const exampleAnnouncements: BoardItem[] = [
  {
    uri: uri(),
    title: "Velkommen til NM Regionlag 2027!",
    text: "Mesterskapet arrangeres i Fjellhamarhallen 15.–17. januar. Dørene åpner kl. 08:00 alle dager.",
    author: "Arrangør",
    createdAt: ago(300),
    pinned: true,
  },
  {
    uri: uri(),
    title: "Bane 2 er forsinket med 20 minutter",
    text: "Kampen Region Øst – Region Vest starter 11:20 i stedet for 11:00 på grunn av en teknisk feil på nettet.",
    author: "Arrangør",
    createdAt: ago(13),
    important: true,
  },
  {
    uri: uri(),
    title: "Oppvarmingsplanen er oppdatert",
    text: "Oppvarmingstiden per kamp er nå 12 minutter. Se den oppdaterte planen i kampoversikten.",
    author: "Sportslig leder",
    createdAt: ago(60),
    audience: ["spiller", "trener", "dommer"],
  },
  {
    uri: uri(),
    title: "Mat og kaffe i foajeen",
    text: "Kiosken åpner 08:30. Vipps og kort – ikke kontanter.",
    author: "Arrangør",
    createdAt: ago(120),
  },
  {
    uri: uri(),
    title: "Dommermøte kl. 08:30",
    text: "Alle dommere møtes i rom 204 for gjennomgang av kampfordelingen.",
    author: "Dommeransvarlig",
    createdAt: ago(180),
    audience: ["dommer"],
  },
  {
    uri: uri(),
    title: "Frivillige: husk å sjekke inn",
    text: "Sjekk inn ved inngang C før vakten starter. Vester hentes samme sted.",
    author: "Driftsvakt",
    createdAt: ago(240),
    audience: ["arrangor"],
  },
  {
    uri: uri(),
    title: "Akkreditering for lagledere",
    text: "Lagledere henter akkreditering for hele laget i sekretariatet ved ankomst. Ta med deltakerlisten. Akkrediteringen gir adgang til garderober og spillerområdet alle dager, og må bæres synlig. Mistet akkreditering erstattes i sekretariatet.",
    author: "Arrangør",
    createdAt: ago(60 * 26),
    audience: ["trener"],
  },
];

// --- Praktisk info -----------------------------------------------------------

function card(value: InfoSection["cards"][number]["value"]) {
  return { uri: uri(), value };
}

export const exampleInfo: InfoSection[] = [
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

// --- Spørsmål og svar -------------------------------------------------------

export const exampleQuestions: Question[] = [
  {
    uri: uri(),
    text: "Blir finalene på søndag strømmet gratis?",
    askedBy: "Marthe",
    askedAt: ago(20),
    alsoWondering: 8,
  },
  {
    uri: uri(),
    text: "Når er innsjekk for juniorklassen?",
    askedBy: "Lagleder, Region Nord",
    askedAt: ago(45),
    alsoWondering: 0,
    audience: ["spiller", "trener"],
    answer: {
      text: "Innsjekk er kl. 09:00 i rom 203.",
      answeredBy: "Sportslig leder",
      answeredAt: ago(30),
    },
  },
  {
    uri: uri(),
    text: "Er det lov å ta med vannflaske inn i hallen?",
    askedBy: "Anne",
    askedAt: ago(120),
    alsoWondering: 14,
    answer: {
      text: "Ja. Det er drikkefontener ved inngang A og B.",
      answeredBy: "Arrangør",
      answeredAt: ago(60),
    },
  },
  {
    uri: uri(),
    text: "Hvor finner jeg kampprogrammet?",
    askedBy: "Jon",
    askedAt: ago(180),
    alsoWondering: 22,
    answer: {
      text: "Kampprogrammet ligger hos Profixio. Lenken finner du under Praktisk info.",
      answeredBy: "Arrangør",
      answeredAt: ago(150),
    },
  },
];

// --- Mitt lag -------------------------------------------------------------

export const exampleTeam: Team = {
  name: "Region Øst – Damer junior",
  memberCount: 18,
  messages: [
    {
      uri: uri(),
      title: "Taktikkmøte kl. 13:00 i rom 112",
      text: "Vi går gjennom servemottak før kampen mot Region Nord. Alle spillere må møte.",
      author: "Trener Morten",
      createdAt: ago(25),
      important: true,
    },
    {
      uri: uri(),
      title: "Lunsj er bestilt til 11:45",
      text: "Vi spiser i rom 108. Gi beskjed hvis du har allergier jeg ikke vet om.",
      author: "Lagleder Siri",
      createdAt: ago(60),
    },
    {
      uri: uri(),
      title: "Husk drakter og sko",
      text: "Reservedrakter ligger i bagen merket «Region Øst». Spør Siri om du mangler noe.",
      author: "Trener Morten",
      createdAt: ago(180),
    },
  ],
  members: [
    { name: "Andrea H." },
    { name: "Emma H.", isYou: "spiller" },
    { name: "Lise K." },
    { name: "Mia B." },
    { name: "Jenny E." },
    { name: "Morten S.", role: "Trener", isYou: "trener" },
    { name: "Siri L.", role: "Lagleder" },
  ],
};
