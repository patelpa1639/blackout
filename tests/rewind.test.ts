import test from "node:test";
import assert from "node:assert/strict";
import {
  begin,
  rewind,
  latest,
  submit,
  settle,
  pendingActions,
  saved,
  testActions,
  expire,
  type Shift,
} from "../game/engine";
import { check } from "../lab/check";
import { configuration, effectiveActions } from "../lab/store";
import { districtIds, incidentIds, type District } from "../game/catalog";

async function resolve(state: Shift) {
  const report = await check(state.incident, pendingActions(state));
  return settle(
    state,
    state.turns.length,
    report,
    "local",
    state.changedAt + 500,
  );
}
async function repair(s: Shift, node: District) {
  return resolve(submit(s, node, 0, s.turns.length, s.changedAt + 1210));
}
test("a replay is immutable and starts a fresh, unscored order at the chosen failure", async () => {
  let original = await resolve(begin("replica", "timed", 0));
  assert.equal(rewind(original, 0, 10), null);
  for (const d of ["cache", "database", "workers", "cache"] as const)
    original = await repair(original, d);
  const snapshot = structuredClone(original);
  assert.equal(original.phase, "won");
  for (const bad of [-1, 0.5, 4, 5, NaN, Infinity])
    assert.equal(rewind(original, bad, 0), null);
  let other = await resolve(rewind(original, 2, 16000)!);
  assert.equal(other.mode, "practice");
  assert.equal(other.phase, "live");
  assert.equal(other.spent, 0);
  assert.equal(other.turns.length, 1);
  assert.equal(other.rewind?.test, 3);
  assert.deepEqual(
    other.rewind?.original.map((t) => t.node),
    ["workers", "cache"],
  );
  assert.deepEqual(other.rewind?.setup, ["database"]);
  assert.deepEqual(latest(other)!.hops, original.turns[2].report.hops);
  assert.notEqual(latest(other)!.issue!.id, original.turns[2].report.issue!.id);
  other = await repair(other, "cache");
  assert.equal(other.phase, "won");
  assert.equal(saved(other), 0);
  assert.deepEqual(testActions(other, 0), ["database"]);
  assert.deepEqual(testActions(other, 1), ["database", "cache"]);
  assert.deepEqual(original, snapshot);
});
test("a player can practice even after timing out with no repairs", async () => {
  const s = expire(await resolve(begin("checkout", "timed", 0)), 301000);
  const copy = await resolve(rewind(s, 0, 560000)!);
  assert.equal(copy.phase, "live");
  assert.deepEqual(copy.rewind?.original, []);
  assert.equal((await repair(copy, "payments")).phase, "won");
});
test("repeated rewinds stay bounded and retain earlier repairs", async () => {
  let active = await resolve(begin("midnight", "practice", 0));
  active = await repair(active, "gateway");
  for (let i = 0; i < 35; i++) {
    active = await repair(active, "database");
    const index = active.turns.length - 1;
    active = await repair(active, "payments");
    active = await repair(active, "workers");
    const restarted = await resolve(
      rewind(active, index, active.changedAt + 10)!,
    );
    assert.deepEqual(restarted.rewind?.setup, ["gateway", "database"]);
    assert.equal(latest(restarted)!.hops.at(-1)!.status, 500);
    active = restarted;
  }
});
test("compacting action sequences preserves every configuration, including cache order", () => {
  for (const scenario of incidentIds) {
    function verify(list: District[]) {
      const normalized = effectiveActions(scenario, list);
      assert(normalized.length <= districtIds.length);
      assert.deepEqual(
        configuration(scenario, normalized),
        configuration(scenario, list),
      );
      if (list.length < 5)
        for (const node of districtIds) verify([...list, node]);
    }
    verify([]);
  }
});
