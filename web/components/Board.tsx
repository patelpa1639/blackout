import { InviteOptions } from "./Invite";
import { useOnline } from "../connectivity";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Dices,
  Info,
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
  maxLeaders,
  type Blackout,
  type Board,
  type BoardId,
  type Failures,
} from "../../game/blackouts";
import { districtIds, districts, type District } from "../../game/catalog";
import type { Report } from "../../lab/check";
import { icons } from "../icons";
import { short } from "../format";
import { localServer, puzzleLink, sharedAvailable } from "../session";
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
  finish: (id: Blackout) => void;
}) {
  const connected = useOnline();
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
        Pick faults for another crew to find. They’ll see the symptoms until
        they inspect each service.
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
      <button
        className="primary full"
        disabled={!code}
        onClick={() => code && finish(code)}
      >
        {sharedAvailable && connected ? "Create challenge" : "Create solo link"}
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
  close,
  onLog,
  onStart,
}: {
  incident: Blackout;
  id: BoardId | null;
  board: Board | null;
  team?: number;
  close: () => void;
  onLog?: () => void;
  onStart?: () => void;
}) {
  const url = puzzleLink(incident, id);
  return (
    <Modal
      title={codename(incident) + " outage"}
      kicker={id ? "Live standings" : "Solo challenge"}
      onClose={close}
    >
      <p>
        {id
          ? "Each crew gets a separate city. Invite teammates from inside your run. The fastest verified dispatch wins."
          : "Share this combination of faults. Solo links work without a shared leaderboard."}
      </p>
      {id && board && (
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
                  <time>{short(row.spent)}</time>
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
      {(localServer ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1") && (
        <p className="notice">
          <Info />
          Local build. Open the link in another tab or browser on this computer.
        </p>
      )}
      {(!id || board) && <CopyButton label="Copy challenge link" text={url} />}
      {(!id || board) && <InviteOptions url={url} />}
      {onStart && (
        <button className="secondary full" onClick={onStart}>
          Start challenge <ArrowRight />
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
          The challenge lasts 30 days. Each attempt gets a new crew number.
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
          {leader ? "Beat " + short(leader.spent) : "Set the pace"}
        </b>
        <small>Live standings</small>
      </span>
      <ChevronRight className="chevron" />
    </button>
  );
}
