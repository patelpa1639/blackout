import {
  limitMs,
  lossPerMinute,
  penaltyMs,
  type District,
  type Incident,
} from "./catalog";
import { configuration, remaining } from "../lab/store";
import type { Report } from "../lab/check";

export type Mode = "timed" | "practice";
export type Transport = "http" | "inline" | "local";
export type Phase = "checking" | "live" | "won" | "lost";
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
export type Shift = {
  incident: Incident;
  mode: Mode;
  phase: Phase;
  pending: Move | null;
  turns: Turn[];
  discoveries: Discovery[];
  spent: number;
  changedAt: number;
};
export type Responder = { seat: number; focus: District | null; at: number };

export function begin(incident: Incident, mode: Mode, now: number): Shift {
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
  s.phase === "won" ? loss(limitMs) - loss(s.spent) : 0;
export const actions = (s: Shift) =>
  s.turns.flatMap((t) => (t.node ? [t.node] : []));
export const pendingActions = (s: Shift) => [
  ...actions(s),
  ...(s.pending?.node ? [s.pending.node] : []),
];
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
  const before = configuration(s.incident, actions(s));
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
