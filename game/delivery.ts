import { calls, letter, ticket, turns, type Choice, type Turn } from "./calls";
import { distribution } from "./audience";
import { echoCalls } from "./echoCalls";
import { completedCase, slip, type Recap } from "./recap";

export type DeliveryFrame = {
  stop: Turn | "ship";
  place: string;
  working: boolean;
  choice: Choice | null;
  fix: string;
  value: string;
  title: string;
  detail: string;
  human: string;
  echo: string;
  ms: number;
};
const vote = (v: Choice | null) => (v === null ? "Missed" : letter[v]);

// Group each failed test with the working alternative. These are parallel
// experiments, never a story in which all six actions happened to one customer.
export function deliveryFrames(data: Recap): DeliveryFrame[] {
  completedCase(data.rows);
  const frames: DeliveryFrame[] = [];
  for (const stop of turns) {
    const { test } = data.rows[stop];
    const echo = echoCalls(stop, test.clue);
    for (const working of [false, true]) {
      const choice: Choice = working
        ? test.success
        : test.success === 0
          ? 1
          : 0;
      const result = test.results[choice];
      let human: string;
      if (data.scope === "room") {
        const d = distribution(data.rows[stop].totals, test.success);
        human = d.finalCount
          ? d.final[choice] +
            " of " +
            d.finalCount +
            " picked " +
            letter[choice]
          : "No final votes";
      } else {
        const { first, final } = data.rows[stop];
        human = "You " + vote(first) + " → " + vote(final);
      }
      frames.push({
        stop,
        place: calls[stop].place,
        working,
        choice,
        fix: calls[stop].fixes[choice].name,
        value: result.value,
        title: result.title,
        detail: result.detail,
        human,
        echo:
          "Echo " +
          vote(echo.initial.answer.pick) +
          " → " +
          vote(echo.final.answer.pick),
        ms: working ? 4100 : 3900,
      });
    }
  }
  const verdict = slip(data);
  frames.push({
    stop: "ship",
    place: "Port Meridian",
    working: true,
    choice: null,
    fix: "Dispatch confirmed",
    value: ticket,
    title: "Order shipped.",
    detail: "One payment of $12.99. One item packed. One order on its way.",
    human: (verdict.room ? "Room " : "You ") + verdict.points + "/3",
    echo: "Echo " + verdict.echo + "/3",
    ms: 6000,
  });
  return frames;
}
export function frameName(frame: DeliveryFrame) {
  return frame.choice === null
    ? "Departure"
    : frame.place +
        " · " +
        letter[frame.choice] +
        " · " +
        (frame.working ? "Passed" : "Failed");
}
