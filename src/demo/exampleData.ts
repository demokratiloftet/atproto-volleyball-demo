// Example content for reviewing the design before real data exists. All names,
// teams and messages are made up. Shapes match what the real data will have.
// "Praktisk info" has none: it shows info cards from the PDS (see `pnpm seed`).
//
// No phone numbers or passwords, even made-up ones: posts are public records
// in a PDS, readable by anyone, whoever the app shows them to.

import type { Post, Profile } from "atproto-posts";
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

// --- Kunnskapsbasen -------------------------------------------------------

/**
 * Posts in the knowledge base. Real records live in each author's PDS repo;
 * here they are shaped as if already read, so the design can be reviewed
 * before the compose flow exists.
 *
 * Example images use an `example:` prefix on the blob ref. The UI treats
 * these as static files under `/examples/`, since a mock repo has no real
 * blob to fetch. Real posts use a normal blob CID.
 */
function knowledgePost(
  author: string,
  value: Omit<Post["value"], "$type" | "context">,
): Post {
  return {
    uri: uri(),
    author,
    value: {
      $type: "no.demokratiloftet.post.message",
      context: "knowledge-base",
      ...value,
    },
  };
}

function exampleImage(path: string, alt: string): Post["value"]["image"] {
  return {
    blob: {
      $type: "blob",
      ref: { $link: `example:${path}` },
      mimeType: "image/svg+xml",
      size: 0,
    },
    alt,
  };
}

/** Example author DIDs, so posts and display names stay in step. */
const INGRID = "did:plc:example-ingrid";
const MORTEN = "did:plc:example-morten";
const LENA = "did:plc:example-lena";
const TOBIAS = "did:plc:example-tobias";

/** Stand-in profiles for example authors, shaped like the real
 * `resolveProfiles` result so the UI treats both modes identically. */
export const exampleKnowledgeProfiles: Record<string, Profile> = {
  [INGRID]: profile(INGRID, "Ingrid Lie · Ernæringsfysiolog"),
  [MORTEN]: profile(MORTEN, "Morten Strand · Trener"),
  [LENA]: profile(LENA, "Lena Aas · Fysioterapeut"),
  [TOBIAS]: profile(TOBIAS, "Tobias Reite · Idrettspsykolog"),
};

function profile(did: string, displayName: string): Profile {
  return {
    uri: `at://${did}/app.bsky.actor.profile/self`,
    value: { displayName },
  };
}

export const exampleKnowledgePosts: Post[] = [
  knowledgePost(INGRID, {
    text: "Restitusjon starter før du dusjer. 30 minutter etter kampen bør du ha fått i deg væske og karbohydrater — kroppen fyller på glykogenlagrene mye raskere i dette vinduet. En banan og en halv liter vann holder.",
    image: exampleImage(
      "/examples/nutrition.svg",
      "Varmt gult lys over frukt på et bord.",
    ),
    createdAt: ago(45),
  }),
  knowledgePost(MORTEN, {
    text: "Hopp aldri rett ut i serve-trening. 5 minutter lett løp og dynamisk tøyning av hofter og skuldre først — det reduserer skaderisiko og gir bedre serve fra første ball.",
    createdAt: ago(180),
  }),
  knowledgePost(LENA, {
    text: "Smerter i kneet etter mange hopp? Is i 10 minutter, elevasjon, og snakk med fysio før neste kamp. Å spille gjennom akutt smerte er den dyreste snarveien som finnes.",
    image: exampleImage(
      "/examples/recovery.svg",
      "Rolige blå toner som assosieres med restitusjon.",
    ),
    createdAt: ago(60 * 5),
  }),
  knowledgePost(INGRID, {
    text: "Mellom kampene slår en banan og et glass vann energidrikk hver gang. Fruktsukker og kalium gir rask energi uten å overbelaste magen.",
    createdAt: ago(60 * 10),
  }),
  knowledgePost(TOBIAS, {
    text: "Nervøs før finalen? Pust inn i fire, hold i fire, pust ut i seks. Tre runder før oppkast så faller pulsen og hodet klarner. Kroppen vet ikke forskjell på trening og konkurranse — det er du som bestemmer det.",
    image: exampleImage(
      "/examples/mindset.svg",
      "Rolige konsentriske sirkler som symboliserer fokus.",
    ),
    createdAt: ago(60 * 24),
  }),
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
