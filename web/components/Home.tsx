import { useOnline } from "../connectivity";
import type { Blackout, Board } from "../../game/blackouts";
import {
  ArrowRight,
  Play,
  Timer,
  Users,
  Layers,
  Bot,
  Trophy,
} from "lucide-react";
import { briefs, incidentIds } from "../../game/catalog";
import type { Shift } from "../../game/engine";
import { Wordmark } from "./Common";
import { sharedAvailable } from "../session";
import { personalBest } from "../storage";
import { short } from "../format";
export function Home({
  challenge,
  puzzle,
  board,
  onBoard,
  onChoose,
  onEcho,
  onStart,
  onExit,
}: {
  challenge: Shift | null;
  puzzle: Blackout | null;
  board: Board | null;
  onBoard: () => void;
  onChoose: () => void;
  onEcho: () => void;
  onStart: () => void;
  onExit: () => void;
}) {
  const connected = useOnline();
  const leader = board?.best[0];
  const bests = incidentIds.filter((id) => personalBest(id));
  return (
    <main className="landing" aria-label="Blackout">
      <div className="intro">
        <div className="eyebrow">
          <i />
          {puzzle
            ? "Crew challenge"
            : challenge
              ? "Incoming challenge"
              : "Incident response game"}
        </div>
        <h1>
          <Wordmark large />
        </h1>
        {puzzle ? (
          <p>
            Restore the <b>{briefs[puzzle].title}</b>.<br />
            {leader
              ? "Beat the leading time of " + short(leader.spent) + "."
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
        ) : (
          <p>
            When orders stop, the city goes dark.
            <br />
            Find the fault. Bring back the lights.
          </p>
        )}
      </div>
      <div className="launch">
        <div className="facts">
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
          {!challenge && !puzzle && (
            <>
              <i />
              <span>
                <Layers />6 incidents
              </span>
            </>
          )}
        </div>
        <button className="primary launch-button" onClick={onStart}>
          <Play fill="currentColor" strokeWidth={0} />
          {puzzle
            ? "Start challenge"
            : challenge
              ? "Accept challenge"
              : "Start incident"}
          <ArrowRight />
        </button>
        {puzzle ? (
          <div className="launch-options">
            <button onClick={onBoard}>
              <Trophy />
              {board ? "Standings" : "Share link"}
            </button>
            <button onClick={onExit}>Back to menu</button>
          </div>
        ) : challenge ? (
          <button className="soft" onClick={onExit}>
            Back to menu
          </button>
        ) : (
          <div className="launch-options">
            <button onClick={onChoose}>
              <Layers />
              Choose incident
            </button>
            <button onClick={onEcho}>
              <Bot />
              Race Echo
            </button>
          </div>
        )}
      </div>
      {bests.length > 0 && !challenge && !puzzle && (
        <button className="record" onClick={onChoose}>
          <Trophy />
          {bests.length} of 6 restored
        </button>
      )}
    </main>
  );
}
