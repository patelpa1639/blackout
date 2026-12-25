import assert from "node:assert/strict";
import test from "node:test";
import { dailyOutage } from "../game/daily";
import { failures } from "../game/blackouts";
import { boardDate, raceTime } from "../web/format";

test("daily boards change at midnight UTC, not at the player's local midnight", () => {
  for (const date of ["2026-12-25", "2027-01-01", "2028-02-29"]) {
    const midnight = Date.parse(date + "T00:00:00Z");
    const first = dailyOutage(midnight);
    assert.equal(first.day, date);
    assert.deepEqual(first, dailyOutage(midnight + 86_399_999));
    assert.notEqual(first.incident, dailyOutage(midnight - 1).incident);
  }
  assert.equal(boardDate("2026-12-25"), "Dec 25");
  assert.equal(raceTime(61015), "01:01.015");
  assert.equal(raceTime(61016), "01:01.016");
});

test("each rotation covers all 19 multi-fault mysteries once", () => {
  const start = Date.UTC(2026, 11, 25);
  const choices = Array.from(
    { length: 19 },
    (_, i) => dailyOutage(start + i * 86_400_000).incident,
  );
  assert.equal(new Set(choices).size, 19);
  for (const id of choices) {
    assert(Object.values(failures(id)).filter(Boolean).length >= 2);
  }
});
