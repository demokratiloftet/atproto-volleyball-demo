import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { createAuth } from "atproto-identity";
import { createApp } from "./app.ts";

async function withServer(
  server: ReturnType<typeof createApp>,
  fn: (origin: string) => Promise<void>,
) {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
}

function buildAuth(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "volleyball-auth-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return createAuth({
    origin: "http://127.0.0.1:3000",
    storePath: dir,
  });
}

test("anonymous /api/* returns 401 when auth is configured", async (t) => {
  const server = createApp({ auth: buildAuth(t) });
  await withServer(server, async (origin) => {
    for (const path of ["/api/pds", "/api/announcements", "/api/info"]) {
      const r = await fetch(`${origin}${path}`);
      assert.equal(r.status, 401, `expected 401 for ${path}`);
      assert.deepEqual(await r.json(), { error: "Authentication required" });
    }
  });
});

test("/health is public even when auth is configured", async (t) => {
  const server = createApp({ auth: buildAuth(t), revision: "test" });
  await withServer(server, async (origin) => {
    const r = await fetch(`${origin}/health`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { status: "ok", revision: "test" });
  });
});

test("/api/* is reachable when auth is not configured", async () => {
  const server = createApp({});
  await withServer(server, async (origin) => {
    const r = await fetch(`${origin}/api/pds`);
    assert.notEqual(r.status, 401);
  });
});

test("serves the web app manifest and the service worker", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "volleyball-public-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "manifest.webmanifest"), "{}");
  writeFileSync(join(dir, "sw.js"), "");
  const server = createApp({ publicDir: dir });
  await withServer(server, async (origin) => {
    const manifest = await fetch(`${origin}/manifest.webmanifest`);
    assert.equal(manifest.status, 200);
    assert.equal(
      manifest.headers.get("content-type"),
      "application/manifest+json",
    );
    const sw = await fetch(`${origin}/sw.js`);
    assert.equal(sw.status, 200);
    assert.match(sw.headers.get("content-type") ?? "", /^text\/javascript/);
    // Checked on every visit, so a new version is picked up.
    assert.equal(sw.headers.get("cache-control"), "no-cache");
  });
});
