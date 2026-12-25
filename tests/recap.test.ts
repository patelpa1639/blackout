import { test } from "node:test";
import assert from "node:assert/strict";
import { calls, callCount, turns, type Choice } from "../game/calls";
import {
  completedCase,
  debrief,
  slip,
  slipAlt,
  slipTitle,
  type Recap,
} from "../game/recap";
import { orderInvite, parseOrderInvite } from "../game/shipment";
import { summarize, type Vote } from "../game/audience";
import { testBoth } from "../lab/calls";
import { orderTarget } from "../web/cardTarget";

const stops = (seed: number) =>
  Promise.all(turns.map((turn) => testBoth(seed, turn)));
const other = (n: Choice): Choice => (n === 1 ? 0 : 1);
test("all eight completed orders reopen from an invitation without directions or room state", async () => {
  const links = new Set<string>();
  for (let seed = 0; seed < callCount; seed++) {
    const results = (await stops(seed)).map((test) => ({ test }));
    assert.equal(completedCase(results), seed);
    assert.throws(() => completedCase(results.slice(0, 2)));
    assert.throws(() => completedCase(results.slice().reverse()));
    const link = orderTarget(
      "https://game.convex.site/private?tracking=private#host/ABCDEF",
      completedCase(results),
    );
    assert.equal(link, "https://game.convex.site/" + orderInvite(seed));
    assert.match(link!, /^https:\/\/game\.convex\.site\/#try\/[a-z]+$/);
    assert.equal(parseOrderInvite(link!.split("#")[1]), seed);
    links.add(link!);
  }
  assert.equal(links.size, callCount);
  for (const invalid of [
    "try",
    "try/",
    "try/lantern/select",
    "try/01",
    "try/../",
    "call/tide",
    "try/ferry?pick=B",
  ])
    assert.equal(parseOrderInvite(invalid), null);
  assert.throws(() => orderInvite(-1));
  assert.equal(orderTarget("https://example.test", 8), null);
  for (const origin of [
    "file:///",
    "null",
    "https://user@example.test",
    "https://[::1]",
    "http://example.test",
    "https://127.0.0.1",
    "https://localhost",
  ])
    assert.equal(orderTarget(origin, 0), null);
});
test("a downloadable picture has no clue, error, stop, or individual decision", async () => {
  const tests = await stops(7);
  const data: Recap = {
    scope: "self",
    rows: tests.map((test) => ({
      test,
      first: other(test.success),
      final: test.success,
    })),
  };
  const seal = slip(data);
  assert.deepEqual(seal, {
    room: false,
    points: 3,
    echo: 2,
    switches: 3,
    corrected: 3,
    answered: 3,
  });
  assert.equal(slipTitle(seal), "I beat Echo.");
  const alt = slipAlt(seal);
  const privateFile = debrief(data);
  for (const test of tests) {
    const event = test.results[other(test.success)].issue!;
    for (const secret of [
      test.clue.detail,
      event.id,
      event.fingerprint,
      calls[test.turn].place,
      ...calls[test.turn].fixes.map((fix) => fix.name),
    ]) {
      assert(!alt.includes(secret));
      assert(privateFile.includes(secret));
    }
  }
  assert.match(privateFile, /Your calls/);
  assert.match(privateFile, /#try\/lantern/);
  assert(!privateFile.includes("#host/") && !privateFile.includes("#vote/"));
});
test("a missed final vote cannot be counted as a change or an answer", async () => {
  const [a, b, c] = await stops(0);
  const result = slip({
    scope: "self",
    rows: [
      { test: a, first: null, final: a.success },
      { test: b, first: b.success, final: null },
      { test: c, first: null, final: null },
    ],
  });
  assert.equal(result.answered, 1);
  assert.equal(result.points, 1);
  assert.equal(result.corrected, 0);
  assert.equal(result.switches, 0);
  assert.equal(slipTitle(result), "Order shipped.");
});
test("a room report is a strict majority and anonymous split, even with ties, absences and late participants", async () => {
  const tests = await stops(0);
  const totals = (...picks: Vote[]) => summarize(picks);
  const late = { first: null, final: 1 } as const;
  const rows = [
    {
      test: tests[0],
      totals: totals({ first: 1, final: 0 }, { first: 0, final: 1 }),
    },
    { test: tests[1], totals: totals({ first: 0, final: 1 }, late) },
    { test: tests[2], totals: totals() },
  ];
  const data: Recap = { scope: "room", rows };
  assert.deepEqual(slip(data), {
    room: true,
    points: 1,
    echo: 3,
    switches: 3,
    corrected: 2,
    answered: 4,
  });
  const text = debrief(data);
  assert(text.includes("Voters in both rounds"));
  assert(text.includes("| Final | 0 | 2 | 2 |"));
  assert(
    !text.includes("Your calls") &&
      !text.includes("undefined") &&
      !text.includes("null"),
  );
  assert.equal(
    slipTitle(
      slip({
        scope: "room",
        rows: tests.map((test) => ({ test, totals: totals() })),
      }),
    ),
    "Order shipped.",
  );
});
