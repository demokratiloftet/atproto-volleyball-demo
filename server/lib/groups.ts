// Reads an Atmosphere Groups group (org.atgrp) on its group host: its public
// profile, and, once one of its admins has approved this app, its members.
// Generic on purpose: no volleyball terms, so it can move into atproto-groups.

import { createDidResolver } from "@atproto-labs/did-resolver";
import { Client, XrpcResponseError, l } from "@atproto/lex";
import { SpaceReader, delegationTokenProviderFor } from "@atproto/lex-space";
import {
  NodeOAuthClient,
  type OAuthSession,
  buildAtprotoLoopbackClientMetadata,
  requestLocalLock,
} from "@atproto/oauth-client-node";
import { publicFetch } from "atproto-identity";

type Did = `did:${string}:${string}`;

/** Where the group lives, and how to reach it. From the operator's config. */
export type GroupConfig = {
  /** The group's handle or DID, e.g. `riders.groups.localtest.me`. */
  group?: string;
  /** The PLC directory the group's DID is in. Defaults to plc.directory. */
  plcUrl?: string;
  /** A server that resolves the group's handle: its group host. */
  handleResolver?: string;
  /**
   * In development only: the name that reaches this machine's `localhost`.
   * A local group-host names its own addresses as `localhost`, which, from
   * inside the devcontainer, is the container rather than the Mac. Set it to
   * `host.docker.internal` there.
   */
  loopbackHost?: string;
  /**
   * Where the group host sends the browser back to after an admin approves
   * the app. Without it, the app can't sign in as the group. A loopback
   * address (`http://127.0.0.1:…`), since the app is a loopback OAuth client:
   * for development only.
   */
  callbackUrl?: string;
};

export type GroupMember = {
  did: string;
  /** From the member's DID document, if it names one. */
  handle?: string;
  /** The display names of the member's roles. */
  roles: string[];
  /** Whether the member has confirmed the membership in their own repo. */
  confirmed: boolean;
};

/** The group, as much of it as the person asking may see. */
export type GroupView =
  /** No admin has approved the app, so it can't tell who is a member. */
  | { status: "not-connected"; name?: string }
  | { status: "not-member" }
  /** `name` is `undefined` when the group shows its profile only to members. */
  | {
      status: "member";
      name?: string;
      members: GroupMember[];
      /** The keys of the roles held by the person asking. */
      viewerRoles: string[];
    };

/** A group's DID, and how to reach what is named by one. */
export type GroupLocation = {
  did: Did;
  didResolver: ReturnType<typeof createDidResolver>;
  fetch: typeof globalThis.fetch;
};

// The records this file reads, from the Atmosphere Groups lexicons. Only these
// are declared, so anything else in a space comes back as invalid.
const about = l.record(
  "literal:self",
  "org.atgrp.about",
  l.object({
    displayName: l.string({ maxGraphemes: 64, maxLength: 640 }),
    description: l.optional(l.string({ maxGraphemes: 2000, maxLength: 20000 })),
  }),
);
const role = l.record(
  "any",
  "org.atgrp.role",
  l.object({
    displayName: l.optional(l.string({ maxGraphemes: 64, maxLength: 640 })),
    permissions: l.optional(
      l.array(l.string({ minLength: 1, maxLength: 2000 }), { maxLength: 100 }),
    ),
  }),
);
const membership = l.record(
  "any",
  "org.atgrp.membership",
  l.object({
    roles: l.array(l.string({ format: "record-key" }), { maxLength: 100 }),
    createdAt: l.string({ format: "datetime" }),
  }),
);
const confirmation = l.record(
  "literal:self",
  "org.atgrp.confirmation",
  l.object({ createdAt: l.string({ format: "datetime" }) }),
);
const label = l.record(
  "tid",
  "com.atproto.label.record",
  l.object({
    uri: l.string({ format: "uri" }),
    val: l.string({ maxLength: 128 }),
    cts: l.string({ format: "datetime" }),
    exp: l.optional(l.string({ format: "datetime" })),
  }),
);
const meta = l.space("literal:self", "org.atgrp.meta", [about]);
const members = l.space("literal:self", "org.atgrp.members", [
  role,
  membership,
  confirmation,
  label,
]);

// What the app asks of the group: to read its two spaces. The host keeps of it
// what the approving member's roles hold.
const SCOPE = [
  "atproto",
  "space:org.atgrp.meta?action=read",
  "space:org.atgrp.members?action=read",
].join(" ");

// The permission set only a group's admins hold.
const ADMIN_SET = "include:org.atgrp.authManageAdmin";

/**
 * A `fetch` that sends requests for `localhost` to `loopbackHost` instead.
 * Without `loopbackHost`, it's the ordinary `fetch`.
 */
function loopbackFetch(loopbackHost?: string): typeof globalThis.fetch {
  if (!loopbackHost) return globalThis.fetch;
  return (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      url.hostname = loopbackHost;
    }
    return input instanceof Request
      ? globalThis.fetch(new Request(url, input), init)
      : globalThis.fetch(url, init);
  };
}

const memory = <T>() => {
  const kept = new Map<string, T>();
  return {
    get: async (key: string) => kept.get(key),
    set: async (key: string, value: T) => void kept.set(key, value),
    del: async (key: string) => void kept.delete(key),
  };
};

/** A record in a members space, as a `SpaceReader` gives it. */
type MembersRecord = SpaceReader.AllRecordsItem<typeof members>;

/**
 * Who is in `group`, from the records in its members space, with the names of
 * their roles and whether they are an admin.
 */
export async function membersOf(
  group: string,
  records: AsyncIterable<MembersRecord> | Iterable<MembersRecord>,
) {
  const roles = new Map<string, { name: string; admin: boolean }>();
  const memberships = new Map<string, string[]>();
  const confirmed = new Set<string>();
  const takenDown = new Set<string>();
  const now = new Date().toISOString();
  for await (const r of records) {
    if (!r.valid) continue;
    // The one record a member writes: a confirmation, in their own repo.
    if (r.collection === confirmation.$type) confirmed.add(r.repo);
    // Members can write the others to their own repos too. Only the group's
    // own count, or a member could make themselves an admin.
    if (r.repo !== group) continue;
    if (r.collection === role.$type) {
      roles.set(r.rkey, {
        name: r.record.displayName ?? r.rkey,
        admin: (r.record.permissions ?? []).some(
          (p) => p === ADMIN_SET || p.startsWith(`${ADMIN_SET}?`),
        ),
      });
    }
    // Keyed by the member's DID.
    if (r.collection === membership.$type) {
      memberships.set(r.rkey, r.record.roles);
    }
    // Labels count until they lapse.
    if (r.collection === label.$type) {
      const { uri, val, exp } = r.record;
      if (val === "!takedown" && (!exp || exp > now)) takenDown.add(uri);
    }
  }
  // A member the group has taken down no longer counts as one.
  return [...memberships]
    .filter(([did]) => !takenDown.has(did))
    .map(([did, held]) => ({
      did,
      roles: held.map((key) => roles.get(key)?.name ?? key),
      roleKeys: held,
      admin: held.some((key) => roles.get(key)?.admin),
      confirmed: confirmed.has(did),
    }));
}

/**
 * Connects to one group. Create it once per server: it keeps the group's
 * session in memory, so a restart means an admin approves the app again.
 */
export function createGroupConnection(config: GroupConfig) {
  const plcDirectoryUrl = config.plcUrl ?? "https://plc.directory";
  // A PLC directory on http is a test network's, whose hosts are on http too.
  const allowHttp = plcDirectoryUrl.startsWith("http:");
  // Members' DID documents name the servers to read from, and can name any
  // server: outside a test network, only public addresses are asked.
  const fetch = allowHttp ? loopbackFetch(config.loopbackHost) : publicFetch;
  const didResolver = createDidResolver({ plcDirectoryUrl, allowHttp, fetch });

  let groupDid: Did | undefined;
  let session: OAuthSession | undefined;

  // The member who approved the app: the host names them beside the tokens it
  // answers with, in a field the OAuth client doesn't keep. So the client's
  // requests go through this, which reads it.
  let approver: string | undefined;
  const oauthFetch: typeof globalThis.fetch = async (input, init) => {
    const res = await fetch(input, init);
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.pathname === "/oauth/token" && res.ok) {
      const { member } = (await res.clone().json()) as { member?: unknown };
      approver = typeof member === "string" ? member : undefined;
    }
    return res;
  };

  let oauth: NodeOAuthClient | undefined;
  function oauthClient(): NodeOAuthClient {
    if (!config.callbackUrl) throw new Error("No callbackUrl configured");
    oauth ??= new NodeOAuthClient({
      clientMetadata: buildAtprotoLoopbackClientMetadata({
        scope: SCOPE,
        redirect_uris: [config.callbackUrl as `http://127.0.0.1:${string}`],
      }),
      stateStore: memory(),
      sessionStore: memory(),
      requestLock: requestLocalLock,
      plcDirectoryUrl,
      allowHttp,
      fetch: oauthFetch,
    });
    return oauth;
  }

  async function resolveGroup(): Promise<Did> {
    if (groupDid) return groupDid;
    const group = config.group!;
    if (group.startsWith("did:")) return (groupDid = group as Did);
    if (!config.handleResolver) {
      throw new Error("A handle resolver is needed to resolve a handle");
    }
    const url = new URL(
      "/xrpc/com.atproto.identity.resolveHandle",
      config.handleResolver,
    );
    url.searchParams.set("handle", group);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not resolve ${group}: ${res.status}`);
    const { did } = (await res.json()) as { did?: unknown };
    if (typeof did !== "string" || !did.startsWith("did:")) {
      throw new Error(`Could not resolve ${group}`);
    }
    return (groupDid = did as Did);
  }

  /** The group's name, from its meta space, as anyone may read it. */
  async function readName(did: Did): Promise<string | undefined> {
    const reader = SpaceReader.openSpace(
      meta,
      { authority: did },
      { didResolver, fetch },
    );
    try {
      for await (const r of reader.allRecords()) {
        if (r.valid && r.collection === about.$type) {
          return r.record.displayName;
        }
      }
    } catch (e) {
      // The host answers SpaceNotFound to anyone but members of a group that
      // keeps its profile to them, the same as for a space that isn't there.
      if (e instanceof XrpcResponseError && e.error === "SpaceNotFound") {
        return undefined;
      }
      throw e;
    }
    return undefined;
  }

  /** The group's members, read as the group. */
  function readMembers(did: Did, signedIn: OAuthSession) {
    const client = new Client(signedIn);
    const reader = SpaceReader.openSpace(
      members,
      { authority: did },
      {
        delegationTokenProvider: delegationTokenProviderFor(client.agent),
        didResolver,
        fetch,
      },
    );
    return membersOf(did, reader.allRecords());
  }

  /** The handle a DID document names, if any. */
  async function handleOf(did: string): Promise<string | undefined> {
    try {
      const doc = await didResolver.resolve(did as Did);
      return doc.alsoKnownAs
        ?.find((aka: string) => aka.startsWith("at://"))
        ?.slice("at://".length);
    } catch {
      return undefined;
    }
  }

  return {
    /** Whether the app has a group to read. */
    configured: Boolean(config.group),

    /** Whether the app can ask an admin to approve it. */
    canConnect: Boolean(config.group && config.callbackUrl),

    /**
     * The group, as `viewer` may see it: only members get its members.
     * `viewer` is the DID of whoever is signed in, which the caller has
     * checked. `undefined` when no group is configured.
     */
    async read(viewer: string): Promise<GroupView | undefined> {
      if (!config.group) return undefined;
      const did = await resolveGroup();
      if (!session) {
        return { status: "not-connected", name: await readName(did) };
      }
      const found = await readMembers(did, session);
      const self = found.find((member) => member.did === viewer);
      if (!self) return { status: "not-member" };
      return {
        status: "member",
        name: await readName(did),
        viewerRoles: self.roleKeys,
        members: await Promise.all(
          found.map(async ({ did, roles, confirmed }) => ({
            did,
            handle: await handleOf(did),
            roles,
            confirmed,
          })),
        ),
      };
    },

    /** For reading the group's other spaces, as someone signed in. */
    async locate(): Promise<GroupLocation> {
      return { did: await resolveGroup(), didResolver, fetch };
    },

    /** Where to send the browser for an admin of the group to approve the app. */
    async authorizeUrl(): Promise<URL> {
      return oauthClient().authorize(await resolveGroup(), { scope: SCOPE });
    },

    /**
     * Finishes the approval, with the query the group host sent the browser
     * back with. Only an admin may give the app the group: someone holding
     * less may read more of it than the app should let them. A session
     * anyone else approved is given back, and this throws.
     */
    async callback(params: URLSearchParams): Promise<void> {
      approver = undefined;
      const { session: signedIn } = await oauthClient().callback(params);
      const found = await readMembers(await resolveGroup(), signedIn);
      const isAdmin = found.some((m) => m.did === approver && m.admin);
      if (!isAdmin) {
        await signedIn.signOut();
        throw new Error("The app was approved by someone who isn't an admin");
      }
      session = signedIn;
    },
  };
}

export type GroupConnection = ReturnType<typeof createGroupConnection>;
