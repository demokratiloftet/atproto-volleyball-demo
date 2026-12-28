import { listPostsFromRepos, resolveProfiles } from "atproto-posts/server";
import { didFromUri } from "atproto-posts";
import { rolesOf } from "atproto-roles";
import type { GrantsSource } from "atproto-roles/server";
import type { KnowledgeResponse } from "../api.ts";
import { atprotoClient } from "../atproto.ts";

/**
 * Kunnskapsbasen posts are `atproto-posts` records tagged with this context.
 * Content is written by role models (coaches, dietitians, physiotherapists)
 * about nutrition, recovery and injury prevention.
 */
export const KNOWLEDGE_CONTEXT = "knowledge-base";

/**
 * `grants` gives each author's roles, so readers can see who wrote a post: a
 * coach, a physiotherapist. Without it, `roles` is empty.
 */
export async function listKnowledge(
  pdsUrl?: string,
  repos?: readonly string[],
  grants?: GrantsSource,
): Promise<KnowledgeResponse> {
  if (!pdsUrl || !repos || repos.length === 0)
    return { posts: [], profiles: {}, roles: {} };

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
  const [{ profiles }, roles] = await Promise.all([
    resolveProfiles(client, { repos: authors }),
    authorRoles(authors, grants),
  ]);

  return { posts: normalised, profiles, roles };
}

/** The roles of each of `authors` that has any. A failed lookup gives none. */
async function authorRoles(
  authors: readonly string[],
  grants: GrantsSource | undefined,
): Promise<Record<string, string[]>> {
  if (!grants) return {};
  const entries = await Promise.all(
    authors.map(async (did) => {
      try {
        const held = rolesOf(await grants(did), did);
        const roles = [...new Set(held.map(({ role }) => role))];
        return [did, roles] as const;
      } catch {
        return [did, [] as string[]] as const;
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, roles]) => roles.length > 0));
}
