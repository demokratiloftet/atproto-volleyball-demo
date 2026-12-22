// The installable, offline app: registers the service worker (src/sw/sw.ts).

import { DATA_CACHE } from "./sw/shared.ts";

/**
 * Registers the service worker, in production only: in development it would
 * cache what Vite serves and get in the way of hot reload.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Service worker registration failed:", error);
    });
  });
}

/**
 * Deletes the data kept for offline use. Called on logout, so the next person
 * on the device cannot read it without signing in.
 */
export async function clearOfflineData(): Promise<void> {
  if (!("caches" in window)) return;
  await caches.delete(DATA_CACHE);
}
