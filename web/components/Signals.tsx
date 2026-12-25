import { useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Hand,
  Pause,
  Radio,
  ScanSearch,
} from "lucide-react";
import { callsigns, districts, type District } from "../../game/catalog";
import {
  callTypes,
  type CrewSignal,
  type CallType,
  type Responder,
} from "../../game/engine";
import { signalCrew } from "../session";

const options = {
  check: { label: "Check", icon: ScanSearch, prompt: "Ask someone to check" },
  claim: {
    label: "On it",
    icon: Hand,
    prompt: "Tell the crew you’re handling",
  },
  hold: {
    label: "Hold",
    icon: Pause,
    prompt: "Ask the crew to wait before repairing",
  },
};

export function callText(signal: CrewSignal) {
  const name = districts[signal.node].name;
  if (signal.kind === "claim") return "Handling " + name;
  return options[signal.kind].label + " " + name;
}

export function QuickSignals({
  node,
  revision,
  active,
  disabled,
}: {
  node: District;
  revision: number;
  active?: CrewSignal;
  disabled: boolean;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const selected =
    active?.node === node && active.revision === revision ? active.kind : null;
  async function post(kind: CallType) {
    if (disabled || sending) return;
    setSending(true);
    setError("");
    try {
      if (!(await signalCrew(node, revision, selected === kind ? null : kind)))
        setError("Select the service again before sending a signal.");
    } catch {
      setError("No reply from the room. Check your connection.");
    } finally {
      setSending(false);
    }
  }
  const service = districts[node].name;
  return (
    <>
      <div
        className="quick-signals"
        role="group"
        aria-label={"Signal your crew about " + service}
      >
        {callTypes.map((kind) => {
          const { label, icon: Icon, prompt } = options[kind];
          const on = selected === kind;
          return (
            <button
              key={kind}
              className={"call-" + kind}
              aria-pressed={on}
              title={on ? "Clear your signal" : prompt + " " + service}
              disabled={disabled || sending}
              onClick={() => post(kind)}
            >
              {on ? <CheckCircle2 /> : <Icon />}
              {label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="status" className="fine">
          {error}
        </p>
      )}
    </>
  );
}

// Newest first. The console shows one message. The log keeps all four seats
// available until the next test, even if a sender changes their inspection.
export function Signals({
  roster,
  seat,
  onLook,
  all = false,
  onMore,
}: {
  roster: Responder[];
  seat: number;
  onLook: (node: District) => void;
  all?: boolean;
  onMore?: () => void;
}) {
  const calls = roster
    .flatMap((m) =>
      m.signal && (all || m.seat !== seat)
        ? [{ signal: m.signal, from: m.seat }]
        : [],
    )
    .sort((a, b) => b.signal.at - a.signal.at || a.from - b.from);
  if (all && !calls.length) return null;
  return (
    <div className={"crew-calls" + (all ? " all" : "")} aria-live="polite">
      {!calls.length && (
        <button className="crew-channel" onClick={onMore}>
          <Radio />
          <span>Crew activity · {roster.length} players</span>
          <ChevronRight />
        </button>
      )}
      {calls.slice(0, all ? calls.length : 1).map(({ signal, from }) => {
        const Icon = options[signal.kind].icon;
        return (
          <button
            className={"call-" + signal.kind}
            key={from}
            onClick={() => onLook(signal.node)}
            title={"Inspect " + districts[signal.node].name}
          >
            <Icon />
            <span>
              <b>
                {callsigns[from]}
                {from === seat ? " (you)" : ""}
              </b>{" "}
              · {callText(signal)}
            </span>
            <ChevronRight />
          </button>
        );
      })}
      {!all && calls.length > 1 && onMore && (
        <button
          className="more"
          aria-label="Show all crew signals"
          onClick={onMore}
        >
          +{calls.length - 1}
        </button>
      )}
    </div>
  );
}
