import assert from "node:assert/strict";
import test from "node:test";
import { summarize } from "../game/audience";
import { choices } from "../game/calls";
import { recordedVotes, voteLights } from "../game/voteReplay";
import { position } from "../web/calls/switches";

test("a replay begins and ends on the stored counts with one light per slot", () => {
  for (const totals of [
    recordedVotes(0, 0),
    recordedVotes(0, 1),
    summarize([
      { first: 1, final: null },
      { first: null, final: 1 },
      { first: 1, final: 0 },
    ]),
    summarize(
      Array.from({ length: 64 }, () => ({
        first: 0 as const,
        final: 1 as const,
      })),
    ),
    summarize(
      Array.from({ length: 64 }, () => ({
        first: 1 as const,
        final: 0 as const,
      })),
    ),
  ]) {
    const lights = voteLights(totals);
    for (const t of [0, 1]) {
      const points = lights
        .map((l) => position(l, t))
        .filter((p) => p.alpha > 0);
      assert.equal(
        new Set(points.map((p) => [p.x, p.y].join("-"))).size,
        points.length,
      );
      assert(points.every((p) => !p.moving && p.alpha === 1));
      for (const side of choices)
        assert.equal(
          points.filter((p) => p.side === side).length,
          (t ? [totals.finalA, totals.finalB] : [totals.firstA, totals.firstB])[
            side
          ],
        );
    }
    for (const l of lights) {
      let crossed = false;
      for (let frame = 0; frame <= 100; frame++) {
        const p = position(l, frame / 100);
        assert.ok(
          p.x >= 0 &&
            p.x <= 592 &&
            p.y >= 0 &&
            p.y <= 182 &&
            p.alpha >= 0 &&
            p.alpha <= 1,
        );
        if (l.kind === "switch" && p.x > 250 && p.x < 342) {
          crossed = true;
          assert.equal(p.y < 90, l.from.side === 1);
        }
      }
      assert.equal(crossed, l.kind === "switch");
    }
  }
});
