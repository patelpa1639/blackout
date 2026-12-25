import { wire } from "./calls";
import {
  branch,
  firstKey,
  instruments,
  payment,
  paymentKeys,
  shipment,
} from "./manifest";
import { captureFailure } from "./sentry";
import { type Hop, priceCents } from "./store";

export const maxTaps = paymentKeys.length - 1;

// One timeout, then two independent copies of that exact checkout. Only
// the choice of payment IDs differs. The ledger is read after the whole
// batch settles. The count comes from the store, never from HTTP successes.
export async function testTaps(seed: number, count: number) {
  if (!Number.isInteger(count) || count < 0 || count > maxTaps)
    throw Error("Invalid number of retries");
  const original = shipment(seed);
  const before: Hop[] = [];
  const begin = wire(original, 0, before);
  const first = await begin("/payments", payment(firstKey));
  const { data } = await begin(instruments[0]);
  if (
    first.status !== 504 ||
    data.firstAttempt !== "closed" ||
    (data.charges !== 1 && data.charges !== 0)
  )
    throw Error("Unexpected first payment");

  async function run(reuse: boolean) {
    const m = branch(original);
    // Start all requests before waiting for any of them. Keep screen rows
    // in request order even if the replies return out of order.
    const taps = await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const key = reuse ? firstKey : paymentKeys[i + 1];
        const trace: Hop[] = [];
        await wire(m, 0, trace)("/payments", payment(key));
        return { key, hop: trace[0] };
      }),
    );
    const check: Hop[] = [];
    const { data: ledger } = await wire(m, 0, check)(instruments[0]);
    const charges = m.ledger.length;
    const amount = Number(ledger.amountCents);
    if (ledger.charges !== charges || amount !== charges * priceCents)
      throw Error("Payment count disagrees with the ledger");
    const extraCents = Math.max(0, amount - priceCents);
    const issue = extraCents
      ? await captureFailure(
          Object.assign(
            new Error(charges + " payments posted for one order."),
            { name: "DuplicateCharge" },
          ),
          [...before, ...taps.map((t) => t.hop), ...check],
          "blackout-taps@1",
        )
      : null;
    return { charges, amount, taps, ledger: check[0], extraCents, issue };
  }
  const [same, fresh] = await Promise.all([run(true), run(false)]);
  return { seed, count, paid: data.charges === 1, before, same, fresh };
}
export type TapResult = Awaited<ReturnType<typeof testTaps>>;
