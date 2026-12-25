import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alphabet,
  audienceLimit,
  crowdScore,
  discussion,
  distribution,
  duration,
  emptyBallots,
  formatCode,
  isCode,
  isOpen,
  isWorking,
  nextPhase,
  paces,
  phases,
  summarize,
  validBallots,
  type Vote,
  type VotePhase,
} from "../game/audience";
import { choices, turns, type Turn } from "../game/calls";
import { testBoth } from "../lab/calls";

test("each pace reaches three reveals and closes once without another question", () => {
  for (const pace of paces) {
    let current: { phase: VotePhase; turn: Turn } | null = {
      phase: "lobby",
      turn: 0,
    };
    const visits: string[] = [];
    while (current) {
      const { phase, turn }: { phase: VotePhase; turn: Turn } = current;
      visits.push(turn + "-" + phase);
      if (pace === discussion) assert.equal(duration(phase, pace), null);
      else if (isOpen(phase)) assert.equal(duration(phase, pace), pace * 1000);
      else if (phase === "reveal") assert.ok(duration(phase, pace)! >= 20_000);
      if (isWorking(phase)) assert.equal(duration(phase, pace), null);
      if (phase === "discuss") {
        assert.equal(pace, discussion);
        assert(!isWorking(phase) && !isOpen(phase));
      }
      assert.ok(visits.length <= 20);
      current = nextPhase(phase, turn, pace);
    }
    assert.deepEqual(visits, [
      "0-lobby",
      ...turns.flatMap((t) =>
        phases
          .slice(1, -1)
          .filter((p) => pace === discussion || p !== "discuss")
          .map((p) => t + "-" + p),
      ),
      "2-complete",
    ]);
  }
});
test("a private ballot may be missing either vote or both", async () => {
  const entries: Vote[] = [
    { first: 1, final: 0 },
    { first: 1, final: 0 },
    { first: 0, final: 1 },
    { first: 0, final: null },
    { first: null, final: 1 },
    { first: 0, final: 0 },
    { first: 1, final: 1 },
    { first: null, final: null },
  ];
  const totals = summarize(entries);
  assert.deepEqual(totals, {
    firstA: 3,
    firstB: 3,
    finalA: 3,
    finalB: 3,
    aToB: 1,
    bToA: 2,
    paired: 5,
  });
  const d = distribution(totals, 0);
  assert.equal(d.changed, 3);
  assert.equal(d.improved, 2);
  assert.equal(d.lost, 1);
  assert.equal(d.percent, 50);
  const zero = distribution(summarize([]), 1);
  assert.equal(zero.percent, null);
  assert.equal(zero.correct, 0);
  const rows = await Promise.all(
    turns.map(async (turn) => ({ test: await testBoth(0, turn), totals })),
  );
  assert.deepEqual(crowdScore(rows), {
    improved: 4,
    lost: 5,
    paired: 15,
    correct: 9,
    votes: 18,
    majority: 0,
    tied: 3,
  });
});
test("every before and after combination reports the right number of changed calls", () => {
  const options = [...choices, null];
  for (const first of options)
    for (const final of options)
      for (const success of choices) {
        const r = distribution(summarize([{ first, final }]), success);
        assert.equal(r.finalCount, Number(final !== null));
        assert.equal(r.firstCount, Number(first !== null));
        assert.equal(
          r.improved,
          Number(first !== null && first !== success && final === success),
        );
        assert.equal(
          r.changed,
          Number(first !== null && final !== null && first !== final),
        );
        assert.equal(r.correct, Number(final === success));
        assert.equal(
          r.percent,
          final === null ? null : final === success ? 100 : 0,
        );
      }
  const room = Array.from({ length: audienceLimit }, () => ({
    first: 1 as const,
    final: 0 as const,
  }));
  assert.equal(distribution(summarize(room), 0).improved, audienceLimit);
});
test("short codes are unambiguous and empty ballots do not share mutable rows", () => {
  const ticket = emptyBallots();
  ticket[0].first = 1;
  assert.ok(validBallots(ticket));
  assert.ok(!validBallots(ticket.slice(1)));
  assert.equal(ticket[1].first, null);
  assert.equal(emptyBallots()[0].first, null);
  assert.equal(formatCode(" a2b- 9Hk "), "A2B9HK");
  assert.ok(isCode("A2B9HK"));
  assert.equal(new Set(alphabet).size, alphabet.length);
  for (const c of [
    "",
    "A2B9H",
    "123456",
    "AAAAAA1",
    "LOOOOO",
    "A2B 9K",
    "A2B/9K",
    "ABCDEF\n",
  ])
    assert.ok(!isCode(c));
});
