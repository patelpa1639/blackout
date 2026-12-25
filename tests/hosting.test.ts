import assert from "node:assert/strict";
import test from "node:test";
import { serveCode } from "../hosting/code";
import { notices } from "../hosting/release";

test("font notices survive direct URLs and CSS imports without duplicates", async () => {
  const licenses = await notices("# Licenses");
  for (const name of [
    "@fontsource/anton",
    "@fontsource/ibm-plex-mono",
    "@fontsource-variable/inter",
  ]) {
    assert.equal(licenses.split("## " + name + " - ").length, 2);
  }
  assert.equal(await notices(licenses), licenses);
});

const path = "/code/index-hhRk_f23.js";
const origin = "https://drill.test";
const files = async (p: string) => ({
  storageUrl: "https://storage.test" + p,
  etag: p.endsWith(".br") ? '"small"' : '"full"',
});
const read: typeof fetch = async (url) =>
  new Response(new URL(String(url)).pathname);
function get(encoding: string, etag?: string, route = path) {
  return new Request(origin + route, {
    headers: {
      "Accept-Encoding": encoding,
      ...(etag ? { "If-None-Match": etag } : {}),
    },
  });
}

test("compressed code is negotiated, varies by encoding and uses the right type", async () => {
  for (const coding of ["br", "gzip, br, zstd", "Br; q=0.2", "br;q=1.000"]) {
    const res = await serveCode(get(coding), files, read);
    assert.equal(await res.text(), path + ".br");
    assert.equal(res.headers.get("Content-Encoding"), "br");
    assert.match(res.headers.get("Content-Type")!, /^text\/javascript/);
    assert.equal(res.headers.get("Vary"), "Accept-Encoding");
    assert.equal(res.headers.get("ETag"), '"small"');
    assert.match(res.headers.get("Cache-Control")!, /immutable/);
  }
  for (const coding of [
    "",
    "gzip",
    "zebra",
    "gzip, br;q=0",
    "br;q=0.000",
    "br;q=9",
    "br;q=bad",
  ]) {
    const res = await serveCode(get(coding), files, read);
    assert.equal(await res.text(), path);
    assert.equal(res.headers.get("Content-Encoding"), null);
    assert.equal(res.headers.get("ETag"), '"full"');
  }
});
test("a missing compressed file falls back, CSS keeps its type and 304 skips storage", async () => {
  const css = path.replace(".js", ".css");
  const res = await serveCode(
    get("br", undefined, css),
    async (p) => (p.endsWith(".br") ? null : files(p)),
    read,
  );
  assert.equal(await res.text(), css);
  assert.match(res.headers.get("Content-Type")!, /^text\/css/);
  assert.equal(res.headers.get("Content-Encoding"), null);
  for (const tag of ['"other", W/"small"', '"small"', "*"]) {
    const hit = await serveCode(get("br", tag), files, async () =>
      assert.fail("304 read a blob"),
    );
    assert.equal(hit.status, 304);
    assert.equal(hit.headers.get("ETag"), '"small"');
    assert.equal(hit.body, null);
  }
  assert.equal((await serveCode(get("br", '"full"'), files, read)).status, 200);
});
test("only exact hashed build artifacts are looked up and storage errors are not cached", async () => {
  for (const p of [
    "/code/a.js",
    "/code/a.mjs",
    "/index.html",
    path + ".map",
    path + ".br",
    "/code//cdn.test/code/main-12345678.js",
    "/code/abc%2Ffoo-12345678.css",
  ]) {
    const response = await serveCode(
      get("br", undefined, p),
      async () => assert.fail("Unexpected asset lookup"),
      read,
    );
    assert.equal(response.status, 404);
  }
  assert.equal(
    (await serveCode(get("br"), async () => null, read)).status,
    404,
  );
  const failure = await serveCode(
    get("br"),
    files,
    async () => new Response("upstream", { status: 500 }),
  );
  assert.equal(failure.status, 502);
  assert.equal(failure.headers.has("Cache-Control"), false);
});
