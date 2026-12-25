import {
  districtIds,
  isDistrict,
  isScenario,
  limitMs,
  maxActions,
} from "../game/catalog";
import { finished, type Shift } from "../game/engine";
import { read, write } from "./storage";

// These are tab-local snapshots, never accepted as inputs by a shared room.
// A stale or interrupted save must not leave the app stuck waiting for a test.
function valid(s: Shift | null): s is Shift {
  if (
    !s ||
    !isScenario(s.incident) ||
    s.contest ||
    !["timed", "practice"].includes(s.mode) ||
    !["live", "checking", "won", "lost"].includes(s.phase) ||
    !Number.isFinite(s.changedAt) ||
    !Number.isFinite(s.spent) ||
    s.spent < 0 ||
    s.spent > limitMs ||
    !Array.isArray(s.turns) ||
    s.turns.length > maxActions + 1 ||
    !Array.isArray(s.discoveries) ||
    !s.discoveries.every(
      (d) =>
        d?.seat === 0 &&
        isDistrict(d.node) &&
        Number.isFinite(d.at) &&
        Number.isInteger(d.turn) &&
        d.turn >= 1 &&
        d.turn <= s.turns.length,
    )
  )
    return false;
  if (s.phase === "checking") {
    if (
      s.pending?.seat !== 0 ||
      (s.turns.length ? !isDistrict(s.pending.node) : s.pending.node !== null)
    )
      return false;
  } else if (s.pending !== null || !s.turns.length) return false;
  if (
    s.rewind &&
    (s.mode !== "practice" ||
      !Number.isSafeInteger(s.rewind.test) ||
      s.rewind.test < 1 ||
      (s.rewind.lesson !== undefined &&
        (!Number.isSafeInteger(s.rewind.lesson) || s.rewind.lesson < 0)) ||
      !Array.isArray(s.rewind.setup) ||
      !s.rewind.setup.every(isDistrict) ||
      !Array.isArray(s.rewind.original) ||
      !s.rewind.original.every(
        (step) =>
          isDistrict(step?.node) &&
          typeof step.summary === "string" &&
          typeof step.progress === "boolean" &&
          typeof step.passed === "boolean",
      ))
  )
    return false;
  return s.turns.every(
    (t, i) =>
      t?.seat === 0 &&
      (i ? isDistrict(t.node) : t.node === null) &&
      t.via === "local" &&
      Number.isFinite(t.at) &&
      Number.isFinite(t.penalty) &&
      Number.isFinite(t.latency) &&
      typeof t.progress === "boolean" &&
      t.report?.passed === (s.phase === "won" && i === s.turns.length - 1) &&
      typeof t.report.summary === "string" &&
      Array.isArray(t.report.hops) &&
      t.report.hops.length > 0 &&
      t.report.hops.length <= 4 &&
      t.report.hops.every(
        (h) =>
          isDistrict(h?.district) &&
          Number.isInteger(h.status) &&
          typeof h.detail === "string" &&
          typeof h.path === "string" &&
          (h.method === "GET" || h.method === "POST") &&
          ["entrance", "catalog", "charge", "dispatch"].includes(h.stage) &&
          (h.exchange === undefined ||
            (typeof h.exchange?.received === "string" &&
              (h.exchange.sent === undefined ||
                typeof h.exchange.sent === "string"))),
      ) &&
      (t.report.issue === null ||
        (typeof t.report.issue?.id === "string" &&
          typeof t.report.issue.message === "string" &&
          typeof t.report.issue.type === "string" &&
          typeof t.report.issue.release === "string" &&
          typeof t.report.issue.fingerprint === "string" &&
          Array.isArray(t.report.issue.trail) &&
          t.report.issue.trail.every(
            (message) => typeof message === "string",
          ))) &&
      districtIds.every((node) => {
        const value = t.report.readings?.[node];
        return (
          typeof value?.summary === "string" &&
          typeof value.metric === "string" &&
          typeof value.detail === "string" &&
          ["down", "ok", "warning"].includes(value.status)
        );
      }),
  );
}

export function loadSolo(): Shift | null {
  try {
    const state = JSON.parse(read("solo", true) ?? "null");
    return valid(state) ? state : null;
  } catch {
    return null;
  }
}

type Parent = { state: Shift; echo: boolean };
const key = "solo-parents";
const maxParents = 12;
function parents(): Parent[] {
  try {
    const list = JSON.parse(read(key, true) ?? "[]");
    if (
      Array.isArray(list) &&
      list.length <= maxParents &&
      list.every(
        (p) =>
          typeof p?.echo === "boolean" && valid(p.state) && finished(p.state),
      )
    )
      return list;
  } catch {
    // The current game remains valid even if its history cannot be read.
  }
  return [];
}

export const soloHash = (echo: boolean) => (echo ? "#solo?echo" : "#solo");
export function parentHash() {
  const last = parents().at(-1);
  return last ? soloHash(last.echo) : null;
}
export function saveParent(state: Shift, echo: boolean) {
  const stack =
    state.rewind && state.rewind.lesson === undefined ? parents() : [];
  // Preserve the first scored run even through long chains of practice.
  if (stack.length === maxParents) stack.splice(1, 1);
  stack.push({ state, echo });
  write(key, JSON.stringify(stack), true);
}
export function restoreParent() {
  const stack = parents();
  const last = stack.pop();
  if (!last) return false;
  write("solo", JSON.stringify(last.state), true);
  write(key, JSON.stringify(stack), true);
  return true;
}
