import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { countdownMs, groupLimit, groupWaitMs } from "../game/blackouts";

// A real, local-only rehearsal. Separate clients let simultaneous arrivals
// compete for the same number without client-side request serialization.
const connect = () =>
  new ConvexHttpClient("http://127.0.0.1:3210", { logger: false });
const client = connect();
const key = () => crypto.randomUUID();
const read = (id: Id<"shifts">) => client.query(api.shifts.watch, { id });
const board = (id: Id<"boards">) => client.query(api.boards.watch, { id });
const wall = (id: Id<"boards">) => client.query(api.boards.wall, { id });
async function settled(id: Id<"shifts">, turns: number) {
  const deadline = Date.now() + 10_000;
  let s = await read(id);
  while (
    (s?.phase === "waiting" || s?.phase === "checking") &&
    Date.now() < deadline
  ) {
    await wait(40);
    s = await read(id);
  }
  assert(s);
  assert.equal(s.turns.length, turns);
  assert.equal(s.turns.at(-1)?.via, "http");
  return s;
}
async function rehearse(automatic = false) {
  const startKey = key();
  const id = await client.mutation(api.boards.create, {
    incident: "cedar", // The only fault is the gateway.
    startKey,
  });
  const size = automatic ? 2 : groupLimit;
  const initial = await board(id);
  assert.deepEqual(initial?.lineup, { count: 0 });
  await assert.rejects(
    client.mutation(api.boards.countdown, { id, startKey }),
    /Wait for a crew/,
  );
  const entries = await Promise.all(
    Array.from({ length: size }, async (_, i) => {
      const captain = key(),
        c = connect();
      const room = await c.mutation(api.shifts.compete, {
        id,
        key: captain,
        waiting: i % 2 === 0,
      });
      const s = await read(room.id);
      assert.equal(s?.phase, "waiting");
      assert.equal(s.turns.length, 0);
      assert(s.contest?.team);
      return {
        id: room.id,
        key: captain,
        number: s.contest.team,
        now: room.now,
      };
    }),
  );
  assert.deepEqual(
    entries.map((e) => e.number).sort((a, b) => a - b),
    Array.from({ length: size }, (_, i) => i + 1),
  );
  const first = entries[0];
  const repeat = await client.mutation(api.shifts.compete, {
    id,
    key: first.key,
  });
  assert.equal(repeat.id, first.id);
  const spectator = await client.mutation(api.shifts.openFeed, {
    id: first.id,
    key: first.key,
  });
  const invitee = key();
  assert.equal(
    (await client.mutation(api.shifts.join, { id: first.id, key: invitee }))
      ?.seat,
    1,
  );
  assert(
    await client.mutation(api.shifts.signalReady, {
      id: first.id,
      key: invitee,
      ready: true,
    }),
  );
  await assert.rejects(
    client.mutation(api.shifts.launch, { id: first.id, key: first.key }),
    /organizer/,
  );
  await assert.rejects(
    client.mutation(api.boards.countdown, { id, startKey: first.key }),
    /organizer/,
  );
  assert.equal(
    await client.mutation(api.shifts.act, {
      id: first.id,
      key: first.key,
      node: "gateway",
      revision: 0,
    }),
    false,
  );
  const snapshot = await wall(id);
  const active = await board(id);
  assert(active?.lineup?.startsAt);
  assert.equal(active.started, 0);
  assert.equal(active.lineup.count, size);
  assert.equal(
    active.lineup.startsAt,
    Math.min(...entries.map((e) => e.now)) + groupWaitMs,
  );
  assert.deepEqual(snapshot?.board, active);
  assert.deepEqual(snapshot?.lanes, []);
  const visible = JSON.stringify({
    snapshot,
    active,
    room: await read(first.id),
  });
  for (const value of [startKey, first.key, first.id, invitee, spectator])
    assert(!visible.includes(value));
  if (!automatic)
    await assert.rejects(
      client.mutation(api.shifts.compete, { id, key: key() }),
      /group is closed/,
    );
  const autoAt = active.lineup.startsAt;
  let startsAt = autoAt;
  if (!automatic) {
    const before = Date.now();
    const [a, b] = await Promise.all(
      [connect(), connect()].map((c) =>
        c.mutation(api.boards.countdown, { id, startKey }),
      ),
    );
    assert.equal(a, b);
    assert(
      a >= before + countdownMs - 10 && a <= Date.now() + countdownMs + 10,
    );
    startsAt = a;
    assert.equal((await board(id))?.lineup?.startsAt, a);
  }
  console.log(
    JSON.stringify({
      event: "enrolled",
      size,
      automatic,
      seconds: Math.round((startsAt - Date.now()) / 1000),
    }),
  );
  await wait(Math.max(0, startsAt - Date.now() - 1500));
  assert.equal((await read(first.id))?.phase, "waiting");
  await assert.rejects(
    client.mutation(api.shifts.compete, { id, key: key() }),
    /group is closed/,
  );
  await wait(Math.max(0, startsAt - Date.now()));
  const live = await Promise.all(entries.map((e) => settled(e.id, 1)));
  for (const s of live) {
    assert.equal(s.phase, "live");
    assert.equal(s.spent, 0);
    assert(s.changedAt >= startsAt);
  }
  assert.deepEqual(
    await client.query(api.shifts.watch, { id: spectator }),
    live[0],
  );
  assert.equal((await wall(id))?.lanes.length, size);
  const firstTestSpreadMs =
    Math.max(...live.map((s) => s.changedAt)) -
    Math.min(...live.map((s) => s.changedAt));
  for (const [i, e] of entries.entries()) {
    const action = {
      id: e.id,
      key: i === 0 ? invitee : e.key,
      node: "gateway" as const,
      revision: 1,
    };
    assert(await client.mutation(api.shifts.look, action));
    assert(await client.mutation(api.shifts.act, action));
  }
  const final = await Promise.all(entries.map((e) => settled(e.id, 2)));
  for (const s of final) assert.equal(s.phase, "won");
  const standings = await board(id);
  assert.equal(standings?.started, size);
  assert.equal(standings.restored, size);
  assert.equal(standings.best.find((r) => r.team === first.number)?.size, 2);
  assert.deepEqual((await wall(id))?.lanes, []);
  const rematchKey = key();
  const rematch = await client.mutation(api.shifts.compete, {
    id,
    key: rematchKey,
    waiting: true,
  });
  assert.equal((await read(rematch.id))?.phase, "waiting");
  console.log(
    JSON.stringify({
      event: "finished",
      automatic,
      size,
      firstTestSpreadMs,
      orders: size * 2,
    }),
  );
  return { id, rematch: rematch.id, rematchKey, autoAt };
}
const manual = await rehearse();
if (process.argv[2] === "auto") {
  await rehearse(true);
  await wait(Math.max(0, manual.autoAt - Date.now() + 750));
  assert.equal((await read(manual.rematch))?.phase, "waiting");
  assert.equal((await board(manual.id))?.started, groupLimit);
  console.log("The old scheduled start left the rematch in its ready room.");
}
assert(
  await client.mutation(api.shifts.launch, {
    id: manual.rematch,
    key: manual.rematchKey,
  }),
);
assert.equal((await settled(manual.rematch, 1)).contest?.team, groupLimit + 1);
console.log("The rematch received the next crew number.");
