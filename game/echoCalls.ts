import tape from "./callTape.json";
import {
  callPrompt,
  isChoice,
  type Clue,
  type Prediction,
  type Turn,
} from "./calls";

export const callRecording = {
  model: tape.model,
  recorded: tape.recorded,
  system: tape.system,
};
type Take = {
  input: ReturnType<typeof callPrompt>;
  answer: Prediction;
  duration: number;
};
type Raw = (typeof tape.stops)[number]["initial"];
function take(raw: Raw, input: Take["input"]): Take {
  const { pick, radio } = raw.answer;
  if (
    !isChoice(pick) ||
    !radio.length ||
    JSON.stringify(input) !== JSON.stringify(raw.input)
  )
    throw Error("Echo tape does not match the public report");
  return { input, answer: { pick, radio }, duration: raw.duration };
}

// A recording is indexed by the information the player saw, never by the
// intended answer. New wording or a missing alternative fails parity tests.
export function echoCalls(turn: Turn, clue: Clue) {
  const stop = tape.stops[turn];
  const initial = take(stop.initial, callPrompt(turn));
  const match = stop.alternatives.find(
    ({ input }) =>
      clue.source === input.clue.source && clue.detail === input.clue.detail,
  );
  if (!match) throw Error("No Echo tape for this clue");
  const final = take(
    match,
    callPrompt(turn, { first: initial.answer.pick, clue }),
  );
  return { initial, final };
}
