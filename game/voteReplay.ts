import { distribution, type AudienceTotals } from "./audience";
import {
  choices,
  type Choice,
  type Pair,
  type Turn,
  type Triplet,
} from "./calls";
import { priceCents } from "../lab/store";

// Totals from the local 64-client rehearsal and its rematch. Only the clue
// at this stop matters. No ballot, seat name, key or room code is bundled.
// Recreate every row with npm run test:votes -- replay. These are scripted
// decisions, not observations about real users or measurements of learning.
function captured(
  firstA: number,
  finalA: number,
  aToB: number,
  bToA: number,
): AudienceTotals {
  return {
    firstA,
    firstB: 64 - firstA,
    finalA,
    finalB: 64 - finalA,
    aToB,
    bToA,
    paired: 64,
  };
}
const examples: Triplet<Pair<AudienceTotals>> = [
  [captured(29, 50, 6, 27), captured(29, 14, 23, 8)],
  [captured(23, 50, 4, 31), captured(23, 14, 19, 10)],
  [captured(34, 50, 7, 23), captured(34, 14, 27, 7)],
];
export function recordedVotes(turn: Turn, success: Choice): AudienceTotals {
  return { ...examples[turn][success] };
}

// A grid is a picture of a count. A moving light is a paired switch.
// When someone misses a vote the aggregate doesn't identify which stationary
// dots represent two picks. Unmatched totals dissolve instead of travelling.
export type Slot = { side: Choice; at: number };
export type Light =
  | { kind: "stay" | "enter" | "exit"; slot: Slot }
  | { kind: "switch"; from: Slot; to: Slot; index: number; count: number };

export function voteLights(totals: AudienceTotals): Light[] {
  const first = [totals.firstA, totals.firstB];
  const final = [totals.finalA, totals.finalB];
  const moving = [totals.aToB, totals.bToA];
  const lights: Light[] = [];
  const full =
    first[0] + first[1] === totals.paired &&
    final[0] + final[1] === totals.paired;
  for (const side of choices) {
    const other = side === 0 ? 1 : 0;
    const count = moving[side];
    const still = first[side] - count;
    for (let at = 0; at < still; at++)
      lights.push({ kind: full ? "stay" : "exit", slot: { side, at } });
    if (!full)
      for (let at = 0; at < final[side] - moving[other]; at++)
        lights.push({ kind: "enter", slot: { side, at } });
    // Peel the last dots off the first count. Fill the final count in
    // ascending order. This never assigns a reconstructed identity to a vote.
    for (let index = 0; index < count; index++)
      lights.push({
        kind: "switch",
        index,
        count,
        from: { side, at: first[side] - 1 - index },
        to: { side: other, at: final[other] - count + index },
      });
  }
  return lights;
}

export function replayStats(
  totals: AudienceTotals,
  turn: Turn,
  success: Choice,
) {
  const d = distribution(totals, success);
  const change = d.improved - d.lost;
  const firstOnly = d.firstCount - d.paired;
  const finalOnly = d.finalCount - d.paired;
  return {
    ...d,
    change,
    firstOnly,
    finalOnly,
    stayed: d.paired - d.changed,
    // One hypothetical copy per paired vote. An unpaid attempt isn't a
    // duplicate. Never mix extra/missing voters into the result.
    duplicateCents:
      turn === 0 && success === 0 && d.paired
        ? (d.lost - d.improved) * priceCents
        : null,
  };
}
