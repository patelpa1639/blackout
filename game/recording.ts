import { type District, type Incident } from "./catalog";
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
  incident: Incident;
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

import checkout from "./echo/checkout.json";
import stock from "./echo/stock.json";
import queue from "./echo/queue.json";
import detour from "./echo/detour.json";
import replica from "./echo/replica.json";
import midnight from "./echo/midnight.json";

// A single, explicit head start. The recording itself keeps wall timings.
export const headStart = 20_000;
const takes = { checkout, stock, queue, detour, replica, midnight };
export function echo(incident: Incident): Race {
  const take = takes[incident] as Recording;
  return {
    name: "Echo",
    source: take.model,
    spent: take.spent + headStart,
    moves: take.moves.map((m) => ({ ...m, at: m.at + headStart })),
    solved: take.solved,
  };
}
