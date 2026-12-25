import { echoCalls, callRecording } from "../game/echoCalls";
import tape from "../game/callTape.json";

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calls,
  choices,
  callCount,
  callPrompt,
  isCase,
  isChoice,
  isTurn,
  mirror,
  nextTurn,
  tally,
  ticket,
  turns,
  type Turn,
} from "../game/calls";
import { investigate, testBoth } from "../lab/calls";
import {
  branch,
  dispatch,
  firstKey,
  instruments,
  orderRequest,
  paidOnce,
  payment,
  secondKey,
  shipment,
  type Manifest,
} from "../lab/manifest";
import { priceCents, warehouseCount, type Hop } from "../lab/store";

const snapshot = (h: Hop) => JSON.parse(h.exchange!.received);
function send(m: Manifest, route: string, data?: object) {
  const request = new Request("https://drill.invalid" + route, {
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : null,
  });
  return dispatch(m, request);
}
test("the same public symptom covers two different causes at each stop", async () => {
  for (const turn of turns) {
    const pair = await Promise.all([
      testBoth(0, turn),
      testBoth(mirror(0), turn),
    ]);
    const [a, b] = pair;
    assert.deepEqual(a.opening, b.opening);
    assert.deepEqual(a.opening.status, [504, 200, 503][turn]);
    assert.notDeepEqual(a.instrument.exchange, b.instrument.exchange);
    assert.notDeepEqual(a.clue, b.clue);
    assert.notEqual(a.success, b.success);
    assert.deepEqual(
      a.results.map((r) => r.hops.map((h) => h.path)),
      b.results.map((r) => r.hops.map((h) => h.path)),
    );
    assert.deepEqual(Object.keys(callPrompt(turn)), [
      "ticket",
      "place",
      "title",
      "report",
      "goal",
      "fixes",
    ]);
    for (const r of pair) {
      assert.match(r.instrument.path, /^\/(ledger|inventory|lanes)/);
      assert.equal(r.instrument.status, 200);
      const prompt = callPrompt(turn, { first: 1, clue: r.clue });
      assert.deepEqual(prompt.clue, r.clue);
      assert.equal(prompt.first, 1);
      assert.equal(prompt.fixes, calls[turn].fixes);
    }
  }
});
test("all eight shipments reach the docks through three real branches", async () => {
  const all = new Set<string>();
  const eventIds = new Set<string>();
  for (let code = 0; code < callCount; code++) {
    const sequence = [];
    for (const turn of turns) {
      const r = await testBoth(code, turn);
      assert.deepEqual(r.clue, await investigate(code, turn));
      assert.deepEqual(r.turn, turn);
      const working = r.results[r.success];
      const failed = r.results[1 - r.success];
      sequence.push(r.success);
      assert.equal(working.issue, null);
      assert.ok(failed.issue);
      assert.match(failed.issue.id, /^[a-f0-9]{32}$/i);
      assert.equal(
        failed.issue.fingerprint,
        calls[turn].district + "/" + failed.issue.type,
      );
      assert.equal(failed.issue.message, failed.detail);
      assert.deepEqual(
        failed.issue.trail,
        [r.opening, r.instrument, ...failed.hops].map(
          (h) => h.method + " " + h.path + " · " + h.status,
        ),
      );
      eventIds.add(failed.issue.id);
      const check = snapshot(working.hops.at(-1)!);
      const bad = snapshot(failed.hops.at(-1)!);
      if (turn === 0) {
        assert.equal(check.charges, 1);
        assert.equal(check.amountCents, priceCents);
        assert.equal(working.value, "$12.99");
        assert.equal(bad.charges, code & 1 ? 0 : 2);
        assert.equal(failed.value, code & 1 ? "$0.00" : "$25.98");
        assert.equal(
          failed.issue.type,
          code & 1 ? "MissingPayment" : "DuplicateCharge",
        );
        assert.equal(failed.hops[0].status, code & 1 ? 404 : 201);
      } else if (turn === 1) {
        assert.equal(check.packed, 1);
        assert.equal(snapshot(working.hops[1]).available, warehouseCount);
        assert.equal(bad.error, "Item unavailable");
        assert.equal(failed.hops[0].status, code & 2 ? 503 : 200);
        assert.equal(snapshot(failed.hops[1]).available, 0);
      } else {
        assert.deepEqual(check, { ticket, shipped: true, lane: 1 });
        assert.equal(bad.error, "No free lane");
        assert.equal(bad.occupied, 8);
      }
    }
    all.add(sequence.join(""));
    assert.equal(mirror(mirror(code)), code);
  }
  assert.equal(all.size, 8);
  assert.equal(eventIds.size, 24);
});
test("a lost reply, a repeated key and a new payment are distinct", async () => {
  for (const code of choices) {
    const m = shipment(code);
    assert.equal((await send(m, "/payments", payment(firstKey))).status, 504);
    const n = m.ledger.length;
    const copy = branch(m);
    assert.equal(
      (await send(m, "/payments", payment(firstKey))).status,
      code ? 409 : 200,
    );
    assert.equal(m.ledger.length, n);
    assert.equal(
      (await send(copy, "/payments", payment(secondKey))).status,
      201,
    );
    assert.equal(
      (await send(copy, "/payments", payment(secondKey))).status,
      200,
    );
    assert.equal(copy.ledger.length, n + 1);
    assert.equal(m.ledger.length, n);
    assert.equal(paidOnce(copy), code === 1);
    assert.equal(paidOnce(m), code === 0);
    copy.ledger[0].amountCents = 0;
    assert.equal(paidOnce(copy), false);
    if (!code) assert.equal(m.ledger[0].amountCents, priceCents);
  }
});
test("unpaid and unboxed orders cannot bypass the earlier stops", async () => {
  const m = shipment(0);
  assert.equal((await send(m, "/pack", orderRequest)).status, 409);
  assert.equal((await send(m, "/orders", orderRequest)).status, 409);
  assert.equal(
    (await send(m, "/payments", { ...payment(firstKey), amountCents: 0 }))
      .status,
    400,
  );
  assert.equal((await send(m, "/payments", payment(secondKey))).status, 409);
  await send(m, "/payments", payment(firstKey));
  assert.equal((await send(m, "/pack", orderRequest)).status, 409);
  await send(m, "/receipts/" + ticket);
  assert.equal((await send(m, "/pack", orderRequest)).status, 409);
  assert.equal((await send(m, "/orders", orderRequest)).status, 409);
  await send(m, "/catalog/reload", { ticket, source: "warehouse" });
  await send(m, "/pack", orderRequest);
  await send(m, "/bulk/pause", { ticket });
  assert.equal((await send(m, "/orders", orderRequest)).status, 201);
  assert.equal((await send(m, "/orders", orderRequest)).status, 200);
  assert.equal(m.lanes.filter((x) => x === ticket).length, 1);
  assert.equal((await send(m, instruments[2])).status, 200);
});
test("anonymous decisions are scored only after the clue", () => {
  assert.deepEqual(
    tally([
      { first: 0, final: 1, success: 1 },
      { first: 1, final: 0, success: 1 },
      { first: 1, final: 1, success: 1 },
    ]),
    { first: 2, final: 2, saved: 1, lost: 1 },
  );
  assert.deepEqual(tally([]), { first: 0, final: 0, saved: 0, lost: 0 });
  for (const n of [
    -1,
    8,
    NaN,
    Infinity,
    0.2,
    false,
    null,
    {},
    undefined,
    "1",
  ]) {
    assert.ok(!isCase(n) && !isChoice(n) && !isTurn(n));
    assert.throws(() => mirror(n as number));
  }
  assert.deepEqual(turns.map(nextTurn), [1, 2, null]);
  assert.equal(isChoice(2), false);
});
test("invalid fixtures are rejected before requests are run", async () => {
  await assert.rejects(testBoth(0, 3 as Turn), /Unknown stop/);
  await assert.rejects(testBoth(-1, 0), /Unknown shipment/);
});

test("every Echo ballot replays the identical public report and one clue", async () => {
  assert.ok(callRecording.model && Date.parse(callRecording.recorded));
  assert.equal(tape.stops.length, 3);
  for (const turn of turns) {
    const stop = tape.stops[turn];
    assert.equal(stop.turn, turn);
    assert.equal(stop.alternatives.length, 2);
    const seen = new Set<string>();
    for (let code = 0; code < callCount; code++) {
      const clue = await investigate(code, turn);
      const { initial, final } = echoCalls(turn, clue);
      assert.deepEqual(initial, stop.initial);
      assert.ok(
        stop.alternatives.find(
          (t) => JSON.stringify(t) === JSON.stringify(final),
        ),
      );
      assert.deepEqual(initial.input, callPrompt(turn));
      assert.deepEqual(
        final.input,
        callPrompt(turn, { clue, first: initial.answer.pick }),
      );
      for (const take of [initial, final]) {
        assert.ok(isChoice(take.answer.pick));
        assert.ok(
          take.answer.radio.length > 0 && take.answer.radio.length <= 136,
        );
        assert.ok(take.duration >= 0 && Number.isFinite(take.duration));
        assert.ok(
          !("success" in take.input) &&
            !("results" in take.input) &&
            !("code" in take.input),
        );
      }
      seen.add(clue.detail);
    }
    assert.equal(seen.size, 2);
    assert.throws(
      () => echoCalls(turn, { source: "New", detail: "New" }),
      /No Echo tape/,
    );
  }
});
test("the recorded clue is stable when a room sends fields in another order", async () => {
  for (const turn of turns) {
    const clue = await investigate(0, turn);
    const fromRoom = { detail: clue.detail, source: clue.source };
    assert.deepEqual(echoCalls(turn, fromRoom), echoCalls(turn, clue));
    assert.throws(
      () => echoCalls(turn, { ...clue, detail: "Different report" }),
      /No Echo tape/,
    );
  }
});
