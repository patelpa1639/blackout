import { districts, type Scenario } from "./catalog";
import { isBlackout } from "./blackouts";
import { recording } from "./echo";
import { timeline, type Shift } from "./engine";
import { playRecording } from "./playback";

export type Lesson = {
  state: Shift;
  step: number;
  paused: boolean;
};

export async function loadLesson(
  incident: Scenario,
  requested: string | null,
): Promise<Lesson> {
  const take = recording(incident);
  const position = Number(requested);
  return {
    state: await playRecording(take),
    step:
      Number.isSafeInteger(position) &&
      position > 0 &&
      position <= take.moves.length
        ? position
        : 0,
    paused: requested !== null,
  };
}

// One stop for every model decision, including a second look at the same
// report. A repair advances the customer test. An inspection never does.
export function lessonFrame(state: Shift, step: number) {
  const { incident } = state;
  const { moves } = recording(incident);
  const move = moves[step - 1];
  const at = move ? move.at + move.penalty : 0;
  const test = moves.slice(0, step).filter((m) => m.kind === "repair").length;
  const turn = state.turns[test];
  const { report } = turn;
  const stop = report.hops.at(-1)!;
  const node = move?.node ?? (isBlackout(incident) ? null : stop.district);
  const visible =
    isBlackout(incident) && !report.passed
      ? timeline(state).filter((event) => event.at <= at)
      : null;
  const title = !move
    ? stop.status === 200
      ? "The empty catalog"
      : "A customer gets stuck"
    : move.kind === "inspect"
      ? "Inspect " + districts[move.node].name
      : districts[move.node].action;
  let explanation: string;
  if (!move) {
    explanation =
      stop.status === 200
        ? "The store replies 200 OK, but shows zero items. Follow order B-417 to find out why."
        : report.summary +
          ". Follow order B-417. The last step in the trace shows where it stopped.";
  } else if (move.kind === "inspect") {
    explanation = report.readings[move.node].detail;
  } else if (report.passed) {
    explanation =
      "All four checks passed. The store charged the right amount and sent order B-417 to the docks.";
  } else if (move.penalty) {
    explanation =
      move.node === "cache" && report.readings.database.status === "warning"
        ? "Echo refreshed the cache from the same empty copy. The order failed again. That cost 30 seconds."
        : "This repair fixed no faults. Echo lost 30 seconds. The order still fails at " +
          stop.path +
          ".";
  } else if (move.node === "database" && stop.stage === "catalog") {
    explanation =
      "The source now has 12,402 items. The saved catalog still holds zero. It needs one more refresh.";
  } else {
    explanation =
      "One fault is fixed. The next test stopped at " +
      stop.path +
      ". " +
      stop.detail;
  }
  return {
    title,
    explanation,
    move,
    at,
    test,
    report,
    node,
    visible,
    last: moves.length,
  };
}
