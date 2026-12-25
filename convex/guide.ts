import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action } from "./_generated/server";
import { incident } from "./shapes";
import { recording } from "../game/echo";
import { guideCheckpoint } from "../game/lesson";
import { playRecording } from "../game/playback";

// Verify the recorded moves against the fixture in the action runtime.
// The mutation commits only the compact checkpoint and the host's seat.
export const assemble = action({
  args: { incident, step: v.number(), key: v.string() },
  returns: v.object({ id: v.id("shifts"), now: v.number() }),
  handler: async (
    ctx,
    { incident, step, key },
  ): Promise<{ id: Id<"shifts">; now: number }> => {
    const take = recording(incident);
    if (!Number.isSafeInteger(step) || step < 0 || step >= take.moves.length)
      throw new ConvexError("Choose a step before delivery.");
    const base = guideCheckpoint(await playRecording(take), step);
    if (!base) throw new ConvexError("This step is no longer available.");
    return ctx.runMutation(internal.shifts.fromGuide, { incident, base, key });
  },
});
