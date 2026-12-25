import assert from "node:assert/strict";
import test from "node:test";
import { incidentIds, isDistrict, type District } from "../game/catalog";
import { echo, headStart } from "../game/recording";
import { recording } from "../game/echo";
import { blackouts } from "../game/blackouts";
import {
  applyRecordedMove,
  playRecording,
  startRecording,
} from "../game/playback";
import { inspect, latest, misses } from "../game/engine";
import { beforeDecision, observation } from "../game/observation";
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

test("every guided decision shows the model input before the move, without the answer", async () => {
  let checked = 0;
  for (const id of [...incidentIds, ...blackouts]) {
    const take = recording(id);
    const finished = await playRecording(take);
    let live = await startRecording(id);
    for (const [step, move] of take.moves.entries()) {
      const earlier = take.moves.slice(0, step);
      const { input, test } = beforeDecision(finished, earlier);
      assert.equal(test, live.turns.length - 1);
      assert.deepEqual(
        input,
        observation(live, earlier),
        id + " decision " + (step + 1),
      );
      assert.equal(input.history.length, step);
      assert(!JSON.stringify(input).includes("exchange"));
      live = (await applyRecordedMove(live, move, move.duration)).state;
      checked++;
    }
  }
  assert(checked >= 100);
});

test("Echo had a warning about stale data before the first North penalty", async () => {
  const north = recording("north");
  const state = await playRecording(north);
  const { input, test } = beforeDecision(state, north.moves.slice(0, 1));
  assert.equal(test, 0);
  assert.equal(input.trace.at(-1)?.status, 200);
  assert.equal(input.board.filter((d) => d.report).length, 1);
  assert.match(
    input.board.find((d) => d.node === "cache")?.report ?? "",
    /Fix the source first/,
  );
  const database = input.board.find((d) => d.node === "database");
  assert.equal(database?.status, "unknown");
  assert(!database?.report && !database?.repair);
  assert.deepEqual(input.history, [
    { kind: "inspect", node: "cache", penalty: 0 },
  ]);
});
