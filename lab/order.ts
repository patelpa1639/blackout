import { choices, isChoice, ticket, turns } from "../game/calls";
import { callRecording, echoCalls } from "../game/echoCalls";
import { parseSailing, sailingName } from "../game/shipment";
import { testBoth, type CallTest } from "./calls";

export function orderPath(seed: number) {
  return "/order/" + sailingName(seed);
}

// Input is limited to the three tests. Never serialize a player, a vote
// summary, the live room or an authentication token into a public replay.
export function proofOf(seed: number, tests: CallTest[]) {
  if (tests.length !== turns.length) throw Error("Incomplete order");
  return {
    format: "blackout/order/1",
    ticket,
    sailing: sailingName(seed),
    recording: callRecording,
    stops: turns.map((turn) => {
      const test = tests[turn];
      if (test.turn !== turn || !isChoice(test.success))
        throw Error("Invalid order sequence");
      return { test, echo: echoCalls(turn, test.clue) };
    }),
  };
}
export type OrderProof = ReturnType<typeof proofOf>;

export async function reproduceOrder(seed: number) {
  return proofOf(seed, await Promise.all(turns.map((t) => testBoth(seed, t))));
}

// Convex may sort object fields. Array order, raw request and response
// bodies, Sentry fingerprints and every AI input and output must match.
// Only the individual Sentry IDs should change in an independent rerun.
function normalize(proof: OrderProof, seen: Set<string>) {
  if (proof.stops.length !== 3) throw Error("Incomplete order");
  const stops = proof.stops.map((stop, turn) => {
    const { test } = stop;
    if (
      test.turn !== turn ||
      !isChoice(test.success) ||
      test.results.length !== 2
    )
      throw Error("Invalid stop");
    const results = choices.map((i) => {
      const result = test.results[i];
      if (i === test.success) {
        if (result.issue !== null) throw Error("Unexpected Sentry event");
        return result;
      }
      const issue = result.issue;
      if (
        !issue ||
        typeof issue.id !== "string" ||
        !/^[a-f0-9]{32}$/.test(issue.id) ||
        seen.has(issue.id)
      )
        throw Error("Missing or reused Sentry event");
      seen.add(issue.id);
      return { ...result, issue: { ...issue, id: null } };
    });
    return { ...stop, test: { ...test, results } };
  });
  return JSON.stringify({ ...proof, stops }, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value,
  );
}
export function matchesOrder(original: OrderProof, rerun: unknown) {
  const seen = new Set<string>();
  try {
    return normalize(original, seen) === normalize(rerun as OrderProof, seen);
  } catch {
    return false;
  }
}

// No database, player code, external destination or arbitrary request body.
// There are exactly eight synthetic cases. A fresh run gets fresh event IDs.
export async function serveOrder(request: Request) {
  const { pathname, search } = new URL(request.url);
  const seed = pathname.startsWith("/order/")
    ? parseSailing(pathname.slice(7))
    : null;
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  if (request.method !== "GET" || seed === null || search)
    return new Response("Unknown test order", { status: 400, headers });
  return new Response(JSON.stringify(await reproduceOrder(seed), null, 2), {
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}
