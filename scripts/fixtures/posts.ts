// Example posts that `pnpm seed` writes to a local PDS as the organiser.
// Minimal — just enough to verify the end-to-end flow from PDS to UI.
//
// No phone numbers or passwords, even made-up ones: posts are public records
// in a PDS, readable by anyone, whoever the app shows them to.

export type SeedPost = {
  /** Record key under which the post is written (fixed so re-runs update). */
  rkey: string;
  /** `board` or `knowledge-base`. */
  context: "board" | "knowledge-base";
  text: string;
  /** Minutes before now, so timestamps look recent. */
  ageMinutes: number;
  /** Optional image attachment. Path is relative to the repo root. */
  image?: { file: string; alt: string; mimeType: string };
};

export const examplePosts: SeedPost[] = [
  {
    rkey: "velkommen",
    context: "board",
    ageMinutes: 300,
    text: "Velkommen til NM Regionlag 2027! Dørene åpner 08:00 alle dager.",
  },
  {
    rkey: "bane-2-forsinket",
    context: "board",
    ageMinutes: 13,
    text: "Bane 2 er forsinket med 20 minutter. Region Øst – Region Vest starter 11:20.",
  },
  {
    rkey: "mat-i-foajeen",
    context: "board",
    ageMinutes: 120,
    text: "Kiosken åpner 08:30. Vipps og kort, ikke kontanter.",
  },
  {
    rkey: "restitusjon",
    context: "knowledge-base",
    ageMinutes: 45,
    text: "Restitusjon starter før du dusjer. 30 minutter etter kampen bør du ha fått i deg væske og karbohydrater — glykogenlagrene fylles raskere i dette vinduet.",
    image: {
      file: "scripts/fixtures/images/nutrition.svg",
      alt: "Varmt gult lys over frukt på et bord.",
      mimeType: "image/svg+xml",
    },
  },
  {
    rkey: "oppvarming",
    context: "knowledge-base",
    ageMinutes: 180,
    text: "Hopp aldri rett ut i serve-trening. 5 minutter lett løp og dynamisk tøyning av hofter og skuldre først.",
  },
  {
    rkey: "pust-for-finalen",
    context: "knowledge-base",
    ageMinutes: 60 * 10,
    text: "Nervøs før finalen? Pust inn i fire, hold i fire, pust ut i seks. Tre runder og pulsen faller.",
  },
];
