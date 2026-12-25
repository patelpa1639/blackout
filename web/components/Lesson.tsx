import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  LoaderCircle,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  briefs,
  districts,
  isDistrict,
  isIncident,
  type District,
} from "../../game/catalog";
import { lessonFrame, type Lesson } from "../../game/lesson";
import { EchoDecision } from "./EchoDecision";
import { RecordedRuns } from "./RecordedRuns";
import { City, type Display } from "../city/City";
import { statusMap } from "../city/signals";
import { cue } from "../audio";
import { icons } from "../icons";
import { raceTime } from "../format";
import {
  lessonLink,
  openLesson,
  sharedAvailable,
  takeOver,
  takeOverTogether,
} from "../session";
import { useOnline } from "../connectivity";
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
    District | "proof" | "about" | "share" | "crew" | "runs" | null
  >(null);
  const { state } = lesson;
  const frame = lessonFrame(state, step);
  const { report, node, move, last } = frame;
  const stop = report.hops.at(-1)!;
  const done = step === last;
  const online = useOnline();
  const canInvite = !done && !portable && sharedAvailable && online;
  const peek = isDistrict(open) ? open : null;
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
        <button
          className="lesson-host"
          aria-haspopup="dialog"
          title="See what Echo knew before each decision"
          onClick={() => examine("about")}
        >
          <Bot /> Recorded Echo
          <ChevronDown aria-hidden />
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
            <h1>
              <button
                className="choose-run"
                aria-label={"Choose recording, " + briefs[state.incident].title}
                aria-haspopup="dialog"
                title="Choose a recorded run"
                onClick={() => examine("runs")}
              >
                {briefs[state.incident].title}
                <ChevronDown aria-hidden />
              </button>
            </h1>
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
            <div className={canInvite ? "lesson-handoff" : undefined}>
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
              {canInvite ? (
                <div className="lesson-crew">
                  <span>No timer or score.</span>
                  <button
                    aria-haspopup="dialog"
                    aria-label="Play together"
                    title="Play together"
                    onClick={() => examine("crew")}
                  >
                    <Users /> <span>Play together</span>
                  </button>
                </div>
              ) : (
                <span className="risk">
                  {done
                    ? isIncident(state.incident)
                      ? "Timed race · You get a 20-second head start."
                      : "Five minutes · Fresh unranked city"
                    : "Practice at this step. No timer or score."}
                </span>
              )}
            </div>
          </section>
        </div>
        <button
          className="history"
          onClick={() => examine("about")}
          aria-description="See what Echo knew before each decision"
          title="See what Echo knew before each decision"
        >
          <Bot />
          <span>Echo</span>
          <i />
          <b>{raceTime(frame.at)}</b>
          <ChevronRight />
        </button>
      </main>
      {open === "proof" && <Proof s={state} index={frame.test} close={close} />}
      {open === "runs" && (
        <Modal
          title="Recorded runs"
          kicker="Guided replay"
          onClose={close}
          wide
        >
          <RecordedRuns
            current={state.incident}
            onChoose={(id, position) => {
              close();
              openLesson(id, position);
            }}
          />
        </Modal>
      )}
      {open === "crew" && (
        <Modal
          title="Take over together"
          kicker={briefs[state.incident].title + " · Step " + (step + 1)}
          onClose={close}
        >
          {canInvite ? (
            <GuideCrew primary step={step} test={frame.test + 1} />
          ) : (
            <p role="status">
              Reconnect to open a crew room. Close this dialog to play solo.
            </p>
          )}
        </Modal>
      )}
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
          {canInvite && <GuideCrew step={step} test={frame.test + 1} />}
        </Modal>
      )}
      {open === "about" && (
        <EchoDecision state={state} step={step} jump={jump} close={close} />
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

function GuideCrew({
  step,
  test,
  primary = false,
}: {
  step: number;
  test: number;
  primary?: boolean;
}) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  async function openRoom() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    setBusy(true);
    try {
      await takeOverTogether(step, controller.signal);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section
      className={primary ? "crew-start" : "guide-crew"}
      aria-label="Play together"
    >
      {!primary && <h3>Take over together</h3>}
      <p>
        Start at test {test} with up to four players. Invite your crew before
        you begin. Compare your repairs with Echo’s at the end.
      </p>
      <button
        className={primary ? "primary full" : "secondary full"}
        onClick={openRoom}
        disabled={busy}
      >
        {busy ? <LoaderCircle className="spin" /> : <Users />}
        {busy ? "Opening room…" : "Open crew room"}
      </button>
      {failed && (
        <p className="fine" role="alert">
          The room did not open. Try again or close this dialog to play solo.
        </p>
      )}
    </section>
  );
}
