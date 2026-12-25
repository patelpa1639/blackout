// Generate an auditable rival run against the same evidence the player sees.
// This workflow runs at recording time. Public games never call a private model.
import { writeFile, mkdir } from "node:fs/promises";
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import {
  briefs,
  districtIds,
  districts,
  incidentIds,
  isIncident,
  limitMs,
  type Incident,
} from "../game/catalog";
import {
  begin,
  inspect,
  submit,
  settle,
  latest,
  pendingActions,
  type Shift,
} from "../game/engine";
import type { Recording, RivalMove } from "../game/recording";
import { check } from "../lab/check";

const model = process.env.BLACKOUT_MODEL;
const base = process.env.BLACKOUT_MODEL_URL;
if (!model || !base)
  throw new Error(
    "Configure BLACKOUT_MODEL and BLACKOUT_MODEL_URL for an OpenAI-compatible local endpoint.",
  );
const url = new URL(base.replace(/\/$/, "") + "/chat/completions");
if (
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
  !["http:", "https:"].includes(url.protocol)
)
  throw Error("Use a loopback model gateway.");
const modelName = model;
const command = z
  .object({
    kind: z.enum(["inspect", "repair"]),
    node: z.enum(districtIds),
    radio: z.string().min(1).max(144),
  })
  .strict();
const frame = z.object({
  incident: z.enum(incidentIds),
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
    const { state, incident, moves } = inputData;
    const report = latest(state)!;
    const open = new Set(
      moves.filter((m) => m.kind === "inspect").map((m) => m.node),
    );
    const board = districtIds.map((node) => ({
      node,
      status: report.readings[node].status,
      job: districts[node].role,
      ...(open.has(node)
        ? {
            report: report.readings[node].detail,
            repair: districts[node].action + ". " + districts[node].effect,
          }
        : {}),
    }));
    const input = {
      incident: briefs[incident].alert,
      goal: briefs[incident].goal,
      board,
      trace: report.hops,
      history: moves.map((m) => ({
        kind: m.kind,
        node: m.node,
        penalty: m.penalty,
      })),
    };
    const start = performance.now();
    const result = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(135000),
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.BLACKOUT_MODEL_KEY
          ? { Authorization: "Bearer " + process.env.BLACKOUT_MODEL_KEY }
          : {}),
      },
      body: JSON.stringify({
        model: modelName,
        temperature: 0,
        max_tokens: 192,
        stream: false,
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
    });
    if (!result.ok) throw Error("Model returned HTTP " + result.status);
    const data = await result.json();
    const duration = Math.round(performance.now() - start);
    if (data.model !== modelName) throw Error("Unexpected model identifier");
    const text = String(data.choices[0].message.content)
      .trim()
      .replace(/^\x60\x60\x60(?:json)?\s*/, "")
      .replace(/\s*\x60\x60\x60$/, "");
    const move = command.parse(JSON.parse(text));
    if (move.kind === "repair" && !open.has(move.node))
      throw Error("Inspection required before a repair.");
    return { ...inputData, move, duration };
  },
});
const apply = createStep({
  id: "test-echo-move",
  inputSchema: choice,
  outputSchema: frame,
  execute: async ({ inputData }) => {
    const { state, move, duration, incident, moves } = inputData;
    const at = state.spent + duration;
    if (at >= limitMs) throw Error("Model exceeded the drill clock.");
    const now = state.changedAt + duration;
    let next: Shift;
    if (move.kind === "inspect") {
      next = {
        ...inspect(state, move.node, 0, state.turns.length, now),
        spent: at,
        changedAt: now,
      };
    } else {
      const p = submit(state, move.node, 0, state.turns.length, now);
      const report = await check(incident, pendingActions(p));
      next = settle(p, p.turns.length, report, "local", now);
    }
    const beat = { ...move, duration, at, penalty: next.spent - at };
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

async function record(incident: Incident) {
  const recorded = new Date().toISOString();
  let state = settle(
    begin(incident, "timed", 0),
    0,
    await check(incident, []),
    "local",
    0,
  );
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
const requests = process.argv.slice(2);
for (const incident of requests.length ? requests : incidentIds) {
  if (!isIncident(incident)) throw Error("Unknown drill.");
  await record(incident);
}
