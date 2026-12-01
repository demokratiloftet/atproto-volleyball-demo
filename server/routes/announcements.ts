import { listRecords } from "../lib/records.ts";

// Placeholder collection until the project decides its Lexicon root.
export const ANNOUNCEMENT_COLLECTION = "no.demokratiloftet.demo.announcement";

export type Announcement = { uri: string; text: string; createdAt: string };

function parseAnnouncement(value: Record<string, unknown>) {
  return typeof value.text === "string" && typeof value.createdAt === "string"
    ? { text: value.text, createdAt: value.createdAt }
    : undefined;
}

export async function listAnnouncements(
  pdsUrl?: string,
  repo?: string,
): Promise<Announcement[]> {
  if (!pdsUrl || !repo) return [];

  const records = await listRecords({
    pdsUrl,
    repo,
    collection: ANNOUNCEMENT_COLLECTION,
    parse: parseAnnouncement,
  });

  // App convention: chronological, newest first, no ranking.
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
