// The JSON shapes the API returns. The frontend imports these with
// `import type`, so the server and the UI cannot drift apart.
// Types only: imports must be `import type`, so this file adds no code.

import type { InfoCard } from "atproto-info";
import type { Post, Profile } from "atproto-posts";

/** `GET /api/pds` */
export type PdsStatusResponse = {
  configured: boolean;
  available: boolean;
  inviteRequired?: boolean;
};

/** One item of `GET /api/announcements`, newest first. */
export type Announcement = { uri: string; text: string; createdAt: string };

/**
 * `GET /api/info?context=…`: all info cards for the event, in no particular
 * order. The browser filters them by role and groups them into sections.
 */
export type InfoResponse = InfoCard[];

/**
 * `GET /api/knowledge-base`: posts newest first and author profiles for
 * display-name resolution. Image blobs are fetched through `/api/blob` so
 * the browser never needs direct access to the PDS.
 */
export type KnowledgeResponse = {
  posts: Post[];
  profiles: Record<string, Profile>;
};
