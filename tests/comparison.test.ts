import assert from "node:assert/strict";
import { test } from "node:test";
import { finalCount, summarize, type FinalCount } from "../game/audience";
import { callCount, isChoice, mirror, turns, type Choice } from "../game/calls";
import { matchSlip, slipAlt, slipTitle } from "../game/recap";
import { compareOrders, type Rematch } from "../game/comparison";
import {
  advance,
  choose,
  flip,
  initial,
  restore,
  type Progress,
} from "../game/shipment";
import { checkOpposites, testBoth } from "../lab/calls";

function finish(p: Progress, picks: Choice[]) {
  for (const turn of turns) p = advance(choose(choose(p, 0), picks[turn]));
  return p;
}
test("a flip carries only the last three final picks and can resume before its first tap", () => {
  for (let seed = 0; seed < callCount; seed++) {
    assert.throws(() => flip(initial(seed)));
    const first = finish(initial(seed), [0, 1, 0]);
    const second = flip(first);
    assert.deepEqual(second, { ...initial(mirror(seed)), previous: [0, 1, 0] });
    const round = (state: Progress) =>
      restore(state.seed, JSON.stringify(state));
    assert.deepEqual(round(second), second);
    const third = flip(round(finish(second, [1, 0, 1])));
    assert.deepEqual(third, { ...initial(seed), previous: [1, 0, 1] });
    assert.deepEqual(restore(seed, JSON.stringify(second)), initial(seed));
    for (const previous of [
      1,
      null,
      [1],
      ["1", 0, 1],
      [0, 1, 0, 1],
      { score: 6 },
    ]) {
      const state = choose(initial(seed), 1);
      assert.deepEqual(
        restore(seed, JSON.stringify({ ...state, previous })),
        state,
      );
    }
  }
});
test("every shipment pairs exactly opposite working fixes, with independent Echo and player scores", async () => {
  for (let seed = 0; seed < callCount; seed++) {
    const now = await Promise.all(turns.map((turn) => testBoth(seed, turn)));
    const before = await Promise.all(
      turns.map((turn) => testBoth(mirror(seed), turn)),
    );
    const rows = now.map((test) => ({
      test,
      first: 0 as const,
      final: test.success,
    }));
    const previous = before.map((t) => t.success);
    const match: Rematch = {
      scope: "self",
      previous: [previous[0], previous[1], previous[2]],
      rows,
    };
    const win = await compareOrders(match);
    assert.deepEqual(win.human, { first: 3, second: 3, total: 6, both: 3 });
    assert.equal(win.echo.total, 5);
    assert.equal(win.echo.both, 2);
    assert.equal(win.room, false);
    assert.equal(win.complete, true);
    const card = matchSlip(win);
    assert.deepEqual(card, {
      room: false,
      points: 6,
      echo: 5,
      both: 3,
      echoBoth: 2,
      complete: true,
    });
    assert.equal(slipTitle(card), "I beat Echo.");
    assert.match(slipAlt(card), /Two orders.*Player 6 of 6.*Echo 5 of 6/);
    const repeated = await compareOrders({
      ...match,
      rows: rows.map((row, i) => ({ ...row, final: previous[i] })),
    });
    assert.equal(slipTitle(matchSlip(repeated)), "Echo won.");
    assert.deepEqual(repeated.human, {
      first: 3,
      second: 0,
      total: 3,
      both: 0,
    });
    for (const [a, b] of win.stops) {
      assert.notEqual(a.final, b.final);
      assert.deepEqual(a.test.opening, b.test.opening);
      assert.throws(() => checkOpposites(a.test, a.test));
    }
    await assert.rejects(compareOrders({ ...match, rows: rows.slice(1) }));
    await assert.rejects(
      compareOrders({
        ...match,
        rows: rows.map((row) => ({ ...row, final: null })),
      }),
    );
    assert.equal(before.map((t) => t.success).every(isChoice), true);
    assert.deepEqual(match.previous, previous);
  }
});

test("a group scores only by strict majority, regardless of turnout, ties or missed votes", async () => {
  const previous: FinalCount[] = [
    { correct: 1, total: 1 },
    { correct: 32, total: 64 },
    { correct: 0, total: 0 },
  ];
  const rows = await Promise.all(
    turns.map(async (turn) => {
      const test = await testBoth(3, turn);
      const miss = test.success ? 0 : 1;
      const wrong = { first: null, final: miss as Choice };
      const right = { first: null, final: test.success };
      const totals = summarize(
        turn === 0 ? [right, wrong] : turn === 1 ? [] : [right, right, wrong],
      );
      return { test, totals };
    }),
  );
  const current = rows.map(finalCount);
  assert.deepEqual(current, [
    { correct: 1, total: 2 },
    { correct: 0, total: 0 },
    { correct: 2, total: 3 },
  ]);
  const match: Rematch = { scope: "room", previous, rows };
  const pair = await compareOrders(match);
  assert.deepEqual(pair.human, { first: 1, second: 1, total: 2, both: 0 });
  assert.equal(pair.complete, false);
  assert.equal(slipTitle(matchSlip(pair)), "Orders shipped.");
  assert.match(slipAlt(matchSlip(pair)), /Some stops had no final votes/);
  for (const turn of turns) {
    assert.deepEqual(
      pair.stops[turn].map((n) => n.final),
      [previous[turn], current[turn]],
    );
  }
  for (const bad of [
    [],
    [{ correct: 0, total: 65 }],
    [{ correct: 2, total: 1 }],
    [{ correct: 0.5, total: 1 }],
    [{ correct: -1, total: 0 }],
  ]) {
    await assert.rejects(
      compareOrders({ ...match, previous: [...bad, ...previous.slice(1)] }),
    );
  }
});
