import { test } from "node:test";
import assert from "node:assert/strict";
import { repoHandle } from "./repo-handles.ts";

const DID = "did:plc:alice";

/** A fetch that answers every request with `body`, and records the URLs. */
function answering(body: unknown, status = 200) {
  const asked: string[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    asked.push(String(input));
    return Response.json(body, { status });
  }) as typeof fetch;
  return { asked, fetchImpl };
}

test("gives the handle the PDS describes the repo with", async () => {
  const { asked, fetchImpl } = answering({
    did: DID,
    handle: "alice.test",
    handleIsCorrect: true,
  });
  const handle = repoHandle("http://pds.test", fetchImpl);
  assert.equal(await handle(DID), "alice.test");
  assert.deepEqual(asked, [
    "http://pds.test/xrpc/com.atproto.repo.describeRepo?repo=did%3Aplc%3Aalice",
  ]);
});

test("gives nothing for a handle that is not the repo's", async () => {
  const { fetchImpl } = answering({
    did: DID,
    handle: "alice.test",
    handleIsCorrect: false,
  });
  assert.equal(await repoHandle("http://pds.test", fetchImpl)(DID), undefined);
});

test("gives nothing for another repo, an odd answer, or an error", async () => {
  for (const [body, status] of [
    [{ did: "did:plc:mallory", handle: "mallory.test" }, 200],
    [{ did: DID, handle: 42 }, 200],
    [{ did: DID, handle: "" }, 200],
    [null, 200],
    [{ error: "RepoNotFound" }, 400],
  ] as const) {
    const { fetchImpl } = answering(body, status);
    assert.equal(
      await repoHandle("http://pds.test", fetchImpl)(DID),
      undefined,
      JSON.stringify(body),
    );
  }
  const failing = (() => Promise.reject(new Error("down"))) as typeof fetch;
  assert.equal(await repoHandle("http://pds.test", failing)(DID), undefined);
});
