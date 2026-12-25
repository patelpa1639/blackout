import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  Check,
  Copy,
  ArrowUpRight,
  Activity,
  Timer,
  Users,
  MousePointer2,
  RadioTower,
  ShieldCheck,
  Info,
  RotateCcw,
  Bot,
  ChevronRight,
} from "lucide-react";
import {
  incidentIds,
  briefs,
  type Incident,
  callsigns,
  districts,
} from "../../game/catalog";
import { type Shift, type Responder, actions } from "../../game/engine";
import { echo, headStart } from "../../game/recording";
import type { Display } from "../city/City";
import { trialPath } from "../../lab/path";
import { sharedAvailable, localServer, trialBase } from "../session";
import { personalBest } from "../storage";
import { number, short } from "../format";

export function Insignia() {
  return (
    <svg
      width="34"
      height="35"
      viewBox="0 0 36 36"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M2 29V17l5-3v15zm7 0V10l5-3v22zm7 0V5l5-3v27zm7 0V12l5-3v20zm7 0v-9l4-2v11z" />
      <path d="M2 31h32v2H2z" />
    </svg>
  );
}
export function Wordmark({ large = false }: { large?: boolean }) {
  return (
    <span
      className={large ? "wordmark big" : "wordmark"}
      role="img"
      aria-label="Blackout"
    >
      <span aria-hidden="true">
        BLACK<span>O</span>UT
      </span>
    </span>
  );
}
export function Modal({
  title,
  kicker,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  kicker?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const active = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      active?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-inner">
        <div className="modal-head">
          <div>
            {kicker && <div className="eyebrow">{kicker}</div>}
            <h2 id="modal-title">{title}</h2>
          </div>
          <button
            className="circle"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Help({ close }: { close: () => void }) {
  return (
    <Modal title="Bring back the lights" kicker="How to play" onClose={close}>
      <div className="guide">
        <div>
          <MousePointer2 />
          <section>
            <h3>Inspect a district</h3>
            <p>
              Each landmark runs one service. Red means a customer got stuck
              there. Amber means trouble nearby.
            </p>
          </section>
        </div>
        <div>
          <Activity />
          <section>
            <h3>Follow the order</h3>
            <p>
              Read the service report. Pick a repair. Every change sends a fresh
              $12.99 test order through the store.
            </p>
          </section>
        </div>
        <div>
          <Timer />
          <section>
            <h3>Beat the clock</h3>
            <p>
              The city loses $10,000 in simulated sales per minute. A repair
              that fixes nothing costs 30 seconds. Testing time is free.
            </p>
          </section>
        </div>
        <div>
          <Users />
          <section>
            <h3>Call for backup</h3>
            <p>
              {sharedAvailable
                ? "Invite up to three people with the room link. You share the clock, evidence and every decision."
                : "This copy runs solo. Shared rooms need a Convex connection."}
            </p>
          </section>
        </div>
      </div>
      <p className="fine desktop">
        Use keys 1 through 5 to inspect. Press Enter to apply the selected
        repair. Press ? for this guide.
      </p>
      <button className="primary full" onClick={close}>
        Got it <Check />
      </button>
    </Modal>
  );
}
type Play = (
  id: Incident,
  mode: "timed" | "practice",
  rival: "echo" | null,
) => void;
export function Picker({
  onPlay,
  initial = "timed",
  close,
}: {
  onPlay: Play;
  initial?: "timed" | "practice" | "echo";
  close: () => void;
}) {
  const [mode, setMode] = useState(initial);
  return (
    <Modal
      title="Choose an incident"
      kicker="Port Meridian"
      onClose={close}
      wide
    >
      <div className="switches" role="group" aria-label="Game mode">
        {(["timed", "practice", "echo"] as const).map((m, i) => {
          const Icon = [Timer, RotateCcw, Bot][i];
          return (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              <Icon />
              {["Timed", "Practice", "Race Echo"][i]}
            </button>
          );
        })}
      </div>
      <p className="mode-detail">
        {mode === "timed"
          ? "Restore service in five minutes. Your best times stay on this device."
          : mode === "practice"
            ? "Take your time. The drill ends after ten ineffective repairs."
            : "Race a recorded AI run. You get a " +
              headStart / 1000 +
              "-second head start. Its original decision times are unchanged."}
      </p>
      <div className="choices">
        {incidentIds.map((id) => {
          const best = personalBest(id);
          return (
            <button
              className="mission-row"
              key={id}
              onClick={() =>
                onPlay(
                  id,
                  mode === "practice" ? "practice" : "timed",
                  mode === "echo" ? "echo" : null,
                )
              }
            >
              <span className="index">{number(id)}</span>
              <span>
                <b>{briefs[id].title}</b>
                <small>{briefs[id].alert}</small>
              </span>
              <span className="target">
                {mode === "echo"
                  ? short(echo(id).spent)
                  : mode === "timed" && best
                    ? "Best " + short(best)
                    : briefs[id].level}
              </span>
              <ChevronRight size={17} />
            </button>
          );
        })}
      </div>
      {mode === "echo" && (
        <p className="fine">
          Echo played on a DGX Spark using Qwen4-35B-FP8. Mastra recorded each
          decision and checked the outcome.
        </p>
      )}
    </Modal>
  );
}
export function Settings({
  close,
  display,
  setDisplay,
  motion,
  setMotion,
  shortcuts,
  setShortcuts,
}: {
  close: () => void;
  display: Display;
  setDisplay: (v: Display) => void;
  motion: boolean;
  setMotion: (v: boolean) => void;
  shortcuts: boolean;
  setShortcuts: (v: boolean) => void;
}) {
  return (
    <Modal title="Settings" onClose={close}>
      <div className="preferences">
        <label>
          City detail
          <select
            aria-label="City detail"
            value={display}
            onChange={(e) => setDisplay(e.target.value as Display)}
          >
            <option value="auto">Automatic</option>
            <option value="high">High</option>
            <option value="low">Low power</option>
            <option value="flat">Still image</option>
          </select>
        </label>
        <label>
          City motion
          <input
            type="checkbox"
            checked={motion}
            onChange={(e) => setMotion(e.target.checked)}
          />
        </label>
        <label>
          Keyboard shortcuts
          <input
            type="checkbox"
            checked={shortcuts}
            onChange={(e) => setShortcuts(e.target.checked)}
          />
        </label>
      </div>
      <p className="fine">
        Choose a still image to play without 3D rendering. Turning motion off
        also stops the boats and traffic.
      </p>
      <div className="about">
        <RadioTower />
        <p>
          <b>Port Meridian is fictional.</b> All orders, outages and losses are
          simulated. The game checks a real software fixture after each repair.
          It never contacts a store or a bank.
        </p>
      </div>
      <div className="credits">
        Built with Convex, Sentry and Mastra · Sound effects by Sound
      </div>
      <button className="primary full" onClick={close}>
        Done <Check />
      </button>
    </Modal>
  );
}
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [mode, setMode] = useState<"copy" | "copied" | "manual">("copy");
  return (
    <>
      <button
        className="primary full"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setMode("copied");
          } catch {
            setMode("manual");
          }
        }}
      >
        {mode === "copied" ? (
          <>
            <Check /> Copied
          </>
        ) : (
          <>
            <Copy />
            {label}
          </>
        )}
      </button>
      {mode === "manual" && (
        <input
          aria-label="Copy link"
          className="copy-input"
          value={text}
          readOnly
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.currentTarget.select()}
        />
      )}
    </>
  );
}
export function Share({
  roster,
  seat,
  url,
  type,
  close,
}: {
  roster: Responder[];
  seat: number;
  url: string;
  type: "join" | "replay" | "race";
  close: () => void;
}) {
  return (
    <Modal
      title={
        type === "join"
          ? "Invite your crew"
          : type === "race"
            ? "Challenge a friend"
            : "Share the replay"
      }
      kicker="Room link"
      onClose={close}
    >
      <p>
        {type === "join"
          ? "Anyone with the link can play in this room. The first four people can act. Others can watch."
          : type === "race"
            ? "Your friend gets a fresh copy of this incident with your time to beat."
            : "Anyone with this link can review your crew’s decisions."}
      </p>
      {type === "join" && (
        <div className="crew-grid">
          {callsigns.map((name, i) => {
            const person = roster.find((p) => p.seat === i);
            return (
              <div key={name} className={person ? "occupied" : ""}>
                <span>{person ? name[0] : "+"}</span>
                <section>
                  <b>
                    {person ? name + (i === seat ? " (you)" : "") : "Open seat"}
                  </b>
                  {person && (
                    <small>
                      {person.focus ? districts[person.focus].name : "Joined"}
                    </small>
                  )}
                </section>
              </div>
            );
          })}
        </div>
      )}
      {localServer && (
        <p className="notice">
          <Info />
          Local build. Open this link in another tab or browser on this
          computer.
        </p>
      )}
      <CopyButton
        label={
          type === "join"
            ? "Copy room link"
            : type === "race"
              ? "Copy challenge link"
              : "Copy replay link"
        }
        text={url}
      />
      <p className="fine">Links expire 30 days after the room opens.</p>
    </Modal>
  );
}
export function Proof({
  s,
  index,
  close,
}: {
  s: Shift;
  index: number;
  close: () => void;
}) {
  const [cursor, setCursor] = useState(index);
  const turn = s.turns[cursor],
    r = turn.report,
    issue = r.issue;
  const url =
    trialBase && turn.via === "http"
      ? trialBase + trialPath(s.incident, actions(s).slice(0, cursor))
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
      <div className="hops">
        {r.hops.map((hop, i) => (
          <div key={hop.stage}>
            <b className={!r.passed && i === r.hops.length - 1 ? "down" : "ok"}>
              {hop.status}
            </b>
            <code>
              {hop.method} {hop.path}
            </code>
            <span>{hop.detail}</span>
          </div>
        ))}
      </div>
      {issue ? (
        <div className="event-detail">
          <b>Sentry · {issue.type}</b>
          <p>{issue.message}</p>
          <small>
            {issue.release} · {issue.id.slice(0, 12)}
          </small>
          <details>
            <summary>Event breadcrumbs</summary>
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
    </Modal>
  );
}
