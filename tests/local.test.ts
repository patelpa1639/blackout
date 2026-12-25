import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkLocal } from "../tools/local";

function checkout(t: test.TestContext) {
  const path = mkdtempSync(join(tmpdir(), "blackout demo "));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

test("local play accepts an empty checkout and the CLI's saved anonymous ports", (t) => {
  const root = checkout(t);
  checkLocal("development", {}, root);
  writeFileSync(
    join(root, ".env.local"),
    [
      "CONVEX_DEPLOYMENT=anonymous:anonymous-agent",
      "VITE_CONVEX_URL=http://127.0.0.1:3212",
      "VITE_CONVEX_SITE_URL=http://127.0.0.1:3213",
    ].join("\n"),
  );
  checkLocal("development", {}, root);
  checkLocal("production", {}, root);
});

test("local startup rejects a cloud selection or credential without revealing it", (t) => {
  const dir = checkout(t);
  for (const key of [
    "CONVEX_DEPLOY_KEY",
    "CONVEX_DEPLOYMENT_TOKEN",
    "CONVEX_SELF_HOSTED_ADMIN_KEY",
    "CONVEX_SELF_HOSTED_URL",
    "CONVEX_DEPLOYMENT",
    "VITE_CONVEX_URL",
    "VITE_CONVEX_SITE_URL",
  ]) {
    const value = key.startsWith("VITE_")
      ? "https://private.example"
      : "private";
    assert.throws(
      () => checkLocal("development", { [key]: value }, dir),
      (e: unknown) =>
        e instanceof Error &&
        e.message.includes(key) &&
        !e.message.includes(value),
    );
  }
  assert.throws(
    () => checkLocal("development", { CONVEX_ALLOW_ANONYMOUS: "false" }, dir),
    /CONVEX_ALLOW_ANONYMOUS/,
  );
});

test("the local checks read both CLI files and the active Vite mode", (t) => {
  const root = checkout(t);
  const local = (mode: "development" | "production") =>
    checkLocal(mode, {}, root);
  writeFileSync(
    join(root, ".env.production"),
    "VITE_CONVEX_URL=https://example.convex.cloud",
  );
  local("development");
  assert.throws(() => local("production"), /VITE_CONVEX_URL/);
  writeFileSync(
    join(root, ".env.development.local"),
    "VITE_CONVEX_SITE_URL=https://example.convex.site",
  );
  assert.throws(() => local("development"), /VITE_CONVEX_SITE_URL/);
  writeFileSync(
    join(root, ".env.local"),
    'export CONVEX_DEPLOYMENT="dev:example"',
  );
  assert.throws(() => local("development"), /CONVEX_DEPLOYMENT/);
  writeFileSync(join(root, ".env"), "CONVEX_DEPLOYMENT_TOKEN='example'");
  assert.throws(() => local("development"), /CONVEX_DEPLOYMENT_TOKEN/);
});
