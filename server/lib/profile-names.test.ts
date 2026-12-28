import { test } from "node:test";
import assert from "node:assert/strict";
import { profileNames } from "./profile-names.ts";

type Client = Parameters<typeof profileNames>[0];

/** A PDS with a profile for `did:plc:a` only. */
const client: Client = {
  rpc: async (_method, { repo }) => {
    if (repo === "did:plc:a") {
      return {
        uri: "at://did:plc:a/app.bsky.actor.profile/self",
        value: { displayName: " Alice " },
      };
    }
    if (repo === "did:plc:blank") {
      return {
        uri: "at://did:plc:blank/app.bsky.actor.profile/self",
        value: { displayName: "" },
      };
    }
    throw Object.assign(new Error("RecordNotFound"), {
      error: "RecordNotFound",
    });
  },
};

test("gives display names, and leaves out those without one", async () => {
  const names = profileNames(client);
  assert.deepEqual(await names(["did:plc:a", "did:plc:b", "did:plc:blank"]), {
    "did:plc:a": "Alice",
  });
});

test("asks for nothing when there is no one to name", async () => {
  const names = profileNames({ rpc: () => assert.fail("asked the PDS") });
  assert.deepEqual(await names([]), {});
});
