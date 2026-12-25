import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
import { setTimeout as wait } from "node:timers/promises";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { incidentIds, type Incident, type District } from "../game/catalog";
import { latest, finished } from "../game/engine";

// Intentionally fixed to local development. These checks create test rooms.
const origin = "http://127.0.0.1:3210";
const client = new ConvexHttpClient(origin, { logger: false });
const solves: Record<Incident, District[]> = {
  checkout: ["payments"],
  stock: ["cache"],
  queue: ["workers"],
  detour: ["gateway", "payments"],
  replica: ["database", "cache"],
  midnight: ["gateway", "payments", "workers"],
};
async function ready(id: Id<"shifts">) {
  const limit = Date.now() + 14000;
  while (Date.now() < limit) {
    const s = await client.query(api.shifts.watch, { id });
    assert.ok(s);
    if (s.phase !== "checking") return s;
    await wait(40);
  }
  throw Error("Stalled probe");
}
const latencies: number[] = [];
for (const incident of incidentIds) {
  const keys = Array.from({ length: 5 }, () => crypto.randomUUID());
  const { id } = await client.mutation(api.shifts.create, {
    incident,
    mode: "timed",
    key: keys[0],
  });
  const seats = await Promise.all(
    keys
      .slice(0, 4)
      .map((key) => client.mutation(api.shifts.join, { id, key })),
  );
  assert.deepEqual(seats.map((s) => s!.seat).sort(), [0, 1, 2, 3]);
  assert.equal(
    (await client.mutation(api.shifts.join, { id, key: keys[4] }))?.seat,
    -1,
  );
  let s = await ready(id);
  assert.equal(s.phase, "live");
  assert.ok(latest(s)?.issue?.id);
  const cmd = { id, node: "gateway" as const, revision: 1 };
  await assert.rejects(
    client.mutation(api.shifts.act, { ...cmd, key: keys[4] }),
    /Join this room/,
  );
  await Promise.all(
    keys
      .slice(0, 4)
      .map((key) => client.mutation(api.shifts.look, { ...cmd, key })),
  );
  const roster = await client.query(api.shifts.roster, { id });
  assert.equal(roster.length, 4);
  assert.ok(
    roster.every((person) => person.focus === "gateway" && !("key" in person)),
  );
  assert.equal((await ready(id)).discoveries.length, 1);
  for (const node of solves[incident]) {
    const move = { id, node, revision: s.turns.length };
    const replies = await Promise.all(
      keys
        .slice(0, 3)
        .map((key) => client.mutation(api.shifts.act, { ...move, key })),
    );
    assert.equal(replies.filter(Boolean).length, 1);
    s = await ready(id);
    assert.equal(s.turns.length, move.revision + 1);
    assert.equal(
      await client.mutation(api.shifts.act, { ...move, key: keys[2] }),
      false,
    );
  }
  assert.ok(finished(s));
  assert.equal(s.phase, "won");
  assert.equal(latest(s)?.passed, true);
  assert.ok(
    s.turns.every((t) => t.via === "http"),
    "Verify CONVEX_SITE_URL for HTTP actions",
  );
  latencies.push(...s.turns.map((t) => t.latency));
  console.log(
    incident,
    "·",
    s.turns.map((t) => t.report.hops.at(-1)?.status).join(" → "),
    "· saved once per revision",
  );
}
console.log(
  latencies.length + " HTTP trials, slowest " + Math.max(...latencies) + " ms",
);

// Rewind as a new player. Re-run the HTTP check from the selected moment.
const key = crypto.randomUUID();
const source = await client.mutation(api.shifts.create, {
  key,
  incident: "replica",
  mode: "practice",
});
let original = await ready(source.id);
const newKey = crypto.randomUUID();
const branch = (index: number) =>
  client.mutation(api.shifts.branch, { id: source.id, index, key: newKey });
await assert.rejects(branch(0), /completed replay/);
for (const node of ["database", "workers", "cache"] as const) {
  assert(
    await client.mutation(api.shifts.act, {
      id: source.id,
      node,
      revision: original.turns.length,
      key,
    }),
  );
  original = await ready(source.id);
}
await assert.rejects(branch(3), /completed replay/);
const replay = await branch(1);
let state = await ready(replay.id);
assert.equal(state.mode, "practice");
assert.equal(state.turns[0].via, "http");
assert.deepEqual(state.turns[0].report.hops, original.turns[1].report.hops);
assert.equal(state.rewind?.original[0].node, "workers");
assert(
  await client.mutation(api.shifts.act, {
    id: replay.id,
    node: "cache",
    revision: 1,
    key: newKey,
  }),
);
state = await ready(replay.id);
assert.equal(state.phase, "won");
assert.equal(state.turns.length, 2);
assert.deepEqual(await ready(source.id), original);
console.log(
  "Replay · an independent practice room skipped one mistake and preserved the original.",
);
