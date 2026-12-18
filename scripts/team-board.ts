// Makes the team's message board in the team group (GROUP) for `pnpm seed`,
// as the organiser, who runs the group. Only the group itself can make a
// space, so this asks the group host for a token to act as the group
// (getGroupAuth), bound to a key made here (DPoP), as group-host's own
// `atgrp space create` does.

import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { BOARD_KEY, BOARD_TYPE, createGroup } from "atproto-groups";
import { publicFetch } from "atproto-identity";

/** Everyone on the team reads; admins (the coaches) post. */
const POLICY = {
  $type: "org.atgrp.policy",
  grants: [
    { role: "member", read: true },
    { role: "admin", read: true, write: true },
  ],
};

const base64url = (bytes: Buffer | string) =>
  Buffer.from(bytes).toString("base64url");

/** Signs DPoP proofs with a key of its own, as RFC 9449 says. */
function dpopSigner() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const { kty, crv, x, y } = publicKey.export({ format: "jwk" });
  const header = base64url(
    JSON.stringify({ typ: "dpop+jwt", alg: "ES256", jwk: { kty, crv, x, y } }),
  );
  return (url: string, nonce?: string, token?: string) => {
    const claims = base64url(
      JSON.stringify({
        jti: randomUUID(),
        htm: "POST",
        htu: url,
        iat: Math.floor(Date.now() / 1000),
        ...(nonce && { nonce }),
        ...(token && {
          ath: base64url(createHash("sha256").update(token).digest()),
        }),
      }),
    );
    const signature = sign("sha256", Buffer.from(`${header}.${claims}`), {
      key: privateKey,
      dsaEncoding: "ieee-p1363",
    });
    return `${header}.${claims}.${base64url(signature)}`;
  };
}

export async function seedTeamBoard(
  pdsUrl: string,
  accessJwt: string,
): Promise<void> {
  const group = createGroup(
    {
      group: process.env.GROUP,
      plcUrl: process.env.GROUP_PLC_URL,
      handleResolver: process.env.GROUP_HANDLE_RESOLVER,
      loopbackHost: process.env.GROUP_LOOPBACK_HOST,
    },
    publicFetch,
  );
  if (!group.configured) {
    console.log("No team group (GROUP), so no team board.");
    return;
  }
  const { did, didResolver, fetch } = await group.locate();

  // The group host, as the group's DID document names it.
  const doc = await didResolver.resolve(did);
  const host = doc.service?.find(
    (s: { id: string }) => s.id === "#atproto_pds",
  )?.serviceEndpoint;
  if (typeof host !== "string") throw new Error(`${did} names no host`);
  const hostDid = await fetch(`${host}/xrpc/com.atproto.server.describeServer`)
    .then((r) => r.json() as Promise<{ did: string }>)
    .then((server) => server.did);

  const proof = dpopSigner();
  let nonce: string | undefined;
  /** POSTs to the host with a fresh proof, again with its nonce if asked. */
  async function post(
    method: string,
    authorization: string,
    body: unknown,
    token?: string,
  ): Promise<{ ok: boolean; answer: Record<string, unknown> }> {
    const url = `${host}/xrpc/${method}`;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization,
          dpop: proof(url, nonce, token),
        },
        body: JSON.stringify(body),
      });
      nonce = res.headers.get("dpop-nonce") ?? nonce;
      const stale = res.headers
        .get("www-authenticate")
        ?.includes("use_dpop_nonce");
      if (stale && attempt === 0) continue;
      return { ok: res.ok, answer: await res.json().catch(() => ({})) };
    }
  }

  // The organiser's PDS vouches for them to the host...
  const lxm = "org.atgrp.internal.getGroupAuth";
  const service = await globalThis
    .fetch(
      `${pdsUrl}/xrpc/com.atproto.server.getServiceAuth?` +
        new URLSearchParams({ aud: hostDid, lxm }),
      { headers: { authorization: `Bearer ${accessJwt}` } },
    )
    .then((r) => r.json() as Promise<{ token: string }>);

  // ...the host lets them act as the group for the board's space...
  const space = `at:space/${did}/${BOARD_TYPE}/${BOARD_KEY}`;
  const auth = await post(lxm, `Bearer ${service.token}`, {
    group: did,
    space,
  });
  if (!auth.ok) throw new Error(`getGroupAuth: ${JSON.stringify(auth.answer)}`);
  const token = String(auth.answer.accessJwt);

  // The host lets the group make the space only while it isn't there.
  if (!String(auth.answer.scope).includes("manage=create")) {
    console.log(`The team board in ${process.env.GROUP} is there already.`);
    return;
  }

  // ...and they make it as the group.
  const made = await post(
    "com.atproto.space.createSpace",
    `DPoP ${token}`,
    { spaceType: BOARD_TYPE, skey: BOARD_KEY, policy: POLICY },
    token,
  );
  if (!made.ok) throw new Error(`createSpace: ${JSON.stringify(made.answer)}`);
  console.log(`Made the team board in ${process.env.GROUP}.`);
}
