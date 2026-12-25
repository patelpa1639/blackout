import { test } from "node:test";
import assert from "node:assert/strict";
import { issuesThrough, reproduceCommand } from "../game/evidence";
import {
  begin,
  pendingActions,
  submit,
  settle,
  rewind,
  type Shift,
} from "../game/engine";
import { type District } from "../game/catalog";
import { check } from "../lab/check";

async function complete() {
  const run = async (s: Shift) =>
    settle(
      s,
      s.turns.length,
      await check(s.incident, pendingActions(s)),
      "local",
      s.changedAt + 4,
    );
  let s = await run(begin("detour", "timed", 1));
  for (const d of ["workers", "gateway", "payments"] as const) {
    s = await run(submit(s, d, 0, s.turns.length, s.changedAt + 412));
  }
  return s;
}
test("Sentry groups track repeated faults without exposing future incidents", async () => {
  const s = await complete();
  const initial = issuesThrough(s, 0);
  assert.deepEqual(
    initial.map((g) => g.count),
    [1],
  );
  const repeated = issuesThrough(s, 1);
  assert.deepEqual(
    repeated.map((g) => g.count),
    [2],
  );
  assert.equal(repeated[0].latest, 1);
  assert.equal(repeated[0].first, 0);
  const resolved = issuesThrough(s, 3);
  assert.deepEqual(
    resolved.map((g) => g.label),
    ["RouteUnavailable", "PaymentContractError"],
  );
  assert.notEqual(resolved[0].fingerprint, resolved[1].fingerprint);
  assert.notEqual(s.turns[0].report.issue?.id, s.turns[1].report.issue?.id);
});
test("the terminal command respects the replay cut and rejects invalid values", async () => {
  const s = await complete();
  assert.equal(reproduceCommand(s, 0), "npm run reproduce -- detour --initial");
  assert.equal(reproduceCommand(s, 1), "npm run reproduce -- detour workers");
  assert.equal(reproduceCommand(s, 4), null);
  const copy = rewind(s, 2, 1900)!;
  const start = settle(
    copy,
    0,
    await check(copy.incident, pendingActions(copy)),
    "local",
    1910,
  );
  assert.equal(
    reproduceCommand(start, 0),
    "npm run reproduce -- detour gateway",
  );
  s.turns[1].node = "unknown" as District;
  assert.equal(reproduceCommand(s, 1), null);
});
