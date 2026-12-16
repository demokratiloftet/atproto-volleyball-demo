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
 * `GET /api/team`: the team group, read from its group host. `name` is `null`
 * when no group is configured, or the group shows its profile only to
 * members. `members` is empty until an admin of the group has approved the
 * app (`connected`), which they do at `/api/team/connect` when `canConnect`.
 */
export type TeamResponse = {
  name: string | null;
  connected: boolean;
  canConnect: boolean;
  members: {
    did: string;
    handle?: string;
    roles: string[];
    confirmed: boolean;
  }[];
};

/**
 * `GET /api/knowledge-base`: posts newest first, author profiles for
 * display-name resolution, and the PDS origin so the browser can build
 * blob URLs for images.
 */
export type KnowledgeResponse = {
  posts: Post[];
  profiles: Record<string, Profile>;
  pdsUrl?: string;
};
