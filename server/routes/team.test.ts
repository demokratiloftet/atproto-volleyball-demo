import { test } from "node:test";
import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import type { GroupLocation, GroupView } from "../lib/groups.ts";
import { type BoardAccess, postMessage, readTeam } from "./team.ts";

const COACH = "did:plc:coach";
const PLAYER = "did:plc:player";
const STRANGER = "did:plc:stranger";

const members = [
  { did: COACH, handle: "coach.test", roles: ["Admin"], confirmed: true },
  { did: PLAYER, handle: "player.test", roles: ["Member"], confirmed: true },
];
const roleKeys: Record<string, string[]> = {
  [COACH]: ["admin"],
  [PLAYER]: ["member"],
};

/** A team with a coach and a player. */
const team = {
  configured: true,
  locate: async () => ({}) as GroupLocation,
  read: async (viewer: string): Promise<GroupView> =>
    viewer in roleKeys
      ? {
          status: "member",
          name: "Riders",
          members,
          viewerRoles: roleKeys[viewer],
        }
      : { status: "not-member" },
};

/** A board only admins post to, and what has been posted. */
function accessAs(viewer: string | undefined) {
  const posted: { text: string; important: boolean }[] = [];
  const access: BoardAccess = {
    viewer: () => viewer,
    account: async (did) => ({ did }) as never,
    read: async () => ({
      writerRoles: ["admin"],
      messages: [
        {
          uri: "at:space/x",
          author: COACH,
          text: "Trening kl. 18",
          important: false,
          createdAt: "2026-12-01T10:00:00.000Z",
        },
      ],
    }),
    post: async (_where, _account, message) => void posted.push(message),
  };
  return { access, posted };
}

const request = (body: unknown = "", type = "application/json") =>
  Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    headers: { "content-type": type },
  }) as unknown as IncomingMessage;

test("a member sees the team and its messages", async () => {
  const body = await readTeam(team, accessAs(PLAYER).access, request());
  assert.equal(body?.status, "member");
  assert.equal(body.board?.canPost, false);
  assert.equal(body.board?.messages[0].author, "coach.test");
});

test("a coach may post", async () => {
  const body = await readTeam(team, accessAs(COACH).access, request());
  assert.equal(body?.status === "member" && body.board?.canPost, true);
});

test("someone else gets nothing about the team", async () => {
  const { access } = accessAs(STRANGER);
  access.read = () => assert.fail("read the board");
  assert.deepEqual(await readTeam(team, access, request()), {
    status: "not-member",
  });
});

test("the team is read with the login of whoever asks", async () => {
  const asked: unknown[] = [];
  const read = (viewer: string, account: unknown) => {
    asked.push(account);
    return team.read(viewer);
  };
  await readTeam({ ...team, read }, accessAs(PLAYER).access, request());
  assert.deepEqual(asked, [{ did: PLAYER }]);
});

test("the group isn't read when nobody is signed in", async () => {
  const read = () => assert.fail("read the group");
  const { access } = accessAs(undefined);
  assert.equal(await readTeam({ ...team, read }, access, request()), undefined);
});

test("says so when there is no group, signed in or not", async () => {
  const none = { ...team, configured: false };
  const { access } = accessAs(undefined);
  assert.deepEqual(await readTeam(none, access, request()), { status: "none" });
});

test("the team still shows when its messages can't be read", async (t) => {
  t.mock.method(console, "error", () => {});
  const { access } = accessAs(PLAYER);
  access.read = () => Promise.reject(new Error("unreachable"));
  const body = await readTeam(team, access, request());
  assert.equal(body?.status === "member" && body.board, null);
});

test("posts a coach's message", async () => {
  const { access, posted } = accessAs(COACH);
  const { status } = await postMessage(
    team,
    access,
    request({ text: " Møt opp! ", important: true }),
  );
  assert.equal(status, 201);
  assert.deepEqual(posted, [{ text: "Møt opp!", important: true }]);
});

test("posts for nobody else", async () => {
  for (const [viewer, expected] of [
    [PLAYER, 403],
    [STRANGER, 403],
    [undefined, 401],
  ] as const) {
    const { access, posted } = accessAs(viewer);
    const { status } = await postMessage(team, access, request({ text: "x" }));
    assert.equal(status, expected);
    assert.deepEqual(posted, []);
  }
});

test("refuses what isn't a message", async () => {
  const { access, posted } = accessAs(COACH);
  const post = async (req: IncomingMessage) =>
    (await postMessage(team, access, req)).status;
  assert.equal(await post(request({ text: " " })), 400);
  assert.equal(await post(request({ text: "x".repeat(70_000) })), 400);
  assert.equal(await post(request({ text: "x" }, "text/plain")), 415);
  assert.deepEqual(posted, []);
});
