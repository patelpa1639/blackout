import { CrewGrid } from "./CrewGrid";
import { FeaturedTakeover, type ChooseRun } from "./RecordedRuns";
import { InviteOptions } from "./Invite";
import { Offline } from "./Offline";
import { useOnline } from "../connectivity";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  Check,
  Copy,
  Activity,
  Timer,
  Users,
  MousePointer2,
  RadioTower,
  Info,
  RotateCcw,
  Bot,
  ChevronRight,
  Eye,
  Play,
  LoaderCircle,
} from "lucide-react";
import { incidentIds, briefs, type Incident } from "../../game/catalog";
import { type Responder } from "../../game/engine";
import { echo, headStart } from "../../game/recording";
import type { Display } from "../city/City";
import { sharedAvailable, localServer, openFeed, openVote } from "../session";
import { audienceLimit } from "../../game/audience";
import { asset, portable } from "../assets";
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
export function Help({
  close,
  guide,
}: {
  close: () => void;
  guide?: () => void;
}) {
  const connected = useOnline();
  return (
    <Modal title="Bring back the lights" kicker="How to play" onClose={close}>
      <div className="guide">
        <div>
          <Bot />
          <section>
            <h3>Make the call</h3>
            <p>
              Choose a fix, read one new clue and vote again. Only your final
              call scores. Compare both outcomes with Echo, a recorded AI
              opponent.
            </p>
          </section>
        </div>
        <div>
          <RadioTower />
          <section>
            <h3>Vote as a group</h3>
            <p>
              {sharedAvailable && connected
                ? "Choose Play together, then Host a vote. Up to " +
                  audienceLimit +
                  " people can play. Choose Rehearse both roles to try it on one device."
                : "Open the connected edition to host a vote or join one with a room code."}
            </p>
          </section>
        </div>
        <div>
          <MousePointer2 />
          <section>
            <h3>Start a timed incident</h3>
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
              {sharedAvailable && connected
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
      {guide && (
        <button className="secondary full" onClick={guide}>
          <Play /> Watch a guided drill
        </button>
      )}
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
  onGuide,
  initial = "timed",
  together = false,
  close,
}: {
  onPlay: Play;
  onGuide: ChooseRun;
  together?: boolean;
  initial?: "timed" | "practice" | "echo";
  close: () => void;
}) {
  const [mode, setMode] = useState(initial);
  const connected = useOnline();
  return (
    <Modal
      title={together ? "Play together" : "Choose an incident"}
      kicker={together ? "Invite before starting" : "Port Meridian"}
      onClose={close}
      wide
    >
      {together && sharedAvailable && connected && (
        <section className="vote-shortcut" aria-label="Make the call together">
          <div>
            <b>Make the call</b>
            <span>Up to {audienceLimit} voters</span>
          </div>
          <button onClick={() => openVote("host")}>Host a vote</button>
          <button onClick={() => openVote("vote")}>Join a vote</button>
        </section>
      )}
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
      {!together && mode === "echo" && <FeaturedTakeover onChoose={onGuide} />}
      <p className="mode-detail">
        {mode === "timed"
          ? "Restore service in five minutes. Your best times stay on this device."
          : mode === "practice"
            ? "Take your time. The drill ends after ten ineffective repairs."
            : "Race the recorded AI. Each target includes your " +
              headStart / 1000 +
              "-second head start."}
      </p>
      {together && (
        <p className="room-intro">
          <Users />
          Pick an incident to open a ready room. Share your link before the
          first test.
        </p>
      )}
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
          decision and checked the outcome.{" "}
          {!portable && connected && (
            <a
              href="./echo.html"
              className="clip-link"
              referrerPolicy="no-referrer"
            >
              Watch the 10-second mistake
            </a>
          )}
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
      <Offline />
      <div className="about">
        <RadioTower />
        <p>
          <b>Port Meridian is fictional.</b> All orders, outages and losses are
          simulated. The game checks a real software fixture after each repair.
          It never contacts a store or a bank.
        </p>
      </div>
      <div className="credits">
        {portable
          ? "Offline edition · "
          : "Built with Convex, Sentry and Mastra · "}
        Sound effects by Sound
        {import.meta.env.PROD && (
          <a
            href={asset("notices.txt")}
            download={portable ? "Blackout-notices.txt" : undefined}
            target={portable ? undefined : "_blank"}
            rel="noreferrer"
          >
            Licenses
          </a>
        )}
      </div>
      <button className="primary full" onClick={close}>
        Done <Check />
      </button>
    </Modal>
  );
}
export function CopyButton({
  text,
  label,
  secondary = false,
}: {
  text: string;
  label: string;
  secondary?: boolean;
}) {
  const [mode, setMode] = useState<"copy" | "copied" | "manual">("copy");
  return (
    <>
      <button
        className={secondary ? "secondary full" : "primary full"}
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
export function CrewLinks({ url }: { url: string }) {
  const [watching, setWatching] = useState(false);
  const [feed, setFeed] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = watching ? feed : url;
  async function create() {
    setWatching(true);
    if (feed || pending) return;
    setFailed(false);
    setPending(true);
    try {
      setFeed(await openFeed());
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="crew-links">
      <div className="link-kind" role="group" aria-label="Link access">
        <button aria-pressed={!watching} onClick={() => setWatching(false)}>
          <Users /> Join crew
        </button>
        <button aria-pressed={watching} onClick={create}>
          {watching && pending ? <LoaderCircle className="spin" /> : <Eye />}
          Watch only
        </button>
      </div>
      {active && (
        <>
          <CopyButton
            key={active}
            label={watching ? "Copy watch link" : "Copy room link"}
            text={active}
            secondary
          />
          <InviteOptions
            key={"options" + active}
            url={active}
            demo
            watching={watching}
          />
        </>
      )}
      <p className="fine invite-note" role="status">
        {watching && failed
          ? "No watch link yet. Check your connection and try Watch only again."
          : watching
            ? "Viewers follow live and can replay. All seats stay available."
            : "Up to four players can join. Extra people can watch."}
        {localServer ? " Local links work on this computer." : ""}
      </p>
    </div>
  );
}
export function Share({
  roster,
  seat,
  url,
  replayEvent,
  type,
  close,
}: {
  roster: Responder[];
  seat: number;
  url: string;
  replayEvent: number;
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
      kicker={
        type === "replay"
          ? "Event " + replayEvent + " · Read only"
          : "Room link"
      }
      onClose={close}
    >
      {type === "join" ? (
        <>
          <CrewGrid roster={roster} seat={seat} />
          <CrewLinks url={url} />
        </>
      ) : (
        <>
          <p>
            {type === "race"
              ? "Your friend gets a fresh copy of this incident with your time to beat."
              : "The replay opens at this event. Viewers can review every decision and try a different repair in practice. Your score stays the same."}
          </p>
          {localServer && (
            <p className="notice">
              <Info />
              Local build. Open this link in another tab or browser on this
              computer.
            </p>
          )}
          <CopyButton
            label={type === "race" ? "Copy challenge link" : "Copy replay link"}
            text={url}
          />
          <InviteOptions url={url} />
        </>
      )}
      <p className="fine">Links expire 30 days after the room opens.</p>
    </Modal>
  );
}
