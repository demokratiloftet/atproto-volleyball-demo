/// <reference lib="webworker" />
// The service worker: keeps the app and its last data usable without a
// connection, for a sports hall with poor coverage. Built to /sw.js (see
// vite.config.ts) and registered by src/pwa.ts in production only.
//
// - The page (index.html): network first, else the cached copy.
// - Built assets (/assets/*): cache first. Their names change with their
//   content, so a cached one is never out of date.
// - OFFLINE_PATHS and images (/api/blob): network first, else the cached
//   copy, marked with CACHED_AT_HEADER so the page can say it is offline.
// - Everything else, logins and the team included: network only.

import { CACHED_AT_HEADER, DATA_CACHE, OFFLINE_PATHS } from "./shared.ts";

declare const self: ServiceWorkerGlobalScope;

const SHELL_CACHE = "shell-v1";
const ASSET_CACHE = "assets-v1";
const CACHES = [SHELL_CACHE, ASSET_CACHE, DATA_CACHE];

/** How long to wait for the network before answering from the cache. */
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch("/", { cache: "no-cache" })
      .then((response) => (response.ok ? cacheShell(response) : undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !CACHES.includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(page(request, event));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(ASSET_CACHE, request));
  } else if (
    OFFLINE_PATHS.includes(url.pathname) ||
    url.pathname === "/api/blob"
  ) {
    event.respondWith(networkFirst(DATA_CACHE, request));
  }
});

/** The page, fresh if possible. A fresh one also refreshes the cached shell. */
async function page(request: Request, event: FetchEvent): Promise<Response> {
  try {
    const response = await fetch(request);
    if (response.ok) event.waitUntil(cacheShell(response.clone()));
    return response;
  } catch {
    const cached = await caches.match("/", { cacheName: SHELL_CACHE });
    return cached ?? Response.error();
  }
}

/**
 * Stores index.html and the assets it names, and drops assets of earlier
 * builds, so the cache holds one version of the app.
 */
async function cacheShell(response: Response): Promise<void> {
  const html = await response.clone().text();
  const assets = new Set(
    [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]),
  );
  const shell = await caches.open(SHELL_CACHE);
  await shell.put("/", response);
  const cache = await caches.open(ASSET_CACHE);
  await Promise.all(
    [...assets].map(async (path) => {
      if (!(await cache.match(path))) await cache.add(path);
    }),
  );
  for (const request of await cache.keys()) {
    if (!assets.has(new URL(request.url).pathname)) {
      await cache.delete(request);
    }
  }
}

async function cacheFirst(name: string, request: Request): Promise<Response> {
  const cached = await caches.match(request, { cacheName: name });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(name);
    await cache.put(request, response.clone());
  }
  return response;
}

/**
 * The network's answer, and a copy kept for later. The cached copy is used
 * when the network fails, is too slow, or the server cannot reach the PDS
 * (5xx); never for a 4xx, such as a 401 after logout.
 */
async function networkFirst(name: string, request: Request): Promise<Response> {
  const cache = await caches.open(name);
  try {
    const response = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS);
    if (response.ok) {
      await cache.put(request, stamped(response.clone()));
      return response;
    }
    if (response.status < 500) return response;
    return (await cache.match(request)) ?? response;
  } catch {
    return (await cache.match(request)) ?? Response.error();
  }
}

/** A copy of `response` that says when it was stored. */
function stamped(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set(CACHED_AT_HEADER, new Date().toISOString());
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
