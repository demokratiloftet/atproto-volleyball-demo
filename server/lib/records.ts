// Reusable: no imports from the app, no app-specific names.
// Candidate for extraction into a toolkit component.

// Returns the first page only (up to `limit`, default 50).
// TODO: follow `cursor` when a collection can hold more than one page.
export async function listRecords<T>(options: {
  pdsUrl: string;
  repo: string;
  collection: string;
  parse: (value: Record<string, unknown>) => T | undefined;
  limit?: number;
}): Promise<(T & { uri: string })[]> {
  const url = new URL("/xrpc/com.atproto.repo.listRecords", options.pdsUrl);
  url.searchParams.set("repo", options.repo);
  url.searchParams.set("collection", options.collection);
  url.searchParams.set("limit", String(options.limit ?? 50));

  const response = await fetch(url, {
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`PDS answered ${response.status}`);

  const data = (await response.json()) as {
    records?: { uri: string; value: Record<string, unknown> }[];
  };

  return (data.records ?? []).flatMap(({ uri, value }) => {
    const parsed = options.parse(value);
    return parsed === undefined ? [] : [{ ...parsed, uri }];
  });
}
