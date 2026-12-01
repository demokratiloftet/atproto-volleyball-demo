// Placeholder collection until the project decides its Lexicon root.
export const ANNOUNCEMENT_COLLECTION = "no.demokratiloftet.demo.announcement";

export type Announcement = { uri: string; text: string; createdAt: string };

// Operator supplies pdsUrl and repo through config. Never take them from a request.
export async function listAnnouncements(
  pdsUrl?: string,
  repo?: string,
): Promise<Announcement[]> {
  if (!pdsUrl || !repo) return [];

  const url = new URL("/xrpc/com.atproto.repo.listRecords", pdsUrl);
  url.searchParams.set("repo", repo);
  url.searchParams.set("collection", ANNOUNCEMENT_COLLECTION);
  url.searchParams.set("limit", "50");

  const response = await fetch(url, {
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`PDS answered ${response.status}`);

  const data = (await response.json()) as {
    records: { uri: string; value: Record<string, unknown> }[];
  };

  return data.records
    .flatMap(({ uri, value }) =>
      typeof value.text === "string" && typeof value.createdAt === "string"
        ? [{ uri, text: value.text, createdAt: value.createdAt }]
        : [],
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
