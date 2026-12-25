import type { District } from "./catalog";
import type { GenericId } from "convex/values";

// Three inventory states (healthy, stale cache, stale replica + cache) and
// three independent failures give 24 configurations. Exclude the healthy one.
// Neutral call signs keep the cause out of the brief and the invitation.
export const blackouts = [
  "alder",
  "birch",
  "cedar",
  "drift",
  "elm",
  "fjord",
  "gale",
  "haze",
  "iris",
  "jade",
  "kelp",
  "lunar",
  "mist",
  "north",
  "opal",
  "pine",
  "quartz",
  "reef",
  "slate",
  "tide",
  "umber",
  "vale",
  "willow",
] as const;
export type Blackout = (typeof blackouts)[number];
export type BoardId = GenericId<"boards">;
export type Placement = { team: number; size: number; spent: number };
export type Lineup = { count: number; startsAt?: number };
export type Board = {
  day?: string;
  lineup?: Lineup;
  incident: Blackout;
  started: number;
  restored: number;
  best: Placement[];
  expires: number;
};
export type Contest = { id: BoardId; team: number };
export const maxLeaders = 8;
// The projector can show every crew in a group start. After this first
// group is released, later entrants and rematches can race the same times.
export const groupLimit = 8;
export const groupWaitMs = 180_000;
export const countdownMs = 5_000;
export function gathering(board?: Board | null) {
  return board?.started === 0 ? board.lineup : undefined;
}
export function accepting(lineup: Lineup, now: number) {
  return (
    lineup.count < groupLimit &&
    (lineup.startsAt === undefined || lineup.startsAt - now > countdownMs)
  );
}
export function rank(best: readonly Placement[], result: Placement) {
  return [...best, result]
    .sort((a, b) => a.spent - b.spent || a.team - b.team)
    .slice(0, maxLeaders);
}
export const isBlackout = (id: unknown): id is Blackout =>
  typeof id === "string" && blackouts.includes(id as Blackout);
export const codename = (value: Blackout) =>
  value[0].toUpperCase() + value.slice(1);
export type Failures = Record<District, boolean>;
export function failures(incident: Blackout): Failures {
  const n = blackouts.indexOf(incident) + 1;
  const services = Math.floor(n / 3);
  return {
    gateway: !!(services & 1),
    payments: !!(services & 2),
    workers: !!(services & 4),
    database: n % 3 === 2,
    cache: n % 3 !== 0,
  };
}
export function design(faults: Failures): Blackout | null {
  const n =
    (faults.gateway ? 3 : 0) +
    (faults.payments ? 6 : 0) +
    (faults.workers ? 12 : 0) +
    (faults.database ? 2 : faults.cache ? 1 : 0);
  return blackouts[n - 1] ?? null;
}
export const healthy: Failures = {
  gateway: false,
  payments: false,
  database: false,
  workers: false,
  cache: false,
};
export function toggle(faults: Failures, node: District): Failures {
  const next = { ...faults, [node]: !faults[node] };
  if (node === "database" && next.database) next.cache = true;
  if (node === "cache" && !next.cache) next.database = false;
  return next;
}
export const failureOptions: Record<District, { name: string; info: string }> =
  {
    gateway: {
      name: "Close the entrance",
      info: "The main store route stops accepting traffic.",
    },
    payments: {
      name: "Ship a bad release",
      info: "Checkout sends the wrong payment field.",
    },
    database: {
      name: "Delay stock updates",
      info: "The replica lags and the cache copies its empty count.",
    },
    workers: {
      name: "Stall dispatch",
      info: "Idle workers hold all eight database connections.",
    },
    cache: {
      name: "Empty the catalog",
      info: "A saved copy says the warehouse is empty.",
    },
  };
