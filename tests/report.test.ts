import assert from "node:assert/strict";
import test from "node:test";
import { blackouts } from "../game/blackouts";
import {
  incidentIds,
  limitMs,
  type District,
  type Scenario,
} from "../game/catalog";
import {
  begin,
  expire,
  pendingActions,
  rewind,
  settle,
  submit,
  type Shift,
} from "../game/engine";
import { incidentReport, markdown } from "../game/report";
import { check } from "../lab/check";
import { faults, setup } from "../lab/store";

async function testOrder(s: Shift) {
  return settle(
    s,
    s.turns.length,
    await check(s.incident, pendingActions(s)),
    "local",
    s.changedAt + 220,
  );
}
async function run(id: Scenario, repairs: District[]) {
  let s = await testOrder(begin(id, "timed", 100));
  for (const [i, node] of repairs.entries())
    s = await testOrder(
      submit(s, node, i % 4, s.turns.length, s.changedAt + 1500),
    );
  return s;
}

test("incident reports explain every generated case and attribute only verified repairs", async () => {
  for (const id of [...incidentIds, ...blackouts]) {
    const plan = faults(setup(id));
    const s = await run(id, plan);
    assert.equal(s.phase, "won");
    const snapshot = structuredClone(s);
    const report = incidentReport(s);
    const output = markdown(report);
    assert.equal(report.steps.length, plan.length + 1);
    assert.equal(report.decisionTime, plan.length * 1500);
    assert.equal(report.saved + report.lost, 50_000);
    assert.deepEqual(
      report.causes.map((c) => c.node),
      plan,
    );
    for (const item of report.causes) {
      assert.equal(item.node, s.turns[item.resolvedAt].node);
      assert.equal(s.turns[item.resolvedAt].progress, true);
      assert(output.includes(item.reason));
    }
    assert.match(output, /Order B-417 reached dispatch/);
    assert(
      output.includes("npm run reproduce -- " + id + " " + plan.join(" ")),
    );
    assert(!output.includes("http://") && !output.includes("#room/"));
    for (const t of s.turns)
      if (t.report.issue) assert(!output.includes(t.report.issue.id));
    assert.deepEqual(s, snapshot);
  }
});
test("the report distinguishes a useful HTTP 200 from a wasted refresh and from a delivery", async () => {
  const s = await run("replica", ["cache", "database", "cache"]);
  const r = incidentReport(s);
  assert.deepEqual(
    r.steps.map((t) => t.status),
    [200, 200, 200, 201],
  );
  assert.deepEqual(
    r.steps.map((t) => t.actor),
    ["System", "Kite", "Fox", "Lynx"],
  );
  assert.equal(r.penalty, 30000);
  assert.equal(r.decisionTime, 4500);
  assert.equal(r.issues.length, 1);
  assert.equal(r.issues[0].count, 3);
  assert.match(r.lesson, /same zero/);
  assert.deepEqual(
    r.causes.map((c) => c.resolvedAt),
    [2, 3],
  );
  const branch = await testOrder(rewind(s, 2, s.changedAt)!);
  const practice = await testOrder(
    submit(branch, "cache", 0, 1, branch.changedAt + 5000),
  );
  const report = incidentReport(practice);
  assert.deepEqual(
    report.causes.map((c) => c.node),
    ["cache"],
  );
  assert.equal(report.from, 3);
  assert(!markdown(report).includes("sales"));
  assert(markdown(report).includes("replica database cache"));
});
test("timing out mid-penalty charges only the remaining time and never discloses a live solution", async () => {
  const s = await run("queue", []);
  assert.throws(() => incidentReport(s));
  const timeout = incidentReport(expire(s, s.changedAt + limitMs));
  assert.equal(timeout.penalty, 0);
  assert.equal(timeout.decisionTime, limitMs);
  assert.equal(timeout.command, "npm run reproduce -- queue --initial");
  const late = await testOrder(
    submit(s, "database", 1, 1, s.changedAt + limitMs - 250),
  );
  const report = incidentReport(late);
  assert.equal(report.won, false);
  assert.equal(report.penalty, 250);
  assert.equal(report.steps[1].penalty, 250);
  assert.equal(report.decisionTime, limitMs - 250);
  assert.equal(report.causes[0].resolvedAt, -1);
  assert.match(report.lesson, /workers kept/);
  assert.match(markdown(report), /Still open/);
});
