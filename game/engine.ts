import type { Contest } from "./blackouts";
import {
  limitMs,
  lossPerMinute,
  penaltyMs,
  type District,
  type Scenario,
} from "./catalog";
import { configuration, remaining, effectiveActions } from "../lab/store";
import type { Report } from "../lab/check";

export type Mode = "timed" | "practice";
export type Transport = "http" | "inline" | "local";
export type Phase = "waiting" | "checking" | "live" | "won" | "lost";
export type Move = { node: District | null; seat: number };
export type Turn = Move & {
  at: number; // simulated ms at the instant a responder committed
  penalty: number;
  progress: boolean;
  via: Transport;
  latency: number;
  report: Report;
};
export type Discovery = {
  seat: number;
  node: District;
  turn: number;
  at: number;
};
export type PathStep = {
  node: District;
  summary: string;
  passed: boolean;
  progress: boolean;
};
export type Rewind = {
  // Guided practice returns to the exact recorded decision.
  lesson?: number;
  setup: District[];
  test: number;
  original: PathStep[];
};
export type Shift = {
  rewind?: Rewind;
  contest?: Contest;
  incident: Scenario;
  mode: Mode;
  phase: Phase;
  pending: Move | null;
  turns: Turn[];
  discoveries: Discovery[];
  spent: number;
  changedAt: number;
};
export type Responder = {
  ready?: boolean;
  seat: number;
  focus: District | null;
  at: number;
  signal?: CrewSignal;
};
export const callTypes = ["check", "claim", "hold"] as const;
export type CallType = (typeof callTypes)[number];
export type CrewSignal = {
  kind: CallType;
  node: District;
  revision: number;
  at: number;
};

export function begin(incident: Scenario, mode: Mode, now: number): Shift {
  return {
    incident,
    mode,
    phase: "checking",
    pending: { seat: 0, node: null },
    turns: [],
    discoveries: [],
    spent: 0,
    changedAt: now,
  };
}
// A crew can assemble on a real room link before its first customer test.
// No timer or pending action exists until the host releases the incident.
export function assemble(state: Shift): Shift {
  if (
    state.turns.length ||
    state.phase !== "checking" ||
    (state.rewind &&
      (state.rewind.lesson === undefined ||
        state.mode !== "practice" ||
        state.contest))
  )
    throw Error("Only a fresh incident can wait for a crew.");
  return { ...state, phase: "waiting", pending: null };
}
export function launchCrew(state: Shift, now: number): Shift {
  if (state.phase !== "waiting") return state;
  return {
    ...state,
    phase: "checking",
    pending: { seat: 0, node: null },
    changedAt: now,
  };
}
export const finished = (s: Shift) => s.phase === "won" || s.phase === "lost";
export const latest = (s: Shift) => s.turns.at(-1)?.report;
export function elapsed(s: Shift, now: number) {
  const ticking = s.mode === "timed" && s.phase === "live";
  return Math.min(
    limitMs,
    s.spent + (ticking ? Math.max(0, now - s.changedAt) : 0),
  );
}
export function loss(ms: number) {
  return Math.round(
    (Math.min(limitMs, Math.max(0, ms)) * lossPerMinute) / 60_000,
  );
}
export const saved = (s: Shift) =>
  s.phase === "won" && s.mode === "timed" ? loss(limitMs) - loss(s.spent) : 0;
export const actions = (s: Shift) =>
  s.turns.flatMap((t) => (t.node ? [t.node] : []));
export function testActions(
  s: Shift,
  count = s.turns.length - 1,
  pending = false,
) {
  const list = [
    ...(s.rewind?.setup ?? []),
    ...actions(s).slice(0, Math.max(0, count)),
    ...(pending && s.pending?.node ? [s.pending.node] : []),
  ];
  return s.rewind ? effectiveActions(s.incident, list) : list;
}
export const pendingActions = (s: Shift) =>
  testActions(s, s.turns.length, true);
export function pathAfter(s: Shift, index = 0): PathStep[] {
  return s.turns.slice(index + 1).flatMap((t) =>
    t.node
      ? [
          {
            node: t.node,
            progress: t.progress,
            summary: t.report.summary,
            passed: t.report.passed,
          },
        ]
      : [],
  );
}

// A rewind starts a fresh, unranked room from a completed test. Never copy
// the source room ID, seat keys, clock, or event IDs into the new room.
export function rewind(s: Shift, index: number, now: number): Shift | null {
  if (
    !finished(s) ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index >= s.turns.length ||
    s.turns[index].report.passed
  )
    return null;
  return {
    ...begin(s.incident, "practice", now),
    rewind: {
      test: index + 1,
      setup: effectiveActions(s.incident, testActions(s, index)),
      original: pathAfter(s, index),
    },
  };
}
export const misses = (s: Shift) =>
  s.turns.filter((turn) => turn.penalty > 0).length;

export function expire(s: Shift, now: number): Shift {
  if (s.phase !== "live" || elapsed(s, now) < limitMs) return s;
  return { ...s, phase: "lost", spent: limitMs, changedAt: now };
}
// A stale order never fires on the next city state. Other members can inspect
// simultaneously without invalidating an order.
export function submit(
  s: Shift,
  node: District,
  seat: number,
  revision: number,
  now: number,
): Shift {
  if (s.phase !== "live" || revision !== s.turns.length) return s;
  const current = expire(s, now);
  if (finished(current)) return current;
  return {
    ...s,
    phase: "checking",
    pending: { node, seat },
    spent: elapsed(s, now),
    changedAt: now,
  };
}
export function inspect(
  s: Shift,
  node: District,
  seat: number,
  revision: number,
  now: number,
): Shift {
  if (s.phase !== "live" || revision !== s.turns.length) return s;
  const current = expire(s, now);
  if (
    finished(current) ||
    s.discoveries.some((d) => d.node === node && d.turn === revision)
  )
    return current;
  return {
    ...s,
    discoveries: [
      ...s.discoveries,
      { node, seat, turn: revision, at: elapsed(s, now) },
    ],
  };
}
// Only the verified probe can end an incident. A successful partial repair
// removes a fault even when the next service in the journey now fails.
export function settle(
  s: Shift,
  revision: number,
  report: Report,
  via: Transport,
  now: number,
): Shift {
  if (s.phase !== "checking" || !s.pending || s.turns.length !== revision)
    return s;
  const before = configuration(s.incident, testActions(s));
  const after = configuration(s.incident, pendingActions(s));
  const progress = remaining(after) < remaining(before);
  const penalty = s.pending.node && !progress && !report.passed ? penaltyMs : 0;
  const spent = Math.min(limitMs, s.spent + penalty);
  const turn: Turn = {
    ...s.pending,
    at: s.spent,
    penalty,
    progress,
    via,
    report,
    latency: Math.max(0, now - s.changedAt),
  };
  return {
    ...s,
    turns: [...s.turns, turn],
    pending: null,
    spent,
    changedAt: now,
    phase: report.passed ? "won" : spent >= limitMs ? "lost" : "live",
  };
}

export type Moment =
  | { kind: "test"; turn: Turn; index: number; at: number }
  | { kind: "inspect"; discovery: Discovery; index: number; at: number }
  | { kind: "timeout"; index: number; at: number };
export function timeline(s: Shift): Moment[] {
  const frames: Moment[] = [];
  s.turns.forEach((turn, index) => {
    frames.push({ kind: "test", turn, index, at: turn.at });
    for (const discovery of s.discoveries) {
      if (discovery.turn === index + 1)
        frames.push({ kind: "inspect", discovery, index, at: discovery.at });
    }
  });
  if (s.phase === "lost")
    frames.push({ kind: "timeout", index: s.turns.length - 1, at: limitMs });
  return frames;
}
