// Generate an auditable rival run against the same evidence the player sees.
// This workflow runs at recording time. Public games never call a private model.
import { writeFile, mkdir } from "node:fs/promises";
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { blackouts } from "../game/blackouts";
import {
  districtIds,
  incidentIds,
  isScenario,
  type Scenario,
} from "../game/catalog";
import type { Shift } from "../game/engine";
import { observation } from "../game/observation";
import type { Recording, RivalMove } from "../game/recording";
import { startRecording, applyRecordedMove } from "../game/playback";

import { modelName, requestMove } from "./echo-model";

const command = z
  .object({
    kind: z.enum(["inspect", "repair"]),
    node: z.enum(districtIds),
    radio: z.string().min(1).max(144),
  })
  .strict();
const frame = z.object({
  incident: z.enum([...incidentIds, ...blackouts] as const),
  state: z.custom<Shift>(),
  moves: z.array(z.custom<RivalMove>()),
});
const choice = frame.extend({ move: command, duration: z.number() });
const prompt =
  'You play Echo, a calm engineer in a five-minute outage exercise. Restore a single test purchase. You receive the public board, previously opened reports, and available controls. Inspect a district before repairing it. Once you inspect one, you can repair that district at any later point. A repair with no improvement costs 30 seconds. If the data source is stale, repair it before refreshing a copy. Choose ONE next move. Reply only with a JSON object like {"kind":"inspect","node":"gateway","radio":"Checking the entrance."}. kind is inspect or repair. node is a lower-case district ID. Radio is a single concise, factual crew call of at most 9 words about the chosen move. Never invent evidence or report success before the next test. For repairs, use the exact action name from the repair field as your entire radio line. For example, "Read from primary." Do not paraphrase a repair.';

const pick = createStep({
  id: "call-echo",
  inputSchema: frame,
  outputSchema: choice,
  execute: async ({ inputData }) => {
    const { state, moves } = inputData;
    const input = observation(state, moves);
    const { answer, duration } = await requestMove(prompt, input);
    const move = command.parse(answer);
    return { ...inputData, move, duration };
  },
});
const apply = createStep({
  id: "test-echo-move",
  inputSchema: choice,
  outputSchema: frame,
  execute: async ({ inputData }) => {
    const { state, move, duration, incident, moves } = inputData;
    const { state: next, beat } = await applyRecordedMove(
      state,
      move,
      duration,
    );
    return { state: next, incident, moves: [...moves, beat] };
  },
});
const workflow = createWorkflow({
  id: "record-echo",
  inputSchema: frame,
  outputSchema: frame,
})
  .then(pick)
  .then(apply)
  .commit();

async function record(incident: Scenario) {
  const recorded = new Date().toISOString();
  let state = await startRecording(incident);
  let moves: RivalMove[] = [];
  for (let i = 0; i < 14 && state.phase === "live"; i++) {
    const run = await workflow.createRun();
    const step = await run.start({ inputData: { incident, state, moves } });
    if (step.status !== "success")
      throw Error("Rival turn failed on " + incident);
    state = step.result.state;
    moves = step.result.moves;
    const move = moves.at(-1)!;
    console.log(incident, move.at, move.kind, move.node, move.radio);
  }
  const recording: Recording = {
    model: modelName,
    recorded,
    incident,
    moves,
    spent: state.spent,
    solved: state.phase === "won",
  };
  if (!recording.solved)
    throw Error("Unsolved run. Review the recorded actions.");
  const path = process.env.BLACKOUT_TAKE_DIR ?? ".work/recordings";
  await mkdir(path, { recursive: true });
  await writeFile(
    path + "/" + incident + ".json",
    JSON.stringify(recording, null, 2) + "\n",
  );
}
const requests = process.argv
  .slice(2)
  .flatMap((id) => (id === "--custom" ? [...blackouts] : [id]));
for (const incident of requests.length ? requests : incidentIds) {
  if (!isScenario(incident)) throw Error("Unknown drill.");
  await record(incident);
}
