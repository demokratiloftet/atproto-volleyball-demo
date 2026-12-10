import { createAtprotoClient } from "atproto-client";

/**
 * Build the AT Protocol client the demo uses to talk to the PDS. The URL
 * comes from the operator (PDS_URL env). The client itself is stateless;
 * each caller passes its own session when needed.
 */
export function atprotoClient(pdsUrl: string) {
  return createAtprotoClient({ url: pdsUrl });
}
