import { ConvexError, v } from "convex/values";
import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components, internal } from "./_generated/api";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
  board,
  clue,
  command,
  experiment,
  job,
  pace,
  person,
  pick,
  privateState,
  reference,
} from "./voteShapes";
import {
  alphabet,
  audienceLimit,
  codeSize,
  discussion,
  duration,
  emptyBallots,
  finalCount,
  isCode,
  isOpen,
  isWorking,
  nextPhase,
  summarize,
  type VotePhase,
} from "../game/audience";
import { callCount, mirror } from "../game/calls";

type Room = Doc<"voteRooms">;
type Handle = Id<"voteRooms">;
const lifetime = 2 * 60 * MINUTE;
const limits = new RateLimiter(components.rateLimiter, {
  hostVote: { kind: "token bucket", rate: 40, period: MINUTE, capacity: 20 },
});

function validKey(key: string) {
  if (!/^[a-zA-Z0-9_-]{24,64}$/.test(key))
    throw new ConvexError("Invalid vote session.");
}
async function find(ctx: QueryCtx, code: string) {
  if (!isCode(code)) return null;
  return await ctx.db
    .query("voteRooms")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
}
async function current(ctx: MutationCtx, code: string) {
  const room = await find(ctx, code);
  if (!room || Date.now() >= room.expires)
    throw new ConvexError(
      "This vote room is closed. Check the code or host another vote.",
    );
  return room;
}
function member(ctx: QueryCtx, room: Handle, key: string) {
  return ctx.db
    .query("voteBallots")
    .withIndex("by_room_key", (q) => q.eq("room", room).eq("key", key))
    .unique();
}
function voters(ctx: QueryCtx, room: Handle) {
  return ctx.db
    .query("voteBallots")
    .withIndex("by_room_seat", (q) => q.eq("room", room))
    .take(audienceLimit);
}
// Seats are unique by transaction, so votes never need to update a hot
// counter. Even a full lecture hall has a fixed upper bound on reads. An odd
// stride visits all 64 slots, spreading simultaneous arrivals across the index.
async function availableSeat(ctx: MutationCtx, room: Handle) {
  const start = Math.floor(Math.random() * audienceLimit);
  const stride = 1 + 2 * Math.floor((Math.random() * audienceLimit) / 2);
  for (let i = 0; i < audienceLimit; i++) {
    const seat = (start + stride * i) % audienceLimit;
    const used = await ctx.db
      .query("voteBallots")
      .withIndex("by_room_seat", (q) => q.eq("room", room).eq("seat", seat))
      .unique();
    if (!used) return seat;
  }
  return null;
}

export const create = mutation({
  args: { key: v.string(), seconds: pace },
  returns: v.object({ code: v.string(), now: v.number() }),
  handler: async (ctx, { key, seconds }) => {
    validKey(key);
    const now = Date.now();
    // A repeated request after a lost response returns the same lobby.
    const previous = await ctx.db
      .query("voteRooms")
      .withIndex("by_host", (q) => q.eq("host", key))
      .unique();
    if (previous) return { code: previous.code, now };
    if (!(await limits.limit(ctx, "hostVote")).ok)
      throw new ConvexError(
        "Lots of rooms just opened. Try again in a moment.",
      );
    for (let i = 0; i < 8; i++) {
      const code = Array.from(
        { length: codeSize },
        () => alphabet[Math.floor(Math.random() * alphabet.length)],
      ).join("");
      if (await find(ctx, code)) continue;
      const expires = now + lifetime;
      const id = await ctx.db.insert("voteRooms", {
        code,
        host: key,
        seconds,
        seed: Math.floor(Math.random() * callCount),
        phase: "lobby",
        turn: 0,
        revision: 0,
        history: [],
        clue: null,
        deadline: null,
        expires,
        stalled: false,
        attempt: 0,
      });
      await ctx.scheduler.runAt(expires, internal.votes.expire, { id });
      return { code, now };
    }
    throw new ConvexError("Couldn’t reserve a room code. Please try again.");
  },
});

export const join = mutation({
  args: person,
  returns: v.object({
    now: v.number(),
    role: v.union(
      v.literal("host"),
      v.literal("player"),
      v.literal("audience"),
    ),
  }),
  handler: async (ctx, { code, key }) => {
    validKey(key);
    const room = await current(ctx, code);
    const now = Date.now();
    if (room.host === key) return { now, role: "host" as const };
    if (await member(ctx, room._id, key))
      return { now, role: "player" as const };
    if (room.phase === "complete") return { now, role: "audience" as const };
    const seat = await availableSeat(ctx, room._id);
    if (seat === null) return { now, role: "audience" as const };
    await ctx.db.insert("voteBallots", {
      key,
      room: room._id,
      seat,
      votes: emptyBallots(),
    });
    return { now, role: "player" as const };
  },
});

// This feed changes only on a phase transition. A vote changes one player's
// private subscription and a separate, tiny participation counter below.
export const watch = query({
  args: reference,
  returns: v.union(v.null(), board),
  handler: async (ctx, { code }) => {
    const room = await find(ctx, code);
    if (!room) return null;
    const { phase, turn, revision, seconds, deadline, stalled, clue, history } =
      room;
    return {
      code,
      phase,
      turn,
      revision,
      seconds,
      deadline,
      stalled,
      clue,
      history,
      ...(phase === "complete" && room.previous
        ? { previous: room.previous }
        : {}),
    };
  },
});
export const participation = query({
  args: reference,
  returns: v.union(
    v.null(),
    v.object({ revision: v.number(), joined: v.number(), voted: v.number() }),
  ),
  handler: async (ctx, { code }) => {
    const room = await find(ctx, code);
    if (!room) return null;
    const { phase, turn, revision } = room;
    const count = { revision, joined: 0, voted: 0 };
    for (const person of await voters(ctx, room._id)) {
      count.joined++;
      if (isOpen(phase) && person.votes[turn][phase] !== null) count.voted++;
    }
    return count;
  },
});
export const mine = query({
  args: person,
  returns: v.union(v.null(), privateState),
  handler: async (ctx, { code, key }) => {
    validKey(key);
    const room = await find(ctx, code);
    if (!room) return null;
    const host = key === room.host;
    const own = host ? null : await member(ctx, room._id, key);
    return { host, votes: own?.votes ?? null };
  },
});
export const cast = mutation({
  args: { ...command, pick },
  returns: v.boolean(),
  handler: async (ctx, { code, key, revision, pick }) => {
    validKey(key);
    const room = await current(ctx, code);
    const { phase, turn, deadline } = room;
    if (
      !isOpen(phase) ||
      room.revision !== revision ||
      (deadline === null ? room.seconds !== discussion : Date.now() >= deadline)
    )
      return false;
    const own = await member(ctx, room._id, key);
    if (!own) throw new ConvexError("Join the room to vote.");
    if (own.votes[turn][phase] !== null) return false;
    const votes = own.votes.slice();
    votes[turn] = { ...votes[turn], [phase]: pick };
    await ctx.db.patch("voteBallots", own._id, { votes });
    return true;
  },
});

// A host action and a scheduled deadline may race. Both name an exact
// revision, and the winning transaction advances it before another can run.
type Change = Partial<
  Pick<Room, "turn" | "clue" | "history" | "attempt" | "seed" | "previous">
>;
async function move(
  ctx: MutationCtx,
  room: Room,
  phase: VotePhase,
  change: Change = {},
) {
  const revision = room.revision + 1;
  const args = { id: room._id, revision };
  const ms = duration(phase, room.seconds);
  const deadline = ms === null ? null : Date.now() + ms;
  await ctx.db.patch("voteRooms", room._id, {
    revision,
    phase,
    deadline,
    stalled: false,
    attempt: 0,
    ...(phase === "first" ? { clue: null } : {}),
    ...change,
  });
  if (deadline !== null)
    await ctx.scheduler.runAt(deadline, internal.votes.tick, args);
  if (isWorking(phase)) {
    await ctx.scheduler.runAfter(0, internal.voteTests.run, args);
    // Scheduled actions run at most once. A durable mutation checks the
    // revision before trying again if a worker was interrupted.
    await ctx.scheduler.runAfter(8000, internal.votes.tick, args);
  }
}
async function advance(ctx: MutationCtx, room: Room) {
  const next = nextPhase(room.phase, room.turn, room.seconds);
  if (!next || isWorking(room.phase)) return false;
  if (
    room.phase === "lobby" &&
    !(await ctx.db
      .query("voteBallots")
      .withIndex("by_room_seat", (q) => q.eq("room", room._id))
      .first())
  )
    throw new ConvexError("Wait for the first voter.");
  await move(ctx, room, next.phase, { turn: next.turn });
  return true;
}
async function owned(ctx: MutationCtx, code: string, key: string) {
  validKey(key);
  const room = await current(ctx, code);
  if (room.host !== key) throw new ConvexError("Only the host can do that.");
  return room;
}
export const proceed = mutation({
  args: command,
  returns: v.boolean(),
  handler: async (ctx, { code, key, revision }) => {
    const room = await owned(ctx, code, key);
    if (room.revision !== revision) return false;
    if (room.stalled && isWorking(room.phase)) {
      await move(ctx, room, room.phase);
      return true;
    }
    return await advance(ctx, room);
  },
});

// Reset every ballot and replace the history with six aggregate counts in
// one transaction. Only a completed rematch may publish the counts. Keep
// the expiration and advance the revision to invalidate delayed actions.
export const rematch = mutation({
  args: command,
  returns: v.boolean(),
  handler: async (ctx, { code, key, revision }) => {
    const room = await owned(ctx, code, key);
    if (room.phase !== "complete" || room.revision !== revision) return false;
    const people = await voters(ctx, room._id);
    await Promise.all(
      people.map((m) =>
        ctx.db.patch("voteBallots", m._id, { votes: emptyBallots() }),
      ),
    );
    await move(ctx, room, "lobby", {
      seed: mirror(room.seed),
      previous: room.history.map(finalCount),
      turn: 0,
      clue: null,
      history: [],
    });
    return true;
  },
});

async function pending(ctx: QueryCtx, id: Handle, revision: number) {
  const room = await ctx.db.get("voteRooms", id);
  return room && room.revision === revision ? room : null;
}
export const tick = internalMutation({
  args: job,
  returns: v.null(),
  handler: async (ctx, { id, revision }) => {
    const room = await pending(ctx, id, revision);
    if (!room || room.stalled || Date.now() >= room.expires) return;
    if (isWorking(room.phase)) {
      if (room.attempt < 2)
        await move(ctx, room, room.phase, { attempt: room.attempt + 1 });
      else await ctx.db.patch("voteRooms", id, { stalled: true });
      return;
    }
    if (room.deadline === null) return;
    if (Date.now() < room.deadline) {
      await ctx.scheduler.runAt(room.deadline, internal.votes.tick, {
        id,
        revision,
      });
      return;
    }
    await advance(ctx, room);
  },
});
export const task = internalQuery({
  args: job,
  returns: v.union(
    v.null(),
    v.object({
      seed: v.number(),
      turn: board.fields.turn,
      phase: v.union(v.literal("reading"), v.literal("testing")),
    }),
  ),
  handler: async (ctx, { id, revision }) => {
    const room = await pending(ctx, id, revision);
    if (!room || !isWorking(room.phase)) return null;
    return { seed: room.seed, turn: room.turn, phase: room.phase };
  },
});
export const evidence = internalMutation({
  args: { ...job, reading: clue },
  returns: v.null(),
  handler: async (ctx, { id, revision, reading }) => {
    const room = await pending(ctx, id, revision);
    if (!room || room.phase !== "reading") return;
    const next = nextPhase(room.phase, room.turn, room.seconds);
    if (!next) throw new Error("A clue must lead to discussion or a vote");
    await move(ctx, room, next.phase, { clue: reading });
  },
});
export const reveal = internalMutation({
  args: { ...job, test: experiment },
  returns: v.null(),
  handler: async (ctx, { id, revision, test }) => {
    const room = await pending(ctx, id, revision);
    if (!room || room.phase !== "testing") return;
    const { turn, clue, history } = room;
    if (
      test.turn !== turn ||
      history.length !== turn ||
      test.results.length !== 2 ||
      test.results[test.success].issue !== null ||
      !test.results[1 - test.success].issue ||
      test.clue.detail !== clue?.detail ||
      test.clue.source !== clue.source
    )
      throw new Error("Test did not match the live question");
    const totals = summarize((await voters(ctx, id)).map((m) => m.votes[turn]));
    await move(ctx, room, "reveal", {
      history: [...history, { test, totals }],
    });
  },
});
async function purge(ctx: MutationCtx, id: Handle) {
  const people = await voters(ctx, id);
  await Promise.all(people.map((m) => ctx.db.delete("voteBallots", m._id)));
  await ctx.db.delete("voteRooms", id);
}
export const close = mutation({
  args: person,
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const room = await owned(ctx, code, key);
    await purge(ctx, room._id);
  },
});
export const expire = internalMutation({
  args: { id: v.id("voteRooms") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const room = await ctx.db.get("voteRooms", id);
    if (room) await purge(ctx, id);
  },
});
