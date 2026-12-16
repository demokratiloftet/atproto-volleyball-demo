import { test } from "node:test";
import assert from "node:assert/strict";
import type { GroupView } from "../lib/groups.ts";
import { readTeam } from "./team.ts";

const PLAYER = "did:plc:player";

/** A connected team with one member. */
const team = {
  configured: true,
  canConnect: true,
  read: async (viewer: string): Promise<GroupView> =>
    viewer === PLAYER
      ? {
          status: "member",
          name: "Riders",
          members: [{ did: PLAYER, roles: ["Member"], confirmed: true }],
        }
      : { status: "not-member" },
};

test("a member sees the team", async () => {
  const body = await readTeam(team, PLAYER);
  assert.equal(body?.status, "member");
});

test("someone else gets nothing about the team", async () => {
  assert.deepEqual(await readTeam(team, "did:plc:stranger"), {
    status: "not-member",
  });
});

test("the group isn't read when nobody is signed in", async () => {
  const read = () => assert.fail("read the group");
  assert.equal(await readTeam({ ...team, read }, undefined), undefined);
});

test("says so when there is no group, signed in or not", async () => {
  const none = { ...team, configured: false };
  assert.deepEqual(await readTeam(none, undefined), { status: "none" });
});
