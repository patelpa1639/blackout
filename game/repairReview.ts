import { limitMs, type District, type Scenario } from "./catalog";
import { testActions, type Shift } from "./engine";
import { configuration, faults, repair, warehouseCount } from "../lab/store";

const stock = warehouseCount.toLocaleString("en-US");

// If time ran out, the last mistake can cost less than the full penalty.
export function appliedPenalty(turn: { at: number; penalty: number }) {
  return Math.min(turn.penalty, Math.max(0, limitMs - turn.at));
}

// Explain the state immediately before an ineffective repair. Only show this
// after the incident ends. The player may not have opened every service yet.
export function missedRepair(node: District, before: readonly District[]) {
  switch (node) {
    case "cache":
      return before.includes("database")
        ? "The source still showed zero. The cache saved another empty copy."
        : "The cache already held all " + stock + " items.";
    case "database":
      return before.includes("workers")
        ? "Changing the stock source did not free the workers’ connections."
        : "The stock source already showed all " + stock + " items.";
    case "workers":
      return "The workers had no connections to release.";
    case "gateway":
      return "The store entrance was already open.";
    case "payments":
      return "The payment service already used version 2.7.";
  }
}

export function missedTurn(state: Shift, index: number) {
  const turn = state.turns[index];
  if (!turn?.node || !turn.penalty) return null;
  const before = configuration(state.incident, testActions(state, index - 1));
  return missedRepair(turn.node, faults(before));
}

// A comparison can begin in the middle of a run. Current and original paths
// share only the starting configuration. Never infer either from the other.
export function repairNotes(
  incident: Scenario,
  nodes: readonly District[],
  setup: readonly District[] = [],
) {
  let city = configuration(incident, setup);
  return nodes.map((node) => {
    const before = faults(city);
    city = repair(city, node);
    return faults(city).length < before.length
      ? null
      : missedRepair(node, before);
  });
}
