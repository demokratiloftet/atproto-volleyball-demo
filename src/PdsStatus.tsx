import { useEffect, useState } from "react";
import type { PdsStatusResponse } from "../server/api.ts";

type PdsState =
  | "loading"
  | "available"
  | "unavailable"
  | "not-configured"
  /** Not signed in, so the server does not say. */
  | "unknown";

// Nothing is shown for "unknown".
const LABELS: Record<Exclude<PdsState, "unknown">, string> = {
  loading: "sjekker…",
  available: "tilkoblet",
  unavailable: "utilgjengelig",
  "not-configured": "ikke konfigurert",
};

/** Shows whether the server can reach its PDS. Only shown in development. */
export function PdsStatus() {
  const [pds, setPds] = useState<PdsState>("loading");

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch("/api/pds")
      .then(async (r) => {
        if (r.status === 401) return setPds("unknown");
        if (!r.ok) return setPds("unavailable");
        const data = (await r.json()) as PdsStatusResponse;
        if (!data.configured) setPds("not-configured");
        else setPds(data.available ? "available" : "unavailable");
      })
      .catch(() => setPds("unavailable"));
  }, []);

  if (!import.meta.env.DEV || pds === "unknown") return null;

  return (
    <span>
      PDS: <strong>{LABELS[pds]}</strong>
      {pds === "not-configured" && (
        <>
          {" "}
          · set <code>PDS_URL</code> in <code>.env</code>
        </>
      )}
    </span>
  );
}
