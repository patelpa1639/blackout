// A real, local-only class. Each voter has independent Convex subscriptions.
// No production URLs, account credentials, or customer data are accepted.
import assert from "node:assert/strict";
import { ConvexClient, ConvexHttpClient } from "convex/browser";
import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";
import {
  audienceLimit,
  discussion,
  emptyBallots,
  isCode,
  summarize,
  type VotePhase,
} from "../game/audience";
import { turns, type Choice, type Turn } from "../game/calls";
import { echoCalls } from "../game/echoCalls";
import { recordedVotes } from "../game/voteReplay";
import { testBoth } from "../lab/calls";

const mode = process.argv[2] ?? "class";
assert(["class", "auto", "late", "groups", "discuss", "replay"].includes(mode));
const automatic = mode === "auto";
const delayed = mode === "late";
const replay = mode === "replay";
const guided = replay || mode === "discuss";

// Repeat the 64 scripted seats in the demo. The last seat played in
// a browser. The other 63 used a fixed split, then responded to the public
// clue. This exercises real ballots without providing the clients a seed.
function replayPick(seat: number, turn: Turn, clue: Board["clue"]): Choice {
  const i = (seat * 25 + 11 * turn) % 63;
  if (!clue)
    return seat === 63 ? (turn === 0 ? 1 : 0) : i < [34, 41, 30][turn] ? 1 : 0;
  const correct: Choice = [
    /^One \$12\.99/,
    /12,402/,
    /^All 8 connections are idle/,
  ][turn].test(clue.detail)
    ? 0
    : 1;
  if (seat !== 63 && (i % 5 === 0 || i === 3)) return correct === 0 ? 1 : 0;
  return correct;
}
function checkReplay(board: Board) {
  if (!replay) return;
  for (const { test, totals } of board.history) {
    assert.deepEqual(totals, recordedVotes(test.turn, test.success));
    log(
      "Recorded room matches",
      test.turn,
      test.success,
      "A",
      totals.firstA,
      "to",
      totals.finalA,
      "A to B",
      totals.aToB,
      "B to A",
      totals.bToA,
    );
  }
}
const port = process.argv[3] ?? "3210";
assert(port === "3210" || port === "3410");
const url = "http://127.0.0.1:" + port;
const online = await fetch(url + "/version", {
  signal: AbortSignal.timeout(3000),
  redirect: "error",
}).catch(() => null);
assert(online?.ok, "Start the local Convex backend first.");
const f = api.votes;
const count = automatic ? 4 : delayed ? 5 : audienceLimit;
const started = performance.now();
const now = () => Math.round(performance.now() - started);
const log = (...msg: unknown[]) => console.log(now() + "ms", ...msg);
type Board = NonNullable<FunctionReturnType<typeof f.watch>>;
type Own = NonNullable<FunctionReturnType<typeof f.mine>>;
type Count = NonNullable<FunctionReturnType<typeof f.participation>>;

function subscription<T>(
  label: string,
  listen: (
    receive: (data: T | null) => void,
    fail: (error: Error) => void,
  ) => { unsubscribe: () => void },
) {
  let latest: T | null | undefined;
  let wake: (() => void) | undefined;
  let error: Error | undefined;
  const feed = listen(
    (data) => {
      latest = data;
      wake?.();
    },
    (e) => {
      error = e;
      wake?.();
    },
  );
  return {
    stop: feed.unsubscribe,
    async wait(matches: (data: T) => boolean) {
      const end = performance.now() + (automatic ? 40000 : 12500);
      for (;;) {
        if (error) throw error;
        if (latest && matches(latest)) return latest;
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(Error("Missing live update for " + label)),
            Math.max(1, end - performance.now()),
          );
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      }
    },
  };
}
function socket() {
  return new ConvexClient(url, { logger: false, unsavedChangesWarning: false });
}
function view(c: ConvexClient, code: string, label: string) {
  const updates = subscription<Board>(label + " board", (yes, no) =>
    c.onUpdate(f.watch, { code }, yes, no),
  );
  const counts = subscription<Count>(label + " participation", (yes, no) =>
    c.onUpdate(f.participation, { code }, yes, no),
  );
  return {
    state: (phase: VotePhase, turn: Turn) =>
      updates.wait((s) => s.phase === phase && s.turn === turn),
    locked: (revision: number, joined: number, voted: number) =>
      counts.wait(
        (s) =>
          s.revision === revision && s.joined === joined && s.voted === voted,
      ),
    stop: () => {
      updates.stop();
      counts.stop();
    },
  };
}
function makeGuest(code: string, n: number) {
  const key = crypto.randomUUID();
  const c = socket();
  const who = { code, key };
  const own = subscription<Own>("ballot " + n, (yes, no) =>
    c.onUpdate(f.mine, who, yes, no),
  );
  const watcher = view(c, code, "guest " + n);
  return { c, who, watcher, own, n, votes: emptyBallots(), entered: false };
}
type Guest = ReturnType<typeof makeGuest>;
async function enter(g: Guest) {
  const result = await g.c.mutation(f.join, g.who);
  assert.equal(result.role, "player");
  g.entered = true;
  const person = await g.own.wait((person) => !!person.votes);
  assert.deepEqual(person, { host: false, votes: emptyBallots() });
}
async function rehearse(label: string) {
  const master = socket();
  const spare = new ConvexHttpClient(url, { logger: false });
  const owner = crypto.randomUUID();
  const seconds = automatic ? 15 : guided ? discussion : 60;
  const { code } = await master.mutation(f.create, { key: owner, seconds });
  assert.ok(isCode(code));
  const auth = { code, key: owner };
  let closed = false,
    offline = false;
  const observer = socket();
  const projection = view(observer, code, "audience");
  const guests = Array.from({ length: count }, (_, i) => makeGuest(code, i));
  let accepted = 0,
    duplicates = 0,
    firstOnly = 0;
  const events = new Set<string>();
  try {
    const duplicate = await spare.mutation(f.create, { key: owner, seconds });
    assert.equal(duplicate.code, code);
    assert.deepEqual(await master.query(f.mine, auth), {
      host: true,
      votes: null,
    });
    await assert.rejects(
      master.mutation(f.proceed, { ...auth, revision: 0 }),
      /Wait for the first voter/,
    );
    const lobby = await projection.state("lobby", 0);
    assert.deepEqual(lobby, {
      code,
      seconds,
      phase: "lobby",
      turn: 0,
      revision: 0,
      clue: null,
      history: [],
      stalled: false,
      deadline: null,
    });
    await Promise.all(guests.slice(0, delayed ? count - 1 : count).map(enter));
    const players = () => guests.filter((g) => g.entered);
    const who = guests[0].who;
    assert.equal((await spare.mutation(f.join, who)).role, "player");
    if (count === audienceLimit) {
      const full = { code, key: crypto.randomUUID() };
      assert.equal((await spare.mutation(f.join, full)).role, "audience");
      assert.deepEqual(await spare.query(f.mine, full), {
        host: false,
        votes: null,
      });
    }
    const entered = players().length;
    await projection.locked(0, entered, 0);
    await assert.rejects(
      spare.mutation(f.proceed, { ...who, revision: 0 }),
      /Only the host/,
    );
    await assert.rejects(spare.mutation(f.close, who), /Only the host/);
    await assert.rejects(
      spare.mutation(f.join, { code, key: "x" }),
      /Invalid vote session/,
    );
    assert.equal(
      await spare.mutation(f.cast, { ...who, revision: 0, pick: 0 }),
      false,
    );
    log(label, entered, "private ballots opened");
    async function advance(board: Board) {
      const cmd = { ...auth, revision: board.revision };
      const results = await Promise.all([
        master.mutation(f.proceed, cmd),
        spare.mutation(f.proceed, cmd),
      ]);
      assert.equal(results.filter(Boolean).length, 1);
    }
    async function read(phase: VotePhase, turn: Turn) {
      const all = await Promise.all([
        projection.state(phase, turn),
        ...players().map((g) => g.watcher.state(phase, turn)),
      ]);
      const [board] = all;
      for (const other of all.slice(1)) assert.deepEqual(other, board);
      assert(!board.stalled);
      if (phase !== "complete") assert(!("previous" in board));
      const json = JSON.stringify(board);
      assert(
        !json.includes(owner) && !guests.some((g) => json.includes(g.who.key)),
      );
      for (const secret of [
        "host",
        "seed",
        "votes",
        "seat",
        "key",
        "_id",
        "expires",
        "attempt",
      ])
        assert(!(secret in board));
      return board;
    }
    async function vote(board: Board, turn: Turn, phase: "first" | "final") {
      assert.equal(board.history.length, turn);
      if (guided) assert.equal(board.deadline, null);
      else assert.ok(board.deadline);
      assert.equal(phase === "first", board.clue === null);
      await assert.rejects(
        spare.mutation(f.cast, { ...auth, revision: board.revision, pick: 0 }),
        /Join the room/,
      );
      const active = players().filter(
        (g) => !(delayed && phase === "final" && g.n === 1),
      );
      await Promise.all(
        active.map(async (g) => {
          const pick: Choice = replay
            ? replayPick(g.n, turn, board.clue)
            : (g.n + turn + (phase === "first" ? 0 : g.n % 3 === 0 ? 0 : 1)) %
                  2 ===
                0
              ? 0
              : 1;
          const args = { ...g.who, revision: board.revision, pick };
          // Separate sockets contend for the same ballot. A later attempt
          // with a different pick must not be able to overwrite it either.
          const next = guests[(g.n + 1) % count];
          const pair = await Promise.all([
            g.c.mutation(f.cast, args),
            next.c.mutation(f.cast, args),
          ]);
          assert.equal(pair.filter(Boolean).length, 1);
          accepted++;
          duplicates++;
          g.votes[turn][phase] = pick;
          const mine = await g.own.wait(
            (s) => s.votes?.[turn]?.[phase] === pick,
          );
          assert.deepEqual(mine.votes, g.votes);
          assert.equal(
            await g.c.mutation(f.cast, { ...args, pick: pick === 0 ? 1 : 0 }),
            false,
          );
        }),
      );
      if (phase === "first") firstOnly += active.length;
      const actual = await projection.locked(
        board.revision,
        players().length,
        active.length,
      );
      assert.deepEqual(Object.keys(actual).sort(), [
        "joined",
        "revision",
        "voted",
      ]);
      assert.deepEqual(
        await spare.query(f.watch, { code }),
        board,
        "Voting must not change the public board",
      );
      await Promise.all(
        players().map((g) =>
          g.watcher.locked(board.revision, players().length, active.length),
        ),
      );
      if (!automatic) await advance(board);
    }
    await advance(lobby);
    if (automatic) {
      await master.close();
      offline = true;
      log(label, "host disconnected");
    }
    for (const turn of turns) {
      const first = await read("first", turn);
      await vote(first, turn, "first");
      const pause = guided ? await read("discuss", turn) : null;
      if (pause) {
        assert(pause.clue);
        assert.equal(pause.deadline, null);
        assert.equal(pause.history.length, turn);
        assert.equal(
          await spare.mutation(f.cast, {
            ...who,
            revision: pause.revision,
            pick: 1,
          }),
          false,
        );
        await assert.rejects(
          spare.mutation(f.proceed, { ...who, revision: pause.revision }),
          /Only the host/,
        );
        await advance(pause);
      }
      const final = await read("final", turn);
      if (pause) assert.deepEqual(final.clue, pause.clue);
      if (delayed && turn === 0) await enter(guests.at(-1)!);
      assert.equal(
        await spare.mutation(f.cast, {
          ...who,
          revision: first.revision,
          pick: 1,
        }),
        false,
      );
      await vote(final, turn, "final");
      const result = await read("reveal", turn);
      assert.equal(result.history.length, turn + 1);
      const { test, totals } = result.history[turn];
      assert.deepEqual(totals, summarize(players().map((g) => g.votes[turn])));
      assert.deepEqual(test.clue, final.clue);
      assert.ok(echoCalls(turn, test.clue));
      const failed = test.results[1 - test.success].issue;
      assert.ok(failed);
      events.add(failed.id);
      assert.equal(test.results[test.success].issue, null);
      assert.equal(
        await spare.mutation(f.cast, {
          ...who,
          revision: final.revision,
          pick: 1,
        }),
        false,
      );
      log(
        label,
        "stop",
        turn + 1,
        "sealed",
        totals.paired,
        "paired votes",
        totals.aToB + totals.bToA,
        "changed",
      );
      if (!automatic) await advance(result);
    }
    const done = await read("complete", 2);
    assert.equal(events.size, 3);
    assert.equal(done.history.length, 3);
    checkReplay(done);
    assert(!("previous" in done));
    const fixture = done.history.reduce(
      (code, { test }, i) =>
        code | ((i === 0 ? test.success : 1 - test.success) << i),
      0,
    );
    for (const { test } of done.history) {
      const local = await testBoth(fixture, test.turn);
      for (const result of local.results)
        if (result.issue)
          result.issue.id = test.results[1 - test.success].issue!.id;
      assert.deepEqual(
        test,
        local,
        "The room and local order must produce the same evidence",
      );
    }
    assert.equal(
      await spare.mutation(f.proceed, { ...auth, revision: done.revision }),
      false,
    );
    assert.equal(
      (await spare.mutation(f.join, { code, key: crypto.randomUUID() })).role,
      "audience",
    );
    assert.equal((await spare.mutation(f.join, who)).role, "player");
    assert.deepEqual((await spare.query(f.mine, who))?.votes, guests[0].votes);
    assert.equal(accepted, count * 6 - (delayed ? 4 : 0));
    assert.equal(firstOnly, count * 3 - (delayed ? 1 : 0));
    if (guided) {
      await assert.rejects(
        spare.mutation(f.rematch, { ...who, revision: done.revision }),
        /Only the host/,
      );
      const cmd = { ...auth, revision: done.revision };
      const pair = await Promise.all([
        master.mutation(f.rematch, cmd),
        spare.mutation(f.rematch, cmd),
      ]);
      assert.equal(pair.filter(Boolean).length, 1);
      const restarted = await read("lobby", 0);
      assert(restarted.revision > done.revision);
      assert.deepEqual(restarted.history, []);
      assert.equal(restarted.clue, null);
      await projection.locked(restarted.revision, count, 0);
      await Promise.all(
        guests.map(async (g) => {
          const ballot = await g.own.wait(
            (data) =>
              data.votes?.every((v) => v.first === null && v.final === null) ===
              true,
          );
          assert.deepEqual(ballot.votes, emptyBallots());
          g.votes = emptyBallots();
        }),
      );
      await advance(restarted);
      const first = await read("first", 0);
      assert.equal(
        await spare.mutation(f.cast, { ...who, revision: 1, pick: 1 }),
        false,
      );
      assert.equal(
        await spare.mutation(f.rematch, { ...auth, revision: first.revision }),
        false,
      );
      log(label, count, "empty ballots restored under the same code");
      for (const turn of turns) {
        await vote(await read("first", turn), turn, "first");
        const changed = await read("discuss", turn);
        assert.notEqual(
          changed.clue?.detail,
          done.history[turn].test.clue.detail,
        );
        await advance(changed);
        await vote(await read("final", turn), turn, "final");
        const reveal = await read("reveal", turn);
        assert.notEqual(
          reveal.history[turn].test.success,
          done.history[turn].test.success,
        );
        await advance(reveal);
      }
      const again = await read("complete", 2);
      checkReplay(again);
      assert.deepEqual(
        again.previous,
        done.history.map(({ test, totals }) => ({
          total: totals.finalA + totals.finalB,
          correct: test.success === 0 ? totals.finalA : totals.finalB,
        })),
      );
      assert.equal(accepted, count * 12);
      log(label, "previous totals visible only on the completed rematch");
    }
    await spare.mutation(f.close, auth);
    closed = true;
    assert.equal(await spare.query(f.watch, { code }), null);
    assert.equal(await spare.query(f.mine, who), null);
    await assert.rejects(spare.mutation(f.join, who), /room is closed/);
    log(
      label,
      accepted,
      "votes,",
      duplicates,
      "concurrent duplicates rejected,",
      events.size,
      "pairs checked",
    );
    return { accepted, duplicates };
  } finally {
    projection.stop();
    if (!closed) await spare.mutation(f.close, auth).catch(() => {});
    if (!offline) await master.close();
    await observer.close();
    await Promise.all(
      guests.map(async (g) => {
        g.watcher.stop();
        g.own.stop();
        await g.c.close();
      }),
    );
  }
}
const results = await Promise.all(
  Array.from({ length: mode === "groups" ? 3 : 1 }, (_, i) =>
    rehearse("room " + (i + 1)),
  ),
);
log(
  "Verified",
  results.length,
  "rooms,",
  count * results.length,
  "seats,",
  results.reduce((n, r) => n + r.accepted, 0),
  "votes.",
);
