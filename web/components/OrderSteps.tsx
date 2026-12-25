import { useState } from "react";
import { ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { districts, type District } from "../../game/catalog";
import { orderSteps } from "../../game/order";
import type { Report } from "../../lab/check";
import type { Hop } from "../../lab/store";
import "./order.css";

// Keep the raw text intact. On a phone, break at a field boundary before
// splitting a key or the customer ticket across lines.
function Message({ text }: { text: string }) {
  return (
    <code>
      {text.split(/(?<=,)/).map((part, index) => (
        <span key={index}>{part}</span>
      ))}
    </code>
  );
}

export function ExchangeBody({ data }: { data: NonNullable<Hop["exchange"]> }) {
  return (
    <dl className="exchange">
      {data.sent && (
        <>
          <dt>Sent</dt>
          <dd>
            <Message text={data.sent} />
          </dd>
        </>
      )}
      <dt>Reply</dt>
      <dd>
        <Message text={data.received} />
      </dd>
    </dl>
  );
}

export function OrderSteps({
  report,
  previous,
  inspect,
}: {
  report: Report;
  previous?: Report;
  inspect?: (node: District) => void;
}) {
  const steps = orderSteps(report, previous);
  // On a successful retry, open the service that first let the shopper
  // through. For a failed order, start at the step where it stopped.
  const [selected, select] = useState<number | null>(() =>
    report.passed
      ? steps.findIndex((s) => s.changed === "different")
      : steps.length - 1,
  );
  return (
    <ol className="hops" aria-label="Order checks">
      {steps.map(({ hop, failed, changed, before, check }, i) => {
        const open = selected === i;
        const Icon = failed ? X : Check;
        const name = districts[hop.district].name;
        const detail = hop.detail.replace(
          /^([0-9]+) available$/,
          (_, n) => Number(n).toLocaleString("en-US") + " available",
        );
        return (
          <li key={hop.stage}>
            <button
              type="button"
              className="hop"
              aria-expanded={open}
              onClick={() => select(open ? null : i)}
            >
              <span className="sr-text">
                {name} {failed ? "failed" : "passed"}{" "}
              </span>
              <b className={failed ? "down" : "ok"}>
                <Icon aria-hidden="true" />
                {hop.status}
              </b>
              <code>
                {hop.method} {hop.path}
              </code>
              <span>{detail}</span>
              <ChevronDown aria-hidden="true" />
            </button>
            {open && (
              <section className="hop-body" aria-label={name + " check"}>
                <header>
                  <strong>{name}</strong>
                  {changed && (
                    <small className={changed}>
                      {changed === "same"
                        ? "Same result"
                        : changed === "new"
                          ? "First attempt"
                          : "Result changed"}
                    </small>
                  )}
                </header>
                <p>{check}</p>
                {hop.exchange && <ExchangeBody data={hop.exchange} />}
                {changed === "different" && before && (
                  <details>
                    <summary>
                      Previous test · {before.status} · {before.detail}
                    </summary>
                    {before.exchange ? (
                      <ExchangeBody data={before.exchange} />
                    ) : (
                      <p>This older test has no saved message body.</p>
                    )}
                  </details>
                )}
                {inspect && (
                  <button
                    type="button"
                    className="go-inspect"
                    onClick={() => inspect(hop.district)}
                  >
                    Inspect {name} <ArrowRight />
                  </button>
                )}
              </section>
            )}
          </li>
        );
      })}
    </ol>
  );
}
