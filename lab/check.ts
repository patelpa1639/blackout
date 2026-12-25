import type { District, Scenario } from "../game/catalog";
import {
  configuration,
  purchase,
  readStock,
  routeOpen,
  warehouseCount,
  type Configuration,
  type Hop,
} from "./store";
import { captureFailure, type IncidentEvent } from "./sentry";

export type Signal = "down" | "warning" | "ok";
export type Reading = {
  status: Signal;
  summary: string;
  metric: string;
  detail: string;
};
export type Report = {
  passed: boolean;
  receipt: string;
  summary: string;
  hops: Hop[];
  issue: IncidentEvent | null;
  readings: Record<District, Reading>;
};

const number = (value: number) => value.toLocaleString("en-US");
function readings(
  c: Configuration,
  hops: Hop[],
  passed: boolean,
): Report["readings"] {
  const stop = passed ? null : hops.at(-1)?.stage;
  const route = routeOpen(c);
  const stock = readStock(c);
  const lag = stock !== warehouseCount;
  const blocked = c.held >= 8;
  const wrong = c.release === "2.8";
  const empty = c.cachedCount !== warehouseCount;
  return {
    gateway: {
      status: !route ? "down" : !passed ? "warning" : "ok",
      summary: !route
        ? "Entrance closed"
        : !passed
          ? "Customer path interrupted"
          : "All routes open",
      metric: c.route === "main" ? "Main route" : "Standby route",
      detail: !route
        ? "The main entrance is closed for maintenance. The standby entrance is accepting traffic."
        : stop === "charge"
          ? "Shoppers can enter the store. Payments rejects the total at checkout."
          : stop === "catalog"
            ? "The store is open, but the catalog returned no stock. Compare the cache with the database."
            : stop === "dispatch"
              ? "Payment succeeded. The dispatch request failed while saving the order."
              : "A paid test order reached the docks.",
    },
    payments: {
      status: stop === "charge" ? "down" : wrong ? "warning" : "ok",
      summary: wrong ? "Payment format changed" : "Correct payment format",
      metric: "Release v" + c.release,
      detail: wrong
        ? "The new release sends “amount”. The terminal still expects “amountCents”, as sent by v2.7."
        : "This version sends the total in cents. The terminal accepts that format.",
    },
    database: {
      status: lag ? "warning" : blocked ? "warning" : "ok",
      summary: lag
        ? "Inventory copy is behind"
        : blocked
          ? "No free connections"
          : "Inventory in sync",
      metric: blocked ? "8 of 8 in use" : number(stock) + " items",
      detail: lag
        ? "The primary holds 12,402 items. The read replica still shows zero. Cache refreshes use that replica."
        : blocked
          ? "All eight database connections belong to idle dispatch workers. The database itself is responding."
          : c.usePrimary
            ? "Reads now use the main database. The cache holds its previous copy until the next refresh."
            : "Both the main database and its read replica report 12,402 items in stock.",
    },
    workers: {
      status: stop === "dispatch" ? "down" : blocked ? "warning" : "ok",
      summary: blocked ? "Idle sessions stuck open" : "Dispatch crew ready",
      metric: c.held + " idle sessions",
      detail: blocked
        ? "Workers finished their last jobs but kept every connection open. A restart releases their sessions."
        : "Workers close each session after use. New orders can enter the dispatch queue.",
    },
    cache: {
      status: stop === "catalog" ? "down" : empty ? "warning" : "ok",
      summary: empty ? "Empty catalog served" : "Catalog stocked",
      metric: number(c.cachedCount) + " cached",
      detail: empty
        ? lag
          ? "The cache saved an empty snapshot. Its database source still reports zero. Fix the source first."
          : "The saved catalog is empty. The database now reports 12,402 items. The next automatic refresh is four hours away."
        : "The cached catalog matches the warehouse count.",
    },
  };
}
export async function check(
  incident: Scenario,
  actions: readonly District[],
): Promise<Report> {
  const config = configuration(incident, actions);
  const result = await purchase(config);
  const { hops, receipt, passed, error } = result;
  const status = readings(config, hops, passed);
  const failed = hops.at(-1)!;
  const release =
    failed.district === "payments"
      ? "payments@" + config.release
      : "meridian@1.0";
  const issue = error ? await captureFailure(error, hops, release) : null;
  return {
    passed,
    receipt,
    hops,
    issue,
    summary: passed
      ? "Order " + receipt + " reached dispatch."
      : status[failed.district].summary,
    readings: status,
  };
}
