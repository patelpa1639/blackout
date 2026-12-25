import { blackouts, isBlackout, codename, type Blackout } from "./blackouts";
// Public scenario briefs. The working configuration and probe implementations live in lab/.
export const districtIds = [
  "gateway",
  "payments",
  "database",
  "workers",
  "cache",
] as const;
export type District = (typeof districtIds)[number];
export const districts = {
  gateway: {
    name: "Gateway",
    role: "Routes shoppers to the store",
    building: "Beacon Tower",
    action: "Switch route",
    effect: "Move incoming traffic to the standby entrance.",
    voice: ["switch route", "reroute traffic", "switch gateway"],
  },
  payments: {
    name: "Payments",
    role: "Charges the order total",
    building: "Exchange",
    action: "Roll back payments",
    effect: "Restore the previous payment release.",
    voice: [
      "roll back payments",
      "rollback payments",
      "roll back the last deployment",
      "roll back",
    ],
  },
  database: {
    name: "Database",
    role: "Stores inventory and orders",
    building: "City Archive",
    action: "Read from primary",
    effect: "Read stock directly from the main database.",
    voice: ["read from primary", "switch database", "use primary"],
  },
  workers: {
    name: "Workers",
    role: "Send paid orders to the docks",
    building: "Freight Terminal",
    action: "Restart workers",
    effect: "Close idle sessions and reconnect the dispatch crew.",
    voice: ["restart workers", "restart the workers", "restart dispatch"],
  },
  cache: {
    name: "Cache",
    role: "Keeps a fast copy of the catalog",
    building: "Market Hall",
    action: "Refresh cache",
    effect: "Replace the saved catalog with a fresh database read.",
    voice: [
      "refresh cache",
      "clear cache",
      "purge catalog cache",
      "flush cache",
    ],
  },
} as const satisfies Record<
  District,
  {
    name: string;
    role: string;
    building: string;
    action: string;
    effect: string;
    voice: readonly string[];
  }
>;
export const incidentIds = [
  "checkout",
  "stock",
  "queue",
  "detour",
  "replica",
  "midnight",
] as const;
export type Incident = (typeof incidentIds)[number];
const campaign = {
  checkout: {
    title: "Checkout crash",
    level: "Start here",
    alert: "Every payment fails at checkout.",
    goal: "Get a $12.99 purchase through.",
    tip: "Follow the failed payment to the release that changed it.",
  },
  stock: {
    title: "Ghost shelves",
    level: "Easy",
    alert: "Shoppers see an empty store. The warehouse is full.",
    goal: "Get the catalog to show actual stock.",
    tip: "Compare saved inventory with the live count.",
  },
  queue: {
    title: "Stalled parcels",
    level: "Medium",
    alert: "Customers paid. Nothing has left the docks.",
    goal: "Get a paid order into dispatch.",
    tip: "Find out who holds the database connections.",
  },
  detour: {
    title: "Broken bridge",
    level: "Medium",
    alert: "The store has gone dark during a release.",
    goal: "Reopen the store and complete checkout.",
    tip: "Watch for another failure after traffic returns.",
  },
  replica: {
    title: "Afterimage",
    level: "Hard",
    alert: "The store keeps showing yesterday’s empty shelves.",
    goal: "Serve the current warehouse count.",
    tip: "Fix the source before you replace its copy.",
  },
  midnight: {
    title: "Midnight rush",
    level: "Expert",
    alert: "The night shift has lost contact with the store.",
    goal: "Get one order from the entrance to the docks.",
    tip: "Follow one customer all the way through. Each repair can reveal another fault.",
  },
} as const satisfies Record<
  Incident,
  { title: string; level: string; alert: string; goal: string; tip: string }
>;
export type Scenario = Incident | Blackout;
type Brief = {
  title: string;
  level: string;
  alert: string;
  goal: string;
  tip: string;
};
export const briefs: Record<Scenario, Brief> = {
  ...campaign,
  ...(Object.fromEntries(
    blackouts.map((code) => [
      code,
      {
        title: codename(code) + " outage",
        level: "Custom",
        alert:
          "An order failed. Service reports are hidden until your crew inspects them.",
        goal: "Find every fault and get a paid order to the docks.",
        tip: "Follow the order trace. Inspect the districts and compare their readings before you act.",
      },
    ]),
  ) as Record<Blackout, Brief>),
};
export function isScenario(value: unknown): value is Scenario {
  return isIncident(value) || isBlackout(value);
}
export function isIncident(value: unknown): value is Incident {
  return typeof value === "string" && incidentIds.includes(value as Incident);
}
export function isDistrict(value: unknown): value is District {
  return typeof value === "string" && districtIds.includes(value as District);
}
export const callsigns = ["Kite", "Fox", "Lynx", "Owl"] as const;
export const limitMs = 300_000;
export const penaltyMs = 30_000;
export const lossPerMinute = 10_000;
export const slotCount = callsigns.length;

// At most nine ineffective repairs and five useful ones can precede a win.
// A tenth ineffective repair ends a drill even if time is paused in practice.
export const maxActions =
  districtIds.length + Math.ceil(limitMs / penaltyMs) - 1;
