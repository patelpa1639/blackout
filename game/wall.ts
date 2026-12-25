import { groupLimit, type Board } from "./blackouts";
import { limitMs } from "./catalog";
import { latest, misses, type Shift } from "./engine";

// Only the aggregate fields below may leave this query. No room or feed IDs,
// service names, messages, credentials, configuration or repair sequences.
export type Lane = {
  team: number;
  testing: boolean;
  test: number;
  passed: number;
  mistakes: number;
  remaining: number;
  asOf: number;
};
export type LiveBoard = { board: Board; lanes: Lane[]; more: boolean };
export const laneLimit = groupLimit;

export function projectLane(s: Shift): Lane | null {
  if (
    !s.contest?.team ||
    s.mode !== "timed" ||
    (s.phase !== "live" && s.phase !== "checking")
  )
    return null;
  const result = latest(s);
  const testing = s.phase === "checking";
  return {
    team: s.contest.team,
    testing,
    test: s.turns.length + Number(testing),
    // Count completed checks, never HTTP successes. A 200 that returned
    // an empty catalog is the first failed check for this customer.
    passed: result ? result.hops.length - Number(!result.passed) : 0,
    mistakes: misses(s),
    remaining: Math.max(0, limitMs - s.spent),
    asOf: s.changedAt,
  };
}
export function laneTime(lane: Lane, now: number) {
  const elapsed = lane.testing ? 0 : Math.max(0, now - lane.asOf);
  return Math.max(0, lane.remaining - elapsed);
}
