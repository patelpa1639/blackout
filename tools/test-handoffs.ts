import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { incidentIds, type Scenario } from "../game/catalog";
import { blackouts } from "../game/blackouts";
import { recording } from "../game/echo";
import { lessonFrame, loadLesson } from "../game/lesson";
import { pathAfter, type Shift } from "../game/engine";
import { configuration, faults } from "../lab/store";

// This creates practice rooms. Never accept an address or token from the caller.
const client = new ConvexHttpClient("http://127.0.0.1:3210", { logger: false });
let rooms = 0,
  checks = 0,
  saved = 0;
const started = Date.now();
async function handoff(example: Shift, step: number) {
  const incident = example.incident;
  const host = crypto.randomUUID(),
    guest = crypto.randomUUID();
  const frame = lessonFrame(example, step);
  const { id } = await client.action(api.guide.assemble, {
    incident,
    step,
    key: host,
  });
  const feed = await client.mutation(api.shifts.openFeed, { id, key: host });
  const read = () => client.query(api.shifts.watch, { id });
  const waiting = await read();
  assert(waiting?.rewind);
  assert.equal(waiting.phase, "waiting");
  assert.equal(waiting.mode, "practice");
  assert.equal(waiting.contest, undefined);
  assert.equal(waiting.rewind.test, frame.test + 1);
  assert.equal(waiting.rewind.lesson, step);
  assert.deepEqual(waiting.rewind.original, []);
  assert.equal(waiting.turns.length, 0);
  assert.equal(
    (await client.mutation(api.shifts.join, { id, key: guest }))?.seat,
    1,
  );
  assert(await client.mutation(api.shifts.launch, { id, key: host }));
  async function resolved(revision: number) {
    const end = Date.now() + 8000;
    let state = await read();
    while (state?.phase === "checking" && Date.now() < end) {
      await wait(35);
      state = await read();
    }
    assert(state?.rewind);
    assert.equal(state.turns.length, revision);
    assert.equal(state.turns.at(-1)?.via, "http");
    if (state.phase !== "won") assert.deepEqual(state.rewind.original, []);
    assert.deepEqual(await client.query(api.shifts.watch, { id: feed }), state);
    checks++;
    return state;
  }
  let state = await resolved(1);
  assert.equal(state.phase, "live");
  assert.deepEqual(state.turns[0].report.hops, frame.report.hops);
  assert.deepEqual(state.turns[0].report.readings, frame.report.readings);
  const repairs = faults(configuration(incident, waiting.rewind.setup));
  for (const [i, node] of repairs.entries()) {
    const command = { id, node, revision: i + 1, key: i % 2 ? host : guest };
    assert(await client.mutation(api.shifts.look, command));
    assert(await client.mutation(api.shifts.act, command));
    state = await resolved(i + 2);
    assert.equal(state.turns.at(-1)?.seat, i % 2 ? 0 : 1);
  }
  assert.equal(state.phase, "won");
  const comparison = pathAfter(example, frame.test);
  assert.deepEqual(state.rewind?.original, comparison);
  assert.equal(state.turns.at(-1)?.report.receipt, "B-417");
  if (repairs.length < comparison.length) saved++;
  rooms++;
}
const full = process.argv[2] === "all";
const cases: Scenario[] = full
  ? [...incidentIds, ...blackouts]
  : ["north", "replica"];
for (const incident of cases) {
  const { state } = await loadLesson(incident, null);
  const n = recording(incident).moves.length;
  const steps = full
    ? Array.from({ length: n }, (_, i) => i)
    : [incident === "north" ? 2 : 3];
  for (const step of steps) {
    const t = Date.now();
    await handoff(state, step);
    // Stay below the room creation budget during a complete matrix run.
    if (full) await wait(Math.max(0, 950 - (Date.now() - t)));
  }
  console.log(incident, "passed", rooms, "rooms", checks, "orders");
}
console.log(
  JSON.stringify({
    rooms,
    checks,
    fewerRepairsThanEcho: saved,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  }),
);
