import { InviteOptions } from "./Invite";
import { useState } from "react";
import { GroupStart, useLineup } from "./GroupStart";
import { portable } from "../assets";
import { useOnline } from "../connectivity";
import {
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  Dices,
  Info,
  MonitorPlay,
  Radio,
  RotateCcw,
  Trophy,
  Users,
  ZapOff,
} from "lucide-react";
import {
  blackouts,
  codename,
  design,
  failureOptions,
  failures,
  healthy,
  groupLimit,
  maxLeaders,
  type Blackout,
  type Board,
  type BoardId,
  type Failures,
} from "../../game/blackouts";
import { districtIds, districts, type District } from "../../game/catalog";
import { echoPace, headStart } from "../../game/recording";
import type { Report } from "../../lab/check";
import { icons } from "../icons";
import { boardDate, raceTime } from "../format";
import {
  canStartGroup,
  localServer,
  puzzleLink,
  sharedAvailable,
  wallLink,
} from "../session";
import { CopyButton, Modal } from "./Common";

export function Designer({
  draft,
  preview,
  toggle,
  set,
  finish,
}: {
  draft: Failures;
  preview?: Report;
  toggle: (node: District) => void;
  set: (draft: Failures) => void;
  finish: (id: Blackout, group: boolean) => void;
}) {
  const connected = useOnline();
  const [group, setGroup] = useState(false);
  const available = sharedAvailable && connected;
  const code = design(draft);
  const count = Object.values(draft).filter(Boolean).length;
  const failed = preview?.hops.at(-1);
  return (
    <section className="panel console designer">
      <div className="eyebrow">
        <ZapOff />
        Outage builder
      </div>
      <h1>Break the city</h1>
      <p>
        {portable
          ? "Choose faults. Share the outage name to play the same case offline."
          : "Pick faults for another crew to find."}
      </p>
      <div className="circuit-list" role="group" aria-label="Choose faults">
        {districtIds.map((id) => {
          const Icon = icons[id],
            choice = failureOptions[id];
          return (
            <button
              key={id}
              data-switch={id}
              aria-pressed={draft[id]}
              className={draft[id] ? "cut" : "intact"}
              title={choice.info}
              onClick={() => toggle(id)}
            >
              <Icon />
              <span>
                <b>{districts[id].name}</b>
                <small>
                  {id === "database" && draft.database
                    ? "Also empties the cache"
                    : choice.name}
                </small>
              </span>
              <i aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <div className="preview-test" role="status">
        <b>
          {count === 0
            ? "All systems online"
            : count + " fault" + (count === 1 ? "" : "s")}
        </b>
        <span className={code ? "down" : "ok"}>
          {code
            ? failed
              ? failed.status + " · " + failed.path
              : "Testing…"
            : "Ready"}
        </span>
      </div>
      {available && (
        <label className="group-option">
          <input
            type="checkbox"
            checked={group}
            onChange={(event) => setGroup(event.target.checked)}
          />
          Start crews together
          <small>Up to {groupLimit} crews</small>
        </label>
      )}
      <button
        className="primary full"
        disabled={!code}
        onClick={() => code && finish(code, available && group)}
      >
        {portable
          ? "Create outage"
          : available
            ? group
              ? "Create group race"
              : "Create challenge"
            : "Create solo link"}
        <ArrowRight />
      </button>
      <div className="utilities">
        <button
          onClick={() => {
            const variants = blackouts.filter((id) => id !== code);
            set(
              failures(variants[Math.floor(Math.random() * variants.length)]),
            );
          }}
        >
          <Dices />
          Shuffle
        </button>
        <button onClick={() => set(healthy)}>
          <RotateCcw />
          Clear faults
        </button>
      </div>
    </section>
  );
}

export function Scoreboard({
  incident,
  id,
  board,
  team,
  score,
  close,
  onLog,
  onStart,
}: {
  incident: Blackout;
  id: BoardId | null;
  board: Board | null;
  team?: number;
  score?: number;
  close: () => void;
  onLog?: () => void;
  onStart?: () => void;
}) {
  const url = puzzleLink(incident, id);
  const group = useLineup(board);
  const event = board?.day
    ? boardDate(board.day) + " daily outage"
    : codename(incident) + " outage";
  return (
    <Modal
      title={codename(incident) + " outage"}
      kicker={
        group
          ? "Group start"
          : board?.day
            ? "Daily outage · " + boardDate(board.day)
            : id
              ? "Live standings"
              : "Solo challenge"
      }
      onClose={close}
    >
      <p>
        {group
          ? id && canStartGroup(id)
            ? "Send the challenge link to one captain per crew. Keep this tab to start the countdown. The race starts automatically three minutes after the first entry."
            : "Enter once per crew. Invite teammates from your ready room. The organizer can start a five-second countdown. The race starts within three minutes of the first entry."
          : board?.day
            ? "Every crew gets the same hidden faults. The board shows your crew number, size and time after a verified delivery. A new case opens at midnight UTC."
            : id
              ? "Each crew gets a separate city. Invite teammates from inside your run. The fastest verified dispatch wins."
              : portable
                ? "Tell a friend the outage name. They can choose it under Open outage on the offline home screen."
                : "Share this combination of faults. Solo links work without a shared leaderboard."}
      </p>
      {id && group && <GroupStart id={id} group={group} controls />}
      {id && board && !group && (
        <section className="standings" aria-label="Standings">
          <div className="board-stats">
            <span>
              <Users />
              {board.started} {board.started === 1 ? "crew" : "crews"}
            </span>
            <span>
              <Check />
              {board.restored} restored
            </span>
          </div>
          {board.best.length ? (
            <ol>
              {board.best.map((row, i) => (
                <li key={row.team} className={team === row.team ? "mine" : ""}>
                  {i === 0 ? <Trophy /> : <b>{i + 1}</b>}
                  <span>
                    Crew {row.team}
                    {team === row.team ? " (you)" : ""}
                  </span>
                  <small>
                    {row.size} {row.size === 1 ? "player" : "players"}
                  </small>
                  <time>{raceTime(row.spent)}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className="empty-board">No successful deliveries yet.</p>
          )}
          {board.restored > maxLeaders && (
            <p className="fine">Showing the fastest {maxLeaders} crews.</p>
          )}
        </section>
      )}
      {id && !board && (
        <p className="notice">
          Standings are unavailable. You can still review this run.
        </p>
      )}
      <details className="echo-pace">
        <summary>
          <Bot /> Recorded Echo
          <time>{raceTime(echoPace(incident))}</time>
          <ChevronRight />
        </summary>
        <p>
          Mastra recorded an AI solving this case with the same hidden reports.
          This time includes a {headStart / 1000}-second head start for you.
          Compare both paths after you play. Only player crews count in the
          standings.
        </p>
      </details>
      {(localServer ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1") && (
        <p className="notice">
          <Info />
          Local build. Open the link in another tab or browser on this computer.
        </p>
      )}
      {id && board && team && score !== undefined ? (
        <CopyButton
          label="Copy result and challenge"
          text={`Blackout · ${event}. Crew ${team} restored Port Meridian in ${raceTime(score)}. Can you beat that time? ${url}`}
        />
      ) : null}
      {(!id || board) && (
        <CopyButton
          label={portable ? "Copy outage name" : "Copy challenge link"}
          text={portable ? codename(incident) : url}
          secondary={score !== undefined}
        />
      )}
      {!portable && (!id || board) && <InviteOptions url={url} />}
      {id && board && (
        <a
          className="secondary full wall-link"
          href={wallLink(id)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MonitorPlay /> Open live race board
        </a>
      )}
      {onStart && (!group || group.accepting) && (
        <button className="secondary full" onClick={onStart}>
          {group ? "Enter race" : "Start challenge"} <ArrowRight />
        </button>
      )}
      {onLog && (
        <button className="secondary full" onClick={onLog}>
          <Radio />
          Activity log
        </button>
      )}
      {id && board && (
        <p className="fine">
          {board.lineup
            ? "After the group start, late crews and rematches can race the same times. "
            : "The live board shows crew numbers, order progress and times. Each attempt gets a new crew number. "}
          The link lasts 30 days.
        </p>
      )}
    </Modal>
  );
}

export function StandingsButton({
  board,
  team,
  open,
}: {
  board: Board | null;
  team: number;
  open: () => void;
}) {
  const leader = board?.best[0];
  return (
    <button
      className="race-bar"
      onClick={open}
      title="Live standings"
      aria-description="Open standings and share this challenge"
    >
      <Trophy />
      <span className="rival-text">
        <b>
          Crew {team} ·{" "}
          {leader
            ? "Beat " + raceTime(leader.spent)
            : board
              ? "Echo " + raceTime(echoPace(board.incident))
              : "Set the pace"}
        </b>
        <small>
          {board?.day ? "Daily · " + boardDate(board.day) : "Live standings"}
        </small>
      </span>
      <ChevronRight className="chevron" />
    </button>
  );
}
