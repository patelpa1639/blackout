import {
  isCase,
  isChoice,
  isTurn,
  nextTurn,
  type Choice,
  type Turn,
} from "./calls";

const sailings = [
  "beacon",
  "tide",
  "breakwater",
  "pilots",
  "compass",
  "inlet",
  "ferry",
  "lantern",
];
export function sailingName(seed: number) {
  if (!isCase(seed)) throw Error("Unknown shipment");
  return sailings[seed];
}
export function parseSailing(name: string) {
  const seed = sailings.indexOf(name);
  return isCase(seed) ? seed : null;
}
export function callHash(seed: number) {
  const name = sailingName(seed);
  return seed ? "#call/" + name : "#call";
}
// Invitations get a fresh attempt even in a tab that just played the
// same case. After entry the normal #call address resumes on refresh.
export function orderInvite(seed: number) {
  return "#try/" + sailingName(seed);
}
export function parseOrderInvite(route: string) {
  if (!route.startsWith("try/")) return null;
  return parseSailing(route.slice(4));
}
export function parseShipment(route: string) {
  if (route === "call") return 0;
  if (!route.startsWith("call/")) return null;
  return parseSailing(route.slice(5));
}

export type Phase = "first" | "final" | "reveal" | "complete";
export type Progress = {
  seed: number;
  turn: Turn;
  phase: Phase;
  picks: Choice[];
};
export function initial(seed: number): Progress {
  if (!isCase(seed)) throw Error("Unknown shipment");
  return { seed, turn: 0, phase: "first", picks: [] };
}
export function choose(p: Progress, pick: Choice): Progress {
  if ((p.phase !== "first" && p.phase !== "final") || !isChoice(pick))
    throw Error("No open decision");
  return {
    ...p,
    phase: p.phase === "first" ? "final" : "reveal",
    picks: [...p.picks, pick],
  };
}
export function advance(p: Progress): Progress {
  if (p.phase !== "reveal") throw Error("Finish the vote first");
  const next = nextTurn(p.turn);
  return next === null
    ? { ...p, phase: "complete" }
    : { ...p, phase: "first", turn: next };
}
// Persist only the six picks, never forged results, HTML, or score data.
export function restore(seed: number, raw: string | null): Progress {
  const fresh = initial(seed);
  if (!raw || raw.length > 160) return fresh;
  try {
    const { seed: stored, turn, phase, picks } = JSON.parse(raw);
    if (
      stored !== seed ||
      !isTurn(turn) ||
      !Array.isArray(picks) ||
      !picks.every(isChoice)
    )
      return fresh;
    if (
      !["first", "final", "reveal", "complete"].includes(phase) ||
      (phase === "complete" && turn !== 2)
    )
      return fresh;
    if (
      picks.length !==
      turn * 2 + (phase === "first" ? 0 : phase === "final" ? 1 : 2)
    )
      return fresh;
    return { seed, turn, phase, picks };
  } catch {
    return fresh;
  }
}
