import { useState, type ReactNode } from "react";
import { Bot, Check, ChevronDown, TriangleAlert } from "lucide-react";
import { calls, choices, letter, ticket, type Choice } from "../../game/calls";
import { callRecording, echoCalls } from "../../game/echoCalls";
import type { Hop } from "../../lab/store";
import { Modal } from "../components/Common";
import { ExchangeBody } from "../components/OrderSteps";
import type { Decision } from "../../game/recap";
import "./evidence.css";

export function Exchange({ hop, open = false }: { hop: Hop; open?: boolean }) {
  return (
    <details className="test-exchange" open={open}>
      <summary>
        <b className={hop.status < 400 ? "ok" : "down"}>{hop.status}</b>{" "}
        <code>
          {hop.method} {hop.path}
        </code>
        <ChevronDown />
      </summary>
      {hop.exchange && <ExchangeBody data={hop.exchange} />}
    </details>
  );
}
export function InspectCall({
  row,
  close,
  live = false,
  summary,
}: {
  row: Decision;
  close: () => void;
  live?: boolean;
  summary?: ReactNode;
}) {
  const { test, first, final } = row;
  const { results, turn, success, opening, clue, instrument } = test;
  const [selected, select] = useState<Choice | "echo">(success === 1 ? 0 : 1);
  const item = calls[turn];
  const tape = echoCalls(turn, clue);
  const outcome = selected === "echo" ? null : results[selected];
  const issue = outcome?.issue;
  return (
    <Modal
      title={item.place + " tests"}
      kicker={"Order " + ticket}
      onClose={close}
      wide
    >
      <p className="fine">
        {live ? "Convex ran" : "Your browser ran"} the fixes on separate copies
        of the same order. These requests stay inside the test store.
      </p>
      {summary}
      <div className="test-switches" role="group" aria-label="Test evidence">
        {choices.map((n) => (
          <button
            key={n}
            aria-pressed={selected === n}
            onClick={() => select(n)}
          >
            <b>{letter[n]}</b>
            {item.fixes[n].name}
          </button>
        ))}
        <button
          aria-pressed={selected === "echo"}
          onClick={() => select("echo")}
        >
          <Bot /> Echo
        </button>
      </div>
      {selected === "echo" ? (
        <div className="test-echo">
          <h3>{callRecording.model}</h3>
          <p>
            Mastra recorded both picks on {callRecording.recorded.slice(0, 10)}.
            Echo saw the same report as you. It saw the clue only on the second
            call.
          </p>
          {([tape.initial, tape.final] as const).map(
            ({ input, answer, duration }, i) => (
              <div className="test-utterance" key={i}>
                <div>
                  <b>
                    {i ? "Final" : "First"} · {letter[answer.pick]} ·{" "}
                    {item.fixes[answer.pick].name}
                  </b>
                  <small>{duration} ms</small>
                </div>
                <p>“{answer.radio}”</p>
                <details>
                  <summary>View exact {i ? "final" : "first"} input</summary>
                  <pre>{JSON.stringify(input, null, 2)}</pre>
                </details>
              </div>
            ),
          )}
          <details>
            <summary>System instructions</summary>
            <p>{callRecording.system}</p>
          </details>
        </div>
      ) : (
        outcome && (
          <div key={selected} className="test-branch">
            <h3 className={issue ? "down" : "ok"}>
              {issue ? <TriangleAlert /> : <Check />}
              {outcome.title} · {outcome.value}
            </h3>
            <p>{outcome.detail}</p>
            {first !== null && final !== null && (
              <p className="test-vote">
                Your first call <b>{letter[first]}</b> · Your final call{" "}
                <b>{letter[final]}</b>
              </p>
            )}
            <h4>Before the choice</h4>
            <Exchange hop={opening} />
            <Exchange hop={instrument} />
            <h4>
              After {letter[selected]} · {item.fixes[selected].name}
            </h4>
            {outcome.hops.map((hop, i) => (
              <Exchange
                key={i}
                hop={hop}
                open={i === outcome.hops.length - 1}
              />
            ))}
            {issue && (
              <details className="test-event">
                <summary>
                  Sentry · {issue.type}
                  <ChevronDown />
                </summary>
                <p>{issue.message}</p>
                <code>Event {issue.id}</code>
                <code>Group {issue.fingerprint}</code>
                {issue.trail.map((t, i) => (
                  <code key={i}>
                    {i + 1}. {t}
                  </code>
                ))}
                <p>
                  Captured in memory with the Sentry SDK. No external reporting.
                </p>
              </details>
            )}
          </div>
        )
      )}
    </Modal>
  );
}
