// Writes example info cards, posts and a profile to a local PDS as the
// organiser (alice.test), and makes the team's message board when a team
// group is configured (GROUP).
//
//   pnpm seed
//
// Reads PDS_URL, PDS_IDENTIFIER and PDS_APP_PASSWORD from .env. Only runs
// against a local PDS (atproto-sandbox), so made-up content can never end up
// in a real one. Safe to run again: each record has a fixed key, so it is
// updated rather than written twice. atproto-sandbox loses its records when
// it restarts; run this again afterwards.

import { readFileSync } from "node:fs";
import { INFO_CARD_COLLECTION } from "atproto-info";
import { atprotoClient } from "../server/atproto.ts";
import { EVENT_CONTEXT } from "../server/event.ts";
import { exampleInfo } from "./fixtures/infoCards.ts";
import { examplePosts, type SeedPost } from "./fixtures/posts.ts";
import { seedTeamBoard } from "./team-board.ts";

const POST_COLLECTION = "no.demokratiloftet.post.message";
const PROFILE_COLLECTION = "app.bsky.actor.profile";
const PROFILE_RKEY = "self";
const DISPLAY_NAME = "Alice Arrangør";

// Hosts that reach a PDS on this machine: directly, or from inside a container.
const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "host.docker.internal",
]);

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}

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

function infoCardRecords(createdAt: string) {
  return exampleInfo.flatMap(({ section, cards }) =>
    cards.map((value, index) => ({
      rkey: recordKey(value.title),
      record: {
        $type: INFO_CARD_COLLECTION,
        context: EVENT_CONTEXT,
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

  const client = atprotoClient(pdsUrl);
  const session = await client.rpc("com.atproto.server.createSession", {
    identifier,
    password,
  });

  const infoCards = infoCardRecords(new Date().toISOString());
  const keys = infoCards.map(({ rkey }) => rkey);
  const duplicate = keys.find((key, i) => keys.indexOf(key) !== i);
  if (duplicate !== undefined) {
    throw new Error(`Two cards would get the record key "${duplicate}".`);
  }

  for (const { rkey, record } of infoCards) {
    await client.rpc(
      "com.atproto.repo.putRecord",
      { repo: session.did, collection: INFO_CARD_COLLECTION, rkey, record },
      session,
    );
    console.log(`  ${record.section} / ${record.title}  (${rkey})`);
  }
  console.log(
    `Wrote ${infoCards.length} info cards for "${EVENT_CONTEXT}" to ${identifier}.`,
  );

  await client.rpc(
    "com.atproto.repo.putRecord",
    {
      repo: session.did,
      collection: PROFILE_COLLECTION,
      rkey: PROFILE_RKEY,
      record: { $type: PROFILE_COLLECTION, displayName: DISPLAY_NAME },
    },
    session,
  );
  console.log(`  profile / ${DISPLAY_NAME}`);

  const now = Date.now();
  for (const post of examplePosts) {
    const image = post.image
      ? await uploadBlob(pdsUrl, session.accessJwt, post.image)
      : undefined;
    await client.rpc(
      "com.atproto.repo.putRecord",
      {
        repo: session.did,
        collection: POST_COLLECTION,
        rkey: post.rkey,
        record: {
          $type: POST_COLLECTION,
          context: post.context,
          text: post.text,
          ...(image ? { image } : {}),
          createdAt: new Date(now - post.ageMinutes * 60_000).toISOString(),
        },
      },
      session,
    );
    console.log(
      `  post / ${post.context} / ${post.rkey}${image ? " (+image)" : ""}`,
    );
  }
  console.log(`Wrote ${examplePosts.length} posts to ${identifier}.`);

  await seedTeamBoard(pdsUrl, session.accessJwt);
}

/** Uploads bytes to `com.atproto.repo.uploadBlob` and returns the image
 *  record shape used by `no.demokratiloftet.post.message`. */
async function uploadBlob(
  pdsUrl: string,
  accessJwt: string,
  spec: NonNullable<SeedPost["image"]>,
): Promise<{ blob: unknown; alt: string }> {
  const body = readFileSync(spec.file);
  const res = await fetch(`${pdsUrl}/xrpc/com.atproto.repo.uploadBlob`, {
    method: "POST",
    headers: {
      "Content-Type": spec.mimeType,
      Authorization: `Bearer ${accessJwt}`,
    },
    body,
  });
  if (!res.ok) {
    throw new Error(
      `uploadBlob failed for ${spec.file}: ${res.status} ${await res.text()}`,
    );
  }
  const { blob } = (await res.json()) as { blob: unknown };
  return { blob, alt: spec.alt };
}

main().catch((error: unknown) => {
  console.error(
    `Seeding failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
