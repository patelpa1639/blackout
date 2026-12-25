import type { District } from "./catalog";

// This is the entire public brief. The same text is used by the city, the
// audience, and the recorded opponent. It contains no hidden configuration.
export type Choice = 0 | 1;
export type Pair<T> = [T, T];
export type Turn = 0 | 1 | 2;
export type Triplet<T> = [T, T, T];
export const turns = [0, 1, 2] as const;
export const choices = [0, 1] as const;
export const letter = ["A", "B"] as const;
export const ticket = "B-417";
export const callCount = 8;
export function isChoice(n: unknown): n is Choice {
  return n === 0 || n === 1;
}
export function isTurn(n: unknown): n is Turn {
  return isChoice(n) || n === 2;
}
export function isCase(n: unknown): n is number {
  return (
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n < callCount
  );
}
export function mirror(n: number) {
  if (!isCase(n)) throw Error("Unknown shipment");
  return n ^ (callCount - 1);
}
export function nextTurn(turn: Turn): Turn | null {
  return turn === 0 ? 1 : turn === 1 ? 2 : null;
}
type Fix = { name: string; effect: string };
export type CallBrief = {
  district: District;
  place: string;
  title: string;
  report: string;
  goal: string;
  fixes: Pair<Fix>;
};
export const calls: Triplet<CallBrief> = [
  {
    district: "payments",
    place: "Checkout",
    title: "The payment timed out.",
    report:
      "A customer tapped Pay for $12.99. No receipt came back. Did the charge go through?",
    goal: "Get a receipt for exactly one payment.",
    fixes: [
      {
        name: "Find the receipt",
        effect: "Look up the first payment. No new charge.",
      },
      { name: "Charge again", effect: "Start a new payment for $12.99." },
    ],
  },
  {
    district: "cache",
    place: "Market",
    title: "The shelves look empty.",
    report:
      "The packing team sees zero in stock. The warehouse counted 12,402.",
    goal: "Show the right number of items to pack the order.",
    fixes: [
      {
        name: "Use the local copy",
        effect: "Reload stock from the nearby database.",
      },
      {
        name: "Ask the warehouse",
        effect: "Read the original stock records directly.",
      },
    ],
  },
  {
    district: "workers",
    place: "Docks",
    title: "All eight lanes are full.",
    report:
      "The docks rejected the order. Something is holding every dispatch lane.",
    goal: "Free a lane and ship the paid order.",
    fixes: [
      {
        name: "Restart workers",
        effect: "Clear idle connections. Active jobs resume.",
      },
      {
        name: "Pause bulk jobs",
        effect: "Move large shipments out of the queue.",
      },
    ],
  },
];
export type Clue = { source: string; detail: string };
export type Prediction = { pick: Choice; radio: string };
export type Ballot = { first: Choice; final: Choice };
export type JudgedBallot = Ballot & { success: Choice };
export function tally(ballots: JudgedBallot[]) {
  const result = { first: 0, final: 0, saved: 0, lost: 0 };
  for (const { first, final, success } of ballots) {
    if (first === success) result.first++;
    if (final === success) result.final++;
    if (first !== final) {
      if (final === success) result.saved++;
      else result.lost++;
    }
  }
  return result;
}
// The second prompt carries the first pick as part of the public state.
// Callers never pass fixture IDs or test results to the model.
export function callPrompt(
  turn: Turn,
  discovery?: { first: Choice; clue: Clue },
) {
  const { place, title, report, goal, fixes } = calls[turn];
  return {
    ticket,
    place,
    title,
    report,
    goal,
    fixes,
    // Convex may reorder object keys on the wire. Reconstruct the exact
    // public prompt format used at recording time, including the clue.
    ...(discovery
      ? {
          first: discovery.first,
          clue: {
            source: discovery.clue.source,
            detail: discovery.clue.detail,
          },
        }
      : {}),
  };
}
