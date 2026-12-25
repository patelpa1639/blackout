// Packed as one CommonJS file. No package installation, credentials, or
// network calls outside this loopback listener are needed in the sandbox.
import { createServer } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";
import {
  districtIds,
  incidentIds,
  isIncident,
  type District,
  type Incident,
  type Scenario,
} from "../../game/catalog";
import { blackouts, failures } from "../../game/blackouts";
import { serveTrial } from "../../lab/http";
import { serveOrder } from "../../lab/order";
import { checkOrders } from "./order";
import { trialPath } from "../../lab/path";
import type { Report } from "../../lab/check";
import type { Plan } from "./runner";

declare const __BLACKOUT_PLAN__: Plan;
const plan = __BLACKOUT_PLAN__;
const presets: Record<Incident, District[]> = {
  checkout: ["payments"],
  stock: ["cache"],
  queue: ["workers"],
  detour: ["gateway", "payments"],
  replica: ["database", "cache"],
  midnight: ["gateway", "payments", "workers"],
};
function recovery(id: Scenario): District[] {
  if (isIncident(id)) return presets[id];
  const missing = failures(id);
  return districtIds.filter((d) => missing[d]);
}
async function run() {
  const server = createServer(async (req, res) => {
    try {
      const serve = "order" in plan ? serveOrder : serveTrial;
      const test = await serve(
        new Request("http://127.0.0.1" + req.url, { method: req.method }),
      );
      res.writeHead(test.status, Object.fromEntries(test.headers));
      res.end(await test.text());
    } catch {
      res.writeHead(500);
      res.end("Local fixture failed");
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  const origin = "http://127.0.0.1:" + address.port;
  try {
    if ("order" in plan) return await checkOrders(origin, plan.order);
    const cases: Scenario[] = plan.incident
      ? [plan.incident]
      : [...incidentIds, ...blackouts];
    let trials = 0,
      delivered = 0;
    for (const id of cases) {
      const route: District[] = plan.moves ?? recovery(id);
      const statuses: number[] = [];
      let last: Report | undefined;
      for (let n = 0; n <= route.length; n++) {
        const response: Response = await fetch(
          origin + trialPath(id, route.slice(0, n)),
          { redirect: "error", signal: AbortSignal.timeout(5000) },
        );
        const report = (await response.json()) as Report;
        const hop = report.hops.at(-1)!;
        assert.equal(response.status, hop.status);
        if (report.passed) {
          assert.equal(report.receipt, "B-417");
          assert.deepEqual(
            report.hops.map((h) => h.status),
            [200, 200, 200, 201],
          );
          assert.equal(report.issue, null);
        } else {
          assert(report.issue?.id);
          assert.equal(report.issue.trail.length, report.hops.length);
        }
        if (plan.moves === null)
          assert.equal(report.passed, n === route.length);
        statuses.push(hop.status);
        trials++;
        if (plan.incident) {
          console.log(
            "Test " +
              (n + 1) +
              " · " +
              (n ? route[n - 1] : "initial") +
              " · " +
              report.summary,
          );
          for (const h of report.hops)
            console.log(
              "  " +
                h.status +
                " " +
                h.method +
                " " +
                h.path +
                " · " +
                h.detail,
            );
          if (report.issue)
            console.log(
              "  Sentry · " +
                report.issue.fingerprint +
                " · " +
                report.issue.message,
            );
        }
        last = report;
      }
      if (last?.passed) delivered++;
      if (!plan.incident)
        console.log(
          id.padEnd(11) + statuses.join(" → ") + " · " + last?.receipt,
        );
    }
    console.log(
      trials +
        (trials === 1 ? " HTTP check · " : " HTTP checks · ") +
        delivered +
        "/" +
        cases.length +
        (cases.length === 1 ? " order delivered" : " orders delivered"),
    );
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
void run().catch((e) => {
  console.error(e instanceof Error ? e.message : "Reproduction failed");
  process.exitCode = 1;
});
