import { listPostsFromRepos, resolveProfiles } from "atproto-posts/server";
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
  repos?: readonly string[],
): Promise<KnowledgeResponse> {
  if (!pdsUrl || !repos || repos.length === 0)
    return { posts: [], profiles: {} };

  const client = atprotoClient(pdsUrl);
  const { posts } = await listPostsFromRepos(client, {
    repos,
    context: KNOWLEDGE_CONTEXT,
    limit: 50,
  });

  const authors = [...new Set(posts.map((p) => p.author))];
  const { profiles } = await resolveProfiles(client, { repos: authors });

  return { posts, profiles, pdsUrl };
}
