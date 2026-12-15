// The JSON shapes the API returns. The frontend imports these with
// `import type`, so the server and the UI cannot drift apart.
// Types only: this file must not import anything at runtime.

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
 * `GET /api/knowledge-base`: posts newest first, author profiles for
 * display-name resolution, and the PDS origin so the browser can build
 * blob URLs for images.
 */
export type KnowledgeResponse = {
  posts: Post[];
  profiles: Record<string, Profile>;
  pdsUrl?: string;
};
