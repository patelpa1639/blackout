import {
  Bot,
  ChevronLeft,
  ChevronRight,
  FileJson,
  GitBranch,
} from "lucide-react";
import { briefs, districts } from "../../game/catalog";
import { recording } from "../../game/echo";
import type { Shift } from "../../game/engine";
import { lessonFrame } from "../../game/lesson";
import { beforeDecision } from "../../game/observation";
import { takeOver } from "../session";
import { Modal } from "./Common";
import "./decision.css";

type Props = {
  state: Shift;
  step: number;
  jump: (next: number) => void;
  close: () => void;
};
export function EchoDecision({ state, step, jump, close }: Props) {
  const run = recording(state.incident);
  const { move, title, last, report } = lessonFrame(state, step);
  const earlier = run.moves.slice(0, Math.max(0, step - 1));
  const { input, test } = beforeDecision(state, earlier);
  const trace = input.trace.at(-1)!;
  const target = input.board.find((r) => r.node === move?.node);
  const opened = input.board.filter((r) => r.report);
  const json = JSON.stringify(input, null, 2);
  const outcome =
    move?.kind === "inspect"
      ? report.readings[move.node].summary
      : move?.penalty
        ? "No change · " + move.penalty / 1000 + " seconds lost"
        : report.passed
          ? "B-417 dispatched"
          : "One fault fixed";
  return (
    <Modal
      title="How Echo played"
      kicker={briefs[state.incident].title + " · Recorded run"}
      onClose={close}
      wide
    >
      <div className="decision">
        <p>
          Mastra recorded {run.model} on a DGX Spark. The guide slows down each
          move. The clock keeps the original times and penalties.
        </p>
        <div className="stepper">
          <button
            disabled={!step}
            aria-label="Previous decision"
            onClick={() => jump(step - 1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {step ? "Decision " + step + " of " + last : "Starting position"}
          </span>
          <button
            disabled={step === last}
            aria-label="Next decision"
            onClick={() => jump(step + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <section className="echo-input" aria-label="What Echo saw">
          <div className="decision-meta">
            <h3>What Echo saw</h3>
            <span>Test {test + 1}</span>
          </div>
          <div className="echo-trace">
            <code>
              {trace.status} · {trace.path}
            </code>
            <span>{trace.detail}</span>
          </div>
          {target?.report && (
            <p>
              <b>{districts[target.node].name}</b> · {target.report}
            </p>
          )}
          {target && !target.report && (
            <p>
              Echo had not opened the {districts[target.node].name} report yet.
            </p>
          )}
          <details className="echo-reports" key={"board" + step}>
            <summary>
              {opened.length} of {input.board.length} reports open
            </summary>
            <dl>
              {input.board.map((row) => (
                <div key={row.node}>
                  <dt>{districts[row.node].name}</dt>
                  <dd>{row.report ?? "Unopened"}</dd>
                </div>
              ))}
            </dl>
          </details>
        </section>
        {move ? (
          <section className="echo-choice" aria-label="Echo’s decision">
            <div className="decision-meta">
              <h3>
                <Bot />
                {title}
              </h3>
              <span>{move.duration.toLocaleString("en-US")} ms</span>
            </div>
            <p>“{move.radio}”</p>
            <b
              className={
                move.penalty ? "down" : move.kind === "repair" ? "ok" : ""
              }
            >
              {outcome}
            </b>
          </section>
        ) : (
          <p className="echo-await">
            Select <b>Next decision</b> to see Echo’s first move.
          </p>
        )}
        <details className="echo-json" key={"json" + step}>
          <summary>View model input</summary>
          <p className="fine">
            The game reconstructs the model’s input from prior moves and the
            order test. The time beside each choice is the request duration in
            milliseconds.
          </p>
          <pre tabIndex={0} role="region" aria-label="Model input as JSON">
            {json}
          </pre>
          <a
            className="secondary full"
            download={
              "blackout-" + state.incident + "-input-" + (step || 1) + ".json"
            }
            href={
              "data:application/json;charset=utf-8," + encodeURIComponent(json)
            }
          >
            <FileJson /> Save input as JSON
          </a>
        </details>
        <div className="echo-actions">
          {move && (
            <button className="primary full" onClick={() => takeOver(step - 1)}>
              <GitBranch /> Try from test {test + 1}
            </button>
          )}
          <button
            className={move ? "secondary full" : "primary full"}
            onClick={close}
          >
            Back to guide
          </button>
        </div>
      </div>
    </Modal>
  );
}
