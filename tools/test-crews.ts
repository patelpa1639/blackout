import assert from "node:assert/strict";
import { ConvexClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import type { Shift } from "../game/engine";
import { groupLimit, maxLeaders } from "../game/blackouts";
import { laneLimit } from "../game/wall";

// This check creates a local timed competition. No production endpoint or
// private credentials can be supplied, including via environment variables.
const multiple = process.argv[2] === "boards";
const group = multiple || process.argv[2] === "group";
const total = group ? groupLimit : Number(process.argv[2] ?? 12);
const port = process.argv[3] ?? "3210";
assert(port === "3210" || port === "3410");
assert(Number.isInteger(total) && total >= 1 && total <= 24);
const url = "http://127.0.0.1:" + port;
const reachable = await fetch(url + "/version", {
  signal: AbortSignal.timeout(3000),
  redirect: "error",
}).catch(() => null);
assert(reachable?.ok, "Start the local Convex backend first.");
const started = performance.now();
const elapsed = () => Math.round(performance.now() - started);
const ws: ConvexClient[] = [];
function client() {
  const c = new ConvexClient(url, {
    logger: false,
    unsavedChangesWarning: false,
  });
  ws.push(c);
  return { c, key: crypto.randomUUID() };
}
function track(
  member: ReturnType<typeof client>,
  id: Id<"shifts"> | Id<"feeds">,
) {
  let state: Shift | null = null;
  let resolve: (() => void) | undefined;
  let error: Error | undefined;
  const subscription = member.c.onUpdate(
    api.shifts.watch,
    { id },
    (s) => {
      state = s;
      resolve?.();
    },
    (e) => {
      error = e;
      resolve?.();
    },
  );
  const matches = (
    s: Shift | null,
    phase: Shift["phase"],
    turn: number,
  ): s is Shift => !!s && s.phase === phase && s.turns.length === turn;
  return {
    ...member,
    stop: subscription.unsubscribe,
    async wait(phase: Shift["phase"], turn: number): Promise<Shift> {
      const end = performance.now() + 15_000;
      while (!matches(state, phase, turn)) {
        if (error) throw error;
        await new Promise<void>((yes, no) => {
          const timer = setTimeout(
            () => no(Error("No update for " + phase + " test " + turn)),
            Math.max(0, end - performance.now()),
          );
          resolve = () => {
            clearTimeout(timer);
            yes();
          };
        });
      }
      return state;
    },
  };
}
// Use independent fixtures. The North customer gets past the entrance, so
// its lane must show one successful check even when all crews are on test 1.
const cases = {
  willow: ["gateway", "database", "cache", "payments", "workers"],
  north: ["database", "cache", "workers"],
  kelp: ["gateway", "database", "cache", "payments"],
  umber: ["gateway", "payments", "workers"],
} as const;
type Incident = keyof typeof cases;

async function prepare(incident: Incident) {
  const referee = client().c;
  const startKey = group ? crypto.randomUUID() : undefined;
  const board = await referee.mutation(api.boards.create, {
    incident,
    startKey,
  });
  const sessions = await Promise.all(
    Array.from({ length: total }, async () => {
      const lead = client();
      const { id } = await lead.c.mutation(api.shifts.compete, {
        id: board,
        key: lead.key,
        waiting: true,
      });
      const members = [lead, client(), client(), client()];
      const seats = await Promise.all(
        members.map(
          async ({ c, key }) =>
            (await c.mutation(api.shifts.join, { id, key }))?.seat,
        ),
      );
      assert.deepEqual([...seats].sort(), [0, 1, 2, 3]);
      const feed = await lead.c.mutation(api.shifts.openFeed, {
        id,
        key: lead.key,
      });
      const guest = client();
      assert(await guest.c.mutation(api.shifts.tuneIn, { id: feed }));
      const players = members.map((m) => track(m, id));
      const listeners = [...players, track(guest, feed)];
      async function confirm(phase: Shift["phase"], turn: number) {
        const states = await Promise.all(
          listeners.map((p) => p.wait(phase, turn)),
        );
        for (const state of states.slice(1)) assert.deepEqual(state, states[0]);
        assert.equal(states[0].contest?.id, board);
        assert.equal(states[0].incident, incident);
        return states[0];
      }
      await confirm("waiting", 0);
      return { id, players, listeners, confirm };
    }),
  );
  const projected = () => referee.query(api.boards.wall, { id: board });
  const lobby = await projected();
  assert(lobby);
  assert.equal(lobby.board.incident, incident);
  assert.equal(lobby.board.started, 0);
  assert.deepEqual(lobby.lanes, []);
  if (startKey) {
    assert.equal(lobby.board.lineup?.count, groupLimit);
    assert(!JSON.stringify(lobby).includes(startKey));
  }
  return { board, incident, projected, referee, sessions, startKey };
}

async function start(lobby: Awaited<ReturnType<typeof prepare>>) {
  const { board, incident, projected, referee, sessions, startKey } = lobby;
  if (startKey) {
    await referee.mutation(api.boards.countdown, { id: board, startKey });
  }
  // Hold off on all actions until every room sees a first test. An audience
  // must get bounded results even if every crew is currently playing.
  const initial = await Promise.all(
    sessions.map(async ({ id, players, confirm }) => {
      const leader = players[0];
      if (!group) {
        assert(
          await leader.c.mutation(api.shifts.launch, { id, key: leader.key }),
        );
      }
      return confirm("live", 1);
    }),
  );
  const progress = await projected();
  assert(progress);
  assert.equal(progress.board.incident, incident);
  assert.equal(progress.board.started, total);
  assert.equal(progress.more, total > laneLimit);
  assert.deepEqual(
    progress.lanes.map((l) => l.team),
    Array.from({ length: Math.min(total, laneLimit) }, (_, i) => total - i),
  );
  const passed = incident === "north" ? 1 : 0;
  assert(
    progress.lanes.every(
      (l) => l.test === 1 && !l.testing && l.passed === passed && !l.mistakes,
    ),
  );
  return { ...lobby, initial, progress };
}

async function finish(race: Awaited<ReturnType<typeof start>>) {
  const { board, incident, initial, progress, projected, referee, sessions } =
    race;
  const solution = cases[incident];
  const timings: number[] = [];
  const probes: number[] = [];
  const results = await Promise.all(
    sessions.map(async ({ id, players, listeners, confirm }, index) => {
      const leader = players[0];
      let state = initial[index];
      for (let i = 0; i < solution.length; i++) {
        const player = players[i % 4];
        const args = {
          id,
          key: player.key,
          node: solution[i],
          revision: i + 1,
        };
        assert(await player.c.mutation(api.shifts.look, args));
        assert(
          await player.c.mutation(api.shifts.signal, {
            ...args,
            kind: "claim",
          }),
        );
        const start = performance.now();
        const responses = await Promise.all(
          [player, players[(i + 1) % 4]].map(({ c, key }) =>
            c.mutation(api.shifts.act, { ...args, key }),
          ),
        );
        assert.equal(responses.filter(Boolean).length, 1);
        state = await confirm(
          i === solution.length - 1 ? "won" : "live",
          i + 2,
        );
        timings.push(performance.now() - start);
      }
      assert(state.contest);
      assert.equal(state.spent < 300000, true);
      for (const turn of state.turns) {
        assert.equal(turn.via, "http");
        probes.push(turn.latency);
      }
      const roster = await leader.c.query(api.shifts.roster, { id });
      assert.equal(roster.length, 4);
      assert(roster.every((m) => !m.signal));
      listeners.forEach((l) => l.stop());
      return { team: state.contest.team, spent: state.spent, size: 4 };
    }),
  );
  const final = await referee.query(api.boards.watch, { id: board });
  assert(final);
  assert.equal(final.incident, incident);
  assert.equal(final.started, total);
  assert.equal(final.restored, total);
  assert.deepEqual(await projected(), { board: final, lanes: [], more: false });
  assert.equal(new Set(results.map((r) => r.team)).size, total);
  assert.deepEqual(
    final.best,
    results
      .sort((a, b) => a.spent - b.spent || a.team - b.team)
      .slice(0, maxLeaders),
  );
  function stats(times: number[]) {
    const ordered = times.sort((a, b) => a - b);
    const at = (p: number) =>
      Math.round(ordered[Math.ceil(ordered.length * p) - 1]);
    return { n: times.length, p50: at(0.5), p95: at(0.95), max: at(1) };
  }
  console.log(
    JSON.stringify({
      incident,
      ms: elapsed(),
      groupStart: group,
      firstTestSpreadMs:
        Math.max(...initial.map((s) => s.changedAt)) -
        Math.min(...initial.map((s) => s.changedAt)),
      crews: total,
      players: total * 4,
      viewers: total,
      httpTrialMs: stats(probes),
      actionToAllFiveMs: stats(timings),
      duplicateActionsDropped: timings.length,
      scoreboardVerified: true,
      liveLanesVerified: progress.lanes.length,
    }),
  );
}

try {
  // Release all countdowns together. Check every initial projection before
  // letting any team move, including when multiple boards reuse team numbers.
  const scenarios: Incident[] = multiple
    ? ["willow", "north", "kelp", "umber"]
    : ["willow"];
  const lobbies = await Promise.all(scenarios.map(prepare));
  assert.equal(new Set(lobbies.map((l) => l.board)).size, scenarios.length);
  console.log(
    elapsed(),
    "ms",
    total * lobbies.length,
    "crews waiting,",
    ws.length,
    "live connections",
  );
  const races = await Promise.all(lobbies.map(start));
  await Promise.all(races.map(finish));
} finally {
  await Promise.allSettled(ws.map((c) => c.close()));
}
