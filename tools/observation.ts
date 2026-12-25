import { briefs, districtIds, districts } from "../game/catalog";
import { isBlackout } from "../game/blackouts";
import { latest, type Shift } from "../game/engine";
import type { RivalMove } from "../game/recording";
export function observation(state: Shift, moves: RivalMove[]) {
  const incident = state.incident;
  const open = new Set(state.discoveries.map((d) => d.node));
  const report = latest(state)!;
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
    trace: report.hops,
    history: moves.map((m) => ({
      kind: m.kind,
      node: m.node,
      penalty: m.penalty,
    })),
  };
}
