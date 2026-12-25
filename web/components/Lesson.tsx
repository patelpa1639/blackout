import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  briefs,
  districts,
  isIncident,
  type District,
} from "../../game/catalog";
import { lessonFrame, type Lesson } from "../../game/lesson";
import { recording } from "../../game/echo";
import { City, type Display } from "../city/City";
import { statusMap } from "../city/signals";
import { cue } from "../audio";
import { icons } from "../icons";
import { raceTime } from "../format";
import { lessonLink, takeOver } from "../session";
import { portable } from "../assets";
import { onLoopback } from "../deployment";
import { CopyButton, Modal, Wordmark } from "./Common";
import { InviteOptions } from "./Invite";
import { Proof } from "./Proof";
import "./lesson.css";

export function GuidedDrill({
  lesson,
  display,
  motion,
  audio,
  toggleSound,
  exit,
  play,
}: {
  lesson: Lesson;
  display: Display;
  motion: boolean;
  audio: boolean;
  toggleSound: () => void;
  exit: () => void;
  play: () => void;
}) {
  const [step, setStep] = useState(lesson.step);
  const [playing, setPlaying] = useState(
    motion && !lesson.paused && !document.hidden,
  );
  const [open, setOpen] = useState<
    District | "proof" | "about" | "share" | null
  >(null);
  const { state } = lesson;
  const frame = lessonFrame(state, step);
  const { report, node, move, last } = frame;
  const stop = report.hops.at(-1)!;
  const done = step === last;
  const peek =
    open && open !== "proof" && open !== "about" && open !== "share"
      ? open
      : null;
  const url = lessonLink(state.incident, step);
  const focus = peek ?? node;
  const signals = statusMap(report, null, frame.visible, focus);
  const Icon = report.passed
    ? Check
    : move?.kind === "inspect" || !node
      ? Search
      : icons[node];

  function jump(next: number) {
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, next)));
  }
  function examine(target: NonNullable<typeof open>) {
    setPlaying(false);
    setOpen(target);
  }
  const close = () => setOpen(null);
  useEffect(() => {
    const stopIfHidden = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", stopIfHidden);
    return () => document.removeEventListener("visibilitychange", stopIfHidden);
  }, []);
  useEffect(() => {
    if (!playing || open) return;
    if (step >= last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep(step + 1), 6800);
    return () => window.clearTimeout(timer);
  }, [step, playing, last, open]);
  useEffect(() => {
    cue(done ? "restore" : !step ? "trip" : move?.penalty ? "miss" : "focus");
  }, [step, done, move?.penalty]);

  return (
    <div className={"app play guided" + (motion ? "" : " no-motion")}>
      <City
        home={false}
        interactive
        designing={false}
        display={display}
        motion={motion}
        roster={[]}
        seat={-1}
        report={report}
        selected={focus}
        signals={signals}
        onSelect={examine}
      />
      <header className="header">
        <button
          className="back"
          onClick={exit}
          aria-label="Blackout, back to menu"
        >
          <ArrowLeft />
          <Wordmark />
        </button>
        <button className="lesson-host" onClick={() => examine("about")}>
          <Bot /> Recorded Echo
        </button>
        <nav aria-label="Guide controls">
          {!portable && (
            <button
              className="circle"
              onClick={() => examine("share")}
              aria-label="Share this step"
              title="Share this step"
            >
              <Share2 />
            </button>
          )}
          <button
            className="circle audio"
            onClick={toggleSound}
            aria-label={audio ? "Mute sound" : "Enable sound"}
          >
            {audio ? <Volume2 /> : <VolumeX />}
          </button>
        </nav>
      </header>
      <main className="operation">
        <div className="rail">
          <section
            className="panel console lesson-card"
            aria-label="Guided replay"
          >
            <div className="eyebrow">
              <span>Guided replay</span>
              <span>
                Step {step + 1} of {last + 1}
              </span>
            </div>
            <h1>{briefs[state.incident].title}</h1>
            <button className="trace-row" onClick={() => examine("proof")}>
              <Activity />
              <span>Order trace</span>
              <b className={report.passed ? "ok" : "down"}>
                {stop.status} · {stop.path}
              </b>
              <ChevronRight />
            </button>
            <div className="lesson-note" aria-live="polite" aria-atomic="true">
              <h2
                className={report.passed ? "ok" : move?.penalty ? "down" : ""}
              >
                <Icon />
                {frame.title}
              </h2>
              <p>{frame.explanation}</p>
            </div>
            <input
              type="range"
              className="timeline"
              aria-label="Guide position"
              min={0}
              max={last}
              aria-valuetext={
                "Step " + (step + 1) + " of " + (last + 1) + ". " + frame.title
              }
              value={step}
              onChange={(e) => jump(Number(e.target.value))}
            />
            <div className="player">
              <button
                aria-label="Previous step"
                onClick={() => jump(step - 1)}
                disabled={!step}
              >
                <ChevronLeft />
              </button>
              <button
                onClick={() => {
                  if (done) {
                    setStep(0);
                    setPlaying(true);
                  } else setPlaying(!playing);
                }}
              >
                {done ? <RotateCcw /> : playing ? <Pause /> : <Play />}
                {done ? "Replay" : playing ? "Pause" : "Play"}
              </button>
              <button
                aria-label="Next step"
                onClick={() => jump(step + 1)}
                disabled={done}
              >
                <ChevronRight />
              </button>
            </div>
            <button
              className="primary full"
              onClick={() => {
                window.scrollTo(0, 0);
                if (done) play();
                else takeOver(step);
              }}
            >
              {done ? <Play /> : <GitBranch />}
              {done
                ? isIncident(state.incident)
                  ? "Race Echo"
                  : "Play this outage"
                : "Take over here"}
              <ArrowRight />
            </button>
            <span className="risk">
              {done
                ? isIncident(state.incident)
                  ? "Timed race · You get a 20-second head start."
                  : "Five minutes · Fresh unranked city"
                : "Practice at this step. No timer or score."}
            </span>
          </section>
        </div>
        <button
          className="history"
          onClick={() => examine("about")}
          aria-description="View Echo’s recording notes"
          title="View Echo’s recording notes"
        >
          <Bot />
          <span>Echo</span>
          <i />
          <b>{raceTime(frame.at)}</b>
          <ChevronRight />
        </button>
      </main>
      {open === "proof" && <Proof s={state} index={frame.test} close={close} />}
      {open === "share" && (
        <Modal
          title="Share this step"
          kicker={briefs[state.incident].title + " · Step " + (step + 1)}
          onClose={close}
        >
          <p>
            The guide opens at <b>{frame.title}</b>.{" "}
            {done
              ? "A friend can review Echo’s decisions or play the outage."
              : "A friend can take over here and compare their repairs with Echo’s."}
          </p>
          {onLoopback(location.hostname) && (
            <p className="fine">This local link works on this computer.</p>
          )}
          <CopyButton text={url} label="Copy guide link" />
          <InviteOptions url={url} />
        </Modal>
      )}
      {open === "about" && (
        <Modal title="How Echo played" kicker="Recorded replay" onClose={close}>
          <p>
            Mastra recorded a run by {recording(state.incident).model} on a DGX
            Spark. The model inspected services and chose repairs. The game
            checked each order.
          </p>
          <div className="notice">
            <Bot />
            <span>
              {move
                ? "“" + move.radio + "”"
                : "Waiting for the first inspection."}
            </span>
          </div>
          <p>
            The guide slows down each step so you can read it. Echo’s clock
            shows its recorded time and penalties. Solo practice and replay run
            on this device.
          </p>
          <button className="primary full" onClick={close}>
            Back to guide
          </button>
        </Modal>
      )}
      {peek && (
        <Modal
          title={districts[peek].name}
          kicker={"Test " + (frame.test + 1) + " · Service report"}
          onClose={close}
        >
          <p>{districts[peek].role}.</p>
          <div className={"notice " + report.readings[peek].status}>
            <Activity />
            <span>{report.readings[peek].detail}</span>
          </div>
          <p>
            <b>{districts[peek].action}</b> · {districts[peek].effect}
          </p>
          <button className="primary full" onClick={close}>
            Back to guide
          </button>
        </Modal>
      )}
    </div>
  );
}
