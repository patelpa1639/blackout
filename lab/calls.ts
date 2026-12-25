import {
  calls,
  choices,
  isCase,
  isTurn,
  ticket,
  turns,
  type Choice,
  type Clue,
  type Pair,
  type Turn,
} from "../game/calls";
import {
  branch,
  clueFrom,
  dispatch,
  firstKey,
  instruments,
  money,
  orderRequest,
  paidOnce,
  payment,
  secondKey,
  shipment,
  type Manifest,
  type measure,
} from "./manifest";
import { captureFailure, type IncidentEvent } from "./sentry";
import { priceCents, warehouseCount, type Hop } from "./store";

export type Result = {
  value: string;
  title: string;
  detail: string;
  hops: Hop[];
  issue: IncidentEvent | null;
};
export type CallTest = {
  turn: Turn;
  opening: Hop;
  clue: Clue;
  instrument: Hop;
  results: Pair<Result>;
  success: Choice;
};

type Data = Record<string, unknown>;
export function wire(m: Manifest, turn: Turn, hops: Hop[]) {
  return async function send(path: string, body?: Data) {
    const method = body ? "POST" : "GET";
    const sent = body ? JSON.stringify(body) : null;
    const response = await dispatch(
      m,
      new Request("https://drill.invalid" + path, {
        method,
        body: sent,
        headers: sent ? { "content-type": "application/json" } : {},
      }),
    );
    const received = await response.text();
    const data = JSON.parse(received) as Data;
    hops.push({
      stage: (["charge", "catalog", "dispatch"] as const)[turn],
      district: calls[turn].district,
      method,
      path,
      status: response.status,
      detail: String(data.error ?? (response.ok ? "OK" : "Failed")),
      exchange: sent ? { sent, received } : { received },
    });
    return { status: response.status, data };
  };
}
async function open(m: Manifest, turn: Turn) {
  const trace: Hop[] = [];
  const send = wire(m, turn, trace);
  if (turn === 0) await send("/payments", payment(firstKey));
  else if (turn === 1) await send("/catalog");
  else await send("/orders", orderRequest);
  const { data } = await send(instruments[turn]);
  return {
    opening: trace[0],
    instrument: trace[1],
    clue: clueFrom(data as ReturnType<typeof measure>),
  };
}

function outcome(value: string, title: string, detail: string, error?: string) {
  return { value, title, detail, error: error || null };
}
async function tryFix(m: Manifest, turn: Turn, pick: Choice, hops: Hop[]) {
  const send = wire(m, turn, hops);
  if (turn === 0) {
    if (pick === 0) await send("/receipts/" + ticket);
    else await send("/payments", payment(secondKey));
    const { data: ledger } = await send(instruments[0]);
    const cost = money(Number(ledger.amountCents));
    if (
      ledger.charges === 1 &&
      ledger.amountCents === priceCents &&
      paidOnce(m)
    )
      return outcome(
        cost,
        "Paid once",
        pick === 0
          ? "The first charge went through. Its receipt was waiting."
          : "The first attempt closed unpaid. The new charge produced one receipt.",
      );
    if (Number(ledger.charges) > 1)
      return outcome(
        cost,
        "Charged twice",
        "The first charge went through. A new payment charged the customer again.",
        "DuplicateCharge",
      );
    return outcome(
      cost,
      "Still unpaid",
      "The first attempt closed unpaid. There was no receipt to find.",
      "MissingPayment",
    );
  }
  if (turn === 1) {
    const refresh = await send("/catalog/reload", {
      ticket,
      source: pick === 0 ? "local" : "warehouse",
    });
    const { data } = await send("/catalog");
    const attempt = await send("/pack", orderRequest);
    const stock = Number(data.available).toLocaleString("en-US");
    if (
      attempt.status === 200 &&
      attempt.data.packed === 1 &&
      m.packed &&
      data.available === warehouseCount
    )
      return outcome(
        stock,
        "Order packed",
        pick === 0
          ? "The nearby copy held the right count. Packing could start."
          : "The original count replaced a stale copy. Packing could start.",
      );
    if (refresh.status === 503)
      return outcome(
        stock,
        "Source offline",
        "Warehouse reads were paused. The empty catalog stayed empty.",
        "WarehousePaused",
      );
    return outcome(
      stock,
      "Still empty",
      "The request returned 200 OK, but the copy still said zero. Packing failed.",
      "StaleInventory",
    );
  }
  const release = await send(pick === 0 ? "/workers/restart" : "/bulk/pause", {
    ticket,
  });
  const attempt = await send("/orders", orderRequest);
  const shipped =
    attempt.status === 201 &&
    attempt.data.ticket === ticket &&
    attempt.data.shipped === true &&
    paidOnce(m) &&
    m.packed &&
    m.lanes.filter((n) => n === ticket).length === 1;
  if (shipped)
    return outcome(
      "1 shipped",
      "Order on board",
      pick === 0
        ? "Restarting cleared the idle connections. A lane took the order."
        : "Pausing the large shipments freed a lane for this order.",
    );
  return outcome(
    "0 shipped",
    "Still blocked",
    release.data.activeBulk
      ? "All eight bulk jobs resumed after the restart. No lane opened."
      : "No bulk jobs were running. Idle connections still held every lane.",
    "DispatchBlocked",
  );
}
async function compare(m: Manifest, turn: Turn) {
  const tests = await Promise.all(
    choices.map(async (pick) => {
      const copy = branch(m);
      const hops: Hop[] = [];
      const check = await tryFix(copy, turn, pick, hops);
      return { copy, hops, check };
    }),
  );
  const passing = choices.filter((n) => tests[n].check.error === null);
  if (passing.length !== 1)
    throw Error("Shipment has no unique working branch");
  return { tests, success: passing[0] };
}

// Recreate prior repairs from the seed, never from a client's idea of a win.
// Even after a miss we continue with the branch that actually passed.
async function reach(code: number, turn: Turn) {
  if (!isTurn(turn)) throw Error("Unknown stop");
  let m = shipment(code);
  for (const before of turns) {
    if (before === turn) break;
    await open(m, before);
    const { tests, success } = await compare(m, before);
    m = tests[success].copy;
  }
  return { m, ...(await open(m, turn)) };
}
export async function investigate(code: number, turn: Turn): Promise<Clue> {
  return (await reach(code, turn)).clue;
}
export async function testBoth(code: number, turn: Turn): Promise<CallTest> {
  const { m, opening, instrument, clue } = await reach(code, turn);
  const { tests, success } = await compare(m, turn);
  async function result(n: Choice): Promise<Result> {
    const { hops, check } = tests[n];
    const { error, ...description } = check;
    const issue = error
      ? await captureFailure(
          Object.assign(new Error(check.detail), { name: error }),
          [opening, instrument, ...hops],
          "blackout-calls@1",
        )
      : null;
    return { ...description, hops, issue };
  }
  const results = await Promise.all([result(0), result(1)]);
  return { turn, opening, instrument, clue, results, success };
}

export type TrialOutcome = Omit<Result, "issue"> & { passed: boolean };
export type Experiment = {
  tests: Pair<CallTest>;
  retry: Pair<TrialOutcome> | null;
};

// This extra control is available only after the scored decisions. The two
// buttons in the game and the recorded model's options stay identical.
async function repeatFirst(code: number): Promise<TrialOutcome> {
  const { m } = await reach(code, 0);
  const hops: Hop[] = [];
  const send = wire(m, 0, hops);
  const retry = await send("/payments", payment(firstKey));
  const ledger = await send(instruments[0]);
  const paid = paidOnce(m);
  if (
    retry.status !== (paid ? 200 : 409) ||
    ledger.data.charges !== Number(paid)
  )
    throw Error("Unexpected repeat payment");
  return {
    hops,
    value: money(Number(ledger.data.amountCents)),
    title: paid ? "Receipt returned" : "Still unpaid",
    detail: paid
      ? "The store knew this ID and returned its receipt. It took no new payment."
      : "The store closed this unpaid attempt. It rejected the old ID and took no payment.",
    passed: paid,
  };
}

export function checkOpposites(original: CallTest, other: CallTest) {
  const { opening } = original;
  if (
    original.turn !== other.turn ||
    original.clue.detail === other.clue.detail ||
    other.success === original.success ||
    opening.status !== other.opening.status ||
    opening.path !== other.opening.path ||
    opening.method !== other.opening.method ||
    opening.exchange?.sent !== other.opening.exchange?.sent ||
    opening.exchange?.received !== other.opening.exchange?.received
  )
    throw Error("Mismatched starting conditions");
}

// Each stop owns one bit. Flip just that condition. Earlier stops and the
// initial response at this stop must agree. Neither run changes the score.
export async function experiment(
  code: number,
  original: CallTest,
): Promise<Experiment> {
  const { turn } = original;
  if (!isCase(code) || !isTurn(turn)) throw Error("Unknown experiment");
  const changed = code ^ (1 << turn);
  const other = await testBoth(changed, turn);
  checkOpposites(original, other);
  return {
    tests: [original, other],
    retry:
      turn === 0
        ? await Promise.all([repeatFirst(code), repeatFirst(changed)])
        : null,
  };
}
