import { test } from "node:test";
import assert from "node:assert/strict";
import { listRecords } from "./records.ts";

test("keeps only records that parse, and adds their uri", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      records: [
        { uri: "at://did:plc:a/c/1", value: { text: "ok" } },
        { uri: "at://did:plc:a/c/2", value: { text: 42 } },
      ],
    }),
  );

  const result = await listRecords({
    pdsUrl: "http://pds.test",
    repo: "organiser.test",
    collection: "c",
    parse: (v) => (typeof v.text === "string" ? { text: v.text } : undefined),
  });

  assert.deepEqual(result, [{ text: "ok", uri: "at://did:plc:a/c/1" }]);
});
