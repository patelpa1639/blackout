import { isBlackout, failures } from "../game/blackouts";
import type { District, Scenario } from "../game/catalog";

// No real orders, accounts, or credentials. Every trial uses a new, isolated
// fixture. Business logic is shared by HTTP, offline practice and Daytona.
export const warehouseCount = 12_402;
export const priceCents = 1_299;
const poolSize = 8;
export type Configuration = {
  route: "main" | "standby";
  mainOpen: boolean;
  release: "2.7" | "2.8";
  usePrimary: boolean;
  replicaCount: number;
  cachedCount: number;
  held: number;
};
export function setup(incident: Scenario): Configuration {
  const stable: Configuration = {
    route: "main",
    mainOpen: true,
    release: "2.7",
    usePrimary: false,
    replicaCount: warehouseCount,
    cachedCount: warehouseCount,
    held: 0,
  };
  if (isBlackout(incident)) {
    const f = failures(incident);
    return {
      ...stable,
      mainOpen: !f.gateway,
      release: f.payments ? "2.8" : "2.7",
      replicaCount: f.database ? 0 : warehouseCount,
      cachedCount: f.cache ? 0 : warehouseCount,
      held: f.workers ? poolSize : 0,
    };
  }
  switch (incident) {
    case "checkout":
      return { ...stable, release: "2.8" };
    case "stock":
      return { ...stable, cachedCount: 0 };
    case "queue":
      return { ...stable, held: poolSize };
    case "detour":
      return { ...stable, mainOpen: false, release: "2.8" };
    case "replica":
      return { ...stable, replicaCount: 0, cachedCount: 0 };
    case "midnight":
      return { ...stable, mainOpen: false, release: "2.8", held: poolSize };
  }
}
export function readStock(c: Configuration) {
  return c.usePrimary ? warehouseCount : c.replicaCount;
}
export function routeOpen(c: Configuration) {
  return c.route === "standby" || c.mainOpen;
}
export function repair(c: Configuration, district: District): Configuration {
  switch (district) {
    case "gateway":
      return { ...c, route: "standby" };
    case "payments":
      return { ...c, release: "2.7" };
    case "workers":
      return { ...c, held: 0 };
    case "cache":
      return { ...c, cachedCount: readStock(c) };
    case "database":
      return { ...c, usePrimary: true };
  }
}
export function configuration(
  incident: Scenario,
  actions: readonly District[],
) {
  return actions.reduce(repair, setup(incident));
}

// Replays can themselves be rewound. Only carry changes that actually
// altered a service. Each of the five services can transition at most once.
// In particular, refreshing an empty cache *before* switching the database
// must not turn into a successful refresh when the history is shortened.
export function effectiveActions(
  incident: Scenario,
  history: readonly District[],
) {
  let state = setup(incident);
  const result: District[] = [];
  for (const node of history) {
    const next = repair(state, node);
    if (
      (Object.keys(next) as (keyof Configuration)[]).some(
        (key) => next[key] !== state[key],
      )
    ) {
      result.push(node);
      state = next;
    }
  }
  return result;
}

// Count invalid state, including faults hidden behind an earlier failure.
// Switching the source can make progress even before the cache is refilled.
// Follow the customer's path. The inventory source must be fixed before
// the cached copy. Scoring and incident reports use the same definition.
export function faults(c: Configuration): District[] {
  const result: District[] = [];
  if (!routeOpen(c)) result.push("gateway");
  if (readStock(c) !== warehouseCount) result.push("database");
  if (c.cachedCount !== warehouseCount) result.push("cache");
  if (c.release === "2.8") result.push("payments");
  if (c.held >= poolSize) result.push("workers");
  return result;
}
export function remaining(c: Configuration) {
  return faults(c).length;
}

type Stage = "entrance" | "catalog" | "charge" | "dispatch";
export type Hop = {
  stage: Stage;
  district: District;
  method: "GET" | "POST";
  path: string;
  status: number;
  detail: string;
  exchange?: { sent?: string; received: string };
};
export type CustomerResult = {
  hops: Hop[];
  error: Error | null;
  receipt: string;
  passed: boolean;
};
type Order = { ticket: string; total: number };

const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// Each call gets its own order book, charge list and bounded connection pool.
export function storefront(c: Configuration) {
  const orders = new Map<string, Order>();
  const charges = new Map<string, number>();
  const sessions = new Set(
    Array.from({ length: c.held }, (_, i) => "worker-" + i),
  );
  return async function handle(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    switch (request.method + " " + path) {
      case "GET /store":
        return routeOpen(c)
          ? respond(200, { open: true })
          : respond(503, { error: "Main route closed" });
      case "GET /catalog":
        return respond(200, {
          available: c.cachedCount,
          unitPriceCents: priceCents,
        });
      case "POST /payments": {
        const body = (await request.json()) as Record<string, unknown>;
        if (
          typeof body.amountCents !== "number" ||
          !Number.isSafeInteger(body.amountCents) ||
          body.amountCents <= 0
        )
          return respond(500, { error: "Missing amountCents" });
        if (typeof body.ticket !== "string")
          return respond(400, { error: "Missing ticket" });
        charges.set(body.ticket, body.amountCents);
        return respond(200, { charged: charges.get(body.ticket) });
      }
      case "POST /orders": {
        const order = (await request.json()) as Order;
        if (
          charges.get(order.ticket) !== order.total ||
          !charges.has(order.ticket)
        )
          return respond(409, { error: "Charge mismatch" });
        if (sessions.size >= poolSize)
          return respond(503, { error: "No free database connection" });
        sessions.add(order.ticket);
        try {
          orders.set(order.ticket, order);
          return respond(201, {
            queued: orders.has(order.ticket),
            ticket: order.ticket,
          });
        } finally {
          sessions.delete(order.ticket);
        }
      }
      default:
        return respond(404, { error: "Unknown route" });
    }
  };
}

export class CustomerError extends Error {
  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

// A successful status is insufficient. Check each response body, including an
// HTTP 200 catalog with no items. Never contact a merchant or payment provider.
export async function purchase(c: Configuration): Promise<CustomerResult> {
  const handle = storefront(c);
  const hops: Hop[] = [];
  async function send(
    stage: Stage,
    district: District,
    path: string,
    data?: object,
  ) {
    const method = data ? "POST" : "GET";
    // The only bodies are created here by this synthetic customer and the
    // four isolated handlers above. Never copy a room request or its headers.
    const sent = data ? JSON.stringify(data) : undefined;
    const response = await handle(
      new Request("https://fixture.invalid" + path, {
        method,
        ...(sent
          ? {
              body: sent,
              headers: { "Content-Type": "application/json" },
            }
          : {}),
      }),
    );
    const received = await response.text();
    const payload = JSON.parse(received) as Record<string, unknown>;
    const hop: Hop = {
      stage,
      district,
      method,
      path,
      status: response.status,
      detail: String(payload.error ?? ""),
      exchange: sent ? { sent, received } : { received },
    };
    hops.push(hop);
    return { payload, hop };
  }
  const ticket = "B-417";
  try {
    const store = await send("entrance", "gateway", "/store");
    if (store.payload.open !== true)
      throw new CustomerError("RouteUnavailable", store.hop.detail);
    store.hop.detail = "Store reachable";
    const items = await send("catalog", "cache", "/catalog");
    items.hop.detail = String(items.payload.available) + " available";
    if (items.payload.available !== warehouseCount)
      throw new CustomerError(
        "StockMismatch",
        "Expected " + warehouseCount + " items, got " + items.payload.available,
      );
    const total = Number(items.payload.unitPriceCents);
    const requestBody =
      c.release === "2.8"
        ? { ticket, amount: total }
        : { ticket, amountCents: total };
    const charge = await send("charge", "payments", "/payments", requestBody);
    if (charge.payload.charged !== priceCents)
      throw new CustomerError(
        "PaymentContractError",
        charge.hop.detail || "Charge amount mismatch",
      );
    charge.hop.detail = "$12.99 accepted";
    const order = await send("dispatch", "workers", "/orders", {
      ticket,
      total,
    });
    if (order.payload.queued !== true || order.payload.ticket !== ticket)
      throw new CustomerError(
        "DispatchBlocked",
        order.hop.detail || "Order missing from dispatch",
      );
    order.hop.detail = ticket + " queued";
    return { passed: true, hops, error: null, receipt: ticket };
  } catch (error) {
    if (!(error instanceof CustomerError)) throw error;
    return { passed: false, hops, error, receipt: "" };
  }
}
