import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Circle,
  Clock3,
  Flag,
  Maximize,
  Minimize,
  Radio,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { codename, groupLimit, type BoardId } from "../../game/blackouts";
import { useLineup, type Group } from "./GroupStart";
import { penaltyMs } from "../../game/catalog";
import {
  laneTime,
  laneLimit,
  type LiveBoard,
  type Lane,
} from "../../game/wall";
import { boardDate, clock, raceTime } from "../format";
import { puzzleLink, wallLink, serverTime, localServer } from "../session";
import { onLoopback } from "../deployment";
import { asset } from "../assets";
import { CopyButton, Wordmark } from "./Common";
import "./wall.css";

const stages = ["Store", "Stock", "Charge", "Dispatch"];

function StartingGrid({
  group,
  connected,
}: {
  group: Group;
  connected: boolean;
}) {
  const { count, counting, seconds } = group;
  const caption = !connected
    ? "Reconnecting"
    : counting
      ? "Group start"
      : seconds === null
        ? "Waiting for the first crew"
        : "Automatic start";
  return (
    <div className="wall-grid starting-grid">
      <section aria-label="Countdown">
        <div className="race-caption">
          <h2>
            <Flag /> {caption}
          </h2>
          <span>
            {count}/{groupLimit} crews
          </span>
        </div>
        <div className={"group-clock" + (counting ? " counting" : "")}>
          <b role="timer" aria-label={connected ? group.label : "Reconnecting"}>
            {!connected || seconds === null
              ? "--:--"
              : counting
                ? seconds || "GO"
                : clock(seconds * 1000)}
          </b>
          <p>
            {counting
              ? "First test coming up"
              : "The organizer can start the countdown early."}
          </p>
        </div>
      </section>
      <section aria-label="Entered crews">
        <div className="race-caption">
          <h2>
            <Users /> Lineup
          </h2>
          <span>{group.accepting ? "Entries open" : "Group closed"}</span>
        </div>
        <ol className="crew-slots">
          {Array.from({ length: groupLimit }, (_, i) => (
            <li key={i} className={i < count ? "entered" : ""}>
              {i < count ? <Check /> : <Circle />}
              {i < count
                ? "Crew " + (i + 1)
                : group.accepting
                  ? "Open"
                  : "Closed"}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Progress({ lane }: { lane: Lane }) {
  const next = stages[lane.passed];
  return (
    <div
      className="lane-progress"
      role="img"
      aria-label={
        lane.passed +
        " of 4 checks passed. " +
        (lane.testing ? "Testing order." : "Stopped at " + next + ".")
      }
    >
      {stages.map((stage, index) => {
        const clear = index < lane.passed;
        const stop = index === lane.passed;
        const Icon = clear ? Check : stop && !lane.testing ? X : Circle;
        return (
          <span
            key={stage}
            aria-hidden="true"
            className={
              clear
                ? "cleared"
                : stop
                  ? lane.testing
                    ? "testing"
                    : "stopped"
                  : ""
            }
          >
            <Icon />
          </span>
        );
      })}
    </div>
  );
}

function Active({ wall, connected }: { wall: LiveBoard; connected: boolean }) {
  const [now, tick] = useState(serverTime);
  const running = wall.lanes.length > 0;
  useEffect(() => {
    if (!connected || !running) return;
    tick(serverTime());
    const timer = window.setInterval(() => tick(serverTime()), 250);
    return () => window.clearInterval(timer);
  }, [connected, running]);
  return (
    <section className="race-runs" aria-labelledby="runs-title">
      <div className="race-caption">
        <h2 id="runs-title">
          <Activity />
          In progress
        </h2>
        <span>
          {wall.more ? "Latest " + laneLimit : wall.lanes.length + " active"}
        </span>
      </div>
      {running ? (
        <>
          <div className="race-line headings" aria-hidden="true">
            <span>Crew</span>
            <div>
              {stages.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            <span>Time left</span>
          </div>
          <ol className="race-list">
            {wall.lanes.map((lane) => {
              const time = laneTime(lane, now);
              return (
                <li key={lane.team} className="race-line">
                  <div className="lane-name">
                    <b>Crew {lane.team}</b>
                    <small>
                      {lane.testing ? "Testing" : "Test " + lane.test}
                      {lane.mistakes > 0 && (
                        <span> +{(lane.mistakes * penaltyMs) / 1000}s</span>
                      )}
                    </small>
                  </div>
                  <Progress lane={lane} />
                  <span
                    role="timer"
                    className={
                      "race-clock" + (connected && time <= 30000 ? " down" : "")
                    }
                    aria-label={
                      connected
                        ? clock(time, true) + " left"
                        : "Timing unavailable"
                    }
                  >
                    {connected ? clock(time, true) : "--:--"}
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <div className="race-empty">
          <Flag />
          <h3>
            {wall.board.started
              ? "The course is clear"
              : "Waiting for the first crew"}
          </h3>
          <p>
            Start a challenge to put your crew on the board. One paid order must
            reach dispatch.
          </p>
          <div className="race-path">
            {stages.map((stage) => (
              <span key={stage}>{stage}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function RaceWall({
  id,
  wall,
  connected,
  full,
  fullscreen,
  message,
  exit,
}: {
  id: BoardId;
  wall: LiveBoard;
  connected: boolean;
  full: boolean;
  fullscreen: () => void;
  message: string;
  exit: () => void;
}) {
  const { board } = wall;
  const group = useLineup(board);
  const url = puzzleLink(board.incident, id);
  const local = localServer || onLoopback(location.hostname);
  const best = board.best[0];
  return (
    <div className="race-wall">
      <div className="wall-wrap">
        <header className="wall-nav">
          <button
            type="button"
            className="back"
            aria-label="Blackout, back to menu"
            onClick={exit}
          >
            <ArrowLeft />
            <Wordmark />
          </button>
          <span
            className={connected ? "cast-live" : "cast-live delayed"}
            role="status"
          >
            <Radio />
            {connected ? "Live board" : "Reconnecting"}
          </span>
          <div className="wall-tools">
            <CopyButton label="Copy board link" text={wallLink(id)} secondary />
            {document.fullscreenEnabled && (
              <button
                type="button"
                className="circle"
                aria-label={full ? "Exit fullscreen" : "Fullscreen"}
                onClick={fullscreen}
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            )}
          </div>
        </header>
        <main>
          <div className="wall-hero">
            <img aria-hidden="true" alt="" src={asset("island.webp")} />
            <div className="wall-title">
              <div className="eyebrow">
                {group
                  ? "Group race"
                  : board.day
                    ? "Daily outage · " + boardDate(board.day) + " UTC"
                    : "Crew challenge"}
              </div>
              <h1>
                {codename(board.incident)} <span>outage</span>
              </h1>
              <dl>
                <div>
                  <dt>Entered</dt>
                  <dd>{group?.count ?? board.started}</dd>
                </div>
                <div>
                  <dt>{group ? "Crew limit" : "Restored"}</dt>
                  <dd>{group ? groupLimit : board.restored}</dd>
                </div>
                <div>
                  <dt>{group ? "Time limit" : "Best time"}</dt>
                  <dd>
                    {group ? "05:00" : best ? raceTime(best.spent) : "Open"}
                  </dd>
                </div>
              </dl>
            </div>
            <aside className="wall-join" aria-label="Join this competition">
              {!local && (
                <QRCodeSVG
                  value={url}
                  size={172}
                  level="M"
                  marginSize={4}
                  title="Scan to enter the challenge"
                  role="img"
                  aria-label="Challenge QR code"
                />
              )}
              <div>
                <h2>
                  {group && !group.accepting
                    ? "Next up"
                    : local
                      ? "Start a crew"
                      : "Scan to race"}
                </h2>
                <p>
                  {group && !group.accepting
                    ? "Join after the group starts to race the same times."
                    : local
                      ? "Open the challenge in a new tab on this computer."
                      : "One phone per crew starts the challenge. Invite teammates from your city."}
                </p>
                <a
                  className="primary"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {group ? "Open race" : "Play challenge"} <ArrowUpRight />
                </a>
              </div>
            </aside>
          </div>
          {!connected && (
            <p className="wall-lag">
              Showing the last update. The race continues while this screen
              reconnects.
            </p>
          )}
          {group ? (
            <StartingGrid group={group} connected={connected} />
          ) : (
            <div className="wall-grid">
              <Active wall={wall} connected={connected} />
              <section className="race-wins" aria-labelledby="wins-title">
                <div className="race-caption">
                  <h2 id="wins-title">
                    <Trophy />
                    Fastest deliveries
                  </h2>
                  <span>
                    {board.restored > board.best.length
                      ? "Top " + board.best.length
                      : "Verified"}
                  </span>
                </div>
                {best ? (
                  <>
                    <div className="result-line headings" aria-hidden="true">
                      <span>Rank</span>
                      <span>Crew</span>
                      <span>Time</span>
                    </div>
                    <ol className="race-list">
                      {board.best.map(({ team, size, spent }, i) => (
                        <li className="result-line" key={team}>
                          <span className="position">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <b>
                            Crew {team}
                            <small
                              role="img"
                              aria-label={
                                size + (size === 1 ? " player" : " players")
                              }
                            >
                              <Users />
                              {size}
                            </small>
                          </b>
                          <span className="race-clock">{raceTime(spent)}</span>
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <div className="race-empty">
                    <Clock3 />
                    <h3>First place is open</h3>
                    <p>
                      Finish all four checks within five minutes. Each
                      ineffective repair costs {penaltyMs / 1000} seconds.
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
        <footer>
          <span>Port Meridian · Order B-417</span>
          <span>1–4 players per crew · 5 minutes</span>
        </footer>
        {message && (
          <div role="status" className="toast">
            {message}
          </div>
        )}
      </div>
    </div>
  );
}
