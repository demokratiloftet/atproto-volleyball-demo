// Hook that fetches `/api/me` once on mount. Returns the signed-in user's
// DID and pilot role, or `null` when not logged in / the server is down.

import { useEffect, useState } from "react";
import { isRoleId, type RoleId } from "./roles.ts";

export type Me = { did: string; role: RoleId | null };

export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/me", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body: { did?: unknown; role?: unknown }) => {
        if (controller.signal.aborted) return;
        if (typeof body.did !== "string") {
          setMe(null);
          return;
        }
        setMe({ did: body.did, role: isRoleId(body.role) ? body.role : null });
      })
      .catch(() => {
        /* not logged in or server down; stay null */
      });
    return () => controller.abort();
  }, []);

  return me;
}
