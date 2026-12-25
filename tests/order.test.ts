import assert from "node:assert/strict";
import { test } from "node:test";
import { orderSteps } from "../game/order";
import { check } from "../lab/check";
import { priceCents, warehouseCount } from "../lab/store";

test("the order keeps the storefront's actual JSON and finds the repaired field", async () => {
  const before = await check("checkout", []);
  const after = await check("checkout", ["payments"]);
  const failed = orderSteps(before);
  assert.deepEqual(
    failed.map((row) => row.failed),
    [false, false, true],
  );
  const bad = failed.at(-1)!.hop.exchange!;
  assert.deepEqual(JSON.parse(bad.sent!), {
    ticket: "B-417",
    amount: priceCents,
  });
  assert.deepEqual(JSON.parse(bad.received), { error: "Missing amountCents" });
  const fixed = orderSteps(after, before);
  assert.deepEqual(
    fixed.map((row) => row.changed),
    ["same", "same", "different", "new"],
  );
  const good = fixed[2].hop.exchange!;
  assert.deepEqual(JSON.parse(good.sent!), {
    ticket: "B-417",
    amountCents: priceCents,
  });
  assert.deepEqual(JSON.parse(good.received), { charged: priceCents });
  assert.deepEqual(JSON.parse(fixed[3].hop.exchange!.received), {
    queued: true,
    ticket: "B-417",
  });
  assert.equal(fixed[3].before, undefined);
  assert(fixed.every((s) => !s.failed));
});

test("a successful HTTP response with zero warehouse stock is still a failed order", async () => {
  const first = await check("replica", []);
  const source = await check("replica", ["database"]);
  const final = await check("replica", ["database", "cache"]);
  const empty = orderSteps(source, first).at(-1)!;
  assert.equal(empty.failed, true);
  assert.equal(empty.hop.status, 200);
  assert.equal(empty.hop.exchange?.sent, undefined);
  assert.equal(JSON.parse(empty.hop.exchange!.received).available, 0);
  assert.equal(empty.changed, "same");
  const healthy = orderSteps(final, source);
  assert.equal(healthy[1].hop.status, 200);
  assert.equal(healthy[1].failed, false);
  assert.equal(
    JSON.parse(healthy[1].hop.exchange!.received).available,
    warehouseCount,
  );
  assert.equal(healthy[1].changed, "different");
  assert(!healthy.some((row) => row.hop.district === "database"));
});

test("old replays keep their observed result without reconstructing message bodies", async () => {
  const report = await check("midnight", []);
  const legacy = {
    ...report,
    hops: report.hops.map(({ exchange: _exchange, ...hop }) => hop),
  };
  const steps = orderSteps(legacy);
  assert.equal(steps.length, 1);
  assert(steps[0].failed);
  assert.equal(steps[0].hop.exchange, undefined);
  assert.equal(orderSteps(report, legacy)[0].changed, "same");
});
