import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  Copy,
  FlipHorizontal,
  LoaderCircle,
  Radio,
  Users,
  WifiOff,
} from "lucide-react";
import { calls, nextTurn } from "../../game/calls";
import {
  audienceLimit,
  discussion,
  isOpen,
  isWorking,
  type AudienceView,
} from "../../game/audience";
import { openVote, openCall, sharedAvailable } from "../session";
import { cue } from "../audio";
import { Modal } from "../components/Common";
import { useVoteRoom } from "./useVoteRoom";
import type { VoteRoute } from "./routing";
import { pairedView } from "./pairedView";
import { Rehearsal } from "./Rehearsal";
import { Question, Stage, type Controls } from "./Stage";
import type { Comparison } from "../../game/comparison";
import type { Decision, Recap } from "../../game/recap";
import { SaveResult } from "./Recap";
import { Reveal, Score } from "./Results";
import { VoteReplay } from "./VoteReplay";
import { GroupScore, roomHeadline, VoteBars } from "./VoteReport";
import {
  Setup,
  WaitingPage,
  Unavailable,
  Lobby,
  InviteModal,
  JoinDuringPlay,
} from "./Lobby";
import "./vote.css";

type Room = ReturnType<typeof useVoteRoom>;
function Countdown({
  until,
  offset,
  total,
}: {
  until: number;
  offset: number;
  total?: number;
}) {
  const left = () =>
    Math.max(0, Math.ceil((until - Date.now() - offset) / 1000));
  const [remaining, show] = useState(left);
  useEffect(() => {
    const refresh = () => show(left());
    refresh();
    const timer = window.setInterval(refresh, 250);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [until, offset]);
  return (
    <span role="timer" className={"room-time" + (remaining <= 5 ? " low" : "")}>
      {total ? (
        <svg className="timer-ring" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="13" />
          <circle
            cx="16"
            cy="16"
            r="13"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - 100 * Math.min(1, remaining / total)}
          />
          <path d="M16 9v7l5 3" />
        </svg>
      ) : (
        <Clock3 />
      )}
      {remaining}s
    </span>
  );
}
function WaitingVote({
  game,
  board,
  waitingForPick,
}: {
  game: Room;
  board: AudienceView;
  waitingForPick: boolean;
}) {
  const { controls, identity, vote, count } = game;
  const { phase, deadline, stalled } = board;
  const chosen = vote && isOpen(phase) ? vote[phase] : null;
  const reading = phase === "reading";
  const working = isWorking(phase);
  const open = phase === "first";
  const discussing = phase === "discuss";
  const sending = controls.busy && chosen === null && !controls.host;
  const label = stalled
    ? "Retry test"
    : discussing
      ? "Open final vote"
      : open
        ? "Show clue"
        : "Test both fixes";
  const message = stalled
    ? "The test paused."
    : working
      ? reading
        ? "Reading evidence…"
        : "Testing both fixes…"
      : !controls.ready
        ? "Reconnecting…"
        : discussing
          ? "Wait for the host"
          : controls.readonly
            ? "Watching the vote"
            : sending
              ? "Saving…"
              : chosen !== null
                ? "Vote locked"
                : open
                  ? "Vote privately"
                  : "Only this vote scores";
  return (
    <div className="vote-status">
      <div className="vote-meter">
        {!controls.host && (
          <b role="status">
            {chosen !== null && !working && <Check />}
            {message}
          </b>
        )}
        <span className="vote-quantity">
          <Users />
          {working || discussing
            ? (count?.joined ?? "…") + " joined"
            : (count ? count.voted + " / " + count.joined : "…") + " voted"}
        </span>
        {deadline && identity && (
          <Countdown
            key={deadline}
            until={deadline}
            offset={identity.offset}
            total={board.seconds}
          />
        )}
        {controls.host && isOpen(phase) && (
          <div
            className="vote-lights"
            aria-hidden="true"
            style={{
              gridTemplateColumns:
                "repeat(" + Math.min(32, count?.joined || 1) + ", 1fr)",
            }}
          >
            {count &&
              Array.from({ length: count.joined }, (_, n) => (
                <i key={n} className={n < count.voted ? "voted" : ""} />
              ))}
          </div>
        )}
      </div>
      {controls.host && (
        <button
          className="primary"
          disabled={
            waitingForPick ||
            !controls.ready ||
            controls.busy ||
            (working && !stalled)
          }
          onClick={() => void controls.advance()}
        >
          {working && !stalled ? (
            <>
              <LoaderCircle className="spin" />
              {message}
            </>
          ) : (
            <>
              {label}
              <ArrowRight />
            </>
          )}
        </button>
      )}
    </div>
  );
}

function StopTimer({ game, board }: { game: Room; board: AudienceView }) {
  const to = nextTurn(board.turn);
  const { controls, identity } = game;
  const text = to === null ? "See results" : "Next · " + calls[to].place;
  const clock =
    board.deadline && identity ? (
      <Countdown until={board.deadline} offset={identity.offset} />
    ) : null;
  return controls.host ? (
    <button
      className="primary room-next"
      disabled={!controls.ready || controls.busy}
      onClick={() => void controls.advance()}
    >
      {text} {clock}
      <ArrowRight />
    </button>
  ) : (
    <div className="upcoming">
      {clock ? (
        <>
          {to === null ? "Results" : "Next stop"} in {clock}
        </>
      ) : (
        "Waiting for host"
      )}
    </div>
  );
}

function EndOptions({
  recap,
  combined,
  host,
  quit,
  end,
  flip,
  showHost,
}: {
  recap: Recap;
  combined?: Comparison;
  host: boolean;
  quit: () => void;
  end: () => void;
  flip: () => void;
  showHost?: () => void;
}) {
  if (!host)
    return (
      <>
        <button className="primary" onClick={showHost ?? (() => openCall())}>
          {showHost ? "Host results" : "Try a solo order"} <ArrowRight />
        </button>
        <div>
          <SaveResult data={recap}>Save results</SaveResult>
          <button onClick={quit}>
            {showHost ? "End rehearsal" : "Back to menu"}
          </button>
        </div>
      </>
    );
  return (
    <>
      <button className="primary" aria-haspopup="dialog" onClick={flip}>
        <FlipHorizontal />
        Play the flip side
        <ArrowRight />
      </button>
      <div>
        <SaveResult data={recap} pair={combined}>
          Room results
        </SaveResult>
        <button aria-haspopup="dialog" onClick={end}>
          Close this room
        </button>
      </div>
    </>
  );
}
function Session({
  route,
  controls,
}: {
  route: VoteRoute & { code: string };
  controls: Controls;
}) {
  const code = route.code;
  const pair = pairedView(code);
  const requestedHost = route.screen === "host";
  const game = useVoteRoom(code, requestedHost, !!pair);
  const {
    board,
    controls: ops,
    identity,
    count,
    issue,
    notice,
    expired,
    hasKey,
    votes,
    vote,
  } = game;
  const [modal, show] = useState<"leave" | "invite" | "flip" | null>(null);
  const revision = board?.revision;
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!board) return;
    if (last.current !== null && last.current !== revision) {
      const { phase } = board;
      if (phase === "first") cue("trip");
      if (phase === "final" || phase === "discuss") cue("focus");
      if (phase === "reveal") cue("print");
      if (phase === "complete") cue("restore");
    }
    last.current = board.revision;
  }, [revision, board]);
  if (!hasKey)
    return (
      <WaitingPage
        controls={controls}
        title="Voting screen."
        body="The host controls stay in the original tab. You can still vote from this one."
        action={
          <button className="primary" onClick={() => openVote("vote", code)}>
            Join this vote
            <ArrowRight />
          </button>
        }
      />
    );
  if (expired)
    return (
      <WaitingPage
        controls={controls}
        title="Room closed."
        body="This room has ended. Its votes are no longer available."
        action={
          <button className="primary" onClick={controls.exit}>
            Back to menu
          </button>
        }
      />
    );
  if (issue)
    return (
      <Unavailable controls={controls} reason={issue} retry={ops.reconnect} />
    );
  if (!board || !identity || (identity.role === "player" && !votes)) {
    return (
      <WaitingPage
        controls={controls}
        title="Joining."
        body={"Connecting to room " + code + "…"}
        loading
      />
    );
  }
  const { phase, turn, clue } = board;
  const records: Decision[] = board.history.map(({ test }) => ({
    test,
    first: votes?.[test.turn]?.first ?? null,
    final: votes?.[test.turn]?.final ?? null,
  }));
  const host = ops.host;
  const presenter = host || ops.readonly;
  const watching =
    phase === "complete" || (count?.joined ?? 0) >= audienceLimit;
  const active = phase === "first" || phase === "reading" ? "first" : "final";
  const chosen = vote?.[active] ?? null;
  const ask = pair?.exit ?? (() => show("leave"));
  const exit = pair?.exit ?? (host ? ask : controls.exit);
  const stagePhase =
    phase === "reading" ? "first" : phase === "testing" ? "final" : phase;
  const unlock = () => void ops.advance();
  const waitingForPick = !!pair && host && isOpen(phase) && !count?.voted;
  const manual =
    host &&
    ops.ready &&
    !ops.busy &&
    ((phase === "lobby" && !!count?.joined) ||
      (isOpen(phase) && !waitingForPick) ||
      phase === "discuss" ||
      phase === "reveal" ||
      board.stalled);
  const tools =
    host && !pair ? (
      <button
        className="vote-room-code"
        title="Show voting link"
        aria-label={"Show voting link for room " + code}
        aria-haspopup="dialog"
        onClick={() => show("invite")}
      >
        <Copy />
        {code}
      </button>
    ) : (
      <span className="vote-room-code">
        <Radio />
        {code}
      </span>
    );
  const feedback = (
    <>
      {host &&
        !pair &&
        (isOpen(phase) || isWorking(phase) || phase === "discuss") && (
          <JoinDuringPlay
            code={code}
            watching={watching}
            open={() => show("invite")}
          />
        )}
      {(!ops.ready || notice) && (
        <div className="vote-notice" role="status">
          {!ops.ready ? (
            <>
              <WifiOff />
              Reconnecting to the vote…
            </>
          ) : (
            notice
          )}
        </div>
      )}
      {modal === "invite" && (
        <InviteModal code={code} watching={watching} close={() => show(null)} />
      )}
      {modal === "flip" && host && phase === "complete" && (
        <Modal
          title="Same room, new clues?"
          kicker={"Rematch · " + code}
          onClose={() => show(null)}
        >
          <p>
            Everyone keeps their seat. We clear the ballots and keep only the
            final vote counts for comparison. The same reports get new clues.
          </p>
          <button
            className="primary full"
            disabled={ops.busy || !ops.ready}
            onClick={() => {
              show(null);
              void ops.rematch();
            }}
          >
            Reset for rematch <ArrowRight />
          </button>
          <button className="soft full" onClick={() => show(null)}>
            Keep results
          </button>
        </Modal>
      )}
      {modal === "leave" && (
        <Modal
          title="Close this room?"
          kicker={"Host · " + code}
          onClose={() => show(null)}
        >
          <p>
            Closing ends the vote for everyone and clears the ballots.{" "}
            {phase === "complete"
              ? "Leaving keeps the results until the room expires."
              : board.seconds === discussion || phase === "lobby"
                ? "If you leave, come back in this tab to continue. Rooms last two hours."
                : "If you just leave the screen, a running vote will finish on its own."}
          </p>
          <button className="primary full" onClick={() => show(null)}>
            Keep hosting
          </button>
          {phase === "complete" && (
            <button className="secondary full" onClick={() => openVote("host")}>
              Host a new vote
            </button>
          )}
          <button className="secondary full" onClick={controls.exit}>
            Leave screen only
          </button>
          <button
            className="soft full erase-votes"
            disabled={ops.busy || !ops.ready}
            onClick={() => void ops.erase()}
          >
            Close and clear votes
          </button>
        </Modal>
      )}
    </>
  );
  let content: ReactNode;
  if (phase === "lobby") {
    content = (
      <Lobby
        host={host}
        code={code}
        paired={!!pair}
        rematch={board.revision > 0}
        joined={count?.joined ?? 0}
        seconds={board.seconds}
        readonly={ops.readonly}
        ready={ops.ready}
        busy={ops.busy}
        start={unlock}
      />
    );
  } else if (phase === "complete") {
    const comparison = board.previous && {
      scope: "room" as const,
      previous: board.previous,
      rows: board.history,
    };
    const actions = (combined?: Comparison) => (
      <EndOptions
        combined={combined}
        recap={
          presenter
            ? { scope: "room", rows: board.history }
            : { scope: "self", rows: records }
        }
        host={host}
        quit={pair?.exit ?? controls.exit}
        showHost={pair?.host}
        end={ask}
        flip={() => show("flip")}
      />
    );
    content = presenter ? (
      <GroupScore
        reviews={board.history}
        actions={actions}
        comparison={comparison}
      />
    ) : (
      <Score history={records} live actions={actions} comparison={comparison} />
    );
  } else if (phase === "reveal") {
    const row = board.history[turn];
    content = (
      <Reveal
        key={turn}
        row={records[turn]}
        live
        roomTitle={presenter ? roomHeadline(row) : undefined}
        room={
          <VoteBars
            row={row}
            personal={!presenter}
            replay={
              <VoteReplay
                motion={controls.motion}
                room={row.totals}
                test={row.test}
                vote={presenter ? undefined : records[turn]}
              />
            }
          />
        }
        actions={<StopTimer game={game} board={board} />}
      />
    );
  } else {
    const actionable = !presenter && isOpen(phase) && chosen === null;
    content = (
      <Question
        turn={turn}
        clue={active === "final" ? clue : null}
        first={vote?.first ?? null}
        privatePick={chosen}
        discuss={phase === "discuss"}
        prompt={
          phase === "discuss"
            ? "Discuss the clue"
            : presenter
              ? active === "first"
                ? "First vote"
                : "Final vote"
              : undefined
        }
        pick={actionable ? ops.choose : undefined}
        pending={!ops.ready || ops.busy}
        hint={waitingForPick ? "Use the voter screen" : undefined}
        below={
          <WaitingVote
            game={game}
            board={board}
            waitingForPick={waitingForPick}
          />
        }
      />
    );
  }
  return (
    <Stage
      controls={{
        ...controls,
        exit,
        display: pair && !host ? "flat" : controls.display,
      }}
      phase={stagePhase}
      turn={turn}
      live
      presenter={presenter}
      tools={tools}
      feedback={feedback}
      onNext={manual ? unlock : undefined}
      onPick={ops.canVote ? ops.choose : undefined}
    >
      {content}
    </Stage>
  );
}

export function VoteRoom({
  route,
  controls,
}: {
  route: VoteRoute;
  controls: Controls;
}) {
  if (!sharedAvailable)
    return (
      <WaitingPage
        controls={controls}
        title="Online room."
        body="Voting needs the connected edition of Blackout. You can play the same order solo on this device."
      />
    );
  if (!route.code)
    return (
      <Setup
        controls={controls}
        host={route.screen === "host"}
        rehearsal={route.screen === "rehearse"}
      />
    );
  if (route.screen === "rehearse")
    return <Rehearsal key={route.code} controls={controls} code={route.code} />;
  return (
    <Session
      key={route.screen + route.code}
      route={{ ...route, code: route.code }}
      controls={controls}
    />
  );
}
