import { calls, turns, type Turn } from "../../game/calls";
import type { District } from "../../game/catalog";
import type { Report } from "../../lab/check";

// Map only the real stops reached so far. A player who chose a failed fix
// still sees the working branch carry the order to the next building.
export type Route = {
  id: string;
  hops: readonly { district: District }[];
  passed: boolean;
  cargo?: Turn;
};
export function callRoute(turn: Turn, passed: boolean): Route {
  return {
    id: "order-" + turn + (passed ? "-passed" : "-held"),
    hops: turns
      .slice(0, turn + 1)
      .map((i) => ({ district: calls[i].district })),
    passed,
    cargo: turn,
  };
}
export function reportRoute(report?: Report): Route | undefined {
  if (!report) return undefined;
  return {
    id: report.issue?.id || report.receipt || "",
    hops: report.hops,
    passed: report.passed,
  };
}
