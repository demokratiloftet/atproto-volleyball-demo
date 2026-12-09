import { atprotoClient } from "../atproto.ts";

// Placeholder collection until the project decides its Lexicon root.
export const ANNOUNCEMENT_COLLECTION = "no.demokratiloftet.demo.announcement";

export type Announcement = { uri: string; text: string; createdAt: string };

function parseAnnouncement(
  uri: string,
  value: Record<string, unknown>,
): Announcement | undefined {
  return typeof value.text === "string" && typeof value.createdAt === "string"
    ? { uri, text: value.text, createdAt: value.createdAt }
    : undefined;
}

export async function listAnnouncements(
  pdsUrl?: string,
  repo?: string,
): Promise<Announcement[]> {
  if (!pdsUrl || !repo) return [];

  // Returns the first page only. Follow `page.cursor` when a collection can
  // hold more than one page.
  const page = await atprotoClient(pdsUrl).rpc("com.atproto.repo.listRecords", {
    repo,
    collection: ANNOUNCEMENT_COLLECTION,
    limit: 50,
  });

  const announcements = page.records.flatMap((r) => {
    const parsed = parseAnnouncement(r.uri, r.value);
    return parsed === undefined ? [] : [parsed];
  });

  // App convention: chronological, newest first, no ranking.
  return announcements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
