import { test } from "node:test";
import assert from "node:assert/strict";
import { readMe } from "./me.ts";

const DID = "did:plc:alice";

test("gives the name and handle of whoever is signed in", async () => {
  assert.deepEqual(
    await readMe(DID, {
      names: async () => ({ [DID]: "Alice Arrangør" }),
      handle: async () => "alice.test",
    }),
    { did: DID, name: "Alice Arrangør", handle: "alice.test" },
  );
});

test("leaves out what it can't find, and never fails for it", async () => {
  assert.deepEqual(
    await readMe(DID, {
      names: async () => ({}),
      handle: () => Promise.reject(new Error("PDS down")),
    }),
    { did: DID },
  );
});
