import type { Comparison } from "./comparison";
import type { CallTest } from "../lab/calls";
import {
  calls,
  choices,
  isChoice,
  letter,
  tally,
  ticket,
  turns,
  type Choice,
  type Turn,
} from "./calls";
import { crowdScore, distribution, type Review } from "./audience";
import { callRecording, echoCalls } from "./echoCalls";
import { orderInvite, sailingName } from "./shipment";

export type Decision = {
  test: CallTest;
  first: Choice | null;
  final: Choice | null;
};
export type Recap =
  { scope: "self"; rows: Decision[] } | { scope: "room"; rows: Review[] };

export const prompts = [
  "Did the payment fail, or just the reply?",
  "Which stock count can we trust and reach?",
  "What is holding all eight lanes?",
] as const;

// The public replay code can be reconstructed from the three completed
// tests. Never request the server's hidden configuration or carry a room
// reference into the replay. Checkout and the other stops use opposite bits.
export function completedCase(
  rows: readonly { test: Pick<CallTest, "turn" | "success"> }[],
) {
  if (
    rows.length !== turns.length ||
    !rows.every(({ test }, i) => test.turn === i && isChoice(test.success))
  )
    throw Error("Complete all three stops before making a replay.");
  return rows.reduce(
    (seed, { test }, i) =>
      seed | ((i === 0 ? test.success : 1 - test.success) << i),
    0,
  );
}

function opponent(rows: readonly { test: CallTest }[]) {
  return tally(
    rows.map(({ test }) => {
      const { initial, final } = echoCalls(test.turn, test.clue);
      return {
        first: initial.answer.pick,
        final: final.answer.pick,
        success: test.success,
      };
    }),
  );
}
export function score(rows: Decision[]) {
  const human = tally(
    rows.flatMap(({ test, first, final }) =>
      final === null
        ? []
        : [{ first: first ?? final, final, success: test.success }],
    ),
  );
  return { human, echo: opponent(rows) };
}

// This is the only data passed to the public image renderer. Omit even
// aggregate A/B splits and stop-by-stop results to keep the challenge blind.
export type Slip = {
  room: boolean;
  points: number;
  echo: number;
  switches: number;
  corrected: number;
  answered: number;
};
export function slip(data: Recap): Slip {
  const echo = opponent(data.rows).final;
  if (data.scope === "room") {
    const r = crowdScore(data.rows);
    return {
      room: true,
      points: r.majority,
      echo,
      switches: r.improved + r.lost,
      corrected: r.improved,
      answered: r.votes,
    };
  }
  const { human } = score(data.rows);
  return {
    room: false,
    points: human.final,
    echo,
    switches: human.saved + human.lost,
    corrected: human.saved,
    answered: data.rows.filter((row) => row.final !== null).length,
  };
}
// Only totals leave the two-order comparison. The invite always starts a
// fresh attempt, even when the recipient already played those clues.
export function matchSlip(data: Comparison) {
  return {
    room: data.room,
    points: data.human.total,
    echo: data.echo.total,
    both: data.human.both,
    echoBoth: data.echo.both,
    complete: data.complete,
  };
}
export type MatchSlip = ReturnType<typeof matchSlip>;
export function slipTitle(s: Slip | MatchSlip) {
  if ("both" in s) {
    if (!s.complete) return "Orders shipped.";
  } else if (!s.answered || (!s.room && s.answered < 3))
    return "Order shipped.";
  const subject = s.room ? "We" : "I";
  return s.points === s.echo
    ? subject + " tied Echo."
    : s.points > s.echo
      ? subject + " beat Echo."
      : "Echo won.";
}
export function slipAlt(s: Slip | MatchSlip) {
  if ("both" in s) {
    const name = s.room ? "Room" : "Player";
    return (
      "Blackout. Two orders. " +
      slipTitle(s) +
      " " +
      name +
      " " +
      s.points +
      " of 6. Recorded AI Echo " +
      s.echo +
      " of 6. Stops right on both orders. " +
      name +
      " " +
      s.both +
      " of 3. Echo " +
      s.echoBoth +
      " of 3." +
      (s.complete ? "" : " Some stops had no final votes.")
    );
  }
  return (
    "Blackout. Order " +
    ticket +
    ". " +
    slipTitle(s) +
    " " +
    (s.room ? "Room" : "Player") +
    " " +
    s.points +
    " of 3. Recorded AI Echo " +
    s.echo +
    " of 3. " +
    s.answered +
    " final " +
    (s.answered === 1 ? "vote" : "votes") +
    ". " +
    s.switches +
    " switched, " +
    s.corrected +
    " corrected."
  );
}

export function lesson(turn: Turn, success: Choice) {
  if (turn === 0)
    return success === 0
      ? "The ledger already showed a charge. A timeout can hide a completed request. Starting another payment with a new ID charged the customer twice."
      : "The original attempt was closed with no charge and nothing pending. The ledger ruled out an earlier payment in this test store. There was no receipt to recover.";
  if (turn === 1)
    return success === 0
      ? "The nearby copy had the verified count. The warehouse could not answer. Check both freshness and availability before choosing a source."
      : "The local copy was empty. Reloading it still returned HTTP 200. Packing one item tested whether the data was useful.";
  return success === 0
    ? "Idle connections occupied the lanes. Pausing bulk shipments could not free a lane because there were no active bulk jobs."
    : "Active jobs occupied every lane. Restarting resumed the same work. Pausing the bulk queue made space for the paid order.";
}
const mark = (n: Choice | null) => (n === null ? "Missed" : letter[n]);
export function debrief(data: Recap) {
  const seal = slip(data);
  const lines = [
    "# Blackout | Order " + ticket + " debrief",
    "",
    "Port Meridian is a fictional store. No real transactions took place.",
    "Each test ran both options on separate copies of the same order. The working copy continued to the next stop.",
    "",
    "## Result",
    "",
    "- " +
      (seal.room ? "Room" : "Player") +
      " scored " +
      seal.points +
      " of 3. Echo scored " +
      seal.echo +
      " of 3.",
    "- Final votes received | " + seal.answered,
    "- Changed after the clue | " + seal.switches,
    "- Changed to the working fix | " + seal.corrected,
    "- Changed away from it | " + (seal.switches - seal.corrected),
    "",
    seal.room
      ? "A stop scores when more than half the final ballots picked the working fix. A tie or an empty vote earns no point. Only voters who answered both times count toward changes. This report contains group totals."
      : "Only final calls score. A missing vote earns no point. Only stops with both votes count toward changes. This report includes your own choices.",
  ];
  for (const n of turns) {
    const { test } = data.rows[n];
    const item = calls[n];
    const ai = echoCalls(n, test.clue);
    lines.push(
      "",
      "## " + (n + 1) + ". " + item.place,
      "",
      item.report,
      "",
      "**" + test.clue.source + "** | " + test.clue.detail,
      "",
    );
    if (data.scope === "room") {
      const row = data.rows[n];
      const result = distribution(row.totals, test.success);
      lines.push(
        "| Vote | A | B | Right |",
        "| --- | ---: | ---: | ---: |",
        "| First | " +
          result.first[0] +
          " | " +
          result.first[1] +
          " | " +
          result.first[test.success] +
          " |",
        "| Final | " +
          result.final[0] +
          " | " +
          result.final[1] +
          " | " +
          result.correct +
          " |",
        "",
        "Voters in both rounds | " +
          result.paired +
          ". Switched from A to B | " +
          row.totals.aToB +
          ". Switched from B to A | " +
          row.totals.bToA +
          ".",
      );
    } else {
      const row = data.rows[n];
      lines.push(
        "**Your calls** | " + mark(row.first) + " → " + mark(row.final),
      );
    }
    lines.push(
      "",
      "**Echo** | " +
        mark(ai.initial.answer.pick) +
        " → " +
        mark(ai.final.answer.pick) +
        ". “" +
        ai.final.answer.radio +
        "”",
      "",
      "### Both tests",
      "",
    );
    for (const i of choices) {
      const result = test.results[i];
      lines.push(
        "- **" +
          letter[i] +
          " · " +
          item.fixes[i].name +
          "** | " +
          (i === test.success ? "Passed" : "Failed") +
          " | " +
          result.value +
          ". " +
          result.detail,
      );
      if (result.issue)
        lines.push(
          "  - Sentry event " +
            result.issue.id +
            " | " +
            result.issue.fingerprint,
        );
    }
    lines.push(
      "",
      "**What mattered** | " + lesson(n, test.success),
      "",
      "**Discuss** | " + prompts[n],
    );
  }
  const seed = completedCase(data.rows);
  lines.push(
    "",
    "## Replay",
    "",
    "Open the game and add " +
      orderInvite(seed) +
      " to its base address. The same order starts with no votes.",
    "",
    "With project dependencies installed, run `npm run reproduce -- order " +
      sailingName(seed) +
      "` to check all six outcomes locally. The event IDs change on each run.",
    "",
    "Mastra recorded Echo with " +
      callRecording.model +
      ". Echo received the same report, then the same clue. The Sentry SDK captured the test errors in memory.",
    "",
  );
  return lines.join("\n");
}
