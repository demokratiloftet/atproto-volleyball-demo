import { test } from "node:test";
import assert from "node:assert/strict";
import { membersOf } from "./groups.ts";

const GROUP = "did:plc:group";
const COACH = "did:plc:coach";
const PLAYER = "did:plc:player";

type Records = Parameters<typeof membersOf>[1];

const record = (
  repo: string,
  collection: string,
  rkey: string,
  value: object,
) => ({ valid: true, repo, collection, rkey, record: value });

const adminRole = (repo: string, rkey = "admin") =>
  record(repo, "org.atgrp.role", rkey, {
    displayName: "Admin",
    permissions: ["include:org.atgrp.authManageAdmin"],
  });
const playerRole = record(GROUP, "org.atgrp.role", "member", {
  displayName: "Member",
});
const membership = (repo: string, did: string, roles: string[]) =>
  record(repo, "org.atgrp.membership", did, {
    roles,
    createdAt: "2026-12-01T00:00:00.000Z",
  });
const takedown = (repo: string, uri: string, exp?: string) =>
  record(repo, "com.atproto.label.record", "3kabc", {
    uri,
    val: "!takedown",
    cts: "2026-12-01T00:00:00.000Z",
    exp,
  });

const team = [
  adminRole(GROUP),
  playerRole,
  membership(GROUP, COACH, ["admin"]),
  membership(GROUP, PLAYER, ["member"]),
];
const read = (records: object[]) => membersOf(GROUP, records as Records);

test("lists members with their roles and confirmations", async () => {
  const found = await read([
    ...team,
    record(PLAYER, "org.atgrp.confirmation", "self", {}),
  ]);
  assert.deepEqual(found, [
    {
      did: COACH,
      roles: ["Admin"],
      roleKeys: ["admin"],
      admin: true,
      confirmed: false,
    },
    {
      did: PLAYER,
      roles: ["Member"],
      roleKeys: ["member"],
      admin: false,
      confirmed: true,
    },
  ]);
});

test("a member can't make themselves an admin", async () => {
  const found = await read([
    ...team,
    membership(PLAYER, PLAYER, ["admin"]),
    adminRole(PLAYER, "member"),
  ]);
  assert.equal(found.find((m) => m.did === PLAYER)?.admin, false);
});

test("a member can't add anyone, or take anyone down", async () => {
  const found = await read([
    ...team,
    membership(PLAYER, "did:plc:stranger", ["member"]),
    takedown(PLAYER, COACH),
  ]);
  assert.deepEqual(
    found.map((m) => m.did),
    [COACH, PLAYER],
  );
});

test("a member the group takes down isn't a member, until it lapses", async () => {
  const gone = await read([...team, takedown(GROUP, PLAYER)]);
  assert.deepEqual(
    gone.map((m) => m.did),
    [COACH],
  );
  const lapsed = await read([
    ...team,
    takedown(GROUP, PLAYER, "2020-01-01T00:00:00.000Z"),
  ]);
  assert.equal(lapsed.length, 2);
});

test("records that don't match their lexicon are ignored", async () => {
  const found = await read([
    ...team,
    { ...membership(GROUP, "did:plc:stranger", []), valid: false },
  ]);
  assert.equal(found.length, 2);
});
