import { limitMs, type Scenario } from "./catalog";
import {
  begin,
  inspect,
  pendingActions,
  settle,
  submit,
  type Shift,
} from "./engine";
import type { RadioMove, Recording, RivalMove } from "./recording";
import { check } from "../lab/check";

// Recording and playback use the same order tests and clock. The model only
// proposes an action. It has no say in the cost or outcome of that action.
export async function startRecording(incident: Scenario) {
  const report = await check(incident, []);
  return settle(begin(incident, "timed", 0), 0, report, "local", 0);
}
export async function applyRecordedMove(
  state: Shift,
  move: RadioMove,
  duration: number,
): Promise<{ state: Shift; beat: RivalMove }> {
  const at = state.spent + duration;
  if (
    state.phase !== "live" ||
    at >= limitMs ||
    !Number.isSafeInteger(duration) ||
    duration <= 0
  )
    throw Error("Recording is outside the drill clock.");
  const now = state.changedAt + duration;
  let next: Shift;
  if (move.kind === "inspect") {
    next = {
      ...inspect(state, move.node, 0, state.turns.length, now),
      spent: at,
      changedAt: now,
    };
  } else {
    if (!state.discoveries.some((event) => event.node === move.node))
      throw Error("An inspection is required before a recorded repair.");
    const pending = submit(state, move.node, 0, state.turns.length, now);
    const report = await check(state.incident, pendingActions(pending));
    next = settle(pending, pending.turns.length, report, "local", now);
  }
  return {
    state: next,
    beat: { ...move, duration, at, penalty: next.spent - at },
  };
}

// Recreate the evidence for a walkthrough locally. Never trust a saved
// "solved" flag or show a recording if today's exercise now behaves differently.
export async function playRecording(take: Recording) {
  let state = await startRecording(take.incident);
  for (const move of take.moves) {
    const next = await applyRecordedMove(state, move, move.duration);
    if (next.beat.at !== move.at || next.beat.penalty !== move.penalty)
      throw Error("The recorded clock or penalty differs from the exercise.");
    state = next.state;
  }
  if (!take.solved || state.phase !== "won" || state.spent !== take.spent)
    throw Error("The recorded solution no longer delivers the test order.");
  return state;
}
