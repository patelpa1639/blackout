import assert from "node:assert/strict";
import { test } from "node:test";
import { callCount, isChoice, turns, type Choice } from "../game/calls";
import {
  advance,
  callHash,
  choose,
  initial,
  parseShipment,
  restore,
} from "../game/shipment";
test("links identify eight shipments without putting selections in the URL", () => {
  for (let seed = 0; seed < callCount; seed++) {
    const hash = callHash(seed);
    assert.match(hash, /^#call(?:\/[a-z]+)?$/);
    assert.equal(parseShipment(hash.slice(1)), seed);
  }
  for (const route of [
    "call//",
    "vote",
    "call/1",
    "call/a/parts",
    "call/beacon?answer=1",
    "call/lantern/",
  ])
    assert.equal(parseShipment(route), null);
});
test("each of 512 possible playthroughs resumes at every selection and reveal", () => {
  for (let seed = 0; seed < callCount; seed++)
    for (let sequence = 0; sequence < 64; sequence++) {
      let state = initial(seed);
      const check = () =>
        assert.deepEqual(restore(seed, JSON.stringify(state)), state);
      check();
      for (const turn of turns) {
        assert.equal(state.turn, turn);
        assert.equal(state.phase, "first");
        assert.throws(() => advance(state));
        for (const k of [turn * 2, turn * 2 + 1]) {
          const choice = (sequence >> k) & 1;
          assert.ok(isChoice(choice));
          state = choose(state, choice);
          check();
          assert.equal(state.picks.length, k + 1);
        }
        assert.equal(state.phase, "reveal");
        assert.throws(() => choose(state, 1));
        state = advance(state);
        check();
      }
      assert.equal(state.phase, "complete");
      assert.throws(() => advance(state));
    }
});
test("corrupt storage resets a solo order and cannot replay synthetic results", () => {
  const p = initial(0);
  for (const bad of [
    null,
    "{",
    "null",
    "[]",
    "z".repeat(500),
    ...[
      { ...p, turn: 3 },
      { ...p, phase: "complete", picks: [0, 1] },
      { ...p, turn: 1 },
      { ...p, phase: "final", picks: [2] },
      { ...p, phase: "reveal", picks: [0, 0], seed: 1 },
      { ...p, phase: ["reveal"], picks: [0, 0] },
      { ...p, phase: "other", picks: [0, 0] },
      { ...p, picks: "" },
    ].map((s) => JSON.stringify(s)),
  ])
    assert.deepEqual(restore(0, bad), p);
  assert.deepEqual(
    restore(0, JSON.stringify({ ...p, results: [{ title: "Won!" }] })),
    p,
  );
  assert.throws(() => choose(p, 3 as Choice));
});
