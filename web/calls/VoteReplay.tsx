import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CirclePlay,
  Pause,
  Play,
  RotateCcw,
  Users,
  X,
} from "lucide-react";
import type { AudienceTotals, Vote } from "../../game/audience";
import {
  calls,
  choices,
  letter,
  type Choice,
  type Turn,
} from "../../game/calls";
import { recordedVotes, replayStats, voteLights } from "../../game/voteReplay";
import type { CallTest } from "../../lab/calls";
import { money } from "../../lab/manifest";
import { Modal } from "../components/Common";
import { point, position } from "./switches";
import "./voteReplay.css";

const duration = 3550;
const grid = choices.flatMap((side) =>
  Array.from({ length: 64 }, (_, at) => point({ side, at })),
);
const ink = (n: Choice, success: Choice) =>
  n === success ? "#58ebd4" : "#ff8477";
const noun = (n: number, singular: string) =>
  n + " " + singular + (n === 1 ? "" : "s");
type Details = ReturnType<typeof replayStats>;

// Only this illustration updates while the replay is running. Scrubbing,
// switching tabs or dismissing it never changes the actual ballot or score.
function Movement({
  totals,
  success,
  animate,
}: {
  totals: AudienceTotals;
  success: Choice;
  animate: boolean;
}) {
  const [t, seek] = useState(animate ? 0 : 1);
  const [playing, play] = useState(animate);
  const clock = useRef(t);
  const lights = useMemo(() => voteLights(totals), [totals]);
  useEffect(() => {
    if (!playing) return;
    let previous: number | undefined, frame: number;
    function tick(now: number) {
      const dt = previous === undefined ? 0 : Math.min(80, now - previous);
      previous = now;
      if (!document.hidden) {
        clock.current = Math.min(1, clock.current + dt / duration);
        seek(clock.current);
      }
      if (clock.current < 1) frame = requestAnimationFrame(tick);
      else play(false);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  function to(value: number, go = false) {
    clock.current = value;
    seek(value);
    play(go);
  }
  const label = playing
    ? "Pause"
    : t >= 1
      ? "Replay"
      : t > 0
        ? "Resume"
        : "Play";
  return (
    <>
      <svg className="vote-route" aria-hidden="true" viewBox="0 0 592 181">
        {grid.map(({ x, y }, i) => (
          <circle key={i} cx={x} cy={y} r="6" fill="#213449" />
        ))}
        {[totals.bToA, totals.aToB].map((count, i) => {
          const end = i === 0 ? 0 : 1;
          return (
            <g key={end} fill={ink(end, success)} opacity={count ? 1 : 0.65}>
              <text x="296" y={end === 0 ? 36 : 160} textAnchor="middle">
                {count}
                {end === 0 ? "  B → A" : "  A → B"}
              </text>
              <path
                stroke="currentColor"
                strokeDasharray="3 7"
                opacity=".65"
                d={end === 0 ? "M209 62H383" : "M209 119H383"}
              />
              <path
                d={end === 0 ? "M216 55l-13 7 13 7z" : "M376 112l13 7-13 7z"}
              />
            </g>
          );
        })}
        {lights.map((l, i) => {
          const { x, y, alpha, side, moving } = position(l, t);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={moving ? 7.5 : 6}
              opacity={alpha}
              fill={ink(side, success)}
              stroke={moving ? "#fffcf0" : "none"}
              strokeWidth={moving ? 1.3 : 0}
            />
          );
        })}
      </svg>
      <div className="vote-controls">
        <button
          type="button"
          onClick={() => (playing ? play(false) : to(t >= 1 ? 0 : t, true))}
        >
          {playing ? <Pause /> : t >= 1 ? <RotateCcw /> : <Play />}
          {label}
        </button>
        <button type="button" aria-pressed={t === 0} onClick={() => to(0)}>
          First
        </button>
        <input
          type="range"
          aria-label="Vote replay position"
          min={0}
          max={1000}
          value={Math.round(t * 1000)}
          aria-valuetext={
            t === 0
              ? "First vote"
              : t === 1
                ? "Final vote"
                : Math.round(t * 100) + " percent"
          }
          onChange={(e) => to(Number(e.target.value) / 1000)}
        />
        <button type="button" aria-pressed={t === 1} onClick={() => to(1)}>
          Final
        </button>
      </div>
    </>
  );
}

function changeLabel(d: Details, turn: Turn, success: Choice) {
  if (!d.paired) return "No paired votes.";
  if (!d.change) return "No net change.";
  const n = Math.abs(d.change);
  const plural = n === 1 ? "" : "s";
  const direction = d.change > 0 ? "more" : "fewer";
  if (turn === 0 && success === 0)
    return (
      n + (d.change > 0 ? " fewer" : " more") + " double charge" + plural + "."
    );
  return (
    n +
    " " +
    direction +
    " " +
    ["paid order", "correct stock check", "shipment"][turn] +
    plural +
    "."
  );
}

function YourVote({
  vote,
  totals,
  sample,
}: {
  vote: Vote;
  totals: AudienceTotals;
  sample: boolean;
}) {
  const { first, final } = vote;
  if (first === null || final === null) return null;
  const n =
    first === final
      ? first === 0
        ? totals.firstA - totals.aToB
        : totals.firstB - totals.bToA
      : first === 0
        ? totals.aToB
        : totals.bToA;
  return (
    <div className="vote-match">
      <span>You</span>
      <b>
        {letter[first]} <ArrowRight /> {letter[final]}
      </b>
      {sample ? (
        <span>You matched {noun(n, "scripted voter")}.</span>
      ) : (
        <span>Included in the room totals.</span>
      )}
    </div>
  );
}

function Impact({ test, d }: { test: CallTest; d: Details }) {
  const costs = d.duplicateCents;
  return (
    <div className="vote-impact">
      <div className="vote-paths">
        <span>
          <b>{d.improved}</b> switched to {letter[test.success]}
        </span>
        <span>
          <b>{d.lost}</b> switched to {letter[test.success === 0 ? 1 : 0]}
        </span>
        <span>
          <b>{d.stayed}</b> stayed
        </span>
      </div>
      <h3>{changeLabel(d, test.turn, test.success)}</h3>
      <p>
        {d.paired === 0
          ? "Only voters who picked twice can switch."
          : costs !== null && costs !== 0
            ? "With one test order per paired voter, that’s " +
              money(Math.abs(costs)) +
              (costs > 0 ? " more" : " less") +
              " in duplicate payments."
            : "Compare the first and final choices of " +
              d.paired +
              (d.paired === 1 ? " voter" : " voters") +
              " who answered both times."}
      </p>
      {(d.firstOnly > 0 || d.finalOnly > 0) && (
        <p className="vote-partial">
          {d.firstOnly} voted only at first. {d.finalOnly} voted only at the
          end. Neither group counts toward switches.
        </p>
      )}
    </div>
  );
}

type Props = {
  test: CallTest;
  motion: boolean;
  vote?: Vote;
  room?: AudienceTotals;
};
function Diagram({
  test,
  vote,
  motion,
  room,
  close,
}: Props & { close: () => void }) {
  const { turn, success } = test;
  const totals = useMemo(
    () => room ?? recordedVotes(turn, success),
    [room, turn, success],
  );
  const d = replayStats(totals, turn, success);
  const item = calls[turn];
  const sample = !room;
  const source = sample ? "64 scripted voters" : "Your room";
  const countChanged = d.changed || d.firstOnly || d.finalOnly;
  return (
    <Modal
      wide
      kicker={item.place + " · " + source}
      title={
        d.changed
          ? d.changed + " switched."
          : d.paired
            ? "No one switched."
            : "First and final votes."
      }
      onClose={close}
    >
      <div className="vote-replay">
        <section className="vote-plot" aria-label="First and final votes">
          <div className="vote-sides">
            {choices.map((n) => (
              <div key={n} className={n === success ? "ok" : "down"}>
                <div>
                  <b>{letter[n]}</b> {item.fixes[n].name}
                </div>
                <strong>
                  <span className="sr-text">First </span>
                  {d.first[n]} <ArrowRight />{" "}
                  <span className="sr-text">Final </span>
                  {d.final[n]}
                </strong>
                <small>
                  {n === success ? <Check /> : <X />}
                  {test.results[n].title}
                </small>
              </div>
            ))}
          </div>
          <Movement
            totals={totals}
            success={success}
            animate={motion && !!countChanged}
          />
        </section>
        {vote && <YourVote vote={vote} sample={sample} totals={totals} />}
        <Impact test={test} d={d} />
        <details className="vote-notes">
          <summary>
            How to read this replay <ChevronRight />
          </summary>
          <p>
            Each light represents a vote. A light crosses only for a confirmed
            switch. The animation shows direction. It does not show when anyone
            voted.
          </p>
          <p>
            {sample
              ? "These totals came from a local Convex test with 64 scripted voters. It used the same clue you saw. Your choices are shown separately. This example does not measure how people learn."
              : "This view uses totals from this room. The number who joined or left between votes can change the split. Only paired voters count toward the change below the diagram."}
          </p>
          <p>
            <b>{test.clue.source}</b> · {test.clue.detail}
          </p>
        </details>
        <button type="button" className="secondary full" onClick={close}>
          Back to {sample ? "your order" : "the room"}
        </button>
      </div>
    </Modal>
  );
}

export function VoteReplay(props: Props) {
  const [open, setOpen] = useState(false);
  const { room } = props;
  if (room && !room.firstA && !room.firstB && !room.finalA && !room.finalB)
    return null;
  return (
    <>
      <button
        type="button"
        className={room ? "vote-open" : "vote-open recorded"}
        onClick={() => setOpen(true)}
        aria-label={room ? "Replay votes" : undefined}
        aria-haspopup="dialog"
      >
        {room ? (
          <>
            <CirclePlay />
            <span>
              Replay<span className="vote-open-word"> votes</span>
            </span>
          </>
        ) : (
          <>
            <Users /> <span>64 scripted voters</span>
            <b>
              <CirclePlay /> Replay votes
            </b>
          </>
        )}
      </button>
      {open && <Diagram {...props} close={() => setOpen(false)} />}
    </>
  );
}
