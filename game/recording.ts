import type { District, Scenario } from "./catalog";
import { recording } from "./echo";
import type { Shift } from "./engine";
export type RadioMove = {
  kind: "inspect" | "repair";
  node: District;
  radio: string;
};
export type RivalMove = RadioMove & {
  at: number;
  duration: number;
  penalty: number;
};
export type Recording = {
  model: string;
  recorded: string;
  incident: Scenario;
  moves: RivalMove[];
  solved: boolean;
  spent: number;
};
export type Race = Pick<Recording, "moves" | "solved" | "spent"> & {
  name: string;
  source: string;
};

export function challenge(shift: Shift): Race {
  const moves: RivalMove[] = [];
  shift.turns.forEach((t, index) => {
    if (t.node)
      moves.push({
        kind: "repair",
        node: t.node,
        radio: "",
        at: t.at,
        duration: 0,
        penalty: t.penalty,
      });
    for (const d of shift.discoveries.filter((d) => d.turn === index + 1)) {
      moves.push({
        kind: "inspect",
        node: d.node,
        radio: "",
        at: d.at,
        duration: 0,
        penalty: 0,
      });
    }
  });
  return {
    name: "Challenger",
    source: "Shared run",
    moves,
    spent: shift.spent,
    solved: shift.phase === "won",
  };
}

// A single, explicit head start. The recording itself keeps wall timings.
export const headStart = 20_000;
export const echoPace = (incident: Scenario) =>
  recording(incident).spent + headStart;

// The comparison omits inspections. Keep the original move numbers so each
// remaining repair can open the guide at its exact recorded decision.
export function repairDecisions(incident: Scenario, after: number) {
  return recording(incident).moves.flatMap((move, i) =>
    i >= after && move.kind === "repair"
      ? [{ step: i + 1, node: move.node }]
      : [],
  );
}

export function echo(incident: Scenario): Race {
  const take = recording(incident);
  return {
    name: "Echo",
    source: take.model,
    spent: echoPace(incident),
    moves: take.moves.map((m) => ({ ...m, at: m.at + headStart })),
    solved: take.solved,
  };
}
