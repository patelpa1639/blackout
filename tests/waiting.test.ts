import test from "node:test";
import assert from "node:assert/strict";
import {
  assemble,
  begin,
  elapsed,
  expire,
  inspect,
  launchCrew,
  settle,
  submit,
} from "../game/engine";
import { check } from "../lab/check";

test("a crew can assemble without losing time, preloading evidence or queuing a repair", async () => {
  const start = 1000,
    later = start + 900_000;
  const s = assemble(begin("replica", "timed", start));
  assert.equal(s.phase, "waiting");
  assert.equal(s.pending, null);
  assert.equal(elapsed(s, later), 0);
  assert.equal(expire(s, later), s);
  assert.equal(submit(s, "cache", 1, 0, later), s);
  assert.equal(inspect(s, "database", 1, 0, later), s);
  const report = await check("replica", []);
  assert.equal(settle(s, 0, report, "http", later), s);
  const next = launchCrew(s, later);
  assert.equal(next.phase, "checking");
  assert.deepEqual(next.pending, { node: null, seat: 0 });
  assert.equal(launchCrew(next, later + 1), next);
  const live = settle(next, 0, report, "http", later + 400);
  assert.equal(elapsed(live, later + 525), 125);
  assert.equal(live.turns[0].latency, 400);
  assert.throws(() => assemble(live));
  assert.equal(launchCrew(live, later + 1000), live);
});
