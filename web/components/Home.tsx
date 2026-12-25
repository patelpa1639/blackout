import { useOnline } from "../connectivity";
import { useLineup } from "./GroupStart";
import {
  blackouts,
  codename,
  isBlackout,
  type Blackout,
  type Board,
} from "../../game/blackouts";
import { portable } from "../assets";
import {
  ArrowRight,
  Play,
  Timer,
  Package,
  Users,
  Layers,
  Bot,
  CalendarDays,
  CirclePlay,
  Trophy,
} from "lucide-react";
import { briefs, incidentIds, type Incident } from "../../game/catalog";
import type { Shift } from "../../game/engine";
import { Wordmark } from "./Common";
import {
  createPuzzle,
  openDaily,
  openLesson,
  openCall,
  sharedAvailable,
} from "../session";
import { personalBest } from "../storage";
import { boardDate, raceTime, short } from "../format";
export function Home({
  challenge,
  campaign,
  puzzle,
  board,
  onBoard,
  onChoose,
  onEcho,
  onStart,
  onExit,
}: {
  challenge: Shift | null;
  campaign: Incident | null;
  puzzle: Blackout | null;
  board: Board | null;
  onBoard: () => void;
  onChoose: () => void;
  onEcho: () => void;
  onStart: () => void;
  onExit: () => void;
}) {
  const connected = useOnline();
  const group = useLineup(board);
  const leader = board?.best[0];
  const bests = incidentIds.filter((id) => personalBest(id));
  const daily = sharedAvailable && connected;
  const standard = !puzzle && !challenge && !campaign;
  return (
    <main className="landing" aria-label="Blackout">
      <div className="intro">
        <div className="eyebrow">
          <i />
          {group
            ? "Group race · " + group.label
            : board?.day
              ? "Daily outage · " + boardDate(board.day)
              : puzzle
                ? portable
                  ? "Solo challenge"
                  : "Crew challenge"
                : challenge
                  ? "Incoming challenge"
                  : campaign
                    ? "Shared incident"
                    : "Incident response game"}
        </div>
        <h1>
          <Wordmark large />
        </h1>
        {puzzle ? (
          <p>
            Fix the <b>{briefs[puzzle].title}</b>.<br />
            {group
              ? group.accepting
                ? "Enter, then invite your crew."
                : "Join after the group starts."
              : leader
                ? "Beat Crew " +
                  leader.team +
                  " at " +
                  raceTime(leader.spent) +
                  "."
                : board?.day
                  ? "Set a time on the daily board."
                  : board
                    ? "Be the first crew to deliver."
                    : "Find the hidden faults."}
          </p>
        ) : challenge ? (
          <p>
            Beat <b>{short(challenge.spent)}</b> on{" "}
            {briefs[challenge.incident].title}.<br />
            Same city. Your decisions.
          </p>
        ) : campaign ? (
          <p>
            <b>{briefs[campaign].title}</b>
            <br />
            {briefs[campaign].alert}
          </p>
        ) : (
          <p>
            When orders stop, the city goes dark.
            <br />
            Two fixes. One clue. Can you beat Echo?
          </p>
        )}
      </div>
      <div className="launch">
        <div className="facts">
          {standard ? (
            <>
              <span>
                <Package />
                {connected ? "1 order" : "Offline solo"}
              </span>
              <i />
              <span>
                <Layers />3 stops
              </span>
              <i />
              <span>
                <Bot />1 AI rival
              </span>
            </>
          ) : (
            <>
              <span>
                <Timer />5 minutes
              </span>
              <i />
              <span>
                <Users />
                {!connected
                  ? "Offline solo"
                  : sharedAvailable
                    ? "1–4 players"
                    : "Solo"}
              </span>
            </>
          )}
        </div>
        <button
          className="primary launch-button"
          onClick={
            standard
              ? () => openCall()
              : group && !group.accepting
                ? onBoard
                : onStart
          }
        >
          <Play fill="currentColor" strokeWidth={0} />
          {group
            ? group.accepting
              ? "Enter race"
              : group.counting
                ? group.label
                : "Group full"
            : puzzle
              ? "Start challenge"
              : challenge
                ? "Accept challenge"
                : standard
                  ? "Make the call"
                  : "Start incident"}
          <ArrowRight />
        </button>
        {puzzle ? (
          <div className="launch-options">
            <button onClick={onBoard}>
              <Trophy />
              {group
                ? "Race setup"
                : board
                  ? "Standings"
                  : portable
                    ? "Outage name"
                    : "Share link"}
            </button>
            <button onClick={onExit}>Back to menu</button>
          </div>
        ) : challenge || campaign ? (
          <button className="soft" onClick={onExit}>
            Back to menu
          </button>
        ) : (
          <div className="launch-options">
            <button onClick={onStart} title="Play a five-minute incident">
              <Timer />
              Start incident
            </button>
            <button onClick={onChoose}>
              <Layers />
              Choose incident
            </button>
          </div>
        )}
      </div>
      {standard && (
        <div className="record">
          <button className="race-link" onClick={onEcho}>
            <Bot />
            Race Echo
          </button>
          {portable && (
            <select
              className="named-case"
              aria-label="Open outage by name"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (isBlackout(id)) void createPuzzle(id, "local");
              }}
            >
              <option value="" disabled>
                Open outage
              </option>
              {blackouts.map((id) => (
                <option key={id} value={id}>
                  {codename(id)}
                </option>
              ))}
            </select>
          )}
          {daily && (
            <button
              className="daily"
              onClick={openDaily}
              title="A shared mystery with fresh standings each day"
            >
              <CalendarDays /> Daily outage
            </button>
          )}
          {bests.length > 0 ? (
            <button onClick={onChoose}>
              <Trophy />
              {bests.length} of 6 restored
            </button>
          ) : (
            <button
              className="guide-demo"
              onClick={() => openLesson()}
              title="Follow one order and take over the repair at any step"
            >
              <CirclePlay /> Guided demo
            </button>
          )}
        </div>
      )}
    </main>
  );
}
