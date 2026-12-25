import { v } from "convex/values";
import { paces, phases } from "../game/audience";
import { hop, report } from "./shapes";

export const pick = v.union(v.literal(0), v.literal(1));
export const stop = v.union(pick, v.literal(2));
export const pace = v.union(...paces.map((seconds) => v.literal(seconds)));
export const clue = v.object({ source: v.string(), detail: v.string() });
export const ballot = v.object({
  first: v.union(pick, v.null()),
  final: v.union(pick, v.null()),
});
const result = v.object({
  value: v.string(),
  title: v.string(),
  detail: v.string(),
  hops: v.array(hop),
  issue: report.fields.issue,
});
export const experiment = v.object({
  turn: stop,
  opening: hop,
  clue,
  instrument: hop,
  results: v.array(result),
  success: pick,
});
const totals = v.object({
  firstA: v.number(),
  firstB: v.number(),
  finalA: v.number(),
  finalB: v.number(),
  aToB: v.number(),
  bToA: v.number(),
  paired: v.number(),
});
// Only the fields declared here can appear in the shared room feed.
export const board = v.object({
  code: v.string(),
  phase: v.union(...phases.map((p) => v.literal(p))),
  turn: stop,
  seconds: pace,
  revision: v.number(),
  deadline: v.union(v.number(), v.null()),
  stalled: v.boolean(),
  clue: v.union(v.null(), clue),
  history: v.array(v.object({ test: experiment, totals })),
  previous: v.optional(
    v.array(v.object({ correct: v.number(), total: v.number() })),
  ),
});
export const room = board.extend({
  host: v.string(),
  seed: v.number(),
  expires: v.number(),
  attempt: v.number(),
});
export const answers = v.object({
  room: v.id("voteRooms"),
  key: v.string(),
  seat: v.number(),
  votes: v.array(ballot),
});
export const reference = { code: v.string() };
export const person = { ...reference, key: v.string() };
export const command = { ...person, revision: v.number() };
export const job = { id: v.id("voteRooms"), revision: v.number() };
export const privateState = v.object({
  host: v.boolean(),
  votes: v.union(v.array(ballot), v.null()),
});
