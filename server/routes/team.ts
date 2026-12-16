// The team group and its messages, for /api/team. Only members of the group
// get to see it, and only those its board lets post do.

import type { IncomingMessage } from "node:http";
import type { TeamResponse } from "../api.ts";
import {
  type Account,
  type postToBoard,
  type readBoard,
  isMessageText,
} from "../lib/group-board.ts";
import type { GroupConnection } from "../lib/groups.ts";

type Team = Pick<
  GroupConnection,
  "configured" | "canConnect" | "read" | "locate"
>;

/** Who is asking, and how to reach the board as them. */
export type BoardAccess = {
  /** The DID of whoever is signed in, if anyone. */
  viewer: (req: IncomingMessage) => string | undefined;
  /** Their session with their own PDS. */
  account: (did: string) => Promise<Account>;
  read: typeof readBoard;
  post: typeof postToBoard;
};

/**
 * What whoever is signed in may see of the team. `undefined` when nobody is,
 * and there is a team to ask about.
 */
export async function readTeam(
  team: Team,
  access: BoardAccess,
  req: IncomingMessage,
): Promise<TeamResponse | undefined> {
  if (!team.configured) return { status: "none" };
  const viewer = access.viewer(req);
  if (viewer === undefined) return undefined;
  const group = await team.read(viewer);
  switch (group?.status) {
    case undefined:
      return { status: "none" };
    case "not-connected":
      return {
        status: "not-connected",
        name: group.name ?? null,
        canConnect: team.canConnect,
      };
    case "not-member":
      return { status: "not-member" };
    case "member": {
      const board = await boardFor(team, access, viewer);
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
  }
}

const canPost = (held: string[], writers: string[]) =>
  held.some((role) => writers.includes(role));

/** The board, or `undefined` if it can't be read: the team still shows. */
async function boardFor(team: Team, access: BoardAccess, viewer: string) {
  try {
    return await access.read(await team.locate(), await access.account(viewer));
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

/** Posts a message to the team as whoever is signed in. */
export async function postMessage(
  team: Team,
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
    const group = await team.read(viewer);
    if (group?.status !== "member") return refuse(403, "Not a member");
    const where = await team.locate();
    const account = await access.account(viewer);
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
