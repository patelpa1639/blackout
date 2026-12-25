import assert from "node:assert/strict";
import {
  callCount,
  calls,
  choices,
  letter,
  ticket,
  turns,
} from "../../game/calls";
import { matchesOrder, orderPath, reproduceOrder } from "../../lab/order";
import { priceCents, warehouseCount } from "../../lab/store";

export async function checkOrders(origin: string, order: number | null) {
  const seeds =
    order === null ? Array.from({ length: callCount }, (_, i) => i) : [order];
  for (const seed of seeds) {
    const response = await fetch(origin + orderPath(seed), {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    const proof = await reproduceOrder(seed);
    assert(
      matchesOrder(proof, await response.json()),
      "Independent runs differ",
    );
    console.log(ticket + " · " + proof.sailing);
    for (const turn of turns) {
      const { test, echo } = proof.stops[turn];
      const { success, results, clue } = test;
      const last = results[success].hops.at(-1)!;
      const body = JSON.parse(last.exchange!.received);
      if (turn === 0) {
        assert.equal(body.amountCents, priceCents);
        assert.equal(body.charges, 1);
      } else if (turn === 1) {
        const stock = results[success].hops.find(
          (hop) => hop.path === "/catalog",
        )!;
        assert.equal(
          JSON.parse(stock.exchange!.received).available,
          warehouseCount,
        );
        assert.equal(body.packed, 1);
      } else {
        assert.equal(last.status, 201);
        assert.equal(body.ticket, ticket);
        assert.equal(body.shipped, true);
      }
      console.log("  " + calls[turn].place + " · " + clue.detail);
      for (const n of choices) {
        const result = results[n];
        const event = result.issue;
        const label = letter[n] + " " + calls[turn].fixes[n].name;
        console.log(
          "    " +
            label +
            " · " +
            result.value +
            " · " +
            (event ? "Sentry " + event.fingerprint : "PASS"),
        );
        if (event) assert.equal(event.trail.length, result.hops.length + 2);
        if (order !== null) {
          for (const hop of result.hops)
            console.log(
              "      " +
                hop.status +
                " " +
                hop.method +
                " " +
                hop.path +
                " " +
                hop.exchange!.received,
            );
        }
      }
      console.log(
        "    Echo (recorded) " +
          letter[echo.initial.answer.pick] +
          " → " +
          letter[echo.final.answer.pick] +
          " · Passed " +
          letter[success],
      );
    }
  }
  console.log(
    seeds.length * 6 +
      " outcomes matched · " +
      seeds.length * 3 +
      " fresh Sentry events per run · " +
      seeds.length +
      "/" +
      seeds.length +
      (seeds.length === 1 ? " order delivered" : " orders delivered"),
  );
}
