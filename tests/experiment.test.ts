import test from "node:test";
import assert from "node:assert/strict";
import { callCount, choices, turns } from "../game/calls";
import { experiment, testBoth, type TrialOutcome } from "../lab/calls";
import { firstKey, secondKey } from "../lab/manifest";

test("changing just one clue reverses both outcomes without rewriting the scored test", async () => {
  for (let seed = 0; seed < callCount; seed++) {
    for (const turn of turns) {
      const original = await testBoth(seed, turn);
      const saved = JSON.stringify(original);
      const {
        tests: [a, b],
        retry,
      } = await experiment(seed, original);
      assert.equal(a, original);
      assert.equal(JSON.stringify(original), saved);
      assert.deepEqual(a.opening, b.opening);
      assert.notDeepEqual(a.clue, b.clue);
      for (const fix of choices) {
        assert.notEqual(!a.results[fix].issue, !b.results[fix].issue);
        assert.deepEqual(
          a.results[fix].hops.map((h) => [h.method, h.path, h.exchange?.sent]),
          b.results[fix].hops.map((h) => [h.method, h.path, h.exchange?.sent]),
        );
      }
      if (turn !== 0) {
        assert.equal(retry, null);
        continue;
      }
      assert.ok(retry);
      for (const n of choices) {
        const sample = [a, b][n];
        const out: TrialOutcome = retry[n];
        const posted = sample.success === 0;
        const newDebit = sample.results[1];
        assert.equal(out.passed, posted);
        assert.equal(out.hops[0].status, posted ? 200 : 409);
        assert.equal(out.hops[0].exchange?.sent, sample.opening.exchange?.sent);
        assert.equal(JSON.parse(out.hops[0].exchange!.sent!).key, firstKey);
        assert.equal(
          JSON.parse(newDebit.hops[0].exchange!.sent!).key,
          secondKey,
        );
        assert.equal(out.value, posted ? "$12.99" : "$0.00");
        assert.equal(newDebit.value, posted ? "$25.98" : "$12.99");
        assert.equal(
          out.hops[1].exchange?.received,
          sample.instrument.exchange?.received,
        );
      }
    }
  }
});
test("a comparison rejects a different starting symptom or a mismatched order", async () => {
  const sample = await testBoth(0, 0);
  await assert.rejects(
    experiment(0, { ...sample, opening: { ...sample.opening, status: 503 } }),
    /Mismatched/,
  );
  await assert.rejects(experiment(1, sample), /Mismatched/);
  await assert.rejects(experiment(8, sample), /Unknown/);
});
