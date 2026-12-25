import assert from "node:assert/strict";
import { test } from "node:test";
import { callCount } from "../game/calls";
import { parseSailing, sailingName } from "../game/shipment";
import {
  matchesOrder,
  orderPath,
  proofOf,
  reproduceOrder,
  serveOrder,
  type OrderProof,
} from "../lab/order";
import { bundle, parsePlan, runLocal } from "../tools/sandbox/runner";

const origin = "https://example.test";
test("HTTP replays are anonymous and reproduce both branches of every sailing", async () => {
  for (let seed = 0; seed < callCount; seed++) {
    const name = sailingName(seed);
    assert.equal(parseSailing(name), seed);
    assert.equal(orderPath(seed), "/order/" + name);
    const response = await serveOrder(
      new Request(origin + orderPath(seed), {
        headers: {
          cookie: "player=private",
          authorization: "Bearer room_secret",
        },
      }),
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type")!, /application\/json/);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert(
      !response.headers.has("set-cookie") &&
        !response.headers.has("access-control-allow-credentials"),
    );
    const raw = await response.text();
    assert(!/private|room_secret|"totals"|"ballots"|"room"|"voter"/.test(raw));
    const actual = JSON.parse(raw);
    const replay = await reproduceOrder(seed);
    assert(matchesOrder(replay, actual));
    assert(!matchesOrder(replay, replay));
    assert.deepEqual(parsePlan(["order", name]), { order: seed });
  }
});
test("the order endpoint and CLI only accept a single named fixture", async () => {
  for (const path of [
    "/order/",
    "/order/abc",
    "/trial/beacon",
    "/order/tide/0",
    "/order/0",
    "/order/tide?room=anything",
    "/order/BEACON",
    "/order/%62eacon",
  ]) {
    const response = await serveOrder(new Request(origin + path));
    assert.equal(response.status, 400);
  }
  assert.equal(
    (await serveOrder(new Request(origin + "/order/tide", { method: "POST" })))
      .status,
    400,
  );
  assert.throws(() => orderPath(-1));
  assert.throws(() => orderPath(callCount));
  assert.throws(() => proofOf(0, []));
  assert.throws(() => parsePlan(["order", "beacon", "checkout"]));
  assert.throws(() => parsePlan(["order", "ferry?extra"]));
  assert.deepEqual(parsePlan(["order"]), { order: null });
});
test("comparison treats field order as incidental and checks raw replies, prompts and new event IDs", async () => {
  const original = await reproduceOrder(0);
  const second = await reproduceOrder(0);
  const sorted = JSON.parse(
    JSON.stringify(second, (_, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).reverse())
        : v,
    ),
  );
  assert(matchesOrder(original, sorted));
  const change = (f: (p: OrderProof) => void) => {
    const modified = structuredClone(second);
    f(modified);
    assert(!matchesOrder(original, modified));
  };
  change(
    (p) =>
      (p.stops[0].test.results[1].issue!.id =
        original.stops[0].test.results[1].issue!.id),
  );
  change(
    (p) =>
      (p.stops[0].test.results[1].issue!.id =
        p.stops[1].test.results[0].issue!.id),
  );
  change((p) => (p.stops[0].test.results[1].issue!.fingerprint = "other"));
  change((p) => (p.stops[1].test.results[0].issue = null));
  change((p) => (p.stops[1].echo.final.input.report = "changed"));
  change((p) => (p.stops[2].test.results[1].hops[0].exchange!.received = "{}"));
  change((p) => (p.stops[2].echo.initial.answer.pick = 0));
  change((p) => p.stops.reverse());
  assert(!matchesOrder(original, await reproduceOrder(1)));
  for (const junk of [null, "", 0, {}, { stops: [1, 2, 3] }])
    assert(!matchesOrder(original, junk));
});
test("an isolated Node process compares all eight HTTP orders against fresh local runs", async () => {
  const bytes = await bundle(parsePlan(["order"]));
  assert(!bytes.includes("DAYTONA_API_KEY"));
  assert(!bytes.includes(process.cwd()));
  const log = await runLocal(bytes);
  assert.match(
    log,
    /48 outcomes matched · 24 fresh Sentry events per run · 8\/8 orders delivered/,
  );
  assert.match(log, /\$25.98 · Sentry payments\/DuplicateCharge/);
  assert.match(log, /Echo \(recorded\) A → A · Passed B/);
});
