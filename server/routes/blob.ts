// Proxies blob reads from the PDS so the browser never needs direct network
// access to it. Required in prod where the pilot PDS is not publicly
// addressable (see project_pds_isolation). Auth-gated like the other /api/*
// routes — only signed-in users see images.

const BLOB_PATH = "/xrpc/com.atproto.sync.getBlob";
const ALLOWED_CONTENT_TYPES = new Set([
  "image/svg+xml",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export type BlobResponse = {
  status: number;
  headers: Record<string, string>;
  body: Buffer | null;
};

export async function readBlob(
  pdsUrl: string | undefined,
  did: string,
  cid: string,
): Promise<BlobResponse> {
  if (!pdsUrl) return { status: 502, headers: {}, body: null };
  if (!/^did:(plc|web):[A-Za-z0-9.:_%-]+$/.test(did))
    return { status: 400, headers: {}, body: null };
  if (!/^[A-Za-z0-9]{10,100}$/.test(cid))
    return { status: 400, headers: {}, body: null };

  const url = new URL(BLOB_PATH, pdsUrl);
  url.searchParams.set("did", did);
  url.searchParams.set("cid", cid);
  const res = await fetch(url);
  if (!res.ok) return { status: res.status, headers: {}, body: null };

  const contentType = res.headers.get("content-type") ?? "";
  const simpleType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_CONTENT_TYPES.has(simpleType))
    return { status: 415, headers: {}, body: null };

  const body = Buffer.from(await res.arrayBuffer());
  return {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=3600",
    },
    body,
  };
}
