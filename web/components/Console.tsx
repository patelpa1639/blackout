import { isBlackout } from "../../game/blackouts";
import { portable } from "../assets";
import { Signals, QuickSignals } from "./Signals";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Activity,
  Check,
  TriangleAlert,
  Trophy,
  Search,
  RotateCcw,
  Share2,
  FastForward,
  Mic,
  Keyboard,
  ChevronLeft,
  List,
  Flag,
  Zap,
  Timer,
  Bot,
  ShieldCheck,
  History,
  Play,
  Pause,
  MousePointer2,
  GitBranch,
  FileText,
  Eye,
} from "lucide-react";
import {
  districts,
  briefs,
  incidentIds,
  limitMs,
  penaltyMs,
  callsigns,
  type District,
} from "../../game/catalog";
import {
  elapsed,
  loss,
  saved,
  latest,
  misses,
  timeline,
  finished,
  type Shift,
  type Moment,
  type Responder,
} from "../../game/engine";
import { headStart, type Race } from "../../game/recording";
import { appliedPenalty, missedTurn } from "../../game/repairReview";
import { serverTime } from "../session";
import { clock, number, short, money } from "../format";
import { comparisonText } from "./Review";
import { icons } from "../icons";

export function useElapsed(s: Shift) {
  const [now, setNow] = useState(serverTime);
  useEffect(() => {
    if (s.phase !== "live" || s.mode === "practice") return;
    setNow(serverTime());
    const tick = setInterval(() => setNow(serverTime()), 200);
    return () => clearInterval(tick);
  }, [s.phase, s.changedAt, s.mode]);
  return elapsed(s, now);
}
export function Stats({
  state: s,
  snapshot,
}: {
  state: Shift;
  snapshot?: number;
}) {
  const live = useElapsed(s);
  const t = snapshot ?? live;
  if (s.mode === "practice")
    return (
      <div className="stats practice">
        <span className="label">{s.rewind ? "Rewind" : "Practice"}</span>
        <strong>
          {10 - Math.floor(t / penaltyMs)}{" "}
          {t === 9 * penaltyMs ? "try" : "tries"} left
        </strong>
      </div>
    );
  return (
    <div className="stats">
      <div className={limitMs - t <= 30000 && !finished(s) ? "urgent" : ""}>
        <Timer />
        <span>Time left</span>
        <strong>{clock(limitMs - t, true)}</strong>
      </div>
      <div>
        <Activity />
        <span>Simulated loss</span>
        <strong>{money(loss(t))}</strong>
      </div>
    </div>
  );
}
export function RaceBar({
  state,
  race,
  onLog,
}: {
  state: Shift;
  race: Race;
  onLog: () => void;
}) {
  const time = useElapsed(state);
  const active = race.moves.filter((m) => m.at <= time);
  const move = active.at(-1);
  const head = race.name === "Echo" && time < headStart;
  const remaining = Math.max(0, race.spent - time);
  return (
    <button
      className="race-bar"
      title="Open activity log"
      aria-description="Open activity log"
      onClick={onLog}
    >
      {race.name === "Echo" ? <Bot /> : <Flag />}
      <span className="rival-text">
        <b>
          {head
            ? "Echo starts in " + clock(headStart - time, true)
            : remaining > 0
              ? "Beat " + race.name + " · " + short(remaining) + " left"
              : race.name + " finished in " + short(race.spent)}
        </b>
        <small>
          {head
            ? "Recorded AI run · 20s head start"
            : remaining > 0
              ? move
                ? move.kind === "repair"
                  ? districts[move.node].action
                  : "Inspecting " + districts[move.node].name
                : "Watch the clock"
              : "Keep playing to restore service."}
        </small>
      </span>
      <ChevronRight className="chevron" />
    </button>
  );
}
export function momentText(moment: Moment) {
  if (moment.kind === "timeout") return "Drill ended";
  if (moment.kind === "inspect")
    return (
      callsigns[moment.discovery.seat] +
      " inspected " +
      districts[moment.discovery.node].name
    );
  if (!moment.turn.node) return "Order test failed";
  return (
    callsigns[moment.turn.seat] + " · " + districts[moment.turn.node].action
  );
}
function statusText(s: Shift) {
  const t = s.turns.at(-1)!;
  if (!t.node && s.rewind) {
    if (s.rewind.lesson !== undefined)
      return (
        "You took over at test " +
        s.rewind.test +
        ". Try your own repair, then compare it with Echo’s."
      );
    const first = s.rewind.original[0];
    return (
      "Rewound to test " +
      s.rewind.test +
      ". " +
      (first
        ? "Last time you chose “" + districts[first.node].action + "”."
        : "Time ran out here.")
    );
  }
  if (!t.node) return briefs[s.incident].alert;
  if (t.penalty)
    return (
      "No improvement. " +
      (s.mode === "practice" ? "One try used." : "30 seconds lost.")
    );
  if (t.node === "database" && t.report.hops.at(-1)?.stage === "catalog")
    return "The source is fixed. The cache still holds the empty copy.";
  return "Partial recovery. " + t.report.summary + ".";
}
export function Inspector({
  state: s,
  selected,
  spectator,
  roster,
  seat,
  onLog,
  canAct,
  onLook,
  onAct,
  onProof,
  busy,
  onGuide,
  onVoice,
  voice,
  showVoice,
}: {
  state: Shift;
  selected: District | null;
  roster: Responder[];
  seat: number;
  onLog: () => void;
  spectator?: { following: string | null; resume: (() => void) | null };
  canAct: boolean;
  onLook: (d: District) => void;
  onAct: (d: District) => void;
  onProof: () => void;
  busy: boolean;
  onGuide: () => void;
  onVoice: () => void;
  voice: boolean;
  showVoice: boolean;
}) {
  const r = latest(s)!;
  const current = s.turns.at(-1)!;
  const mystery = isBlackout(s.incident);
  const cause = r.hops.at(-1)!.district;
  const hint = !s.rewind && s.incident === "checkout" && s.turns.length === 1;
  const reading = selected ? r.readings[selected] : null;
  const service = selected ? districts[selected] : null;
  const Icon = selected ? icons[selected] : Search;
  const hotspot = r.hops.at(-1)!;
  const crew = roster.length > 1;
  return (
    <section className="console panel" aria-label="Incident response">
      <div className="brief">
        <div className="eyebrow">
          <span className="live-dot" />
          {mystery ? "Crew challenge" : "Incident " + number(s.incident)}{" "}
          <span className="dash" />{" "}
          {spectator
            ? "Watching"
            : s.phase === "checking"
              ? "Checking"
              : s.mode === "practice"
                ? "Practice"
                : "Live"}
        </div>
        <h1>{briefs[s.incident].title}</h1>
        <p role="status" className={current.penalty ? "penalized" : ""}>
          {statusText(s)}
        </p>
      </div>
      <button
        className="trace-row"
        onClick={onProof}
        title="Inspect order trace"
      >
        <Activity />
        <span>Order trace</span>
        <b className="down">
          {hotspot.status} · {hotspot.path}
        </b>
        <ChevronRight />
      </button>
      {reading && selected && service ? (
        <section className="reading" aria-live="polite">
          <div className={"reading-head " + reading.status}>
            <Icon />
            <h2>{service.name}</h2>
            <span>{reading.metric}</span>
          </div>
          <p>{reading.detail}</p>
          {spectator &&
            (spectator.resume ? (
              <button className="secondary full" onClick={spectator.resume}>
                <Eye /> Follow the crew
              </button>
            ) : (
              <div className="following">
                <Eye /> Following {spectator.following}
              </div>
            ))}
          {canAct && (
            <>
              <button
                className="primary full repair"
                disabled={busy}
                onClick={() => onAct(selected)}
              >
                <Zap size={18} fill="currentColor" />
                {busy ? "Testing…" : service.action}
                <ArrowRight />
              </button>
              <span className="risk">
                {s.mode === "practice"
                  ? "An ineffective repair costs one try."
                  : "No improvement costs 30 seconds."}
              </span>
              {crew && (
                <QuickSignals
                  key={selected + s.turns.length}
                  node={selected}
                  active={roster.find((person) => person.seat === seat)?.signal}
                  revision={s.turns.length}
                  disabled={busy}
                />
              )}
            </>
          )}
        </section>
      ) : (
        <section className="first-look">
          <div className="step-title">
            <MousePointer2 />
            <h2>{spectator ? "Following the crew" : "Inspect a district"}</h2>
          </div>
          <p>
            {spectator
              ? "Watch inspections here or select any service for a closer look. Only the crew can make repairs."
              : hint
                ? "Start with the red Payments tower. Read its report, then choose a repair."
                : briefs[s.incident].goal +
                  " Select a landmark to see its report."}
          </p>
          <button
            className="secondary full"
            onClick={() => (mystery ? onProof() : onLook(cause))}
          >
            <Search />
            {mystery
              ? "Follow order B-417"
              : "Inspect " + districts[cause].name}
            <ArrowRight />
          </button>
        </section>
      )}
      {crew && (
        <Signals roster={roster} seat={seat} onLook={onLook} onMore={onLog} />
      )}
      <div className="utilities">
        <button onClick={onGuide}>
          <List /> All services
        </button>
        {canAct && showVoice ? (
          <button onClick={onVoice} aria-pressed={voice}>
            {portable ? <Keyboard /> : <Mic />}
            {portable ? "Commands" : voice ? "Listening…" : "Voice"}
          </button>
        ) : (
          <button onClick={onProof}>
            <Activity />
            Proof
          </button>
        )}
      </div>
    </section>
  );
}
export function Outcome({
  state: s,
  race,
  replay,
  share,
  retry,
  next,
  proof,
  report,
  compare,
  previous,
  onBoard,
  canShare,
  watching,
}: {
  state: Shift;
  race: Race | null;
  replay: () => void;
  share: () => void;
  retry: () => void;
  next: () => void;
  proof: () => void;
  report: () => void;
  compare: () => void;
  previous?: () => void;
  onBoard?: () => void;
  canShare: boolean;
  watching: boolean;
}) {
  const won = s.phase === "won",
    practice = s.mode === "practice",
    count = s.turns.length - 1;
  const fixes = count + " repair" + (count === 1 ? "" : "s");
  const canChallenge = canShare && won && !practice && !watching;
  const timedResult =
    !won && race
      ? "Compare with " + race.name
      : race
        ? s.spent === race.spent
          ? "Tied with " + race.name
          : s.spent < race.spent
            ? "Beat " + race.name + " by " + short(race.spent - s.spent)
            : race.name + " was " + short(s.spent - race.spent) + " faster"
        : "";
  return (
    <section
      className={"panel console outcome " + (won ? "win" : "fail")}
      aria-live="polite"
    >
      <div className="eyebrow">
        {won ? <Check /> : <TriangleAlert />}
        {briefs[s.incident].title} ·{" "}
        {s.contest
          ? "Crew " + s.contest.team
          : isBlackout(s.incident)
            ? "Custom"
            : number(s.incident) + "/06"}
      </div>
      <h1>
        {won ? "Power restored" : practice ? "No tries left" : "Time’s up"}
      </h1>
      <p>
        {s.rewind
          ? comparisonText(s)
          : won
            ? "Order B-417 reached the docks. All five services are back online."
            : briefs[s.incident].tip}
      </p>
      <div className="score">
        <span>
          {practice
            ? "Repairs"
            : won
              ? "Simulated sales saved"
              : "Simulated sales lost"}
        </span>
        <strong>
          {practice ? count : money(won ? saved(s) : loss(s.spent))}
        </strong>
        <button
          className="report-trigger"
          onClick={report}
          aria-label="Incident report"
        >
          <FileText />
          Report
        </button>
        <div>
          {practice
            ? misses(s) + (misses(s) === 1 ? " mistake" : " mistakes")
            : short(s.spent) +
              "  /  " +
              fixes +
              "  /  " +
              misses(s) +
              (misses(s) === 1 ? " miss" : " misses")}
        </div>
      </div>
      {race && (
        <button className="rival-result" onClick={compare} title="Compare runs">
          <Flag />
          {timedResult}
          <ChevronRight />
        </button>
      )}
      <button
        className="primary full"
        onClick={s.rewind ? compare : onBoard ? retry : won ? next : retry}
      >
        {s.rewind
          ? "Compare repairs"
          : onBoard
            ? "Race again"
            : won
              ? isBlackout(s.incident) || s.incident === incidentIds.at(-1)
                ? "Choose incident"
                : "Next incident"
              : "Try again"}
        <ArrowRight />
      </button>
      <div className="debrief-actions">
        <button className="secondary" onClick={replay}>
          <History /> Replay
        </button>
        {onBoard ? (
          <button className="secondary" onClick={onBoard}>
            <Trophy />
            Standings
          </button>
        ) : canChallenge ? (
          <button className="secondary" onClick={share}>
            <Share2 /> Challenge
          </button>
        ) : (
          <button className="secondary" onClick={proof}>
            <Activity /> Trace
          </button>
        )}
      </div>
      <div className="utilities">
        {onBoard ? (
          <button onClick={share}>
            <Share2 />
            Share replay
          </button>
        ) : previous ? (
          <button onClick={previous}>
            <RotateCcw />
            {s.rewind?.lesson !== undefined
              ? "Back to guide"
              : "Previous results"}
          </button>
        ) : (
          <button onClick={won || s.rewind ? retry : next}>
            {won ? <RotateCcw /> : <FastForward />}
            {s.rewind ? "Start over" : won ? "Try again" : "Next incident"}
          </button>
        )}
        {onBoard || canChallenge ? (
          <button onClick={proof}>
            <ShieldCheck />
            Proof
          </button>
        ) : canShare ? (
          <button onClick={share}>
            <Share2 />
            Share replay
          </button>
        ) : null}
      </div>
    </section>
  );
}
export function Replay({
  state: s,
  position,
  setPosition,
  onClose,
  onProof,
  onPractice,
  busy,
  onShare,
}: {
  state: Shift;
  position: number;
  setPosition: (i: number) => void;
  onClose: () => void;
  onProof: () => void;
  onPractice: (index: number) => void;
  busy: boolean;
  onShare?: () => void;
}) {
  const frames = timeline(s),
    frame = frames[position] ?? frames[0],
    turn = s.turns[frame.index];
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (position === frames.length - 1) setPlaying(false);
      else setPosition(position + 1);
    }, 1700);
    return () => clearTimeout(timer);
  }, [position, frames.length, playing]);
  function go(i: number) {
    setPlaying(false);
    setPosition(i);
  }
  return (
    <section className="panel console replay">
      <div className="eyebrow">
        <History /> Incident replay
      </div>
      <h1>{briefs[s.incident].title}</h1>
      <div className="scrub">
        <strong>
          {s.mode === "practice"
            ? "Test " + (frame.index + 1)
            : "+" + clock(frame.at)}
        </strong>
        <span>
          {position + 1} / {frames.length}
        </span>
      </div>
      <input
        className="timeline"
        aria-label="Replay position"
        aria-valuetext={
          "Event " +
          (position + 1) +
          " of " +
          frames.length +
          ". " +
          momentText(frame)
        }
        type="range"
        min={0}
        max={frames.length - 1}
        value={position}
        onChange={(e) => go(Number(e.target.value))}
      />
      <div className="player">
        <button
          aria-label="Previous event"
          disabled={!position}
          onClick={() => go(position - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          onClick={() => {
            if (position === frames.length - 1) setPosition(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause" : "Play"}
        </button>
        <button
          aria-label="Next event"
          disabled={position === frames.length - 1}
          onClick={() => go(position + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="frame">
        <b>{momentText(frame)}</b>
        <p>
          {frame.kind === "inspect"
            ? turn.report.readings[frame.discovery.node].detail
            : frame.kind === "timeout"
              ? "Order test still failing."
              : turn.penalty
                ? (s.mode === "practice"
                    ? "−1 try · "
                    : "+" + appliedPenalty(turn) / 1000 + "s · ") +
                  (missedTurn(s, frame.index) ?? turn.report.summary)
                : turn.report.summary}
        </p>
      </div>
      <div className="utilities">
        <button
          onClick={() => {
            setPlaying(false);
            onProof();
          }}
        >
          <Activity /> Order trace
        </button>
        {onShare && (
          <button
            onClick={() => {
              setPlaying(false);
              onShare();
            }}
          >
            <Share2 /> Share replay
          </button>
        )}
      </div>
      <button
        className="primary full branch"
        disabled={busy}
        onClick={() => {
          setPlaying(false);
          onPractice(turn.report.passed ? frame.index - 1 : frame.index);
        }}
      >
        <GitBranch />
        {busy
          ? "Starting practice…"
          : turn.report.passed
            ? "Retry final repair"
            : "Practice from here"}
      </button>
      <button className="soft" onClick={onClose}>
        Back to results <ArrowRight />
      </button>
    </section>
  );
}
