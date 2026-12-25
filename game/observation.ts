import {
  briefs,
  districtIds,
  districts,
  type Scenario,
  type District,
} from "./catalog";
import { isBlackout } from "./blackouts";
import { latest, type Shift } from "./engine";
import type { Report } from "../lab/check";
import type { RivalMove } from "./recording";
export function observation(state: Shift, moves: RivalMove[]) {
  return view(
    state.incident,
    latest(state)!,
    new Set(state.discoveries.map((d) => d.node)),
    moves,
  );
}

// The guide holds a finished run. Rebuild the input for one decision using
// only earlier moves and the customer test that preceded the decision.
export function beforeDecision(state: Shift, earlier: readonly RivalMove[]) {
  const open = new Set<District>();
  let test = 0;
  for (const move of earlier) {
    if (move.kind === "inspect") open.add(move.node);
    else test++;
  }
  return {
    test,
    input: view(state.incident, state.turns[test].report, open, earlier),
  };
}

function view(
  incident: Scenario,
  report: Report,
  open: Set<District>,
  moves: readonly RivalMove[],
) {
  const board = districtIds.map((node) => ({
    node,
    // Custom cases hide the same unopened reports from players and Echo.
    status:
      isBlackout(incident) && !open.has(node)
        ? "unknown"
        : report.readings[node].status,
    job: districts[node].role,
    ...(open.has(node)
      ? {
          report: report.readings[node].detail,
          repair: districts[node].action + ". " + districts[node].effect,
        }
      : {}),
  }));
  return {
    incident: briefs[incident].alert,
    goal: briefs[incident].goal,
    board,
    // Keep the original recording protocol even when the evidence viewer
    // learns to display more diagnostic material.
    trace: report.hops.map(({ exchange: _exchange, ...hop }) => hop),
    history: moves.map((m) => ({
      kind: m.kind,
      node: m.node,
      penalty: m.penalty,
    })),
  };
}
