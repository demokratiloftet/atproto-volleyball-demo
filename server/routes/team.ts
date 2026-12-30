// The team groups of whoever is signed in, and their messages, for /api/team. Only
// members of a group get to see it, and only those its board lets post do.

import type { IncomingMessage } from "node:http";
import type { TeamResponse } from "../api.ts";
import {
  type Account,
  type GroupHost,
  type HostedGroup,
  type postToBoard,
  type readBoard,
  canPost,
  isMessageText,
} from "atproto-groups";
import type { ProfileNames } from "../lib/profile-names.ts";

type Member = Extract<TeamResponse, { status: "member" }>["members"][number];

type Team = Pick<HostedGroup, "did" | "read" | "locate"> & { name: string };

/** Finds the teams that whoever `account` is signed in as is on. */
export type FindTeams = (account: Account) => Promise<Team[]>;

/** Finds teams among the groups on `host`, by name. */
export function teamFinder(host: GroupHost): FindTeams {
  return async (account) =>
    (await host.groupsOf(account))
      .map((group) => ({ ...group, name: group.name || group.handle }))
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name, "nb") || a.did.localeCompare(b.did),
      );
}

/** Who is asking, and how to reach the team as them. */
export type BoardAccess = {
  /** The DID of whoever is signed in, if anyone. */
  viewer: (req: IncomingMessage) => string | undefined;
  /** Their session with their own PDS. */
  account: (did: string) => Promise<Account>;
  read: typeof readBoard;
  post: typeof postToBoard;
  /** Display names for members, so they are shown by name. Optional. */
  names?: ProfileNames;
};

/**
 * What whoever is signed in may see of their team `chosen`, a DID, or of their
 * first if they aren't on that one. `undefined` when nobody is signed in, and
 * there are teams to ask about: without a group host, `findTeams` is
 * `undefined`.
 */
export async function readTeam(
  findTeams: FindTeams | undefined,
  access: BoardAccess,
  req: IncomingMessage,
  chosen?: string | null,
): Promise<TeamResponse | undefined> {
  if (!findTeams) return { status: "none" };
  const viewer = access.viewer(req);
  if (viewer === undefined) return undefined;
  const account = await access.account(viewer);
  const teams = await findTeams(account);
  const team = teams.find(({ did }) => did === chosen) ?? teams[0];
  const group = await team?.read(viewer, account);
  if (!team || group?.status !== "member") return { status: "not-member" };

  const [board, names] = await Promise.all([
    boardFor(team, access, account),
    access.names?.(group.members.map((m) => m.did)) ??
      Promise.resolve<Record<string, string>>({}),
  ]);
  const members: Member[] = group.members.map((member) =>
    names[member.did] ? { ...member, name: names[member.did] } : member,
  );
  const shownAs = new Map(members.map((m) => [m.did, m.name ?? m.handle]));
  return {
    status: "member",
    did: team.did,
    name: team.name,
    teams: teams.map(({ did, name }) => ({ did, name })),
    members,
    board: board
      ? {
          canPost: canPost(group, board),
          messages: board.messages.map((message) => ({
            ...message,
            author: shownAs.get(message.author) ?? message.author,
            authorDid: message.author,
          })),
        }
      : null,
  };
}

/** The board, or `undefined` if it can't be read: the team still shows. */
async function boardFor(team: Team, access: BoardAccess, account: Account) {
  try {
    return await access.read(await team.locate(), account);
  } catch (e) {
    console.error("Could not read the team's messages:", e);
    return undefined;
  }
}

/** The most a message request can hold: the longest text, and room to spare. */
const BODY_LIMIT = 64 * 1024;

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > BODY_LIMIT) return undefined;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

/** Posts a message to a team of whoever is signed in, as them. */
export async function postMessage(
  findTeams: FindTeams | undefined,
  access: BoardAccess,
  req: IncomingMessage,
): Promise<{ status: number; body: object }> {
  const refuse = (status: number, error: string) => ({
    status,
    body: { error },
  });
  const viewer = access.viewer(req);
  if (viewer === undefined) return refuse(401, "Authentication required");
  // Another site's form can't send JSON without asking first.
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    return refuse(415, "Expected application/json");
  }
  const body = await readBody(req);
  const {
    team: did,
    text,
    important,
  } = (body ?? {}) as Record<string, unknown>;
  if (!isMessageText(text)) return refuse(400, "Invalid message");

  try {
    const account = await access.account(viewer);
    // Never another team than the one asked for.
    const team = (await findTeams?.(account))?.find((t) => t.did === did);
    const group = await team?.read(viewer, account);
    if (!team || group?.status !== "member") {
      return refuse(403, "Not a member");
    }
    const where = await team.locate();
    const board = await access.read(where, account);
    if (!board || !canPost(group, board)) {
      return refuse(403, "Not allowed to post");
    }
    await access.post(where, account, {
      text: text.trim(),
      important: important === true,
    });
    return { status: 201, body: { ok: true } };
  } catch (e) {
    console.error("Could not post to the team:", e);
    return refuse(502, "Could not post the message");
  }
}
