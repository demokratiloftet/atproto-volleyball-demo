import { listPosts, resolveProfiles } from "atproto-posts/server";
import { sortChronological } from "atproto-posts";
import type { KnowledgeResponse } from "../api.ts";
import { atprotoClient } from "../atproto.ts";

/**
 * Kunnskapsbasen posts are `atproto-posts` records tagged with this context.
 * Content is written by role models (coaches, dietitians, physiotherapists)
 * about nutrition, recovery and injury prevention.
 */
export const KNOWLEDGE_CONTEXT = "knowledge-base";

export async function listKnowledge(
  pdsUrl?: string,
  repo?: string,
): Promise<KnowledgeResponse> {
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
