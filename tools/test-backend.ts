import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
import { setTimeout as wait } from "node:timers/promises";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  incidentIds,
  limitMs,
  type Incident,
  type District,
} from "../game/catalog";
import { latest, finished, testActions } from "../game/engine";
import { check } from "../lab/check";
import { dailyOutage } from "../game/daily";

// Intentionally fixed to local development. These checks create test rooms.
const origin = "http://127.0.0.1:3210";
const client = new ConvexHttpClient(origin, { logger: false });
// Read the real daily link without submitting a score. A check running across
// midnight can legitimately see both dates.
const before = dailyOutage(Date.now());
const dailyIds = await Promise.all(
  Array.from({ length: 8 }, () =>
    new ConvexHttpClient(origin, { logger: false }).mutation(
      api.boards.daily,
      {},
    ),
  ),
);
const after = dailyOutage(Date.now());
const days = new Set<string>();
for (const id of new Set(dailyIds)) {
  const current = await client.query(api.boards.watch, { id });
  assert.ok(current?.day);
  assert.ok(!days.has(current.day), "Two boards for the same UTC day");
  days.add(current.day);
  const match = [before, after].find((day) => day.day === current.day);
  assert.equal(current.incident, match?.incident);
}
console.log(
  "Eight independent daily requests resolved to one board per UTC day.",
);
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
  // A watch process can miss an edit outside convex/. Verify the observed
  // storefront responses against the exact fixture in this checkout.
  for (const [i, turn] of s.turns.entries()) {
    const local = await check(incident, testActions(s, i));
    assert.deepEqual(
      turn.report.hops,
      local.hops,
      "Backend fixture is out of date",
    );
  }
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

// A challenge link starts independent rooms. Concurrent wins update the same
// board exactly once each. Replaying a ranked run cannot submit a second score.
const board = await client.mutation(api.boards.create, { incident: "willow" });
const wall = () => client.query(api.boards.wall, { id: board });
const tuned = await client.mutation(api.boards.tune, { id: board });
assert.ok(tuned && Math.abs(Date.now() - tuned) < 5000);
assert.equal((await wall())?.board.started, 0);
const runs = await Promise.all(
  Array.from({ length: 4 }, async (_, i) => {
    const key = crypto.randomUUID();
    const { id } = await client.mutation(api.shifts.compete, {
      id: board,
      key,
    });
    if (i === 0)
      await client.mutation(api.shifts.join, { id, key: crypto.randomUUID() });
    let s = await ready(id);
    assert.equal(s.mode, "timed");
    assert.equal(s.incident, "willow");
    const plan: District[] = [
      "gateway",
      "workers",
      "payments",
      "database",
      "cache",
    ];
    if (i === 1) plan.unshift("cache");
    for (const node of plan) {
      const cmd = { id, key, node, revision: s.turns.length };
      assert(await client.mutation(api.shifts.act, cmd));
      s = await ready(id);
      assert.equal(s.turns.at(-1)?.via, "http");
    }
    assert.equal(s.phase, "won");
    assert.equal(
      await client.mutation(api.shifts.act, {
        id,
        key,
        node: "cache",
        revision: s.turns.length,
      }),
      false,
    );
    return { state: s, id };
  }),
);
const standings = await client.query(api.boards.watch, { id: board });
assert(standings);
assert.equal(standings.started, 4);
assert.equal(standings.restored, 4);
assert.equal(standings.best.length, 4);
assert.deepEqual(standings.best.map((row) => row.team).sort(), [1, 2, 3, 4]);
assert.equal(standings.best.at(-1)?.team, runs[1].state.contest!.team);
assert.equal(
  standings.best.find((row) => row.team === runs[0].state.contest!.team)?.size,
  2,
);
const forkKey = crypto.randomUUID();
const fork = await client.mutation(api.shifts.branch, {
  id: runs[0].id,
  index: 4,
  key: forkKey,
});
assert.equal((await ready(fork.id)).contest, undefined);
await client.mutation(api.shifts.act, {
  id: fork.id,
  node: "cache",
  revision: 1,
  key: forkKey,
});
assert.equal((await ready(fork.id)).phase, "won");
assert.deepEqual(
  await client.query(api.boards.watch, { id: board }),
  standings,
);
console.log(
  "Challenge · four separate crews, concurrent scores and no practice entries",
);

// A score and a ticking clock both require a single, valid host action.
const host = crypto.randomUUID(),
  fox = crypto.randomUUID(),
  viewer = crypto.randomUUID();
const pending = await client.mutation(api.shifts.compete, {
  id: board,
  key: host,
  waiting: true,
});
const lobby = pending.id;
assert.equal((await ready(lobby)).phase, "waiting");
assert.deepEqual(await wall(), { board: standings, lanes: [], more: false });
assert.deepEqual(
  await client.query(api.boards.watch, { id: board }),
  standings,
);
assert.equal(
  (await client.mutation(api.shifts.join, { id: lobby, key: fox }))?.seat,
  1,
);
assert.equal(
  await client.mutation(api.shifts.act, {
    id: lobby,
    key: fox,
    node: "payments",
    revision: 0,
  }),
  false,
);
assert.equal(
  await client.mutation(api.shifts.look, {
    id: lobby,
    key: fox,
    node: "database",
    revision: 0,
  }),
  false,
);
assert.equal(
  await client.mutation(api.shifts.signalReady, {
    id: lobby,
    key: fox,
    ready: true,
  }),
  true,
);
const crew = await client.query(api.shifts.roster, { id: lobby });
assert(crew.every((person) => !("key" in person)));
assert.equal(crew.find((person) => person.seat === 1)?.ready, true);
await assert.rejects(
  client.mutation(api.shifts.launch, { id: lobby, key: fox }),
  /Only the host/,
);
await assert.rejects(
  client.mutation(api.shifts.launch, { id: lobby, key: viewer }),
  /Join this room/,
);
const starts = await Promise.all(
  [host, host].map((key) =>
    client.mutation(api.shifts.launch, { id: lobby, key }),
  ),
);
assert.deepEqual(starts.sort(), [false, true]);
const started = await ready(lobby);
assert.equal(started.phase, "live");
assert.equal(started.turns.length, 1);
assert.equal(started.contest?.team, 5);
assert.equal(started.spent, 0);
assert.equal((await client.query(api.boards.watch, { id: board }))?.started, 5);
assert.equal(
  await client.mutation(api.shifts.signalReady, {
    id: lobby,
    key: fox,
    ready: false,
  }),
  false,
);
console.log(
  "Crew room · host only, no early evidence and one clock for two start requests",
);

// A watch link is a separate read-only handle. It never reveals the room ID,
// joins a seat or authenticates a command, even with a valid player's key.
await assert.rejects(
  client.mutation(api.shifts.openFeed, { id: lobby, key: viewer }),
  /Join this room/,
);
const [feed, same] = await Promise.all(
  [host, fox].map((key) =>
    new ConvexHttpClient(origin, { logger: false }).mutation(
      api.shifts.openFeed,
      {
        id: lobby,
        key,
      },
    ),
  ),
);
assert.equal(feed, same);
assert.notEqual(feed, lobby);
const time = await client.mutation(api.shifts.tuneIn, { id: feed });
assert.ok(time && Math.abs(Date.now() - time) < 5000);
const watched = await client.query(api.shifts.watch, { id: feed });
const people = await client.query(api.shifts.roster, { id: feed });
assert.deepEqual(watched, started);
assert.deepEqual(people, crew);
for (const privateValue of [host, fox, lobby]) {
  assert.ok(!JSON.stringify([watched, people]).includes(privateValue));
}
const wrongKind = feed as unknown as Id<"shifts">;
for (const attempt of [
  () => client.mutation(api.shifts.join, { id: wrongKind, key: viewer }),
  () => client.mutation(api.shifts.launch, { id: wrongKind, key: host }),
  () =>
    client.mutation(api.shifts.act, {
      id: wrongKind,
      key: host,
      node: "gateway",
      revision: 1,
    }),
])
  await assert.rejects(
    attempt,
    /ArgumentValidationError|validator|expected|id\("shifts"\)/i,
  );
assert.equal((await client.query(api.shifts.roster, { id: lobby })).length, 2);
assert.deepEqual(await ready(lobby), started);
console.log(
  "Watch link · one shared feed, no seat, no room ID and no play commands",
);

// The projector must not expose a team's private room or inspection signals.
const projected = await wall();
assert.deepEqual(projected, {
  board: { ...standings, started: 5 },
  lanes: [
    {
      team: 5,
      asOf: started.changedAt,
      remaining: limitMs,
      passed: 0,
      mistakes: 0,
      test: 1,
      testing: false,
    },
  ],
  more: false,
});
const choice = { id: lobby, key: host, node: "database" as const, revision: 1 };
assert(await client.mutation(api.shifts.look, choice));
assert(await client.mutation(api.shifts.signal, { ...choice, kind: "claim" }));
assert.deepEqual(await wall(), projected);
for (const hidden of [host, fox, feed, lobby, "database", "claim"])
  assert(!JSON.stringify(projected).includes(hidden));
assert(await client.mutation(api.shifts.act, { ...choice, node: "gateway" }));
const nextTrial = await ready(lobby);
const moved = await wall();
assert.deepEqual(moved?.lanes, [
  {
    ...projected.lanes[0],
    asOf: nextTrial.changedAt,
    remaining: limitMs - nextTrial.spent,
    passed: 1,
    test: 2,
  },
]);
assert.deepEqual(moved?.board, projected.board);
console.log(
  "Race board · only active ranked crews, public progress and verified results",
);

// Crew messages are bound to a seat, its inspection and one order test.
const drill = await client.mutation(api.shifts.create, {
  key: host,
  incident: "replica",
  mode: "practice",
});
const apply = {
  id: drill.id,
  key: host,
  node: "database" as const,
  revision: 1,
};
const message = { ...apply, kind: "claim" as const };
const seats = () => client.query(api.shifts.roster, { id: drill.id });
await ready(drill.id);
await client.mutation(api.shifts.join, { id: drill.id, key: fox });
assert.equal(await client.mutation(api.shifts.signal, message), false);
await assert.rejects(
  client.mutation(api.shifts.signal, { ...message, key: viewer }),
  /Join this room/,
);
assert(await client.mutation(api.shifts.look, apply));
assert(await client.mutation(api.shifts.signal, message));
const firstMessage = await seats();
assert.equal(firstMessage[0].signal?.kind, "claim");
assert(await client.mutation(api.shifts.signal, message));
assert.deepEqual(await seats(), firstMessage);
assert(await client.mutation(api.shifts.look, { ...apply, node: "cache" }));
assert.equal((await seats())[0].signal?.node, "database");
assert(
  await client.mutation(api.shifts.signal, {
    ...message,
    node: "cache",
    kind: "hold",
  }),
);
assert.equal(
  await client.mutation(api.shifts.signal, { ...message, kind: null }),
  false,
);
assert.equal((await seats())[0].signal?.node, "cache");
assert(
  await client.mutation(api.shifts.signal, {
    ...message,
    node: "cache",
    kind: null,
  }),
);
assert.equal((await seats())[0].signal, undefined);
assert(
  await client.mutation(api.shifts.signal, {
    ...message,
    node: "cache",
    kind: "check",
  }),
);
assert(await client.mutation(api.shifts.act, { ...apply, key: fox }));
assert.equal((await ready(drill.id)).turns.length, 2);
assert((await seats()).every((m) => m.focus === null && !m.signal));
assert.equal(
  await client.mutation(api.shifts.signal, { ...message, node: "cache" }),
  false,
);
assert(
  await client.mutation(api.shifts.look, {
    ...apply,
    node: "cache",
    revision: 2,
  }),
);
assert.equal((await seats())[0].focus, "cache");
console.log(
  "Crew signals · scoped to an inspected service and cleared by the next order",
);
