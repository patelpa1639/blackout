import { score } from "./boards";
import { v, ConvexError } from "convex/values";
import { RateLimiter, MINUTE } from "@convex-dev/rate-limiter";
import { components, internal } from "./_generated/api";
import {
  query,
  mutation,
  internalMutation,
  internalQuery,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  checkpoint,
  incident,
  job,
  mode,
  node,
  report,
  responder,
  callType,
  shift,
  via,
} from "./shapes";
import {
  assemble,
  launchCrew,
  begin,
  expire,
  finished,
  inspect,
  pendingActions,
  rewind,
  settle,
  submit,
  type Shift,
} from "../game/engine";
import { slotCount, limitMs } from "../game/catalog";
import {
  accepting,
  gathering,
  groupLimit,
  groupWaitMs,
  type BoardId,
} from "../game/blackouts";

type Room = Id<"shifts">;
const room = { id: v.id("shifts") };
const readable = { id: v.union(v.id("shifts"), v.id("feeds")) };
const identity = { ...room, key: v.string() };
const command = { ...identity, node, revision: v.number() };
const limits = new RateLimiter(components.rateLimiter, {
  create: { kind: "token bucket", rate: 100, period: MINUTE, capacity: 40 },
  input: { kind: "token bucket", rate: 240, period: MINUTE, capacity: 24 },
});

function validateKey(key: string) {
  if (!/^[a-zA-Z0-9_-]{24,64}$/.test(key))
    throw new ConvexError("Invalid session.");
}
function members(ctx: QueryCtx, id: Room) {
  return ctx.db
    .query("members")
    .withIndex("by_shift", (q) => q.eq("shift", id))
    .take(slotCount);
}
// Keep play and watch links separate. Only the server can turn a read-only
// feed into a room ID. The roster and state never include that ID or seat keys.
function feedFor(ctx: QueryCtx, id: Room) {
  return ctx.db
    .query("feeds")
    .withIndex("by_shift", (q) => q.eq("shift", id))
    .unique();
}
async function readRoom(ctx: QueryCtx, id: Room | Id<"feeds">) {
  const direct = ctx.db.normalizeId("shifts", id);
  if (direct) return direct;
  const feed = ctx.db.normalizeId("feeds", id);
  return feed ? (await ctx.db.get("feeds", feed))?.shift : null;
}
async function authorize(ctx: MutationCtx, id: Room, key: string) {
  validateKey(key);
  const member = (await members(ctx, id)).find((m) => m.key === key);
  if (!member) throw new ConvexError("Join this room to play.");
  if (!(await limits.limit(ctx, "input", { key: id })).ok)
    throw new ConvexError("Too many commands. Try again in a moment.");
  return member;
}
async function scheduleTest(ctx: MutationCtx, id: Room, revision: number) {
  await ctx.scheduler.runAfter(0, internal.probes.run, { id, revision });
  // If a worker is interrupted before it records its result, retry in process.
  await ctx.scheduler.runAfter(8000, internal.probes.retry, { id, revision });
}
async function save(ctx: MutationCtx, id: Room, previous: Shift, state: Shift) {
  if (previous === state) return;
  await ctx.db.patch("shifts", id, { state });
}
const newRoom = v.object({ id: v.id("shifts"), now: v.number() });
async function openRoom(
  ctx: MutationCtx,
  state: Shift,
  key: string,
  waiting = false,
) {
  validateKey(key);
  if (!(await limits.limit(ctx, "create")).ok)
    throw new ConvexError("All rooms are busy. Try solo practice.");
  const now = state.changedAt;
  const id = await ctx.db.insert("shifts", {
    state: waiting ? assemble(state) : state,
  });
  await ctx.db.insert("members", {
    shift: id,
    key,
    seat: 0,
    focus: null,
    at: now,
  });
  if (!waiting) await scheduleTest(ctx, id, 0);
  await ctx.scheduler.runAfter(
    30 * 24 * 60 * 60 * 1000,
    internal.shifts.remove,
    { id },
  );
  return { id, now };
}
export const create = mutation({
  args: { incident, mode, key: v.string(), waiting: v.optional(v.boolean()) },
  returns: newRoom,
  handler: (ctx, args) =>
    openRoom(
      ctx,
      begin(args.incident, args.mode, Date.now()),
      args.key,
      args.waiting,
    ),
});
function queued(ctx: QueryCtx, id: BoardId) {
  return ctx.db
    .query("shifts")
    .withIndex("by_board_phase_team", (q) =>
      q.eq("state.contest.id", id).eq("state.phase", "waiting"),
    )
    .take(groupLimit);
}
export const compete = mutation({
  args: {
    id: v.id("boards"),
    key: v.string(),
    waiting: v.optional(v.boolean()),
  },
  returns: newRoom,
  handler: async (ctx, { id, key, waiting }) => {
    validateKey(key);
    const contest = await ctx.db.get("boards", id);
    const now = Date.now();
    if (!contest || contest.expires <= now)
      throw new ConvexError("This challenge has expired.");
    const group = gathering(contest);
    if (group) {
      // A retry from the same captain must rejoin their existing room. A
      // public list never exposes the room handles or the captain keys.
      for (const shift of await queued(ctx, id)) {
        const roster = await members(ctx, shift._id);
        if (roster.some((m) => m.key === key && m.seat === 0))
          return { id: shift._id, now };
      }
      if (!accepting(group, now))
        throw new ConvexError(
          "The group is closed. You can race the same times after the start.",
        );
      if (contest.expires <= now + groupWaitMs + limitMs)
        throw new ConvexError("This challenge has expired.");
      const team = group.count + 1;
      const startsAt = group.startsAt ?? now + groupWaitMs;
      const room = await openRoom(
        ctx,
        {
          ...begin(contest.incident, "timed", now),
          contest: { id, team },
        },
        key,
        true,
      );
      await ctx.db.patch("boards", id, { lineup: { count: team, startsAt } });
      if (group.startsAt === undefined)
        await ctx.scheduler.runAt(startsAt, internal.shifts.releaseGroup, {
          id,
          startsAt,
        });
      return room;
    }
    // A staged crew receives a number only when it actually starts.
    const team = waiting ? 0 : contest.started + 1;
    if (!waiting) await ctx.db.patch("boards", id, { started: team });
    return openRoom(
      ctx,
      {
        ...begin(contest.incident, "timed", now),
        contest: { id, team },
      },
      key,
      waiting,
    );
  },
});
// Both the organizer's countdown and the automatic start use this transaction.
// A stale scheduled job must never touch rematches on the same board.
export const releaseGroup = internalMutation({
  args: { id: v.id("boards"), startsAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, startsAt }) => {
    const board = await ctx.db.get("boards", id);
    const group = gathering(board);
    if (!group || group.startsAt !== startsAt) return;
    const now = Date.now();
    for (const { _id, state } of await queued(ctx, id)) {
      await save(ctx, _id, state, launchCrew(state, now));
      await scheduleTest(ctx, _id, 0);
    }
    await ctx.db.patch("boards", id, {
      started: group.count,
      startKey: undefined,
    });
  },
});
export const branch = mutation({
  args: { ...readable, key: v.string(), index: v.number() },
  returns: newRoom,
  handler: async (ctx, { id, index, key }) => {
    // Any replay viewer can practice independently. The server reconstructs
    // the original checkpoint. No client-authored action history is accepted.
    const target = await readRoom(ctx, id);
    const original = target && (await ctx.db.get("shifts", target));
    const state = original && rewind(original.state, index, Date.now());
    if (!state)
      throw new ConvexError("Choose a failed test in a completed replay.");
    return openRoom(ctx, state, key);
  },
});
// Only the server replay can supply a checkpoint. Crew members provide a
// step number, never a repair sequence, result, time or board assignment.
export const fromGuide = internalMutation({
  args: {
    incident,
    base: v.object({ ...checkpoint, lesson: v.number() }),
    key: v.string(),
  },
  returns: newRoom,
  handler: (ctx, { incident, base, key }) =>
    openRoom(
      ctx,
      {
        ...begin(incident, "practice", Date.now()),
        rewind: base,
      },
      key,
      true,
    ),
});
export const join = mutation({
  args: identity,
  returns: v.union(v.null(), v.object({ seat: v.number(), now: v.number() })),
  handler: async (ctx, { id, key }) => {
    validateKey(key);
    const doc = await ctx.db.get("shifts", id);
    if (!doc) return null;
    const now = Date.now();
    const list = await members(ctx, id);
    const known = list.find((m) => m.key === key);
    if (known) return { seat: known.seat, now };
    // A full or completed drill always admits read-only viewers.
    if (list.length >= slotCount || finished(doc.state))
      return { seat: -1, now };
    const seat = list.length;
    await ctx.db.insert("members", {
      shift: id,
      key,
      seat,
      focus: null,
      at: now,
    });
    return { seat, now };
  },
});
export const openFeed = mutation({
  args: identity,
  returns: v.id("feeds"),
  handler: async (ctx, { id, key }) => {
    await authorize(ctx, id, key);
    const prior = await feedFor(ctx, id);
    if (prior) return prior._id;
    return ctx.db.insert("feeds", { shift: id });
  },
});
// Return a fresh clock sample on each connection, without reserving a seat.
export const tuneIn = mutation({
  args: { id: v.id("feeds") },
  returns: v.union(v.null(), v.number()),
  handler: async (ctx, { id }) =>
    (await ctx.db.get("feeds", id)) ? Date.now() : null,
});
export const watch = query({
  args: readable,
  returns: v.union(v.null(), shift),
  handler: async (ctx, { id }) => {
    const target = await readRoom(ctx, id);
    const state = target && (await ctx.db.get("shifts", target))?.state;
    if (!state) return null;
    // Keep Echo's remaining route out of every live room and audience
    // update. Reveal the comparison only when the attempt ends.
    if (state.rewind?.lesson !== undefined && !finished(state))
      return { ...state, rewind: { ...state.rewind, original: [] } };
    return state;
  },
});
export const roster = query({
  args: readable,
  returns: v.array(v.object(responder)),
  handler: async (ctx, { id }) => {
    const target = await readRoom(ctx, id);
    if (!target) return [];
    const state = (await ctx.db.get("shifts", target))?.state;
    if (!state) return [];
    const turn = state.turns.length;
    return (await members(ctx, target)).map(
      ({ seat, focus, focusTurn, at, ready, signal }) => ({
        ...(ready === undefined ? {} : { ready }),
        ...(state.phase === "live" && signal?.revision === turn
          ? { signal }
          : {}),
        seat,
        focus:
          !finished(state) &&
          (focusTurn === turn ||
            (focusTurn === undefined && at >= state.changedAt))
            ? focus
            : null,
        at,
      }),
    );
  },
});
export const signalReady = mutation({
  args: { ...identity, ready: v.boolean() },
  returns: v.boolean(),
  handler: async (ctx, { id, key, ready }) => {
    const member = await authorize(ctx, id, key);
    const state = (await ctx.db.get("shifts", id))?.state;
    if (member.seat === 0 || state?.phase !== "waiting") return false;
    if (member.ready !== ready)
      await ctx.db.patch("members", member._id, { ready, at: Date.now() });
    return true;
  },
});
// The creator holds seat zero. Readiness is advisory so an abandoned tab
// cannot block everyone. The transition and any team number commit together.
export const launch = mutation({
  args: identity,
  returns: v.boolean(),
  handler: async (ctx, { id, key }) => {
    const owner = await authorize(ctx, id, key);
    if (owner.seat !== 0)
      throw new ConvexError("Only the host can start this incident.");
    const prior = (await ctx.db.get("shifts", id))?.state;
    if (!prior || prior.phase !== "waiting") return false;
    const now = Date.now();
    const state = launchCrew(prior, now);
    if (state.contest) {
      const board = await ctx.db.get("boards", state.contest.id);
      if (!board || board.expires <= now)
        throw new ConvexError("This challenge has expired.");
      if (gathering(board))
        throw new ConvexError("The race organizer starts all crews together.");
      const team = board.started + 1;
      await ctx.db.patch("boards", board._id, { started: team });
      state.contest = { id: board._id, team };
    }
    await save(ctx, id, prior, state);
    await scheduleTest(ctx, id, 0);
    return true;
  },
});
export const look = mutation({
  args: command,
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const { id, node, key, revision } = args;
    const m = await authorize(ctx, id, key);
    const s = (await ctx.db.get("shifts", id))?.state;
    if (!s || s.phase !== "live" || s.turns.length !== revision) return false;
    const now = Date.now();
    const next = inspect(s, node, m.seat, revision, now);
    await save(ctx, id, s, next);
    if (finished(next)) return false;
    if (m.focus !== node || m.focusTurn !== revision)
      await ctx.db.patch("members", m._id, {
        focus: node,
        focusTurn: revision,
        at: now,
      });
    return true;
  },
});
// Each responder has one signal per order test. Re-sending the same request
// is harmless. A delayed message never carries over to the next test.
export const signal = mutation({
  args: { ...command, kind: v.union(v.null(), callType) },
  returns: v.boolean(),
  handler: async (ctx, { id, node, key, revision, kind }) => {
    const member = await authorize(ctx, id, key);
    const state = (await ctx.db.get("shifts", id))?.state;
    if (!state || state.phase !== "live" || state.turns.length !== revision)
      return false;
    const sameNode =
      member.signal?.node === node && member.signal.revision === revision;
    if (!kind) {
      if (sameNode)
        await ctx.db.patch("members", member._id, { signal: undefined });
      return sameNode;
    }
    if (member.focus !== node || member.focusTurn !== revision) return false;
    if (!sameNode || member.signal?.kind !== kind)
      await ctx.db.patch("members", member._id, {
        signal: { node, kind, revision, at: Date.now() },
      });
    return true;
  },
});
export const act = mutation({
  args: command,
  returns: v.boolean(),
  handler: async (ctx, { id, node, key, revision }) => {
    const m = await authorize(ctx, id, key);
    const s = (await ctx.db.get("shifts", id))?.state;
    if (!s) return false;
    const next = submit(s, node, m.seat, revision, Date.now());
    if (s === next) return false;
    await save(ctx, id, s, next);
    if (next.phase !== "checking") return false;
    await scheduleTest(ctx, id, revision);
    return true;
  },
});
export const task = internalQuery({
  args: job,
  returns: v.union(v.null(), v.object({ incident, actions: v.array(node) })),
  handler: async (ctx, { id, revision }) => {
    const s = (await ctx.db.get("shifts", id))?.state;
    if (!s || s.phase !== "checking" || s.turns.length !== revision)
      return null;
    return { incident: s.incident, actions: pendingActions(s) };
  },
});
export const record = internalMutation({
  args: { ...job, report, via },
  returns: v.null(),
  handler: async (ctx, args) => {
    const s = (await ctx.db.get("shifts", args.id))?.state;
    if (!s) return;
    const state = settle(s, args.revision, args.report, args.via, Date.now());
    if (s === state) return;
    await save(ctx, args.id, s, state);
    if (state.phase === "won" && state.mode === "timed" && state.contest) {
      const size = (await members(ctx, args.id)).length;
      await score(ctx, state.contest, size, state.spent);
    }
    if (state.phase === "live" && state.mode === "timed") {
      await ctx.scheduler.runAfter(
        limitMs - state.spent,
        internal.shifts.timeout,
        { id: args.id, revision: state.turns.length },
      );
    }
  },
});
export const timeout = internalMutation({
  args: job,
  returns: v.null(),
  handler: async (ctx, { id, revision }) => {
    const state = (await ctx.db.get("shifts", id))?.state;
    if (!state || state.phase !== "live" || state.turns.length !== revision)
      return;
    const now = Date.now();
    const next = expire(state, now);
    if (next === state) {
      await ctx.scheduler.runAfter(
        Math.max(1, state.changedAt + limitMs - state.spent - now),
        internal.shifts.timeout,
        { id, revision },
      );
    } else await save(ctx, id, state, next);
  },
});
export const remove = internalMutation({
  args: room,
  returns: v.null(),
  handler: async (ctx, { id }) => {
    for (const m of await members(ctx, id))
      await ctx.db.delete("members", m._id);
    const feed = await feedFor(ctx, id);
    if (feed) await ctx.db.delete("feeds", feed._id);
    await ctx.db.delete("shifts", id);
  },
});
