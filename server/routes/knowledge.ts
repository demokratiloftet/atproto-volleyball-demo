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

  // `listPostsFromRepos` echoes back whatever repo identifier we passed
  // (handle or did) as `author`. Normalise to the DID so the browser can use
  // it in /api/blob calls without a second resolve step.
  const normalised = posts.map((post) => ({
    ...post,
    author: didFromUri(post.uri) ?? post.author,
  }));

  const authors = [...new Set(normalised.map((p) => p.author))];
  const { profiles } = await resolveProfiles(client, { repos: authors });

  return { posts: normalised, profiles };
}

/** `at://did:plc:xxx/collection/rkey` → `did:plc:xxx`. */
function didFromUri(uri: string): string | undefined {
  const match = /^at:\/\/(did:(?:plc|web):[^/]+)\//.exec(uri);
  return match?.[1];
}
