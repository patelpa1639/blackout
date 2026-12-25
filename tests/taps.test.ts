import test from "node:test";
import assert from "node:assert/strict";
import { callCount } from "../game/calls";
import { maxTaps, testTaps } from "../lab/taps";
import {
  dispatch,
  firstKey,
  payment,
  paymentKeys,
  shipment,
} from "../lab/manifest";
import { priceCents } from "../lab/store";

test("a burst of retries hits two copies of every checkout without altering the original", async () => {
  const events = new Set<string>();
  for (let seed = 0; seed < callCount; seed++) {
    const posted = (seed & 1) === 0;
    for (let n = 0; n <= maxTaps; n++) {
      const { same, fresh, before, paid } = await testTaps(seed, n);
      assert.equal(paid, posted);
      assert.deepEqual(
        before.map((x) => x.status),
        [504, 200],
      );
      assert.equal(same.amount, posted ? priceCents : 0);
      assert.equal(same.issue, null);
      assert.equal(fresh.amount, (Number(posted) + n) * priceCents);
      assert.equal(fresh.extraCents, Math.max(0, fresh.amount - priceCents));
      assert.equal(same.taps.length, n);
      assert.equal(fresh.taps.length, n);
      for (const result of [same, fresh]) {
        const end = JSON.parse(result.ledger.exchange!.received);
        assert.equal(end.charges, result.charges);
        assert.equal(end.amountCents, result.amount);
        for (const [i, { key, hop }] of result.taps.entries()) {
          assert.equal(key, result === same ? firstKey : paymentKeys[i + 1]);
          assert.equal(hop.status, result === fresh ? 201 : posted ? 200 : 409);
          assert.deepEqual(JSON.parse(hop.exchange!.sent!), payment(key));
        }
      }
      if (fresh.charges <= 1) {
        assert.equal(fresh.issue, null);
        continue;
      }
      assert.ok(fresh.issue);
      assert.equal(fresh.issue.type, "DuplicateCharge");
      assert.equal(fresh.issue.trail.length, n + 3);
      assert.equal(fresh.issue.trail.at(-1), "GET /ledger/B-417 · 200");
      assert.ok(!events.has(fresh.issue.id));
      events.add(fresh.issue.id);
    }
  }
  assert.equal(events.size, ((maxTaps * 2 - 1) * callCount) / 2);
});
test("tap experiments are isolated, bounded and reject foreign IDs", async () => {
  const games = await Promise.all(
    Array.from({ length: 64 }, (_, i) => testTaps(i % callCount, maxTaps)),
  );
  assert.equal(new Set(games.map((g) => g.fresh.issue?.id)).size, 64);
  for (const g of games)
    assert.equal(g.fresh.charges - g.same.charges, maxTaps);
  for (const n of [-1, 0.5, NaN, Infinity, maxTaps + 1])
    await assert.rejects(testTaps(0, n), /Invalid/);
  await assert.rejects(testTaps(callCount, 0), /Unknown/);
  const store = shipment(0);
  for (const key of ["B-417-09", "B-417-01 ", "B-416-01", "B-417-2", ""]) {
    const res = await dispatch(
      store,
      new Request("https://drill.invalid/payments", {
        method: "POST",
        body: JSON.stringify(payment(key)),
      }),
    );
    assert.equal(res.status, 400);
  }
  assert.equal(store.ledger.length, 0);
});
