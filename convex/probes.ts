import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction, type ActionCtx } from "./_generated/server";
import { job } from "./shapes";
import { check, type Report } from "../lab/check";
import { trialPath } from "../lab/http";

const jobArgs = v.object(job);
type Job = Infer<typeof jobArgs>;

async function execute(
  ctx: ActionCtx,
  args: Job,
  useHttp: boolean,
): Promise<void> {
  const task = await ctx.runQuery(internal.shifts.task, args);
  if (!task) return;
  const { incident, actions } = task;
  if (useHttp) {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 3500);
    try {
      const result = await fetch(
        env.CONVEX_SITE_URL + trialPath(incident, actions),
        {
          redirect: "error",
          signal: abort.signal,
        },
      );
      const report: Report = await result.json();
      if (report.hops.at(-1)?.status !== result.status)
        throw Error("Unexpected test response");
      await ctx.runMutation(internal.shifts.record, {
        ...args,
        report,
        via: "http",
      });
      return;
    } catch {
      console.warn(
        "Trial endpoint unavailable. Executing the same fixture inside Convex.",
      );
    } finally {
      clearTimeout(timeout);
    }
  }
  const report = await check(incident, actions);
  await ctx.runMutation(internal.shifts.record, {
    ...args,
    report,
    via: "inline",
  });
}
export const run = internalAction({
  args: jobArgs,
  returns: v.null(),
  handler: (ctx, args) => execute(ctx, args, true),
});
export const retry = internalAction({
  args: jobArgs,
  returns: v.null(),
  handler: (ctx, args) => execute(ctx, args, false),
});
