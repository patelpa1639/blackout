import { districtIds, type District } from "../../game/catalog";
import { type Failures } from "../../game/blackouts";
import type { Moment } from "../../game/engine";
import type { Report, Signal } from "../../lab/check";

export type Signals = Record<District, Signal | "unknown">;
// In a crew challenge the order trace is available immediately, but a
// district's diagnosis must be discovered. Replays reveal clues in order.
export function statusMap(
  report: Report | undefined,
  draft: Failures | null,
  visible: Moment[] | null,
  selected: District | null,
): Signals {
  return Object.fromEntries(
    districtIds.map((id) => {
      if (draft) return [id, draft[id] ? "down" : "ok"];
      if (
        visible &&
        selected !== id &&
        !visible.some((event) =>
          event.kind === "inspect"
            ? event.discovery.node === id
            : event.kind === "test" && event.turn.node === id,
        )
      )
        return [id, "unknown"];
      return [id, report?.readings[id].status ?? "ok"];
    }),
  ) as Signals;
}
