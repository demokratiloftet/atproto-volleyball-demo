// Example content for reviewing the design before real data exists. All names,
// teams and messages are made up. Shapes match what the real data will have:
// info cards are atproto-info's `InfoSection`s.
//
// No phone numbers or passwords, even made-up ones: info cards and posts are
// public records in a PDS, readable by anyone, whoever the app shows them to.

import type { BoardItem } from "../board/Board.tsx";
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

// Shared with the seed script, which writes the same cards to the PDS.
export { exampleInfo } from "./infoCards.ts";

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
