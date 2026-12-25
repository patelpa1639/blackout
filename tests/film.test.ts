import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { movies, savedFilm, serveFilm } from "../hosting/film";

const origin = "https://example.test";
const storageUrl = "https://storage.test/asset";
const etag = '"recording"';
const payload = "0123456789";
const request = (
  headers: HeadersInit = {},
  method = "GET",
  path: string = movies[0],
) => new Request(origin + path, { headers, method });
const storage = async () => ({ storageUrl, etag });
const missing: typeof fetch = async () => {
  throw Error("not available");
};
const metadata = { "Content-Length": String(payload.length) };

test("saved playback serves the exact byte range without fetching the full demo", async () => {
  const make = () =>
    new Response(payload, {
      headers: { ETag: etag, "Content-Type": "video/mp4" },
    });
  for (const [range, status, body, header] of [
    ["bytes=0-1", 206, "01", "bytes 0-1/10"],
    ["bytes=-3", 206, "789", "bytes 7-9/10"],
    ["bytes=8-", 206, "89", "bytes 8-9/10"],
    ["bytes=9-14", 206, "9", "bytes 9-9/10"],
    ["bytes=10-", 416, "", "bytes */10"],
    ["bytes=9-4", 200, payload, null],
    ["items=1-2", 200, payload, null],
  ] as const) {
    const response = await savedFilm(
      request({ Range: range, "If-Range": etag }),
      make(),
    );
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Content-Range"), header);
    assert.equal(response.headers.get("Content-Length"), String(body.length));
    assert.equal(response.headers.get("Content-Type"), "video/mp4");
    assert.equal(await response.text(), body);
  }
  const unchanged = make();
  assert.equal(await savedFilm(request(), unchanged), unchanged);
  assert.equal(
    await savedFilm(
      request({ Range: "bytes=0-1", "If-Range": "old" }),
      unchanged,
    ),
    unchanged,
  );
});

test("a media player can probe, seek and resume a changed upload", async () => {
  const sent: string[] = [];
  const get: typeof fetch = async (input, init) => {
    const req = new Request(input, init);
    assert.equal(req.url, storageUrl);
    sent.push(req.method + " " + (req.headers.get("Range") ?? ""));
    if (req.method === "HEAD") return new Response(null, { headers: metadata });
    const range = req.headers.get("Range");
    if (!range) return new Response(payload, { headers: metadata });
    const [first, last] = range.slice(6).split("-").map(Number);
    return new Response(payload.slice(first, last + 1), {
      status: 206,
      headers: { "Content-Range": "bytes " + first + "-" + last + "/10" },
    });
  };
  const head = await serveFilm(request({}, "HEAD"), storage, get);
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  assert.equal(head.headers.get("content-length"), "10");
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  for (const [input, pair, want] of [
    ["bytes=0-1", "0-1", "01"],
    ["BYTES=4-7", "4-7", "4567"],
    ["bytes=8-", "8-9", "89"],
    ["bytes=-4", "6-9", "6789"],
    ["bytes=-40", "0-9", payload],
    ["bytes=3-99", "3-9", "3456789"],
  ]) {
    const res = await serveFilm(
      request({ range: input, "If-Range": etag }),
      storage,
      get,
    );
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Type"), "video/mp4");
    assert.equal(res.headers.get("Content-Range"), "bytes " + pair + "/10");
    assert.equal(res.headers.get("Content-Length"), String(want.length));
    assert.equal(await res.text(), want);
    assert.deepEqual(sent.slice(-2), ["HEAD ", "GET bytes=" + pair]);
  }
  for (const value of ["bytes=-0", "bytes=10-", "bytes=1234-1500"]) {
    const res = await serveFilm(request({ Range: value }), storage, get);
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("Content-Range"), "bytes */10");
  }
  for (const headers of [
    { Range: "bytes=1-3", "If-Range": '"old"' },
    { Range: "bytes=0-2,4-6" },
    { Range: "bytes=3-1" },
    { Range: "seconds=1-5" },
    {},
  ] as HeadersInit[]) {
    const full = await serveFilm(request(headers), storage, get);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("content-range"), null);
    assert.equal(await full.text(), payload);
  }
});

test("the film route leaves unrelated assets to the static site and never forwards viewer credentials", async () => {
  for (const path of movies) {
    const res = await serveFilm(
      request({ "If-None-Match": "W/" + etag }, "GET", path),
      storage,
      missing,
    );
    assert.equal(res.status, 304);
    assert.equal(res.headers.get("ETag"), etag);
  }
  let called = false;
  const res = await serveFilm(
    request({}, "GET", "/film/not-a-film.mp4"),
    async () => {
      called = true;
      return storage();
    },
    missing,
  );
  assert.equal(res.status, 404);
  assert.equal(called, false);
  assert.equal(
    (await serveFilm(request(), async () => null, missing)).status,
    404,
  );
  assert.equal((await serveFilm(request(), storage, missing)).status, 502);
  const partial = await serveFilm(
    request({
      Range: "bytes=2-4",
      Cookie: "visitor=synthetic",
      Authorization: "demo",
    }),
    storage,
    async (url, init) => {
      const req = new Request(url, init);
      assert.equal(req.headers.get("Cookie"), null);
      assert.equal(req.headers.get("Authorization"), null);
      return new Response(req.method === "HEAD" ? null : payload, {
        headers: metadata,
      });
    },
  );
  assert.equal(partial.status, 206);
  assert.equal(await partial.text(), "234");
  const bad = await serveFilm(
    request({ Range: "bytes=1-3" }),
    storage,
    async (_, init) =>
      init?.method === "HEAD"
        ? new Response(null, { headers: metadata })
        : new Response("xxx", {
            status: 206,
            headers: { "Content-Range": "bytes 2-4/10" },
          }),
  );
  assert.equal(bad.status, 502);
});

test("all gallery films can start before download completes and the intro contains no solution", () => {
  const folder = "public/film/";
  const captions = (name: string) =>
    readFileSync(folder + name + ".vtt", "utf8").trim();
  assert.deepEqual(
    readdirSync(folder)
      .filter((f) => f.endsWith(".mp4"))
      .map((f) => "/film/" + f)
      .sort(),
    [...movies].sort(),
  );
  for (const path of movies) {
    const file = readFileSync("public" + path);
    assert.equal(file.toString("ascii", 4, 8), "ftyp");
    const index = file.indexOf("moov");
    assert.ok(
      index > 0 && index < file.indexOf("mdat"),
      "Fast start is missing on " + path,
    );
    assert.ok(file.length < 10_000_000);
  }
  const parts = captions("blackout").split(/\n\s*\n/);
  assert.equal(parts[0], "WEBVTT");
  assert.equal(parts.length - 1, 37);
  assert.equal(captions("pay"), parts.slice(0, 4).join("\n\n"));
  assert.equal(parts[3].split("\n").pop(), "Would you charge them again?");
  assert.ok(readFileSync(folder + "pay.mp4").length < 750_000);
});
