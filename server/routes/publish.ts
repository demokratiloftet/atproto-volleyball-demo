// Publishes board posts as the logged-in user, through their OAuth session
// with the PDS. Server verifies the user is the configured admin before
// writing — the frontend also hides the UI, but defence in depth matters.
//
// Temporary flow until proper publishing permissions exist (role models for
// the knowledge base, lagleder/trener for team spaces, etc.).

import type { AuthContext } from "atproto-identity";
import {
  createAtprotoClient,
  type BlobRef,
  type Session,
} from "atproto-client";
import { POST_COLLECTION } from "atproto-posts";
import { deletePost } from "atproto-posts/server";
import { BOARD_CONTEXT } from "./announcements.ts";

export type PublishResult = { uri: string };

export type BoardPostImage = { blob: BlobRef; alt: string };

export type BoardPublisher = {
  publishBoardPost(
    auth: AuthContext,
    did: string,
    text: string,
    image?: BoardPostImage,
  ): Promise<PublishResult>;
  uploadBoardImage(
    auth: AuthContext,
    did: string,
    bytes: Uint8Array,
    mimeType: string,
  ): Promise<BlobRef>;
  deleteBoardPost(auth: AuthContext, did: string, rkey: string): Promise<void>;
};

/**
 * Binds the AT Protocol client to the configured PDS once per app. Each
 * returned method restores the user's OAuth session via atproto-identity and
 * forwards the DPoP-bound fetchHandler to atproto-client as the per-call
 * `Session`, so the PDS sees requests signed with the user's keys.
 */
export function createBoardPublisher(pdsUrl: string): BoardPublisher {
  const atproto = createAtprotoClient({ url: pdsUrl });

  async function sessionFor(auth: AuthContext, did: string): Promise<Session> {
    const oauth = await auth.atproto.client.restore(did);
    // fetchHandler carries DPoP, refresh and PDS routing. atproto-client
    // treats fetchHandler as the sole auth channel and skips Bearer when
    // one is present — the right contract for user-OAuth sessions.
    return { did, fetchHandler: oauth.fetchHandler };
  }

  return {
    async publishBoardPost(auth, did, text, image) {
      const session = await sessionFor(auth, did);
      const { uri } = await atproto.rpc(
        "com.atproto.repo.createRecord",
        {
          repo: did,
          collection: POST_COLLECTION,
          rkey: Date.now().toString(36),
          record: {
            $type: POST_COLLECTION,
            context: BOARD_CONTEXT,
            text,
            ...(image ? { image } : {}),
            createdAt: new Date().toISOString(),
          },
        },
        session,
      );
      return { uri };
    },

    async uploadBoardImage(auth, did, bytes, mimeType) {
      const session = await sessionFor(auth, did);
      return atproto.uploadBlob(bytes, mimeType, session);
    },

    async deleteBoardPost(auth, did, rkey) {
      const session = await sessionFor(auth, did);
      // atproto-posts owns the post collection; deletePost always targets
      // it, so a crafted rkey cannot reach records of another type.
      await deletePost(
        {
          rpc: (_nsid, params) =>
            atproto.rpc("com.atproto.repo.deleteRecord", params, session),
        },
        { repo: did, rkey },
      );
    },
  };
}
