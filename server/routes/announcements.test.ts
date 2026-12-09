import { test } from "node:test";
import assert from "node:assert/strict";
import { listAnnouncements } from "./announcements.ts";

test("returns nothing when PDS or repo is not configured", async () => {
  assert.deepEqual(await listAnnouncements(undefined, "alice.test"), []);
  assert.deepEqual(await listAnnouncements("http://pds.test", undefined), []);
});

test("drops malformed records and sorts newest first", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      records: [
        {
          uri: "at://did:plc:a/c/1",
          cid: "cid-1",
          value: { text: "old", createdAt: "2027-01-15T08:00:00.000Z" },
        },
        {
          uri: "at://did:plc:a/c/2",
          cid: "cid-2",
          value: { text: "no date" },
        },
        {
          uri: "at://did:plc:a/c/3",
          cid: "cid-3",
          value: { text: "new", createdAt: "2027-01-16T08:00:00.000Z" },
        },
      ],
    }),
  );

  const result = await listAnnouncements("http://pds.test", "alice.test");

  assert.deepEqual(
    result.map((a) => a.text),
    ["new", "old"],
  );
});
