import { blackouts } from "../game/blackouts";
import { v } from "convex/values";
import { districtIds, incidentIds } from "../game/catalog";
import { callTypes } from "../game/engine";

export const node = v.union(...districtIds.map((n) => v.literal(n)));
export const custom = v.union(...blackouts.map((n) => v.literal(n)));
export const incident = v.union(
  ...[...incidentIds, ...blackouts].map((n) => v.literal(n)),
);
export const board = v.object({
  day: v.optional(v.string()),
  lineup: v.optional(
    v.object({
      count: v.number(),
      startsAt: v.optional(v.number()),
    }),
  ),
  incident: custom,
  started: v.number(),
  restored: v.number(),
  expires: v.number(),
  best: v.array(
    v.object({ team: v.number(), size: v.number(), spent: v.number() }),
  ),
});
export const mode = v.union(v.literal("timed"), v.literal("practice"));
const reading = v.object({
  status: v.union(v.literal("down"), v.literal("warning"), v.literal("ok")),
  summary: v.string(),
  metric: v.string(),
  detail: v.string(),
});
export const hop = v.object({
  stage: v.union(
    v.literal("entrance"),
    v.literal("catalog"),
    v.literal("charge"),
    v.literal("dispatch"),
  ),
  district: node,
  method: v.union(v.literal("GET"), v.literal("POST")),
  path: v.string(),
  status: v.number(),
  detail: v.string(),
  // Only the fixture's own messages belong here. Earlier saved rooms
  // contain the outcome only and stay playable until they expire.
  exchange: v.optional(
    v.object({ sent: v.optional(v.string()), received: v.string() }),
  ),
});
export const report = v.object({
  passed: v.boolean(),
  receipt: v.string(),
  summary: v.string(),
  hops: v.array(hop),
  issue: v.union(
    v.null(),
    v.object({
      id: v.string(),
      type: v.string(),
      message: v.string(),
      release: v.string(),
      fingerprint: v.string(),
      trail: v.array(v.string()),
    }),
  ),
  readings: v.object({
    gateway: reading,
    payments: reading,
    workers: reading,
    database: reading,
    cache: reading,
  }),
});
const move = { seat: v.number(), node: v.union(v.null(), node) };
export const via = v.union(
  v.literal("http"),
  v.literal("inline"),
  v.literal("local"),
);
export const checkpoint = {
  setup: v.array(node),
  test: v.number(),
  original: v.array(
    v.object({
      node,
      progress: v.boolean(),
      passed: v.boolean(),
      summary: v.string(),
    }),
  ),
};
export const shift = v.object({
  contest: v.optional(v.object({ id: v.id("boards"), team: v.number() })),
  rewind: v.optional(
    v.object({ ...checkpoint, lesson: v.optional(v.number()) }),
  ),
  incident,
  mode,
  phase: v.union(
    v.literal("waiting"),
    v.literal("checking"),
    v.literal("live"),
    v.literal("won"),
    v.literal("lost"),
  ),
  pending: v.union(v.null(), v.object(move)),
  turns: v.array(
    v.object({
      ...move,
      at: v.number(),
      penalty: v.number(),
      progress: v.boolean(),
      via,
      latency: v.number(),
      report,
    }),
  ),
  discoveries: v.array(
    v.object({ seat: v.number(), node, turn: v.number(), at: v.number() }),
  ),
  spent: v.number(),
  changedAt: v.number(),
});
export const callType = v.union(...callTypes.map((kind) => v.literal(kind)));
export const responder = {
  signal: v.optional(
    v.object({
      kind: callType,
      node,
      revision: v.number(),
      at: v.number(),
    }),
  ),
  ready: v.optional(v.boolean()),
  seat: v.number(),
  focus: v.union(v.null(), node),
  at: v.number(),
};
export const job = { id: v.id("shifts"), revision: v.number() };
