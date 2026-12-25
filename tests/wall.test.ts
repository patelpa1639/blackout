import test from "node:test";
import assert from "node:assert/strict";
import { type BoardId } from "../game/blackouts";
import { limitMs, penaltyMs, type District } from "../game/catalog";
import {
  begin,
  assemble,
  submit,
  settle,
  expire,
  inspect,
  pendingActions,
  type Shift,
} from "../game/engine";
import { projectLane, laneTime } from "../game/wall";
import { check } from "../lab/check";

const contest = { id: "private" as BoardId, team: 6 };
function start(): Shift {
  return { ...begin("north", "timed", 40), contest };
}
async function complete(s: Shift, delay = 10) {
  return settle(
    s,
    s.turns.length,
    await check(s.incident, pendingActions(s)),
    "http",
    s.changedAt + delay,
  );
}
async function repair(s: Shift, node: District) {
  return complete(submit(s, node, 0, s.turns.length, s.changedAt + 3000));
}

test("only active ranked crews have a lane", async () => {
  const initial = start();
  assert.equal(projectLane(begin("north", "timed", 1000)), null);
  assert.equal(projectLane(assemble(initial)), null);
  assert.equal(
    projectLane({ ...initial, contest: { ...contest, team: 0 } }),
    null,
  );
  assert.equal(projectLane({ ...initial, mode: "practice" }), null);
  let s = await complete(initial);
  assert.equal(projectLane(expire(s, limitMs + s.changedAt)), null);
  s = await repair(s, "database");
  s = await repair(s, "cache");
  const progress = projectLane(s);
  assert.equal(progress?.passed, 3);
  s = await repair(s, "workers");
  assert.equal(s.phase, "won");
  assert.equal(projectLane(s), null);
});

test("a 200 with no stock still fails the second stage and hides inspections", async () => {
  const s = await complete(start());
  assert.equal(s.turns[0].report.hops[1].status, 200);
  const display = projectLane(s);
  assert.deepEqual(display, {
    team: 6,
    testing: false,
    test: 1,
    passed: 1,
    mistakes: 0,
    remaining: limitMs,
    asOf: 50,
  });
  assert.deepEqual(projectLane(inspect(s, "database", 2, 1, 2000)), display);
  const miss = await repair(s, "cache");
  assert.deepEqual(projectLane(miss), {
    ...display,
    test: 2,
    mistakes: 1,
    remaining: limitMs - 3000 - penaltyMs,
    asOf: 3060,
  });
  assert.equal(projectLane(await repair(miss, "database"))?.passed, 1);
});

test("the board clock freezes for each server check and clamps late or early timestamps", async () => {
  const initial = start();
  const first = projectLane(initial)!;
  assert.equal(first.test, 1);
  assert.equal(first.passed, 0);
  assert.equal(laneTime(first, limitMs + 5000), limitMs);
  const s = await complete(initial, 1000);
  const live = projectLane(s)!;
  assert.equal(laneTime(live, 100), limitMs);
  assert.equal(laneTime(live, 1100), limitMs - 60);
  assert.equal(laneTime(live, limitMs + 6000), 0);
  const pending = submit(s, "database", 3, 1, 5040);
  const checking = projectLane(pending)!;
  assert.deepEqual(checking, {
    ...live,
    testing: true,
    test: 2,
    remaining: limitMs - 4000,
    asOf: 5040,
  });
  assert.equal(laneTime(checking, 35040), limitMs - 4000);
  const next = projectLane(await complete(pending, 30000))!;
  assert.equal(next.testing, false);
  assert.equal(next.test, 2);
  assert.equal(laneTime(next, 35440), limitMs - 4400);
});
