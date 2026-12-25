import { checkOpposites, testBoth, type CallTest } from "../lab/calls";
import {
  audienceLimit,
  finalCount,
  type FinalCount,
  type Review,
} from "./audience";
import {
  isChoice,
  mirror,
  turns,
  type Choice,
  type Pair,
  type Triplet,
} from "./calls";
import { echoCalls } from "./echoCalls";
import { completedCase, type Decision } from "./recap";

export type Rematch =
  | { scope: "self"; previous: Triplet<Choice>; rows: Decision[] }
  | { scope: "room"; previous: FinalCount[]; rows: Review[] };

export const contrasts = [
  "Both checkouts timed out. Only one took the money.",
  "Both shelves look empty. Only one local count is current.",
  "Both docks are full. Only one has active jobs.",
] as const;

function decision(test: CallTest, final: Choice | FinalCount | null) {
  if (final === null) throw Error("Missing solo call");
  const echo = echoCalls(test.turn, test.clue).final.answer.pick;
  if (!isChoice(final)) {
    const { correct, total } = final;
    if (
      !Number.isInteger(correct) ||
      !Number.isInteger(total) ||
      correct < 0 ||
      correct > total ||
      total > audienceLimit
    )
      throw Error("Invalid vote totals");
  }
  return {
    test,
    final,
    point: isChoice(final)
      ? final === test.success
      : final.correct > final.total / 2,
    echo,
    echoPoint: echo === test.success,
  };
}
export type ComparedCall = ReturnType<typeof decision>;
type PairOfCalls = Pair<ComparedCall>;

// Run only once both orders are complete. Rebuild the
// previous store from the new receipts. No room key or ballot is required.
export async function compareOrders(match: Rematch) {
  const previous = mirror(completedCase(match.rows));
  if (match.previous.length !== turns.length)
    throw Error("Missing first order");
  const stops = await Promise.all(
    turns.map(async (turn): Promise<PairOfCalls> => {
      const original = await testBoth(previous, turn);
      const current = match.rows[turn].test;
      checkOpposites(original, current);
      const final =
        match.scope === "room"
          ? finalCount(match.rows[turn])
          : match.rows[turn].final;
      return [
        decision(original, match.previous[turn]),
        decision(current, final),
      ];
    }),
  );
  function points(field: "point" | "echoPoint") {
    const first = stops.filter(([a]) => a[field]).length;
    const second = stops.filter(([, b]) => b[field]).length;
    const both = stops.filter(([a, b]) => a[field] && b[field]).length;
    return { first, second, total: first + second, both };
  }
  // Don't declare an overall winner if a stop had no final voters.
  const complete = stops.every((pair) =>
    pair.every(({ final }) => isChoice(final) || final.total > 0),
  );
  return {
    complete,
    stops,
    human: points("point"),
    echo: points("echoPoint"),
    room: match.scope === "room",
  };
}
export type Comparison = Awaited<ReturnType<typeof compareOrders>>;
