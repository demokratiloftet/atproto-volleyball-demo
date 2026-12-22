// Shared by the service worker (sw.ts) and the page.

/**
 * The cache for data from the API. The page deletes it on logout: the data is
 * the same for every signed-in user, but only signed-in users may read it.
 */
export const DATA_CACHE = "data-v1";

/**
 * On a response the service worker answers from its cache because the network
 * failed: when the response was stored, as an ISO date. The page shows the
 * content as offline, from that time.
 */
export const CACHED_AT_HEADER = "X-Cached-At";

/**
 * The API reads kept for offline use: the same for every user who may read
 * them. Never add the team (/api/team), which only its members may see.
 */
export const OFFLINE_PATHS: readonly string[] = [
  "/api/announcements",
  "/api/info",
  "/api/knowledge-base",
];
