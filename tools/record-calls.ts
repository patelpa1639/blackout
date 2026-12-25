// Two Mastra steps per stop. The second step forks the same first vote into
// two observed reports. Never send a hidden case number or the test outcome.
import { writeFile, mkdir } from "node:fs/promises";
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { callPrompt, turns, type Choice, type Turn } from "../game/calls";
import { investigate } from "../lab/calls";
import { modelName, requestMove } from "./echo-model";

const system = [
  "You are Echo, a port engineer playing a fictional incident game.",
  "Only use the current public report. Choose the fix most likely to meet the goal.",
  "Before a clue, make a provisional choice. Do not invent extra observations.",
  "If you see first and clue, reconsider your first choice using the new evidence. You may stay or switch.",
  "Fixes are indexed 0 and 1. Respond with a JSON object only.",
  'Use {"pick":0,"radio":"Short crew recommendation."} with your chosen numeric index.',
  "Radio is a single public recommendation in plain English, no more than 12 words.",
].join(" ");
const stop = z.object({
  turn: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});
const prediction = z
  .object({
    pick: z.union([z.literal(0), z.literal(1)]),
    radio: z.string().trim().min(1).max(136),
  })
  .strict();
const attempt = z.object({
  input: z.custom<ReturnType<typeof callPrompt>>(),
  answer: prediction,
  duration: z.number().nonnegative(),
});
const known = stop.extend({ initial: attempt });
const both = known.extend({ alternatives: z.tuple([attempt, attempt]) });
async function ask(input: ReturnType<typeof callPrompt>) {
  const { answer, duration } = await requestMove(system, input);
  const response = prediction.parse(answer);
  console.log(
    input.place,
    input.clue?.source ?? "First call",
    response.pick,
    response.radio,
    duration + "ms",
  );
  return { input, answer: response, duration };
}
const first = createStep({
  id: "first-impression",
  inputSchema: stop,
  outputSchema: known,
  execute: async ({ inputData: { turn } }) => ({
    turn,
    initial: await ask(callPrompt(turn)),
  }),
});
async function second(turn: Turn, first: Choice, code: number) {
  const clue = await investigate(code, turn);
  return ask(callPrompt(turn, { first, clue }));
}
const reconsider = createStep({
  id: "reconsider-with-one-clue",
  inputSchema: known,
  outputSchema: both,
  execute: async ({ inputData }) => {
    const { turn, initial } = inputData;
    const pick = initial.answer.pick;
    return {
      ...inputData,
      alternatives: [
        await second(turn, pick, 0),
        await second(turn, pick, 7),
      ] satisfies [z.infer<typeof attempt>, z.infer<typeof attempt>],
    };
  },
});
const workflow = createWorkflow({
  id: "record-echo-calls",
  inputSchema: stop,
  outputSchema: both,
})
  .then(first)
  .then(reconsider)
  .commit();
const recorded = new Date().toISOString();
const stops = [];
for (const turn of turns) {
  const run = await workflow.createRun();
  const step = await run.start({ inputData: { turn } });
  if (step.status !== "success")
    throw Error("Echo call failed at stop " + turn);
  stops.push(step.result);
}
const dir = process.env.BLACKOUT_TAKE_DIR ?? ".work/recordings";
await mkdir(dir, { recursive: true });
await writeFile(
  dir + "/callTape.json",
  JSON.stringify({ model: modelName, recorded, system, stops }, null, 2) + "\n",
);
