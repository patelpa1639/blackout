import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { job } from "./voteShapes";
import { investigate, testBoth } from "../lab/calls";

// Only a server-scheduled worker sees the hidden fixture. It runs one pair
// of tests for the room. Everyone sees the same receipt and Sentry event.
export const run = internalAction({
  args: job,
  returns: v.null(),
  handler: async (ctx, args): Promise<void> => {
    const task = await ctx.runQuery(internal.votes.task, args);
    if (!task) return;
    const { turn, seed, phase } = task;
    if (phase === "reading") {
      const reading = await investigate(seed, turn);
      await ctx.runMutation(internal.votes.evidence, { ...args, reading });
    } else {
      const test = await testBoth(seed, turn);
      await ctx.runMutation(internal.votes.reveal, { ...args, test });
    }
  },
});
