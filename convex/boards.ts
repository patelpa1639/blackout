import { v, ConvexError } from "convex/values";
import { RateLimiter, MINUTE } from "@convex-dev/rate-limiter";
import { components, internal } from "./_generated/api";
import {
  mutation,
  query,
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
import { custom, board } from "./shapes";
import {
  rank,
  gathering,
  countdownMs,
  type Blackout,
  type Board,
  type Contest,
} from "../game/blackouts";
import { dailyOutage } from "../game/daily";
import { laneLimit, projectLane } from "../game/wall";

const byId = { id: v.id("boards") };
const limits = new RateLimiter(components.rateLimiter, {
  board: { kind: "token bucket", rate: 45, capacity: 20, period: MINUTE },
});
const lifespan = 30 * 24 * 60 * 60 * 1000;
// Select public fields here and validate the same shape on both endpoints.
// startKey belongs to the organizer's tab, never the audience or the crews.
function publicBoard({
  incident,
  day,
  lineup,
  started,
  restored,
  best,
  expires,
}: Board): Board {
  return {
    incident,
    ...(day ? { day } : {}),
    ...(lineup ? { lineup } : {}),
    started,
    restored,
    best,
    expires,
  };
}
async function openBoard(
  ctx: MutationCtx,
  incident: Blackout,
  day?: string,
  startKey?: string,
) {
  const id = await ctx.db.insert("boards", {
    incident,
    ...(day ? { day } : {}),
    ...(startKey ? { startKey, lineup: { count: 0 } } : {}),
    started: 0,
    restored: 0,
    best: [],
    expires: Date.now() + lifespan,
  });
  await ctx.scheduler.runAfter(lifespan, internal.boards.remove, { id });
  return id;
}

// Resolve the date on the server. The indexed read and insert commit in one
// transaction, so two players arriving at midnight get the same board.
export const daily = mutation({
  args: {},
  returns: v.id("boards"),
  handler: async (ctx) => {
    const { day, incident } = dailyOutage(Date.now());
    const board = await ctx.db
      .query("boards")
      .withIndex("by_day", (q) => q.eq("day", day))
      .unique();
    return board ? board._id : openBoard(ctx, incident, day);
  },
});

export const create = mutation({
  args: { incident: custom, startKey: v.optional(v.string()) },
  returns: v.id("boards"),
  handler: async (ctx, { incident, startKey }) => {
    if (startKey !== undefined && !/^[a-zA-Z0-9_-]{24,64}$/.test(startKey))
      throw new ConvexError("Invalid race organizer.");
    if (!(await limits.limit(ctx, "board")).ok)
      throw new ConvexError("Too many challenges. Try again in a minute.");
    return openBoard(ctx, incident, undefined, startKey);
  },
});
export const countdown = mutation({
  args: { ...byId, startKey: v.string() },
  returns: v.number(),
  handler: async (ctx, { id, startKey }) => {
    const doc = await ctx.db.get("boards", id);
    if (!doc?.startKey || startKey !== doc.startKey)
      throw new ConvexError("Only the organizer can start this race.");
    const group = gathering(doc);
    if (!group?.count || group.startsAt === undefined)
      throw new ConvexError("Wait for a crew to enter the race.");
    const startsAt = Date.now() + countdownMs;
    // A duplicate tap can never delay a race or start two rounds.
    if (group.startsAt <= startsAt) return group.startsAt;
    await ctx.db.patch("boards", id, { lineup: { ...group, startsAt } });
    await ctx.scheduler.runAt(startsAt, internal.shifts.releaseGroup, {
      id,
      startsAt,
    });
    return startsAt;
  },
});
export const watch = query({
  args: byId,
  returns: v.union(v.null(), board),
  handler: async (ctx, { id }) => {
    const doc = await ctx.db.get("boards", id);
    return doc ? publicBoard(doc) : null;
  },
});

// A fresh timestamp is necessary even when a subscription has a cached value.
// Opening the projector does not join a room or enter the standings.
export const tune = mutation({
  args: byId,
  returns: v.union(v.null(), v.number()),
  handler: async (ctx, { id }) =>
    (await ctx.db.get("boards", id)) ? Date.now() : null,
});

// A separate, bounded subscription for projected races. Regular participants
// receive only the small leaderboard and their own room updates.
export const wall = query({
  args: byId,
  returns: v.union(
    v.null(),
    v.object({
      board,
      lanes: v.array(
        v.object({
          team: v.number(),
          testing: v.boolean(),
          test: v.number(),
          passed: v.number(),
          mistakes: v.number(),
          remaining: v.number(),
          asOf: v.number(),
        }),
      ),
      more: v.boolean(),
    }),
  ),
  handler: async (ctx, { id }) => {
    const doc = await ctx.db.get("boards", id);
    if (!doc) return null;
    const take = (phase: "live" | "checking") =>
      ctx.db
        .query("shifts")
        .withIndex("by_board_phase_team", (q) =>
          q.eq("state.contest.id", id).eq("state.phase", phase),
        )
        .order("desc")
        .take(laneLimit + 1);
    const active = (await Promise.all([take("live"), take("checking")]))
      .flat()
      .map(({ state }) => projectLane(state))
      .filter((lane) => lane !== null)
      .sort((a, b) => b.team - a.team);
    return {
      board: publicBoard(doc),
      lanes: active.slice(0, laneLimit),
      more: active.length > laneLimit,
    };
  },
});

// Called only by the mutation committing a final verified order. Intermediate
// tests, viewers, solo runs and practice branches never write a result here.
export async function score(
  ctx: MutationCtx,
  contest: Contest,
  size: number,
  spent: number,
) {
  const prior = await ctx.db.get("boards", contest.id);
  if (!prior || prior.expires <= Date.now()) return;
  await ctx.db.patch("boards", contest.id, {
    restored: prior.restored + 1,
    best: rank(prior.best, { team: contest.team, size, spent }),
  });
}
export const remove = internalMutation({
  args: byId,
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ctx.db.delete("boards", id);
  },
});
