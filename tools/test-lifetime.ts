// Keep one full Discuss room open through its server-side deadline. The
// short form uses the same phases but asks the host to close explicitly.
// Neither path changes the server clock or the configured room lifetime.
import { setTimeout as pause } from "node:timers/promises";
import { ConvexClient, ConvexHttpClient } from "convex/browser";
import check from "node:assert/strict";
import { api } from "../convex/_generated/api";
import { summarize, emptyBallots } from "../game/audience";
import { turns } from "../game/calls";
import { matchesOrder, proofOf, reproduceOrder } from "../lab/order";
import { completedCase } from "../game/recap";
const f = api.votes;
const args = process.argv.slice(2);
check(
  args.length === 0 || (args.length === 1 && args[0] === "--smoke"),
  "Use no arguments for the two-hour test or --smoke for manual close.",
);
const fast = args[0] === "--smoke";
const minute = fast ? 80 : 60000;
const origin = "http://127.0.0.1:3210";
const online = await fetch(origin + "/version", {
  signal: AbortSignal.timeout(3000),
  redirect: "error",
}).catch(() => null);
check(online?.ok, "Start the local Convex backend first.");
const http = () => new ConvexHttpClient(origin, { logger: false });
const host = crypto.randomUUID();
const start = Date.now();
const log = (...x: unknown[]) =>
  console.log(
    new Date().toISOString(),
    Math.round((Date.now() - start) / 1000),
    "s",
    ...x,
  );
const at = async (min: number) =>
  pause(Math.max(0, start + min * minute - Date.now()));
const { code } = await http().mutation(f.create, { key: host, seconds: 0 });
const ref = { code };
const master = { code, key: host };
const voters = Array.from({ length: 64 }, (_, i) => ({
  n: i,
  key: crypto.randomUUID(),
  votes: emptyBallots(),
}));
const watch = new ConvexClient(origin, {
  logger: false,
  unsavedChangesWarning: false,
});
const changes: string[] = [];
let endedAt = 0;
let events = 0;
function gotNull() {
  if (!endedAt) endedAt = Date.now();
  events++;
}
watch.onUpdate(f.watch, ref, (s) => {
  if (!s) gotNull();
  else changes.push(String(s.revision) + ":" + s.phase);
});
watch.onUpdate(f.mine, { code, key: voters[11].key }, (m) => {
  if (!m) gotNull();
});
watch.onUpdate(f.participation, ref, (m) => {
  if (!m) gotNull();
});
const board = async (phase: string, turn: number) => {
  for (let n = 0; n < 120; n++) {
    const s = await http().query(f.watch, ref);
    check(s);
    if (s.phase === phase && s.turn === turn) {
      check.equal(s.deadline, null);
      check.equal(s.stalled, false);
      return s;
    }
    await pause(125);
  }
  throw Error("Expected " + phase + " " + turn);
};
const advance = async (phase: string, turn: number) => {
  const s = await board(phase, turn);
  check(await http().mutation(f.proceed, { ...master, revision: s.revision }));
};
async function checkCrew() {
  await Promise.all(
    voters.map(async ({ key, votes }) => {
      const c = http();
      const who = { code, key };
      const role = await c.mutation(f.join, who);
      check.equal(role.role, "player");
      check.deepEqual(await c.query(f.mine, who), { host: false, votes });
    }),
  );
}
async function vote(phase: "first" | "final", turn: number, reverse = false) {
  const b = await board(phase, turn);
  const revision = b.revision;
  check.equal(b.history.length, turn);
  check.equal(b.clue === null, phase === "first");
  await Promise.all(
    voters.map(async ({ key, n, votes }) => {
      const c = http();
      const pick = ((n +
        turn +
        (phase === "first" ? 0 : n % 4 === 1 ? 0 : 1) +
        (reverse ? 1 : 0)) %
        2) as 0 | 1;
      const cmd = { key, code, revision, pick };
      check(await c.mutation(f.cast, cmd));
      check.equal(
        await c.mutation(f.cast, { ...cmd, pick: (1 - pick) as 0 | 1 }),
        false,
      );
      votes[turn][phase] = pick;
    }),
  );
  check.deepEqual(await http().query(f.participation, ref), {
    revision,
    joined: 64,
    voted: 64,
  });
  await checkCrew();
  log(phase, turn, 64, "votes, 64 duplicates turned down, reconnects verified");
}
try {
  await checkCrew();
  log(
    "64 seats, a host and an observer in Discuss mode",
    fast ? "smoke" : "2h local",
  );
  check.equal(
    (await http().mutation(f.join, { code, key: crypto.randomUUID() })).role,
    "audience",
  );
  await advance("lobby", 0);
  for (const t of turns) {
    await at(t * 36);
    await vote("first", t);
    await at(t * 36 + 8);
    await checkCrew();
    await advance("first", t);
    const mid = await board("discuss", t);
    check.ok(mid.clue);
    await at(t * 36 + 16);
    check.deepEqual(mid, await board("discuss", t));
    await advance("discuss", t);
    await at(t * 36 + 21);
    await vote("final", t);
    await at(t * 36 + 27);
    await advance("final", t);
    const reveal = await board("reveal", t);
    check.deepEqual(
      reveal.history[t].totals,
      summarize(voters.map((p) => p.votes[t])),
    );
    log("paired results agree for stop", t);
    await at(t * 36 + 34);
    await advance("reveal", t);
  }
  const finished = await board("complete", 2);
  const seed = completedCase(finished.history);
  check(
    matchesOrder(
      proofOf(
        seed,
        finished.history.map(({ test }) => {
          check.equal(test.results.length, 2);
          const [a, b] = test.results;
          return { ...test, results: [a, b] };
        }),
      ),
      await reproduceOrder(seed),
    ),
  );
  await at(109);
  check(
    await http().mutation(f.rematch, {
      ...master,
      revision: finished.revision,
    }),
  );
  for (const v of voters) v.votes = emptyBallots();
  await at(112);
  await checkCrew();
  await advance("lobby", 0);
  await vote("first", 0, true);
  await at(119);
  await checkCrew();
  check.equal(events, 0);
  log(
    "all votes preserved before close, rematch active and public subscriptions present",
    changes.length,
  );
  if (fast) await http().mutation(f.close, master);
  else await at(120);
  for (let i = 0; i < 80 && events < 3; i++) await pause(140);
  check.equal(events, 3);
  check.equal(await http().query(f.watch, ref), null);
  check.equal(await http().query(f.participation, ref), null);
  await Promise.all(
    voters.map(async ({ key }) =>
      check.equal(await http().query(f.mine, { code, key }), null),
    ),
  );
  await check.rejects(http().mutation(f.join, master), /closed/);
  check.equal(await http().query(f.mine, master), null);
  if (!fast)
    check(endedAt - start >= 120 * minute, "Room closed before the deadline.");
  log(
    fast ? "Manual close" : "Two-hour expiry",
    "PASS. Room, participation and all 64 ballots inaccessible. Old host cannot rejoin. Lifetime",
    endedAt - start,
    "ms.",
  );
} finally {
  await watch.close();
  if (await http().query(f.watch, ref)) await http().mutation(f.close, master);
}
