import {
  isChoice,
  nextTurn,
  turns,
  type Choice,
  type Clue,
  type Pair,
  type Triplet,
  type Turn,
} from "./calls";
import type { CallTest } from "../lab/calls";

export const audienceLimit = 64;
export const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const codeSize = 6;
// Zero means a facilitator, rather than a clock, opens and closes votes.
export const discussion = 0;
export const paces = [15, 30, 60, discussion] as const;
export type Pace = (typeof paces)[number];
export const phases = [
  "lobby",
  "first",
  "reading",
  "discuss",
  "final",
  "testing",
  "reveal",
  "complete",
] as const;
export type VotePhase = (typeof phases)[number];
export type OpenPhase = "first" | "final";
export type WorkPhase = "reading" | "testing";
export type Vote = { first: Choice | null; final: Choice | null };
export type AudienceTotals = {
  firstA: number;
  firstB: number;
  finalA: number;
  finalB: number;
  aToB: number;
  bToA: number;
  paired: number;
};
export type Review = { test: CallTest; totals: AudienceTotals };
export type FinalCount = { correct: number; total: number };
export type AudienceView = {
  code: string;
  phase: VotePhase;
  turn: Turn;
  revision: number;
  seconds: Pace;
  deadline: number | null;
  stalled: boolean;
  clue: Clue | null;
  history: Review[];
  previous?: FinalCount[];
};
export function isCode(code: string) {
  return (
    code.length === codeSize && [...code].every((c) => alphabet.includes(c))
  );
}
export function formatCode(input: string) {
  return input.toUpperCase().replace(/[\s-]/g, "");
}
export function isOpen(phase: VotePhase): phase is OpenPhase {
  return phase === "first" || phase === "final";
}
export function isWorking(phase: VotePhase): phase is WorkPhase {
  return phase === "reading" || phase === "testing";
}
export function nextPhase(
  phase: VotePhase,
  turn: Turn,
  pace: Pace,
): { phase: VotePhase; turn: Turn } | null {
  if (phase === "complete") return null;
  if (phase === "reading" && pace !== discussion)
    return { phase: "final", turn };
  if (phase === "reveal") {
    const next = nextTurn(turn);
    return next === null
      ? { phase: "complete", turn }
      : { phase: "first", turn: next };
  }
  return { phase: phases[phases.indexOf(phase) + 1], turn };
}
export function duration(phase: VotePhase, seconds: Pace): number | null {
  if (seconds === discussion) return null;
  if (isOpen(phase)) return seconds * 1000;
  if (phase === "reveal") return Math.max(20, seconds) * 1000;
  return null;
}
export function emptyBallots(): Triplet<Vote> {
  return [
    { first: null, final: null },
    { first: null, final: null },
    { first: null, final: null },
  ];
}
export function summarize(votes: Vote[]) {
  const totals: AudienceTotals = {
    firstA: 0,
    firstB: 0,
    finalA: 0,
    finalB: 0,
    aToB: 0,
    bToA: 0,
    paired: 0,
  };
  for (const { first, final } of votes) {
    if (isChoice(first)) totals[first === 0 ? "firstA" : "firstB"]++;
    if (isChoice(final)) totals[final === 0 ? "finalA" : "finalB"]++;
    if (first === null || final === null) continue;
    totals.paired++;
    if (first === 0 && final === 1) totals.aToB++;
    if (first === 1 && final === 0) totals.bToA++;
  }
  return totals;
}
// People may arrive after the first question or miss the deadline. Count
// changes only for those who actually voted in both rounds.
export function distribution(t: AudienceTotals, success: Choice) {
  const first: Pair<number> = [t.firstA, t.firstB],
    final: Pair<number> = [t.finalA, t.finalB];
  const total = t.finalA + t.finalB;
  const improved = success === 0 ? t.bToA : t.aToB;
  const lost = success === 0 ? t.aToB : t.bToA;
  return {
    first,
    final,
    firstCount: t.firstA + t.firstB,
    finalCount: total,
    paired: t.paired,
    changed: improved + lost,
    improved,
    lost,
    correct: final[success],
    percent: total ? Math.round((100 * final[success]) / total) : null,
  };
}
// The rematch compares final vote totals without matching people across
// orders. Different voters and different group sizes are possible.
export function finalCount({
  test,
  totals,
}: {
  test: Pick<CallTest, "success">;
  totals: AudienceTotals;
}): FinalCount {
  const d = distribution(totals, test.success);
  return { correct: d.correct, total: d.finalCount };
}
export function crowdScore(rows: Review[]) {
  const sum = {
    improved: 0,
    lost: 0,
    paired: 0,
    correct: 0,
    votes: 0,
    majority: 0,
    tied: 0,
  };
  for (const { test, totals } of rows) {
    const d = distribution(totals, test.success);
    sum.improved += d.improved;
    sum.lost += d.lost;
    sum.paired += d.paired;
    sum.votes += d.finalCount;
    sum.correct += d.correct;
    if (d.correct > d.finalCount / 2) sum.majority++;
    else if (d.finalCount && d.correct === d.finalCount / 2) sum.tied++;
  }
  return sum;
}
export function validBallots(votes: Vote[]) {
  return (
    votes.length === turns.length &&
    votes.every(
      (v) =>
        (v.first === null || isChoice(v.first)) &&
        (v.final === null || isChoice(v.final)),
    )
  );
}
