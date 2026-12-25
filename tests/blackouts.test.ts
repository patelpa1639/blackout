import test from "node:test";
import assert from "node:assert/strict";
import {
  blackouts,
  failures,
  toggle,
  design,
  healthy,
  rank,
  maxLeaders,
  accepting,
  countdownMs,
  gathering,
  groupLimit,
  type Board,
  type Placement,
} from "../game/blackouts";
import { districtIds, maxActions, type District } from "../game/catalog";
import {
  begin,
  submit,
  settle,
  pendingActions,
  rewind,
  type Shift,
} from "../game/engine";
import { setup, remaining } from "../lab/store";
import { serveTrial } from "../lab/http";
import { trialPath } from "../lab/path";
import { check } from "../lab/check";

const arrangements = new Set<string>();
test("only the first wave of a group challenge uses a shared countdown", () => {
  const board: Board = {
    incident: "cedar",
    started: 0,
    restored: 0,
    best: [],
    expires: 900_000,
  };
  assert.equal(gathering(board), undefined);
  assert.equal(gathering({ ...board, day: "2026-12-25" }), undefined);
  assert.equal(gathering(null), undefined);
  const queued = { ...board, lineup: { count: 0 } };
  assert(accepting(gathering(queued)!, 2000));
  const group = { count: groupLimit - 1, startsAt: 10_000 };
  assert(accepting(group, 10000 - countdownMs - 1));
  assert(!accepting(group, 10000 - countdownMs));
  assert(!accepting(group, 10000));
  assert(!accepting({ ...group, count: groupLimit }, 0));
  assert.equal(gathering({ ...board, started: 1, lineup: group }), undefined);
});

test("every custom blackout is distinct and recoverable in exactly the intended number of repairs", async () => {
  for (const code of blackouts) {
    const f = failures(code);
    assert.equal(design(f), code);
    const before = setup(code);
    arrangements.add(JSON.stringify(before));
    const plan = districtIds.filter((node) => f[node]);
    assert.equal(remaining(before), plan.length);
    const initial = begin(code, "timed", 0);
    let state = settle(initial, 0, await check(code, []), "local", 2);
    assert.equal(state.phase, "live");
    for (const [i, node] of plan.entries()) {
      const revision = state.turns.length;
      const next = submit(state, node, 0, revision, state.changedAt + 500);
      const attempt = await serveTrial(
        new Request(
          "https://test.invalid" + trialPath(code, pendingActions(next)),
        ),
      );
      const report = await attempt.json();
      state = settle(next, revision, report, "http", state.changedAt + 700);
      assert.equal(state.turns.at(-1)?.penalty, 0);
      assert.equal(state.phase, i === plan.length - 1 ? "won" : "live");
    }
    assert.equal(state.phase, "won");
    assert.equal(state.turns.at(-1)?.report.receipt, "B-417");
    const original: Shift = {
      ...state,
      contest: {
        id: "private" as NonNullable<Shift["contest"]>["id"],
        team: 1,
      },
    };
    assert.equal(rewind(original, 0, 5000)?.contest, undefined);
  }
  assert.equal(arrangements.size, 23);
});
test("the editor always presents a physically possible inventory state", () => {
  assert.equal(design(healthy), null);
  const stale = toggle(healthy, "database");
  assert(stale.cache && stale.database);
  assert.deepEqual(toggle(stale, "cache"), healthy);
  assert.deepEqual(toggle(stale, "database"), toggle(healthy, "cache"));
  for (const code of blackouts)
    for (const node of districtIds) {
      const edited = toggle(failures(code), node);
      const id = design(edited);
      assert.deepEqual(id ? failures(id) : healthy, edited);
    }
});
test("the longest legal five-fault recovery works over the bounded HTTP endpoint", async () => {
  const plan: District[] = [
    ...Array<District>(9).fill("cache"),
    "gateway",
    "payments",
    "workers",
    "database",
    "cache",
  ];
  assert.equal(plan.length, maxActions);
  const response = await serveTrial(
    new Request("https://trial.invalid" + trialPath("willow", plan)),
  );
  assert.equal(response.status, 201);
  assert.equal((await response.json()).passed, true);
});
test("standings are bounded, stable on ties, and preserve prior snapshots", () => {
  let best: Placement[] = [];
  for (let team = 35; team > 0; team--) {
    const previous = structuredClone(best);
    const next = rank(best, { team, size: 3, spent: (team % 4) * 1000 + 1200 });
    assert.deepEqual(best, previous);
    best = next;
  }
  assert.equal(best.length, maxLeaders);
  assert.deepEqual(
    best.map((t) => t.team),
    [4, 8, 12, 16, 20, 24, 28, 32],
  );
});
