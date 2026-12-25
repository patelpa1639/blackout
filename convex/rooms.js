import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { initial, step } from "../engine.js";
export const create = mutation({
  args: { n: v.number() },
  handler: async (ctx, { n }) => ctx.db.insert("rooms", initial(n, Date.now())),
});
export const read = query({
  args: { id: v.id("rooms") },
  handler: (ctx, { id }) => ctx.db.get(id),
});
export const act = mutation({
  args: { id: v.id("rooms"), a: v.number(), revision: v.number() },
  handler: async (ctx, { id, a, revision }) => {
    const s = await ctx.db.get(id);
    if (!s || s.log.length !== revision) return;
    const next = step(s, a, Date.now());
    if (s !== next)
      await ctx.db.patch(id, {
        end: next.end,
        penalty: next.penalty,
        log: next.log,
      });
  },
});
