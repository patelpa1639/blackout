// Use only the public, component-managed storage URL returned from an exact
// deployment lookup. The request can name a build artifact, never an origin.
type Asset = { storageUrl?: string; etag?: string };
type Lookup = (path: string) => Promise<Asset | null>;
const missing = () => new Response("Not found", { status: 404 });

function acceptsBrotli(value: string | null) {
  if (!value) return false;
  for (const item of value.toLowerCase().split(",")) {
    const [coding, weight] = item.trim().split(/\s*;\s*/);
    if (coding !== "br") continue;
    if (!weight) return true;
    const q = /^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.exec(weight);
    return !!q && Number(q[1]) > 0;
  }
  return false;
}

export async function serveCode(
  request: Request,
  lookup: Lookup,
  read: typeof fetch = fetch,
) {
  const path = new URL(request.url).pathname;
  if (!/^\/code\/[a-zA-Z0-9_-]{1,96}-[a-zA-Z0-9_-]{8,32}\.(js|css)$/.test(path))
    return missing();
  const compressed = acceptsBrotli(request.headers.get("Accept-Encoding"))
    ? await lookup(path + ".br")
    : null;
  const asset = compressed?.storageUrl ? compressed : await lookup(path);
  if (!asset?.storageUrl) return missing();
  const headers = new Headers({
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    Vary: "Accept-Encoding",
    "Content-Type": path.endsWith(".js")
      ? "text/javascript; charset=utf-8"
      : "text/css; charset=utf-8",
  });
  if (asset === compressed) headers.set("Content-Encoding", "br");
  if (asset.etag) {
    headers.set("ETag", asset.etag);
    const tags = request.headers
      .get("If-None-Match")
      ?.split(",")
      .map((token) => token.trim().replace(/^W\//, ""));
    if (tags?.includes(asset.etag) || tags?.includes("*"))
      return new Response(null, { status: 304, headers });
  }
  const response = await read(asset.storageUrl);
  if (!response.ok || !response.body)
    return new Response("Asset unavailable", { status: 502 });
  return new Response(response.body, { headers });
}
