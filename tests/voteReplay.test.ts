import test from "node:test";
import assert from "node:assert/strict";
import { choices, turns } from "../game/calls";
import { summarize, type Vote } from "../game/audience";
import {
  recordedVotes,
  replayStats,
  voteLights,
  type Slot,
} from "../game/voteReplay";

test("the two recorded rooms retain the split and the costs shown in the demo", () => {
  const sample = recordedVotes(0, 0);
  assert.deepEqual(sample, {
    firstA: 29,
    firstB: 35,
    finalA: 50,
    finalB: 14,
    paired: 64,
    aToB: 6,
    bToA: 27,
  });
  const s = replayStats(sample, 0, 0);
  assert.deepEqual(
    [s.improved, s.lost, s.stayed, s.change, s.duplicateCents],
    [27, 6, 31, 21, -27_279],
  );
  const all = [];
  for (const t of turns)
    for (const n of choices) {
      const totals = recordedVotes(t, n);
      const stats = replayStats(totals, t, n);
      assert.equal(stats.correct, 50);
      assert.equal(stats.paired, 64);
      assert.equal(stats.firstOnly + stats.finalOnly, 0);
      assert.equal(stats.improved + stats.lost + stats.stayed, 64);
      assert.equal(stats.first[n] + stats.change, stats.correct);
      if (t !== 0 || n !== 0) assert.equal(stats.duplicateCents, null);
      all.push(stats.changed);
      const lights = voteLights(totals);
      assert.equal(lights.length, 64);
      assert.equal(
        lights.filter((v) => v.kind === "switch").length,
        stats.changed,
      );
    }
  assert.deepEqual(all, [33, 31, 35, 29, 30, 34]);
  sample.firstA = 0;
  assert.equal(recordedVotes(0, 0).firstA, 29);
});

function verify(votes: Vote[]) {
  const totals = summarize(votes);
  const lights = voteLights(totals);
  const before: Slot[] = [],
    after: Slot[] = [];
  for (const l of lights) {
    if (l.kind === "switch") {
      assert.notEqual(l.from.side, l.to.side);
      assert(l.index >= 0 && l.index < l.count);
      before.push(l.from);
      after.push(l.to);
    } else {
      if (l.kind !== "enter") before.push(l.slot);
      if (l.kind !== "exit") after.push(l.slot);
    }
  }
  for (const side of choices) {
    const saved = (spots: Slot[]) =>
      spots
        .filter((l) => l.side === side)
        .map((l) => l.at)
        .sort((a, b) => a - b);
    const range = (length: number) => Array.from({ length }, (_, i) => i);
    const first = votes.filter((v) => v.first === side).length;
    const last = votes.filter((v) => v.final === side).length;
    assert.deepEqual(saved(before), range(first));
    assert.deepEqual(saved(after), range(last));
    assert.equal(
      lights.filter((l) => l.kind === "switch" && l.from.side === side).length,
      votes.filter((v) => v.first === side && v.final === 1 - side).length,
    );
    const stats = replayStats(totals, 0, side);
    const both = votes.filter((v) => v.first !== null && v.final !== null);
    const delta = both.reduce(
      (n, v) => n + Number(v.final === side) - Number(v.first === side),
      0,
    );
    assert.equal(stats.change, delta);
    assert.equal(
      stats.firstOnly,
      votes.filter((v) => v.first !== null && v.final === null).length,
    );
    assert.equal(
      stats.finalOnly,
      votes.filter((v) => v.first === null && v.final !== null).length,
    );
    assert.equal(stats.stayed, both.filter((v) => v.first === v.final).length);
    assert.equal(
      stats.duplicateCents,
      both.length && side === 0 ? (0 - delta) * 1299 : null,
    );
  }
}

test("the diagram conserves both counts and only moves paired switches", () => {
  const options = [...choices, null];
  const kinds = options.flatMap((first) =>
    options.map((final) => ({ first, final })),
  );
  verify([]);
  for (const a of kinds) {
    verify(Array.from({ length: 64 }, () => a));
    for (const b of kinds) for (const c of kinds) verify([a, b, c]);
  }
  for (let n = 0; n <= 64; n++)
    verify(Array.from({ length: n }, (_, i) => kinds[(i * 7 + n) % 9]));
});
test("a change in turnout alone never creates a saving or a moving voter", () => {
  const totals = summarize([
    { first: 1, final: null },
    { first: null, final: 0 },
  ]);
  assert.equal(replayStats(totals, 0, 0).duplicateCents, null);
  assert.deepEqual(
    voteLights(totals).map((l) => l.kind),
    ["enter", "exit"],
  );
  const opposite = summarize([
    { first: 0, final: 1 },
    { first: null, final: 0 },
    { first: 1, final: null },
  ]);
  assert.equal(replayStats(opposite, 0, 0).duplicateCents, 1299);
});
