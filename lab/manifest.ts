import { isCase, ticket, type Turn, type Clue } from "../game/calls";
import { priceCents, warehouseCount } from "./store";

// One synthetic manifest travels from the exchange to packing to dispatch.
// A branch owns its own copy, including payment IDs, lane occupants and order.
// No external service, real money, or customer account is involved.
type Lane = "bulk" | "idle" | "free" | typeof ticket;
type Payment = { key: string; amountCents: number };
export type Manifest = {
  ledger: Payment[];
  firstAttempt: "unknown" | "closed";
  acceptFirst: boolean;
  receipt: string | null;
  catalog: number;
  local: number;
  warehouseOnline: boolean;
  packed: boolean;
  lanes: Lane[];
};
export function shipment(code: number): Manifest {
  if (!isCase(code)) throw Error("Unknown shipment");
  return {
    ledger: [],
    firstAttempt: "unknown",
    acceptFirst: !(code & 1),
    receipt: null,
    catalog: 0,
    local: code & 2 ? warehouseCount : 0,
    warehouseOnline: !(code & 2),
    packed: false,
    lanes: Array<Lane>(8).fill(code & 4 ? "idle" : "bulk"),
  };
}
export function branch(m: Manifest): Manifest {
  return {
    ...m,
    ledger: m.ledger.map((item) => ({ ...item })),
    lanes: m.lanes.slice(),
  };
}
// Two IDs are enough for the scored game. The optional tap experiment
// can create up to seven new attempts after the first timeout.
export const paymentKeys = Object.freeze(
  Array.from({ length: 8 }, (_, i) => ticket + "-0" + (i + 1)),
);
export const [firstKey, secondKey] = paymentKeys;
export const orderRequest = { ticket, quantity: 1 };
export function payment(key: string) {
  return { ticket, key, amountCents: priceCents };
}
const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export const instruments = [
  "/ledger/" + ticket,
  "/inventory/health",
  "/lanes",
] as const;

// Read-only instruments feed the clue and the corresponding HTTP evidence.
export function measure(m: Manifest, turn: Turn) {
  if (turn === 0)
    return {
      firstAttempt: m.firstAttempt,
      charges: m.ledger.length,
      amountCents: m.ledger.reduce((n, p) => n + p.amountCents, 0),
    };
  if (turn === 1)
    return {
      localStock: m.local,
      warehouseReads: m.warehouseOnline ? "open" : "paused",
    };
  return {
    idle: m.lanes.filter((n) => n === "idle").length,
    activeBulk: m.lanes.filter((n) => n === "bulk").length,
    free: m.lanes.filter((n) => n === "free").length,
  };
}
export function money(cents: number) {
  return "$" + (cents / 100).toFixed(2);
}
export function clueFrom(reading: ReturnType<typeof measure>): Clue {
  if (reading.charges !== undefined) {
    if (reading.firstAttempt !== "closed")
      throw Error("Payment not yet attempted");
    return {
      source: "Payment ledger",
      detail:
        (reading.charges === 1
          ? "One $12.99 charge posted."
          : "No charge posted.") +
        " The first attempt is closed. Nothing is pending.",
    };
  }
  if (reading.localStock !== undefined) {
    return {
      source: "Stock audit",
      detail:
        "The local copy shows " +
        reading.localStock.toLocaleString("en-US") +
        " items. Warehouse reads are " +
        reading.warehouseReads +
        ".",
    };
  }
  return {
    source: "Lane monitor",
    detail:
      reading.idle === 8
        ? "All 8 connections are idle. No bulk jobs are running."
        : "All 8 lanes are running bulk jobs. No connections are idle.",
  };
}

// This handler receives Web Standard Requests in every runtime. The first
// attempt always times out. Even a lost reply can leave an actual debit.
// Reusing the original key cannot create a second debit. The risky button
// explicitly starts a different attempt with a new key.
export async function dispatch(
  m: Manifest,
  request: Request,
): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (request.method === "GET") {
    if (path === instruments[0]) return json(200, measure(m, 0));
    if (path === instruments[1]) return json(200, measure(m, 1));
    if (path === instruments[2]) return json(200, measure(m, 2));
    if (path === "/receipts/" + ticket) {
      const found = m.ledger.find((p) => p.key === firstKey);
      if (!found)
        return json(404, { error: "No receipt for the first attempt" });
      m.receipt = found.key;
      return json(200, {
        ticket,
        receipt: found.key,
        amountCents: found.amountCents,
      });
    }
    if (path === "/catalog") return json(200, { available: m.catalog });
  }
  if (request.method !== "POST")
    return json(404, { error: "Unknown endpoint" });
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (body?.ticket !== ticket) return json(400, { error: "Unknown order" });
  if (path === "/payments") {
    const key = body.key;
    if (
      typeof key !== "string" ||
      !paymentKeys.includes(key) ||
      body.amountCents !== priceCents
    )
      return json(400, { error: "Incorrect payment request" });
    const previous = m.ledger.find((p) => p.key === key);
    if (previous) {
      m.receipt = previous.key;
      return json(200, {
        ticket,
        receipt: key,
        amountCents: previous.amountCents,
      });
    }
    if (key === firstKey) {
      if (m.firstAttempt === "closed")
        return json(409, { error: "Attempt closed" });
      m.firstAttempt = "closed";
      if (m.acceptFirst) m.ledger.push({ key, amountCents: body.amountCents });
      return json(504, { error: "Payment timed out" });
    }
    if (m.firstAttempt !== "closed")
      return json(409, { error: "First attempt not closed" });
    m.ledger.push({ key, amountCents: body.amountCents });
    m.receipt = key;
    return json(201, { ticket, receipt: key, amountCents: body.amountCents });
  }
  if (!paidOnce(m))
    return json(409, { error: "Require exactly one paid receipt" });
  if (path === "/catalog/reload") {
    if (body.source === "local") m.catalog = m.local;
    else if (body.source === "warehouse") {
      if (!m.warehouseOnline)
        return json(503, { error: "Warehouse reads paused" });
      m.catalog = warehouseCount;
    } else return json(400, { error: "Unknown stock source" });
    return json(200, { source: body.source, available: m.catalog });
  }
  if (path === "/pack") {
    if (body.quantity !== 1) return json(400, { error: "Wrong quantity" });
    if (m.catalog !== warehouseCount)
      return json(409, { error: "Item unavailable" });
    m.packed = true;
    return json(200, { ticket, packed: 1 });
  }
  if (!m.packed) return json(409, { error: "Order not packed" });
  if (path === "/workers/restart" || path === "/bulk/pause") {
    const release = path === "/workers/restart" ? "idle" : "bulk";
    m.lanes = m.lanes.map((lane) => (lane === release ? "free" : lane));
    return json(200, measure(m, 2));
  }
  if (path === "/orders") {
    if (m.lanes.includes(ticket)) return json(200, { ticket, shipped: true });
    const slot = m.lanes.indexOf("free");
    if (slot === -1)
      return json(503, { error: "No free lane", occupied: m.lanes.length });
    m.lanes[slot] = ticket;
    return json(201, { ticket, shipped: true, lane: slot + 1 });
  }
  return json(404, { error: "Unknown endpoint" });
}
export function paidOnce(m: Manifest) {
  return (
    m.ledger.length === 1 &&
    m.ledger[0].amountCents === priceCents &&
    m.receipt === m.ledger[0].key
  );
}
