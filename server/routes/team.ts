// The team group of whoever is signed in, and its messages, for /api/team. Only
// members of the group get to see it, and only those its board lets post do.

import type { IncomingMessage } from "node:http";
import type { TeamResponse } from "../api.ts";
import {
  type Account,
  type Group,
  type postToBoard,
  type readBoard,
  createGroup,
  groupsOf,
  isMessageText,
} from "atproto-groups";
import { publicFetch } from "atproto-identity";

type Team = Pick<Group, "read" | "locate">;

/** Finds the team of whoever `account` is signed in as, if they are on one. */
export type FindTeam = (account: Account) => Promise<Team | undefined>;

/**
 * Finds teams among the groups on the group host at `host`. `plcUrl` is the
 * PLC directory their DIDs are in. Someone on several teams gets the first the
 * host lists.
 */
export function teamFinder(
  host: string,
  plcUrl?: string,
  list: typeof groupsOf = groupsOf,
): FindTeam {
  // Kept, because each remembers the DID documents it has looked up.
  const teams = new Map<string, Team>();
  return async (account) => {
    const [first] = await list(host, account);
    if (!first) return undefined;
    let team = teams.get(first.did);
    if (!team) {
      team = createGroup({ group: first.did, plcUrl }, publicFetch);
      teams.set(first.did, team);
    }
    return team;
  };
}

/** Who is asking, and how to reach the team as them. */
export type BoardAccess = {
  /** The DID of whoever is signed in, if anyone. */
  viewer: (req: IncomingMessage) => string | undefined;
  /** Their session with their own PDS. */
  account: (did: string) => Promise<Account>;
  read: typeof readBoard;
  post: typeof postToBoard;
};

/**
 * What whoever is signed in may see of their team. `undefined` when nobody is,
 * and there are teams to ask about: without a group host, `findTeam` is
 * `undefined`.
 */
export async function readTeam(
  findTeam: FindTeam | undefined,
  access: BoardAccess,
  req: IncomingMessage,
): Promise<TeamResponse | undefined> {
  if (!findTeam) return { status: "none" };
  const viewer = access.viewer(req);
  if (viewer === undefined) return undefined;
  const account = await access.account(viewer);
  const team = await findTeam(account);
  const group = await team?.read(viewer, account);
  if (!team || group?.status !== "member") return { status: "not-member" };

  const board = await boardFor(team, access, account);
  const handles = new Map(group.members.map((m) => [m.did, m.handle]));
  return {
    status: "member",
    name: group.name ?? null,
    members: group.members,
    board: board
      ? {
          canPost: canPost(group.viewerRoles, board.writerRoles),
          messages: board.messages.map((message) => ({
            ...message,
            author: handles.get(message.author) ?? message.author,
          })),
        }
      : null,
  };
}

const canPost = (held: string[], writers: string[]) =>
  held.some((role) => writers.includes(role));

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

/** Posts a message to the team of whoever is signed in, as them. */
export async function postMessage(
  findTeam: FindTeam | undefined,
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
  const { text, important } = (body ?? {}) as Record<string, unknown>;
  if (!isMessageText(text)) return refuse(400, "Invalid message");

  try {
    const account = await access.account(viewer);
    const team = await findTeam?.(account);
    const group = await team?.read(viewer, account);
    if (!team || group?.status !== "member") {
      return refuse(403, "Not a member");
    }
    const where = await team.locate();
    const board = await access.read(where, account);
    if (!board || !canPost(group.viewerRoles, board.writerRoles)) {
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
