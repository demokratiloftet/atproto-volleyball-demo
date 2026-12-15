import { test } from "node:test";
import assert from "node:assert/strict";
import { listAnnouncements } from "./announcements.ts";

const POST = "no.demokratiloftet.post.message";

test("returns nothing when PDS or repo is not configured", async () => {
  assert.deepEqual(await listAnnouncements(undefined, "alice.test"), []);
  assert.deepEqual(await listAnnouncements("http://pds.test", undefined), []);
});

test("drops malformed records, filters to board context, sorts newest first", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      records: [
        {
          uri: "at://did:plc:a/c/1",
          cid: "cid-1",
          value: {
            $type: POST,
            text: "old",
            context: "board",
            createdAt: "2027-01-15T08:00:00.000Z",
          },
        },
        {
          uri: "at://did:plc:a/c/2",
          cid: "cid-2",
          value: { $type: POST, text: "no date", context: "board" },
        },
        {
          uri: "at://did:plc:a/c/3",
          cid: "cid-3",
          value: {
            $type: POST,
            text: "wrong context",
            context: "knowledge-base",
            createdAt: "2027-01-17T08:00:00.000Z",
          },
        },
        {
          uri: "at://did:plc:a/c/4",
          cid: "cid-4",
          value: {
            $type: POST,
            text: "new",
            context: "board",
            createdAt: "2027-01-16T08:00:00.000Z",
          },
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
