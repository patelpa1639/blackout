import { useEffect, useState } from "react";
import {
  ArrowRight,
  LoaderCircle,
  Monitor,
  MonitorSmartphone,
  Smartphone,
  X,
} from "lucide-react";
import { discussion, isOpen, type AudienceView } from "../../game/audience";
import { calls, nextTurn } from "../../game/calls";
import { Modal } from "../components/Common";
import { openVote } from "../session";
import { read, write } from "../storage";
import { WaitingPage } from "./Lobby";
import { voteHash } from "./routing";
import type { Controls } from "./Stage";
import { useVoteRoom } from "./useVoteRoom";
import "./rehearsal.css";

type Role = "host" | "vote";
type Props = { code: string; controls: Controls };

function instruction({ phase, turn, stalled }: AudienceView, pending: boolean) {
  if (stalled) return "Retry the test";
  switch (phase) {
    case "lobby":
      return "Start voting";
    case "first":
      return pending ? "Make your first call" : "Show the clue";
    case "reading":
      return "Reading the clue…";
    case "discuss":
      return "Read the clue, then open the final vote";
    case "final":
      return pending ? "Keep your pick or switch" : "Test both fixes";
    case "testing":
      return "Testing both fixes…";
    case "reveal": {
      const next = nextTurn(turn);
      return next === null
        ? "See the results"
        : "Continue to " + calls[next].place;
    }
    case "complete":
      return "Compare the two scorecards";
  }
}

export function Rehearsal({ code, controls }: Props) {
  if (read("rehearsal-" + code, true) !== "yes")
    return (
      <WaitingPage
        controls={controls}
        title="Open a rehearsal."
        body="The controls belong to the tab that started this rehearsal. Open a fresh one to try both roles."
        action={
          <button className="primary" onClick={() => openVote("rehearse")}>
            Try both roles <ArrowRight />
          </button>
        }
      />
    );
  return <Pair code={code} controls={controls} />;
}

function Pair({ code, controls }: Props) {
  // A separate controller sees the same public counters as a projector.
  // Only the voter client reads or casts an individual ballot.
  const room = useVoteRoom(code, true, true);
  const { board, count, controls: ops, expired, hasKey, issue, notice } = room;
  const [confirm, ask] = useState(false);
  const [choice, select] = useState<{ role: Role; step: string } | null>(null);
  const voteNow = !!board && isOpen(board.phase) && (!count || !count.voted);
  const action: Role = voteNow ? "vote" : "host";
  const step = board?.revision + "/" + action;
  const shown = choice?.step === step ? choice.role : action;
  useEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLIFrameElement || active === document.body) {
      document
        .querySelector<HTMLIFrameElement>(".pair-view.chosen iframe")
        ?.focus({ preventScroll: true });
    }
  }, [shown, step]);
  function switchView(role: Role) {
    select({ role, step });
  }
  useEffect(() => {
    function quit() {
      ask(true);
    }
    function host() {
      select({ role: "host", step });
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) quit();
    }
    window.addEventListener("blackout:end-rehearsal", quit);
    window.addEventListener("blackout:show-host", host);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("blackout:end-rehearsal", quit);
      window.removeEventListener("blackout:show-host", host);
      window.removeEventListener("keydown", key);
    };
  }, [step]);
  useEffect(() => {
    if (expired) {
      write("rehearsal-" + code, "", true);
      write("vote-owner-" + code, "", true);
      write("ballot-" + code, "", true);
      if (confirm) openVote("host");
    }
  }, [expired, code, confirm]);
  if (expired || !hasKey || (board && board.seconds !== discussion))
    return (
      <WaitingPage
        controls={controls}
        title="Rehearsal ended."
        body="Start a new run or host a room with other players."
        action={
          <button className="primary" onClick={() => openVote("host")}>
            Host a vote <ArrowRight />
          </button>
        }
      />
    );
  if (issue)
    return (
      <WaitingPage
        controls={controls}
        title="Rehearsal paused."
        body={issue}
        action={
          <button className="primary" onClick={ops.reconnect}>
            Try again
          </button>
        }
      />
    );
  if (!board || !ops.host)
    return (
      <WaitingPage
        controls={controls}
        title="Opening both screens."
        body="Connecting to the room…"
        loading
      />
    );
  const ready = ops.ready && !!count?.joined;
  const tip = !ops.ready
    ? "Reconnecting…"
    : !ready
      ? "Connecting the voter…"
      : instruction(board, voteNow);
  return (
    <div
      className="paired-demo"
      aria-label="Two-screen rehearsal"
      role="region"
    >
      <div className="pair-heading">
        <h1>
          <MonitorSmartphone /> Rehearsal
        </h1>
        <p role="status">
          <b>{action === "vote" ? "Voter" : "Host"}</b> <span>{tip}</span>
        </p>
        <button
          onClick={() => ask(true)}
          aria-label="End rehearsal"
          aria-haspopup="dialog"
        >
          <X /> <span>End rehearsal</span>
        </button>
      </div>
      <div className="pair-workspace">
        {(["host", "vote"] as const).map((role) => {
          const host = role === "host";
          const name = host ? "Host" : "Voter";
          const Icon = host ? Monitor : Smartphone;
          return (
            <section
              key={role}
              data-role={role}
              className={
                "pair-view" +
                (shown === role ? " chosen" : "") +
                (action === role && ready ? " active" : "")
              }
            >
              <div className="pair-label">
                <Icon />
                {name}
                <span>{host ? "Shared screen" : "One live seat"}</span>
              </div>
              <button
                className="pair-switch"
                aria-pressed={shown === role}
                onClick={() => switchView(role)}
              >
                <Icon /> {name}
              </button>
              <iframe
                data-pair={code}
                title={name + " screen"}
                referrerPolicy="no-referrer"
                src={location.origin + location.pathname + voteHash(role, code)}
              />
            </section>
          );
        })}
      </div>
      {confirm && (
        <Modal
          title="End rehearsal?"
          kicker="One live vote"
          onClose={() => ask(false)}
        >
          <p>
            This closes both screens and clears the votes. You can start a live
            room next.
          </p>
          {notice && (
            <p role="alert" className="vote-warning">
              {notice}
            </p>
          )}
          <button
            className="primary full"
            disabled={ops.busy || !ops.ready}
            onClick={() => void ops.erase()}
          >
            {ops.busy && <LoaderCircle className="spin" />} Close and clear
            rehearsal
          </button>
          <button className="soft full" onClick={() => ask(false)}>
            Keep rehearsing
          </button>
          {(!ops.ready || !!notice) && (
            <button className="soft full" onClick={controls.exit}>
              Leave without clearing
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}
