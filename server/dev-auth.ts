// Local development only: sign in as one of group-host's test accounts
// (alice.test, bob.test) on the PDS its `just dev` starts, to work on groups
// before players can sign in. Only server/dev.ts uses this, so it is never
// part of a deployed app.

import {
  AuthService,
  AuthStore,
  createAtprotoProvider,
  createPdsHandleResolver,
  restrictedFetch,
  type AuthContext,
} from "atproto-identity";
import { BOARD_SCOPE } from "./lib/group-board.ts";
import { GROUP_SCOPE } from "./lib/groups.ts";

/** `undefined` unless DEV_LOGIN_PDS_URL and GROUP_PLC_URL are set. */
export function buildDevAuth(origin: string): AuthContext | undefined {
  const pdsUrl = process.env.DEV_LOGIN_PDS_URL;
  const plcUrl = process.env.GROUP_PLC_URL;
  if (!pdsUrl || !plcUrl) return undefined;

  // Reaches those two servers and nothing else. From inside the devcontainer,
  // their localhost is the Mac's, which GROUP_LOOPBACK_HOST names.
  const routes = [pdsUrl, plcUrl].map((address) => {
    const target = new URL(address);
    const named = target.origin;
    target.hostname = process.env.GROUP_LOOPBACK_HOST ?? target.hostname;
    return [named, target.origin];
  });
  const fetch = restrictedFetch(Object.fromEntries(routes));

  const store = new AuthStore("./.runtime/dev-auth");
  const atproto = createAtprotoProvider({
    origin,
    store,
    // To read the team, and read and post its messages, as the test account.
    scope: `atproto ${GROUP_SCOPE} ${BOARD_SCOPE}`,
    plcUrl,
    fetch,
    handleResolver: createPdsHandleResolver(pdsUrl, fetch),
    allowHttp: true,
  });
  return {
    store,
    atproto,
    service: new AuthService({ store, atproto, origin }),
  };
}
