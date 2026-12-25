import assert from "node:assert/strict";
import test from "node:test";
import { incidentIds, isDistrict, type District } from "../game/catalog";
import { echo, headStart } from "../game/recording";
import { recording } from "../game/echo";
import { blackouts } from "../game/blackouts";
import { playRecording, startRecording } from "../game/playback";
import { inspect, latest, misses } from "../game/engine";
import { observation } from "../tools/observation";
import { check } from "../lab/check";
for (const id of [...incidentIds, ...blackouts])
  test("Echo can replay " + id, async () => {
    const race = echo(id);
    const take = recording(id);
    assert.equal(take.incident, id);
    assert.ok(Number.isFinite(Date.parse(take.recorded)));
    const result = await playRecording(take);
    assert.equal(result.spent + headStart, race.spent);
    assert.equal(result.phase, "won");
    assert.equal(latest(result)?.passed, true);
    const opened = new Set<District>();
    const actions: District[] = [];
    let elapsed = headStart;
    for (const m of race.moves) {
      assert.ok(isDistrict(m.node));
      assert.equal(m.at, elapsed + m.duration);
      assert.ok(m.duration > 0);
      elapsed = m.at + m.penalty;
      assert.doesNotMatch(m.radio, /https?:|@|password|token|bearer|<|>/i);
      if (m.kind === "inspect") opened.add(m.node);
      else {
        assert.ok(opened.has(m.node));
        assert.equal((await check(id, actions)).passed, false);
        actions.push(m.node);
      }
    }
    assert.equal((await check(id, actions)).passed, true);
    assert.equal(elapsed, race.spent);
  });

test("a custom run exposes the trace but no unopened service status or repair", async () => {
  const start = await startRecording("willow");
  const before = observation(start, []);
  assert.deepEqual(
    before.trace,
    latest(start)?.hops.map(({ exchange: _exchange, ...hop }) => hop),
  );
  assert(!JSON.stringify(before.trace).includes("exchange"));
  assert(!JSON.stringify(before).includes("willow"));
  assert(
    before.board.every(
      (row) => row.status === "unknown" && !row.report && !row.repair,
    ),
  );
  const viewed = inspect(start, "database", 0, 1, 600);
  const after = observation(viewed, [recording("willow").moves[0]]);
  assert.deepEqual(
    after.board.filter((r) => r.report && r.repair).map((r) => r.node),
    ["database"],
  );
  assert.equal(after.board.filter((r) => r.status === "unknown").length, 4);
});

test("the player and the recording pay the same penalty for the same mistake", async () => {
  const take = recording("north");
  const state = await playRecording(take);
  assert.equal(misses(state), 2);
  assert.equal(
    take.spent - take.moves.reduce((sum, m) => sum + m.duration, 0),
    60000,
  );
  const changed = structuredClone(take);
  changed.moves.find((m) => m.penalty)!.penalty = 0;
  await assert.rejects(playRecording(changed), /penalty/);
  const skipped = structuredClone(take);
  skipped.moves.shift();
  await assert.rejects(playRecording(skipped), /inspection/);
});
