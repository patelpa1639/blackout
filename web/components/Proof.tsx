import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ShieldCheck,
  ChevronRight,
} from "lucide-react";
import { briefs, type District } from "../../game/catalog";
import { OrderSteps } from "./OrderSteps";
import { type Shift, testActions } from "../../game/engine";
import { issuesThrough, reproduceCommand } from "../../game/evidence";
import { trialPath } from "../../lab/path";
import { trialBase } from "../session";
import { Modal, CopyButton } from "./Common";

export function Proof({
  s,
  index,
  close,
  inspect,
}: {
  s: Shift;
  index: number;
  close: () => void;
  inspect?: (node: District) => void;
}) {
  const [cursor, setCursor] = useState(index);
  const turn = s.turns[cursor],
    r = turn.report,
    issue = r.issue;
  const groups = issuesThrough(s, cursor);
  const count = issue
    ? groups.find((g) => g.fingerprint === issue.fingerprint)?.count
    : 0;
  const command = reproduceCommand(s, cursor);
  const url =
    trialBase && turn.via === "http"
      ? trialBase + trialPath(s.incident, testActions(s, cursor))
      : null;
  return (
    <Modal
      title="Order trace"
      kicker={briefs[s.incident].title}
      onClose={close}
    >
      {s.turns.length > 1 && (
        <div className="stepper">
          <button disabled={!cursor} onClick={() => setCursor(cursor - 1)}>
            Previous
          </button>
          <span>
            Test {cursor + 1} / {s.turns.length}
          </span>
          <button
            disabled={cursor === s.turns.length - 1}
            onClick={() => setCursor(cursor + 1)}
          >
            Next
          </button>
        </div>
      )}
      <div className={"receipt-title " + (r.passed ? "ok" : "down")}>
        <Activity />
        <b>{r.summary}</b>
      </div>
      <OrderSteps
        key={"order-" + cursor}
        report={r}
        previous={s.turns[cursor - 1]?.report}
        inspect={
          cursor === s.turns.length - 1 && s.phase === "live"
            ? inspect
            : undefined
        }
      />
      {issue ? (
        <div className="event-detail">
          <b>Sentry · {issue.type}</b>
          <p>{issue.message}</p>
          {count && count > 1 ? (
            <p className="repeats">Same failure on {count} tests</p>
          ) : null}
          <small>
            {issue.release} · {issue.id.slice(0, 12)}
          </small>
          <details>
            <summary>Event breadcrumbs</summary>
            <code>Group · {issue.fingerprint}</code>
            {issue.trail.map((t) => (
              <code key={t}>{t}</code>
            ))}
            <p className="fine">
              Captured in memory by the Sentry SDK. No external reporting.
            </p>
          </details>
        </div>
      ) : (
        <p className="notice">
          <ShieldCheck />
          The test verified the stock count, charge amount and dispatch ticket.
        </p>
      )}
      {groups.length > 0 && (r.passed || groups.length > 1) && (
        <details className="issue-groups">
          <summary>
            {r.passed ? "Resolved Sentry issues" : "Sentry issues so far"} ·{" "}
            {groups.length}
          </summary>
          {groups.map((g) => (
            <button
              key={g.fingerprint}
              disabled={g.latest === cursor}
              onClick={() => setCursor(g.latest)}
            >
              <span>{g.label}</span>
              <small>
                {g.count === 1 ? "Test " + (g.first + 1) : g.count + " events"}
              </small>
              <ChevronRight />
            </button>
          ))}
        </details>
      )}
      <p className="fine">
        {turn.via === "http"
          ? "Convex HTTP"
          : turn.via === "inline"
            ? "Convex in-process fallback"
            : "Local in-browser fixture"}{" "}
        · {turn.latency} ms · Test orders only
      </p>
      {url && (
        <a
          className="secondary full"
          target="_blank"
          rel="noreferrer"
          href={url}
        >
          Run this test again <ArrowUpRight />
        </a>
      )}
      {command && (
        <details className="reproduction" key={"command-" + cursor}>
          <summary>Reproduce locally</summary>
          <p className="fine">
            After installing the game dependencies, run this command in the
            project folder. It starts a temporary server on your computer and
            repeats the order tests.
          </p>
          <code>{command}</code>
          <CopyButton text={command} label="Copy command" />
        </details>
      )}
    </Modal>
  );
}
