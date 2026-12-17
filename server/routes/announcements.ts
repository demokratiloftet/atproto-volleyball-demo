import { listPosts } from "atproto-posts/server";
import { sortChronological } from "atproto-posts";
import type { Announcement } from "../api.ts";
import { atprotoClient } from "../atproto.ts";

/**
 * Board posts are `atproto-posts` records tagged with this context.
 * The same repo may hold posts for other contexts (e.g. the knowledge base).
 */
export const BOARD_CONTEXT = "board";

export async function listAnnouncements(
  pdsUrl?: string,
  repo?: string,
): Promise<Announcement[]> {
  if (!pdsUrl || !repo) return [];

  // Returns the first page only. Follow `cursor` when a collection can hold
  // more than one page.
  const { posts } = await listPosts(atprotoClient(pdsUrl), {
    repo,
    context: BOARD_CONTEXT,
    limit: 50,
  });

  return sortChronological(posts).map(({ uri, author, value }) => ({
    uri,
    author: didFromUri(uri) ?? author,
    text: value.text,
    createdAt: value.createdAt,
    ...(value.image ? { image: value.image } : {}),
  }));
}

/** `at://did:plc:xxx/collection/rkey` → `did:plc:xxx`. Mirrors the
 *  normalisation in routes/knowledge.ts so the browser can use the DID
 *  directly in `/api/blob` calls without a second resolve step. */
function didFromUri(uri: string): string | undefined {
  const match = /^at:\/\/(did:(?:plc|web):[^/]+)\//.exec(uri);
  return match?.[1];
}
