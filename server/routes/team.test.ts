import { test } from "node:test";
import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import type { Account, GroupLocation, GroupView } from "atproto-groups";
import { type BoardAccess, postMessage, readTeam, teamFinder } from "./team.ts";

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
const RIDERS = "did:plc:riders";
const group = {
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
const findTeams = async () => [{ did: RIDERS, name: "Riders", ...group }];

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
  const body = await readTeam(findTeams, accessAs(PLAYER).access, request());
  assert.equal(body?.status, "member");
  assert.equal(body.board?.canPost, false);
  assert.equal(body.board?.messages[0].author, "coach.test");
});

test("a coach may post", async () => {
  const body = await readTeam(findTeams, accessAs(COACH).access, request());
  assert.equal(body?.status === "member" && body.board?.canPost, true);
});

test("someone else gets nothing about the team", async () => {
  const { access } = accessAs(STRANGER);
  access.read = () => assert.fail("read the board");
  assert.deepEqual(await readTeam(findTeams, access, request()), {
    status: "not-member",
  });
});

test("the team is read with the login of whoever asks", async () => {
  const asked: unknown[] = [];
  const read = (viewer: string, account: unknown) => {
    asked.push(account);
    return group.read(viewer);
  };
  const reading = async () => [{ did: RIDERS, name: "Riders", ...group, read }];
  await readTeam(reading, accessAs(PLAYER).access, request());
  assert.deepEqual(asked, [{ did: PLAYER }]);
});

test("no team is looked up when nobody is signed in", async () => {
  const find = () => assert.fail("looked up a team");
  const { access } = accessAs(undefined);
  assert.equal(await readTeam(find, access, request()), undefined);
});

test("says so when there is no group host, signed in or not", async () => {
  const { access } = accessAs(undefined);
  assert.deepEqual(await readTeam(undefined, access, request()), {
    status: "none",
  });
});

test("someone on no team sees and posts nothing", async () => {
  const find = async () => [];
  const { access, posted } = accessAs(COACH);
  assert.deepEqual(await readTeam(find, access, request()), {
    status: "not-member",
  });
  const { status } = await postMessage(
    find,
    access,
    request({ team: RIDERS, text: "x" }),
  );
  assert.equal(status, 403);
  assert.deepEqual(posted, []);
});

test("finds the teams of whoever is signed in, by name", async () => {
  const riders = { did: RIDERS, handle: "riders.example", name: "Riders" };
  const unnamed = { did: "did:plc:b", handle: "b.example" };
  const teams: Record<string, (typeof riders | typeof unnamed)[]> = {
    [COACH]: [riders, unnamed],
    [PLAYER]: [riders],
    [STRANGER]: [],
  };
  const find = teamFinder({
    groupsOf: async (account) =>
      teams[(account as unknown as { did: string }).did].map((summary) => ({
        ...summary,
        ...group,
      })),
  });
  const namesFor = async (did: string) =>
    (await find({ did } as unknown as Account)).map((team) => team.name);
  assert.deepEqual(await namesFor(COACH), ["b.example", "Riders"]);
  assert.deepEqual(await namesFor(PLAYER), ["Riders"]);
  assert.deepEqual(await namesFor(STRANGER), []);
});

/** Two teams, told apart by where they are. */
const findTwo = async () =>
  ["did:plc:a", "did:plc:b"].map((did) => ({
    did,
    name: did,
    ...group,
    locate: async () => ({ did }) as GroupLocation,
  }));

test("someone on several teams sees the one they choose, or the first", async () => {
  const { access } = accessAs(COACH);
  for (const [chosen, expected] of [
    ["did:plc:b", "did:plc:b"],
    [undefined, "did:plc:a"],
    ["did:plc:not-theirs", "did:plc:a"],
  ]) {
    const body = await readTeam(findTwo, access, request(), chosen);
    assert.equal(body?.status, "member");
    assert.equal(body.did, expected);
    assert.equal(body.teams.length, 2);
  }
});

test("posts to the team asked for, and no other", async () => {
  const { access } = accessAs(COACH);
  const postedTo: string[] = [];
  access.post = async (where) => void postedTo.push(where.did);
  const post = async (team?: string) =>
    (await postMessage(findTwo, access, request({ team, text: "x" }))).status;
  assert.equal(await post("did:plc:b"), 201);
  assert.equal(await post("did:plc:not-theirs"), 403);
  assert.equal(await post(), 403);
  assert.deepEqual(postedTo, ["did:plc:b"]);
});

test("the team still shows when its messages can't be read", async (t) => {
  t.mock.method(console, "error", () => {});
  const { access } = accessAs(PLAYER);
  access.read = () => Promise.reject(new Error("unreachable"));
  const body = await readTeam(findTeams, access, request());
  assert.equal(body?.status === "member" && body.board, null);
});

test("posts a coach's message", async () => {
  const { access, posted } = accessAs(COACH);
  const { status } = await postMessage(
    findTeams,
    access,
    request({ team: RIDERS, text: " Møt opp! ", important: true }),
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
    const { status } = await postMessage(
      findTeams,
      access,
      request({ team: RIDERS, text: "x" }),
    );
    assert.equal(status, expected);
    assert.deepEqual(posted, []);
  }
});

test("refuses what isn't a message", async () => {
  const { access, posted } = accessAs(COACH);
  const post = async (req: IncomingMessage) =>
    (await postMessage(findTeams, access, req)).status;
  assert.equal(await post(request({ text: " " })), 400);
  assert.equal(await post(request({ text: "x".repeat(70_000) })), 400);
  assert.equal(await post(request({ text: "x" }, "text/plain")), 415);
  assert.deepEqual(posted, []);
});

test("members and authors are shown by name where they have one", async () => {
  const { access } = accessAs(PLAYER);
  access.names = async (dids) => {
    assert.deepEqual(dids, [COACH, PLAYER]);
    return { [COACH]: "Kari Trener" };
  };
  const body = await readTeam(findTeams, access, request());
  assert.equal(body?.status, "member");
  assert.deepEqual(
    body.members.map((m) => m.name ?? m.handle),
    ["Kari Trener", "player.test"],
  );
  assert.equal(body.board?.messages[0].author, "Kari Trener");
  // The DID stays, for the page to tell the viewer's own messages apart.
  assert.equal(body.board?.messages[0].authorDid, COACH);
});
