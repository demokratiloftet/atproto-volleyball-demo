// The handle of a repo, from its PDS's public describeRepo: no user session
// needed, so it costs one unauthenticated request.

/** The handle of `did`, or undefined when it cannot be found. */
export type RepoHandle = (did: string) => Promise<string | undefined>;

/**
 * Asks the PDS at `pdsUrl` for the handle of a repo it hosts. A repo it does
 * not host, a handle the PDS says no longer points at the repo, an answer
 * that is not the expected shape, or one that cannot be fetched gives
 * undefined: handles are a nicety, never a reason to fail.
 */
export function repoHandle(
  pdsUrl: string,
  fetchImpl: typeof fetch = fetch,
): RepoHandle {
  return async (did) => {
    try {
      const url = new URL("/xrpc/com.atproto.repo.describeRepo", pdsUrl);
      url.searchParams.set("repo", did);
      const response = await fetchImpl(url);
      if (!response.ok) return undefined;
      const body: unknown = await response.json();
      if (body === null || typeof body !== "object") return undefined;
      const {
        did: described,
        handle,
        handleIsCorrect,
      } = body as Record<string, unknown>;
      if (described !== did || typeof handle !== "string" || !handle) {
        return undefined;
      }
      return handleIsCorrect === false ? undefined : handle;
    } catch {
      return undefined;
    }
  };
}
