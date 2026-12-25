import { priceCents, warehouseCount, type Hop } from "../lab/store";
import type { Report } from "../lab/check";

const count = (value: number) => value.toLocaleString("en-US");
const checks: Record<Hop["stage"], string> = {
  entrance: "The store must accept shoppers before they can check stock.",
  catalog:
    "HTTP 200 means the catalog replied. Its count must match the " +
    count(warehouseCount) +
    " items in the warehouse.",
  charge:
    "The terminal reads amountCents. It must charge exactly " +
    count(priceCents) +
    " cents.",
  dispatch:
    "The queue must accept the paid order and return the same ticket, B-417.",
};

// Show only observed steps. An earlier order may have stopped before this
// service. Never label an unattempted request as a failed one.
export function orderSteps(report: Report, previous?: Report) {
  return report.hops.map((hop, i) => {
    const before = previous?.hops.find((h) => h.stage === hop.stage);
    const failed = !report.passed && i === report.hops.length - 1;
    const changed = !previous
      ? null
      : !before
        ? "new"
        : before.status !== hop.status ||
            before.detail !== hop.detail ||
            (before.exchange &&
              hop.exchange &&
              (before.exchange.sent !== hop.exchange.sent ||
                before.exchange.received !== hop.exchange.received))
          ? "different"
          : "same";
    return { hop, failed, changed, before, check: checks[hop.stage] };
  });
}
