import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { isFileLoadingAllowed, resolveConfig } from "vite";

test("the dev server can load the game but excludes local workspace data", async () => {
  const config = await resolveConfig({ logLevel: "silent" }, "serve");
  assert.equal(config.server.host, "127.0.0.1");
  assert(config.server.fs.strict);
  assert(isFileLoadingAllowed(config, resolve("web/main.tsx")));
  for (const path of [
    ".env.local",
    ".git/config",
    ".convex/local/fixture.json",
    ".work/sound/fixture.wav",
    "release/fixture.mp4",
    "test-results/sample/trace.zip",
    "playwright-report/index.html",
    "example.pem",
  ])
    assert.equal(isFileLoadingAllowed(config, resolve(path)), false, path);
});
