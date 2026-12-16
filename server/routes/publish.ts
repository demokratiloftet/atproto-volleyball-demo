// Publishes a board post as the logged-in user, through their OAuth session
// with the PDS. Server verifies the user is the configured admin before
// writing — the frontend also hides the UI, but defence in depth matters.
//
// Temporary flow until proper publishing permissions exist (role models for
// the knowledge base, lagleder/trener for team spaces, etc.).

import type { AuthContext } from "atproto-identity";
import { BOARD_CONTEXT } from "./announcements.ts";

const POST_COLLECTION = "no.demokratiloftet.post.message";

export type PublishResult = { uri: string };

/**
 * Writes a board post record to the user's own PDS repo via their OAuth
 * session. Caller must have already verified the user is the admin.
 */
export async function publishBoardPost(
  auth: AuthContext,
  did: string,
  text: string,
): Promise<PublishResult> {
  const session = await auth.atproto.client.restore(did);
  const rkey = Date.now().toString(36);
  const body = {
    repo: did,
    collection: POST_COLLECTION,
    rkey,
    record: {
      $type: POST_COLLECTION,
      context: BOARD_CONTEXT,
      text,
      createdAt: new Date().toISOString(),
    },
  };
  const response = await session.fetchHandler(
    "/xrpc/com.atproto.repo.putRecord",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`PDS putRecord failed: ${response.status} ${detail}`);
  }
  const parsed = (await response.json()) as { uri: string };
  return { uri: parsed.uri };
}
