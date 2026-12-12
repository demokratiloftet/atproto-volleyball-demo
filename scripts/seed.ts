// Writes the example info cards to a local PDS, as the organiser.
//
//   pnpm seed
//
// Reads PDS_URL, PDS_IDENTIFIER and PDS_APP_PASSWORD from .env. Only runs
// against a local PDS (atproto-sandbox), so made-up content can never end up
// in a real one. Safe to run again: each card has a fixed record key, so it is
// updated rather than written twice. atproto-sandbox loses its records when it
// restarts; run this again afterwards.

import { atprotoClient } from "../server/atproto.ts";
import { exampleInfo } from "../src/demo/infoCards.ts";

// Must match atproto-info's INFO_CARD_COLLECTION. Import it from atproto-info
// once the demo app can install the package (LOFT-204).
const INFO_CARD_COLLECTION = "no.demokratiloftet.info.card";

// Which event the cards belong to. The app must ask for the same context.
const CONTEXT = "nm-regionlag-volleyball-2027";

// Hosts that reach a PDS on this machine: directly, or from inside a container.
const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "host.docker.internal",
]);

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. See .env.example.`);
  }
  return value;
}

/**
 * A record key from a title: "Mat og drikke" becomes "mat-og-drikke".
 * Record keys may only contain letters, digits and a few symbols.
 */
function recordKey(title: string): string {
  return title
    .toLowerCase()
    .replaceAll("æ", "ae")
    .replaceAll("ø", "o")
    .replaceAll("å", "a")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 64)
    .replace(/^-|-$/g, "");
}

/** The cards as records, each with the record key it is written under. */
function infoCardRecords(createdAt: string) {
  return exampleInfo.flatMap(({ section, cards }) =>
    cards.map(({ value }, index) => ({
      rkey: recordKey(value.title),
      record: {
        $type: INFO_CARD_COLLECTION,
        context: CONTEXT,
        section,
        order: index + 1,
        ...value,
        createdAt,
      },
    })),
  );
}

async function main() {
  const pdsUrl = requireEnv("PDS_URL");
  const identifier = requireEnv("PDS_IDENTIFIER");
  const password = requireEnv("PDS_APP_PASSWORD");

  const host = new URL(pdsUrl).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(
      `Refusing to seed ${host}: the seed script only writes to a local PDS.`,
    );
  }

  const records = infoCardRecords(new Date().toISOString());
  const keys = records.map(({ rkey }) => rkey);
  const duplicate = keys.find((key, i) => keys.indexOf(key) !== i);
  if (duplicate !== undefined) {
    throw new Error(`Two cards would get the record key "${duplicate}".`);
  }

  const client = atprotoClient(pdsUrl);
  const session = await client.rpc("com.atproto.server.createSession", {
    identifier,
    password,
  });

  for (const { rkey, record } of records) {
    await client.rpc(
      "com.atproto.repo.putRecord",
      { repo: session.did, collection: INFO_CARD_COLLECTION, rkey, record },
      session,
    );
    console.log(`  ${record.section} / ${record.title}  (${rkey})`);
  }

  console.log(
    `Wrote ${records.length} info cards for "${CONTEXT}" to ${identifier} (${session.did}).`,
  );
}

main().catch((error: unknown) => {
  console.error(
    `Seeding failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
