import { createPortal } from "react-dom";
import { TapLab } from "./TapLab";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  FlaskConical,
  LoaderCircle,
  Hand,
  RotateCcw,
  X,
} from "lucide-react";
import { calls, choices, letter, type Choice } from "../../game/calls";
import { echoCalls } from "../../game/echoCalls";
import { contrasts } from "../../game/comparison";
import type { Decision } from "../../game/recap";
import { experiment, type Experiment } from "../../lab/calls";
import { firstKey } from "../../lab/manifest";
import { Modal } from "../components/Common";
import { Exchange } from "./Evidence";
import "./experiment.css";

function Trials({
  pair,
  vote,
  taps,
}: {
  pair: Experiment;
  vote: Choice | null;
  taps: () => void;
}) {
  const [action, change] = useState<Choice | "repeat">(vote ?? 0);
  const turn = pair.tests[0].turn;
  const item = calls[turn];
  const extra = action === "repeat";
  const outcomes = choices.map((n) => {
    const test = pair.tests[n];
    if (action === "repeat") return pair.retry![n];
    return { ...test.results[action], passed: test.success === action };
  });
  const tip = extra
    ? "The store remembers ID " +
      firstKey +
      ". It can return the first receipt or refuse a closed attempt. Neither reply creates a new charge."
    : item.fixes[action].effect;
  return (
    <>
      <p>{contrasts[turn]} Test one action in both cases.</p>
      <div
        role="group"
        aria-label="Action to test"
        className="experiment-switches"
      >
        {choices.map((n) => (
          <button key={n} aria-pressed={action === n} onClick={() => change(n)}>
            <b>{letter[n]}</b> {item.fixes[n].name}
          </button>
        ))}
        {pair.retry && (
          <>
            <button
              className="repeat-test"
              aria-pressed={extra}
              onClick={() => change("repeat")}
            >
              <RotateCcw /> Reuse the original payment ID
            </button>
            <button className="tap-open" onClick={taps}>
              <Hand /> Try rapid taps
            </button>
          </>
        )}
      </div>
      <p className="experiment-tip">{tip}</p>
      <div
        className="experiment-outcomes"
        aria-live="polite"
        aria-atomic="true"
      >
        {pair.tests.map((test, n) => {
          const result = outcomes[n];
          const echo = echoCalls(turn, test.clue).final.answer.pick;
          return (
            <section
              key={n}
              className={
                "experiment-case " + (result.passed ? "success" : "failure")
              }
            >
              <h3>{n === 0 ? "Your clue" : "Other clue"}</h3>
              <p>{test.clue.detail}</p>
              <strong>{result.value}</strong>
              <b>
                {result.passed ? <Check /> : <X />} {result.title}
              </b>
              <p>{result.detail}</p>
              {!extra && (
                <div className="experiment-echo">
                  <Bot />
                  Echo chose {letter[echo]}
                  {echo === test.success ? (
                    <Check className="ok" aria-label="Correct" />
                  ) : (
                    <X className="down" aria-label="Miss" />
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <details className="experiment-wire" key={action}>
        <summary>
          Compare requests <ChevronDown />
        </summary>
        <h3>Same starting request</h3>
        <Exchange hop={pair.tests[0].opening} />
        {pair.tests.map((test, n) => (
          <div key={n}>
            <h3>{n === 0 ? "Your clue" : "Other clue"}</h3>
            <Exchange hop={test.instrument} />
            {outcomes[n].hops.map((hop, i) => (
              <Exchange hop={hop} key={i} />
            ))}
          </div>
        ))}
      </details>
    </>
  );
}

function TrialDialog({
  seed,
  row,
  close,
}: {
  seed: number;
  row: Decision;
  close: () => void;
}) {
  const [pair, show] = useState<Experiment | null>(null);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const { test, final } = row;
  const [rapid, taps] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const visited = useRef(false);
  useLayoutEffect(() => {
    if (!rapid && !visited.current) return;
    visited.current = true;
    const dialog = body.current?.closest("dialog");
    if (!dialog) return;
    dialog.scrollTop = 0;
    dialog
      .querySelector<HTMLButtonElement>(
        rapid ? ".tap-actions .primary" : ".tap-open",
      )
      ?.focus({ preventScroll: true });
  }, [rapid]);
  useEffect(() => {
    let current = true;
    experiment(seed, test)
      .then((result) => {
        if (current) show(result);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [seed, test, attempt]);
  return (
    <Modal
      title={
        rapid ? "What if I keep tapping Pay?" : "What if the clue changed?"
      }
      kicker={calls[test.turn].place + " · Unscored test"}
      onClose={close}
      wide
    >
      {pair ? (
        <>
          <div ref={body} hidden={rapid}>
            <Trials pair={pair} vote={final} taps={() => taps(true)} />
          </div>
          {rapid && <TapLab seed={seed} back={() => taps(false)} />}
        </>
      ) : failed ? (
        <>
          <p role="alert">The second test didn’t finish. Your score is safe.</p>
          <button
            className="soft full"
            onClick={() => {
              fail(false);
              retry(attempt + 1);
            }}
          >
            Try again
          </button>
        </>
      ) : (
        <p role="status">
          <LoaderCircle className="spin" /> Testing a different clue…
        </p>
      )}
      <button className="secondary full return-experiment" onClick={close}>
        <ArrowLeft />
        Back to your order
      </button>
    </Modal>
  );
}

export function WhatIf({ seed, row }: { seed: number; row: Decision }) {
  const [open, show] = useState(false);
  return (
    <>
      <button
        className="inspect-tests what-if"
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        <FlaskConical /> What if?
      </button>
      {open &&
        createPortal(
          <TrialDialog seed={seed} row={row} close={() => show(false)} />,
          document.body,
        )}
    </>
  );
}
