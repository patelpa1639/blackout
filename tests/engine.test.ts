import { test } from "node:test";
import assert from "node:assert/strict";
import {
  districtIds,
  incidentIds,
  limitMs,
  penaltyMs,
  type District,
  type Incident,
} from "../game/catalog";
import {
  configuration,
  remaining,
  purchase,
  setup,
  repair,
  storefront,
} from "../lab/store";
import { check } from "../lab/check";
import {
  actions,
  begin,
  elapsed,
  expire,
  inspect,
  latest,
  loss,
  pendingActions,
  saved,
  settle,
  submit,
  timeline,
  type Shift,
} from "../game/engine";

const paths: Record<Incident, District[]> = {
  checkout: ["payments"],
  stock: ["cache"],
  queue: ["workers"],
  detour: ["gateway", "payments"],
  replica: ["database", "cache"],
  midnight: ["gateway", "payments", "workers"],
};
async function resolve(s: Shift, now: number) {
  return settle(
    s,
    s.turns.length,
    await check(s.incident, pendingActions(s)),
    "local",
    now,
  );
}
for (const incident of incidentIds) {
  test(
    incident + " proves a complete journey with real response bodies",
    async () => {
      let s = await resolve(begin(incident, "timed", 0), 100);
      assert.equal(s.phase, "live");
      const initial = latest(s)!;
      assert.equal(initial.passed, false);
      assert.match(initial.issue!.id, /^[a-f0-9]{32}$/);
      assert.equal(initial.issue!.trail.length, initial.hops.length);
      assert.equal(
        initial.issue!.fingerprint.split("/")[0],
        initial.hops.at(-1)?.district,
      );
      for (const node of paths[incident]) {
        s = inspect(s, node, 1, s.turns.length, s.changedAt + 1000);
        s = submit(s, node, 1, s.turns.length, s.changedAt + 1500);
        assert.equal(s.phase, "checking");
        s = await resolve(s, s.changedAt + 2000);
        assert.ok(s.turns.at(-1)?.progress);
        assert.equal(s.turns.at(-1)?.penalty, 0);
      }
      assert.equal(s.phase, "won");
      assert.deepEqual(actions(s), paths[incident]);
      assert.equal(s.spent, 1500 * paths[incident].length);
      const final = latest(s)!;
      assert.equal(final.passed, true);
      assert.equal(final.issue, null);
      assert.deepEqual(
        final.hops.map((h) => h.status),
        [200, 200, 200, 201],
      );
      assert.equal(final.hops[3].detail, final.receipt + " queued");
      assert.ok(Object.values(final.readings).every((r) => r.status === "ok"));
      assert.equal(timeline(s).length, paths[incident].length * 2 + 1);
      assert.equal(saved(s) + loss(s.spent), 50000);
      assert.equal(submit(s, "payments", 0, s.turns.length, 1_000_000), s);
      assert.equal(expire(s, 1_000_000), s);
    },
  );
}
test("every reachable configuration agrees with the executable purchase", async () => {
  for (const incident of incidentIds) {
    const seen = new Set<string>();
    const configs = [setup(incident)];
    while (configs.length) {
      const c = configs.pop()!;
      const id = JSON.stringify(c);
      if (seen.has(id)) continue;
      seen.add(id);
      const result = await purchase(c);
      assert.equal(result.passed, remaining(c) === 0, id);
      for (const node of districtIds) {
        const next = repair(c, node);
        assert.ok(remaining(next) <= remaining(c));
        configs.push(next);
      }
    }
    assert.ok(seen.size >= 2);
  }
});
test("HTTP 200 is not a pass. Correct the read source, then refresh", async () => {
  const stale = await check("replica", ["cache"]);
  assert.equal(stale.hops.at(-1)?.status, 200);
  assert.equal(stale.issue?.type, "StockMismatch");
  assert.equal(stale.passed, false);
  assert.equal((await check("replica", ["cache", "database"])).passed, false);
  assert.equal((await check("replica", ["database", "cache"])).passed, true);
});
test("the order book rejects unpaid orders and does not share charges", async () => {
  const a = storefront(configuration("checkout", ["payments"])),
    b = storefront(configuration("checkout", ["payments"]));
  const send = (path: string, body: object) =>
    new Request("https://fixture.invalid/" + path, {
      method: "POST",
      body: JSON.stringify(body),
    });
  assert.equal(
    (await a(send("payments", { ticket: "A", amountCents: 12 }))).status,
    200,
  );
  assert.equal(
    (await b(send("orders", { ticket: "A", total: 12 }))).status,
    409,
  );
  assert.equal(
    (await a(send("orders", { ticket: "A", total: 11 }))).status,
    409,
  );
  assert.equal(
    (await a(send("orders", { ticket: "A", total: 12 }))).status,
    201,
  );
});
test("one committed move locks the round, clocks pause for probes", async () => {
  const s = await resolve(begin("checkout", "timed", 100), 1000);
  const pending = submit(s, "cache", 0, 1, 1100);
  assert.equal(submit(pending, "payments", 1, 1, 1500), pending);
  assert.equal(elapsed(pending, 999900), 100);
  const next = await resolve(pending, 3000);
  assert.equal(next.spent, penaltyMs + 100);
  assert.equal(submit(next, "payments", 1, 1, 4000), next);
  assert.equal(elapsed(next, 0), penaltyMs + 100);
  assert.equal(settle(next, 1, latest(next)!, "local", 4000), next);
  const even = await resolve(submit(next, "payments", 0, 2, 3500), 1000000);
  assert.equal(even.spent, penaltyMs + 600);
  assert.equal(even.phase, "won");
});
test("the exact deadline loses, the millisecond before counts", async () => {
  const s = await resolve(begin("checkout", "timed", 0), 100);
  assert.equal(submit(s, "payments", 0, 1, limitMs + 100).phase, "lost");
  const p = submit(s, "payments", 0, 1, limitMs + 99);
  assert.equal((await resolve(p, limitMs + 2000)).phase, "won");
  const wrong = await resolve(
    submit(s, "gateway", 0, 1, limitMs - 1000),
    limitMs + 10,
  );
  assert.equal(wrong.phase, "lost");
  assert.equal(wrong.spent, limitMs);
});
test("practice has no wall-clock cost and caps attempts", async () => {
  let s = await resolve(begin("checkout", "practice", 0), 1);
  assert.equal(expire(s, 1e9), s);
  for (let i = 0; i < 10; i++)
    s = await resolve(
      submit(s, "gateway", 0, s.turns.length, 1e9 + i),
      1e9 + i,
    );
  assert.equal(s.phase, "lost");
  assert.equal(s.spent, limitMs);
  assert.equal(timeline(s).at(-1)?.kind, "timeout");
});
test("parallel probes have private Sentry scopes and no outbound transport", async () => {
  const original = globalThis.fetch;
  let outbound = 0;
  globalThis.fetch = async () => {
    outbound++;
    throw Error("unexpected fetch");
  };
  try {
    const reports = await Promise.all(
      Array.from({ length: 48 }, (_, i) =>
        check(incidentIds[i % incidentIds.length], []),
      ),
    );
    assert.equal(new Set(reports.map((r) => r.issue?.id)).size, 48);
    for (const r of reports)
      assert.deepEqual(
        r.issue?.trail,
        r.hops.map((h) => h.method + " " + h.path + " · " + h.status),
      );
    assert.equal(outbound, 0);
  } finally {
    globalThis.fetch = original;
  }
});
