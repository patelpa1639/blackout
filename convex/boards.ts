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
import { rank, type Contest } from "../game/blackouts";

const byId = { id: v.id("boards") };
const limits = new RateLimiter(components.rateLimiter, {
  board: { kind: "token bucket", rate: 45, capacity: 20, period: MINUTE },
});
const lifespan = 30 * 24 * 60 * 60 * 1000;
export const create = mutation({
  args: { incident: custom },
  returns: v.id("boards"),
  handler: async (ctx, { incident }) => {
    if (!(await limits.limit(ctx, "board")).ok)
      throw new ConvexError("Too many challenges. Try again in a minute.");
    const id = await ctx.db.insert("boards", {
      incident,
      started: 0,
      restored: 0,
      best: [],
      expires: Date.now() + lifespan,
    });
    await ctx.scheduler.runAfter(lifespan, internal.boards.remove, { id });
    return id;
  },
});
export const watch = query({
  args: byId,
  returns: v.union(v.null(), board),
  handler: async (ctx, { id }) => {
    const doc = await ctx.db.get("boards", id);
    if (!doc) return null;
    const { incident, started, restored, best, expires } = doc;
    return { incident, started, restored, best, expires };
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
