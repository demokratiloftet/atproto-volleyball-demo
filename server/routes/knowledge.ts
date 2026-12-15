import { listPosts, resolveProfiles } from "atproto-posts/server";
import { sortChronological, type Post, type Profile } from "atproto-posts";
import { atprotoClient } from "../atproto.ts";

/**
 * Kunnskapsbasen posts are `atproto-posts` records tagged with this context.
 * Content is written by role models (coaches, dietitians, physiotherapists)
 * about nutrition, recovery and injury prevention.
 */
export const KNOWLEDGE_CONTEXT = "knowledge-base";

export type KnowledgePage = {
  posts: Post[];
  /** Author DID → profile record, for display-name resolution in the browser. */
  profiles: Record<string, Profile>;
  /** PDS origin, so the browser can build blob URLs for post images. */
  pdsUrl?: string;
};

export async function listKnowledge(
  pdsUrl?: string,
  repo?: string,
): Promise<KnowledgePage> {
  if (!pdsUrl || !repo) return { posts: [], profiles: {} };

  const client = atprotoClient(pdsUrl);
  const { posts } = await listPosts(client, {
    repo,
    context: KNOWLEDGE_CONTEXT,
    limit: 50,
  });
  const sorted = sortChronological(posts);

  const authors = [...new Set(sorted.map((p) => p.author))];
  const { profiles } = await resolveProfiles(client, { repos: authors });

  return { posts: sorted, profiles, pdsUrl };
}
