import { test } from "node:test";
import assert from "node:assert/strict";
import { listKnowledge } from "./knowledge.ts";

const POST = "no.demokratiloftet.post.message";
const COACH = "did:plc:coach";

/** A PDS with one knowledge post by the coach, and no profiles. */
function mockPds(t: { mock: { method: typeof test.mock.method } }) {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.pathname.endsWith("com.atproto.repo.listRecords")) {
      return Response.json({
        records: [
          {
            uri: `at://${COACH}/${POST}/1`,
            cid: "cid-1",
            value: {
              $type: POST,
              text: "Drikk vann",
              context: "knowledge-base",
              createdAt: "2027-01-15T08:00:00.000Z",
            },
          },
        ],
      });
    }
    return Response.json(
      { error: "RecordNotFound", message: "no profile" },
      { status: 400 },
    );
  });
}

test("gives each author's roles, without expired ones", async (t) => {
  mockPds(t);
  const result = await listKnowledge("http://pds.test", [COACH], (did) => [
    { subject: did, role: "trener" },
    { subject: did, role: "trener" },
    { subject: did, role: "dommer", expiresAt: "2000-01-01T00:00:00.000Z" },
  ]);
  assert.equal(result.posts.length, 1);
  assert.deepEqual(result.roles, { [COACH]: ["trener"] });
});

test("gives no roles without a grants source, or when it fails", async (t) => {
  mockPds(t);
  assert.deepEqual((await listKnowledge("http://pds.test", [COACH])).roles, {});
  const failing = () => Promise.reject(new Error("down"));
  assert.deepEqual(
    (await listKnowledge("http://pds.test", [COACH], failing)).roles,
    {},
  );
});
