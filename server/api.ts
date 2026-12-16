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
 * `GET /api/team`: the team group, as much of it as the signed-in user may
 * see. Answers 401 to anyone not signed in.
 */
export type TeamResponse =
  /** No group is configured. */
  | { status: "none" }
  /**
   * No admin of the group has approved the app yet, so it can't tell who is a
   * member. They do that at `/api/team/connect`, when `canConnect`.
   */
  | { status: "not-connected"; name: string | null; canConnect: boolean }
  | { status: "not-member" }
  /** `name` is `null` when the group shows its profile only to members. */
  | {
      status: "member";
      name: string | null;
      members: {
        did: string;
        handle?: string;
        roles: string[];
        confirmed: boolean;
      }[];
      /** `null` when the team has no board, or it couldn't be read. */
      board: {
        /** Whether the signed-in user may post. */
        canPost: boolean;
        /** Newest first. `author` is a handle, or else a DID. */
        messages: {
          uri: string;
          author: string;
          text: string;
          important: boolean;
          createdAt: string;
        }[];
      } | null;
    };

/**
 * `POST /api/team/messages`: posts to the team as the signed-in user. Answers
 * 201, or 403 to someone who may not post.
 */
export type PostMessageRequest = { text: string; important?: boolean };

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
