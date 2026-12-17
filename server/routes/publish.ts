// Publishes a board post as the logged-in user, through their OAuth session
// with the PDS. Server verifies the user is the configured admin before
// writing — the frontend also hides the UI, but defence in depth matters.
//
// Temporary flow until proper publishing permissions exist (role models for
// the knowledge base, lagleder/trener for team spaces, etc.).

import {
  writeRecord,
  uploadBlob,
  deleteRecord,
  type AuthContext,
  type BlobRef,
} from "atproto-identity";
import { BOARD_CONTEXT } from "./announcements.ts";

export const POST_COLLECTION = "no.demokratiloftet.post.message";

export type PublishResult = { uri: string };

export type BoardPostImage = { blob: BlobRef; alt: string };

/**
 * Writes a board post record to the user's own PDS repo via their OAuth
 * session. Caller must have already verified the user is the admin.
 */
export async function publishBoardPost(
  auth: AuthContext,
  did: string,
  text: string,
  image?: BoardPostImage,
): Promise<PublishResult> {
  const { uri } = await writeRecord(auth, did, {
    collection: POST_COLLECTION,
    rkey: Date.now().toString(36),
    record: {
      $type: POST_COLLECTION,
      context: BOARD_CONTEXT,
      text,
      ...(image ? { image } : {}),
      createdAt: new Date().toISOString(),
    },
  });
  return { uri };
}

/**
 * Uploads an image blob to the user's PDS so it can be attached to a board
 * post. Returns the BlobRef the caller passes back to `publishBoardPost`.
 * Caller must have already verified the user is the admin.
 */
export async function uploadBoardImage(
  auth: AuthContext,
  did: string,
  bytes: Uint8Array,
  mimeType: string,
): Promise<BlobRef> {
  const { blob } = await uploadBlob(auth, did, bytes, mimeType);
  return blob;
}

/**
 * Deletes a board post from the user's PDS repo. Caller must have already
 * verified the user is the admin and that the record lives in their repo —
 * OAuth scope would reject cross-repo deletes anyway, but we fail earlier for
 * a clearer error.
 */
export async function deleteBoardPost(
  auth: AuthContext,
  did: string,
  rkey: string,
): Promise<void> {
  await deleteRecord(auth, did, {
    collection: POST_COLLECTION,
    rkey,
  });
}
