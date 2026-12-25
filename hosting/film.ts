// The competition player can load a direct HTTPS mp4. Media players may
// ask for just the first two bytes, a slice in the middle or the file tail.
export const movies = [
  "/film/fault.mp4",
  "/film/answer.mp4",
  "/film/blackout.mp4",
  "/film/pay.mp4",
] as const;
type Asset = { storageUrl?: string; etag?: string };
type Lookup = (path: string) => Promise<Asset | null>;
type Slice = { start: number; end: number };

function slice(value: string, size: number): Slice | "ignore" | "empty" {
  // A server may ignore unsupported units and multi-part requests.
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || !(match[1] || match[2])) return "ignore";
  const left = Number(match[1]);
  const right = Number(match[2]);
  if (!match[1]) {
    if (!right || !size) return "empty";
    return { start: Math.max(0, size - right), end: size - 1 };
  }
  if (match[2] && left > right) return "ignore";
  if (left >= size) return "empty";
  return { start: left, end: match[2] ? Math.min(right, size - 1) : size - 1 };
}

const unavailable = () => new Response("Film unavailable", { status: 502 });

// The offline pack contains one short MP4. Native players still ask its
// service worker for byte ranges, including the initial two-byte probe.
export async function savedFilm(request: Request, cached: Response) {
  const range = request.headers.get("Range");
  const match = request.headers.get("If-Range");
  if (
    !range ||
    cached.status !== 200 ||
    (match && cached.headers.get("ETag") !== match)
  )
    return cached;
  const file = await cached.blob();
  const part = slice(range, file.size);
  const headers = new Headers(cached.headers);
  headers.delete("Content-Encoding");
  headers.set("Accept-Ranges", "bytes");
  if (part === "empty") {
    headers.set("Content-Range", "bytes */" + file.size);
    headers.set("Content-Length", "0");
    return new Response(null, { status: 416, headers });
  }
  if (part === "ignore") {
    headers.set("Content-Length", String(file.size));
    return new Response(file, { headers });
  }
  const { start, end } = part;
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + file.size);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}

function sizeOf(response: Response) {
  const size = Number(response.headers.get("content-length"));
  return Number.isSafeInteger(size) && size > 0 ? size : null;
}

export async function serveFilm(
  request: Request,
  lookup: Lookup,
  read: typeof fetch = fetch,
) {
  const path = new URL(request.url).pathname;
  if (!movies.some((name) => name === path))
    return new Response(null, { status: 404 });
  const asset = await lookup(path);
  if (!asset?.storageUrl) return new Response(null, { status: 404 });
  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Range, ETag",
  });
  if (asset.etag) headers.set("ETag", asset.etag);
  const tags = request.headers
    .get("If-None-Match")
    ?.split(",")
    .map((s) => s.trim().replace(/^W\//, ""));
  if (tags?.includes("*") || (asset.etag && tags?.includes(asset.etag)))
    return new Response(null, { status: 304, headers });

  const validator = request.headers.get("If-Range");
  const range =
    request.method === "GET" && (!validator || validator === asset.etag)
      ? request.headers.get("Range")
      : null;
  const url = asset.storageUrl;
  try {
    if (!range) {
      const head = request.method === "HEAD";
      const full = await read(url, { method: head ? "HEAD" : "GET" });
      if (full.status !== 200 || (!head && !full.body)) return unavailable();
      const size = sizeOf(full);
      if (size !== null) headers.set("Content-Length", String(size));
      return new Response(head ? null : full.body, { headers });
    }
    // Resolve bounds against this immutable storage URL before forwarding.
    // An initial HEAD keeps a two-byte probe from downloading the whole film.
    const meta = await read(url, { method: "HEAD" });
    const size = sizeOf(meta);
    if (!meta.ok || size === null) return unavailable();
    const part = slice(range, size);
    if (part === "empty") {
      headers.set("Content-Range", "bytes */" + size);
      return new Response(null, { status: 416, headers });
    }
    if (part === "ignore") {
      const full = await read(url);
      if (full.status !== 200 || !full.body) return unavailable();
      headers.set("Content-Length", String(size));
      return new Response(full.body, { headers });
    }
    const { start, end } = part;
    const pair = start + "-" + end;
    const content = "bytes " + pair + "/" + size;
    const data = await read(url, { headers: { Range: "bytes=" + pair } });
    headers.set("Content-Length", String(end - start + 1));
    headers.set("Content-Range", content);
    if (
      data.status === 206 &&
      data.body &&
      data.headers.get("Content-Range") === content
    )
      return new Response(data.body, { status: 206, headers });
    if (data.status === 200 && data.body) {
      // Some storage adapters ignore Range. Only the packaged
      // videos can enter this path, all below the upload limit.
      const full = await data.blob();
      if (full.size === size)
        return new Response(full.slice(start, end + 1), {
          status: 206,
          headers,
        });
    }
    return unavailable();
  } catch {
    return unavailable();
  }
}
