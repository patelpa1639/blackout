import test from "node:test";
import assert from "node:assert/strict";
import { deployment } from "../web/deployment";

test("the production build never inherits localhost proof links", () => {
  const live = deployment(
    "https://demo.eu-west-1.convex.cloud",
    "http://localhost:3211",
    "demo.eu-west-1.convex.site",
  );
  assert(live.sharedAvailable);
  assert.equal(live.trialBase, "https://demo.eu-west-1.convex.site");
  const dev = deployment(
    "http://127.0.0.1:3210",
    "https://stale.convex.site",
    "localhost",
  );
  assert(dev.localServer);
  assert.equal(dev.trialBase, "http://127.0.0.1:3211");
});
test("unconfigured and externally hosted local builds stay playable solo", () => {
  for (const bad of [
    null,
    "",
    "bad-origin",
    "http://127.0.0.1:3210",
    "http://test.example.com",
    "file:///folder",
    "https://host.example.org/subdir",
  ]) {
    const d = deployment(bad, "http://localhost:3211", "example.org");
    assert(!d.sharedAvailable);
    assert.equal(d.trialBase, undefined);
    assert.equal(d.endpoint, undefined);
  }
});
