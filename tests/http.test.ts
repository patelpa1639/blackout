import test from "node:test";
import assert from "node:assert/strict";
import { serveTrial } from "../lab/http";
import { trialPath } from "../lab/path";
const trial = (path: string) =>
  serveTrial(new Request("https://fixture.invalid" + path));
test("the published trial route reproduces both checkout releases", async () => {
  const failed = await trial(trialPath("checkout", []));
  assert.equal(failed.status, 500);
  assert.equal((await failed.json()).issue.type, "PaymentContractError");
  const good = await trial(trialPath("checkout", ["payments"]));
  assert.equal(good.status, 201);
  assert.equal((await good.json()).receipt, "B-417");
});
test("trial input is bounded and has no free-form command surface", async () => {
  for (const path of [
    "/",
    "/trial/",
    "/trial/fog",
    "/trial/checkout?fix=unlisted",
    "/trial/checkout?fix=" + Array(15).fill("workers").join(","),
  ]) {
    assert.equal((await trial(path)).status, 400);
  }
});
