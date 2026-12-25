import { useEffect, useState } from "react";
import {
  Check,
  Columns2,
  ChevronDown,
  Hand,
  RotateCcw,
  Zap,
} from "lucide-react";
import { firstKey, money } from "../../lab/manifest";
import { maxTaps, testTaps, type TapResult } from "../../lab/taps";
import { Exchange, Failure } from "./Evidence";
import "./tapLab.css";

function Bill({ title, value }: { title: string; value: TapResult["same"] }) {
  const { charges, amount } = value;
  return (
    <section
      className="tap-bill"
      data-state={charges === 1 ? "single" : charges ? "multiple" : "empty"}
    >
      <h3>{title}</h3>
      <strong>{money(amount)}</strong>
      <div className="tap-marks" aria-hidden="true">
        {Array.from({ length: maxTaps + 1 }, (_, i) => (
          <i key={i} className={i < charges ? "posted" : undefined} />
        ))}
      </div>
      <b>
        {charges === 0
          ? "Unpaid"
          : charges === 1
            ? "1 charge"
            : charges + " charges"}
      </b>
    </section>
  );
}

function lesson({ paid, count, fresh }: TapResult) {
  if (!count)
    return paid
      ? "The first payment went through. Will another tap cost the shopper more?"
      : "The first attempt closed unpaid. Can the store still use its old ID?";
  if (paid)
    return (
      "With a new ID on every tap, the shopper pays " +
      money(fresh.extraCents) +
      " too much. The same ID returns the first receipt."
    );
  return count === 1
    ? "The store rejects the closed ID. One new payment completes the order."
    : "The old ID stays closed. One new payment was enough. The rest cost " +
        money(fresh.extraCents) +
        " extra.";
}

function Ledger({ result }: { result: TapResult }) {
  return (
    <details className="experiment-wire tap-log">
      <summary>
        Inspect the payments <ChevronDown />
      </summary>
      <h3>Before the split</h3>
      {result.before.map((hop, i) => (
        <Exchange hop={hop} key={i} />
      ))}
      <p>
        Both copies start with payment ID {firstKey}. Each tap sends a payment
        request to each copy. The last read counts actual charges.
      </p>
      {[result.same, result.fresh].map((bill, i) => (
        <div key={i}>
          <h3>
            {i ? "New ID each tap" : "Same ID"} · {money(bill.amount)}
          </h3>
          {bill.taps.map(({ key, hop }, j) => (
            <div key={j} className="tap-row">
              <span>
                #{j + 1} · {key}
              </span>
              <Exchange hop={hop} />
            </div>
          ))}
          <Exchange hop={bill.ledger} />
          {bill.issue && <Failure issue={bill.issue} />}
        </div>
      ))}
    </details>
  );
}

export function TapLab({ seed, back }: { seed: number; back: () => void }) {
  const [source, choose] = useState(seed);
  const [count, tap] = useState(0);
  const [result, show] = useState<TapResult | null>(null);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    fail(false);
    testTaps(source, count)
      .then((r) => {
        if (current) show(r);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [source, count, attempt]);
  const ready = result?.seed === source && result.count === count;
  const full = count >= maxTaps;
  return (
    <div className="tap-lab" data-count={count} data-paid={!(source & 1)}>
      <p>
        One test order. Two copies. Every tap goes to both. No real money moves.
      </p>
      <div
        role="group"
        aria-label="First payment"
        className="experiment-switches"
      >
        {["Paid already", "Closed unpaid"].map((name, n) => (
          <button
            key={n}
            aria-pressed={(source & 1) === n}
            onClick={() => choose((source & ~1) | n)}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        className="tap-output"
        role="status"
        aria-atomic="true"
        aria-busy={!ready && !failed}
      >
        {failed ? (
          <p>
            Couldn’t check both bills.{" "}
            <button className="soft" onClick={() => retry(attempt + 1)}>
              Try again
            </button>
          </p>
        ) : result ? (
          <>
            <div className="tap-bills">
              <Bill title="Same ID" value={result.same} />
              <Bill title="New ID each tap" value={result.fresh} />
            </div>
            <div className="tap-count">
              <span>Extra taps</span>{" "}
              <b>
                {result.count} / {maxTaps}
              </b>
            </div>
          </>
        ) : (
          <p>Reading both ledgers…</p>
        )}
      </div>
      <div className="tap-actions">
        <button
          type="button"
          className="primary"
          aria-disabled={full}
          onClick={() => tap((n) => Math.min(maxTaps, n + 1))}
        >
          {full ? <Check /> : <Hand />}
          <span>{full ? maxTaps + " taps sent" : "Tap Pay again"}</span>
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => tap(count ? 0 : maxTaps)}
        >
          {count ? (
            <>
              <RotateCcw /> Reset taps
            </>
          ) : (
            <>
              <Zap /> {maxTaps} at once
            </>
          )}
        </button>
      </div>
      <p className="tap-lesson" aria-live="polite">
        {ready && !failed ? lesson(result) : ""}
      </p>
      <div className="tap-foot">
        {result && !failed && (
          <Ledger key={result.seed + "-" + result.count} result={result} />
        )}
        <button className="tap-back" onClick={back}>
          <Columns2 /> Compare the clues
        </button>
      </div>
    </div>
  );
}
