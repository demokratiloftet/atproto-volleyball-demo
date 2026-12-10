import type { PdsStatusResponse } from "./api.ts";
import { atprotoClient } from "./atproto.ts";

// Operator supplies this fixed service URL. Never take an upstream URL from a request.
export async function pdsStatus(url?: string): Promise<PdsStatusResponse> {
  if (!url) return { configured: false, available: false };
  try {
    const info = await atprotoClient(url).rpc(
      "com.atproto.server.describeServer",
    );
    return {
      configured: true,
      available: true,
      inviteRequired: info.inviteCodeRequired === true,
    };
  } catch {
    return { configured: true, available: false };
  }
}
