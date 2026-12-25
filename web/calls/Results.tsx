import { pairedLabel } from "./pairedView";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  CornerDownRight,
  Minus,
  Users,
  UserRound,
  X,
} from "lucide-react";
import {
  calls,
  choices,
  letter,
  nextTurn,
  ticket,
  type Choice,
} from "../../game/calls";
import { echoCalls } from "../../game/echoCalls";
import { Docket } from "./Stage";
import { score, type Decision } from "../../game/recap";
import { InspectCall } from "./Evidence";
import { WatchDelivery } from "./Delivery";
import {
  CompareOrders,
  type ComparisonResult,
  useComparison,
} from "./Comparison";
import type { Comparison, Rematch } from "../../game/comparison";
import "./results.css";

export function CallsLine({
  first,
  final,
  success,
  echo = false,
}: {
  first: Choice | null;
  final: Choice | null;
  success: Choice;
  echo?: boolean;
}) {
  const changed = first !== null && final !== null && first !== final;
  return (
    <div className="calls-line">
      {echo ? <Bot /> : <UserRound />}
      <b>{echo ? "Echo" : "You"}</b>
      <span className="vote-tile">
        <span className="sr-text">First call </span>
        {first === null ? "·" : letter[first]}
      </span>
      <ArrowRight className={changed ? "changed" : ""} />
      <span
        className={
          "vote-tile " +
          (final === null ? "" : final === success ? "ok" : "down")
        }
      >
        <span className="sr-text">Final call </span>
        {final === null ? "·" : letter[final]}
      </span>
      {final === null ? (
        <span>Missed</span>
      ) : (
        <span>
          {first === null ? "Final" : changed ? "Switched" : "Stayed"}
        </span>
      )}
      {final === null ? (
        <Minus />
      ) : final === success ? (
        <Check className="ok" aria-label="Passed" />
      ) : (
        <X className="down" aria-label="Miss" />
      )}
    </div>
  );
}
export function OutcomeTickets({ row }: { row: Decision }) {
  const { test, final } = row;
  return (
    <div
      className="outcome-tickets"
      role="group"
      aria-label="Both test results"
    >
      {choices.map((n) => {
        const result = test.results[n],
          good = test.success === n;
        return (
          <section
            key={n}
            className={"call-ticket " + (good ? "safe" : "failed")}
            aria-label={"Test " + letter[n]}
          >
            <header>
              <b>{letter[n]}</b>
              {calls[test.turn].fixes[n].name}
            </header>
            <strong>{result.value}</strong>
            <div>
              {good ? <CircleCheck /> : <X />}
              {result.title}
            </div>
            <p>{result.detail}</p>
            <footer>
              <i />
              {final === n ? "Your call" : good ? "Passed" : "Failed"}
            </footer>
          </section>
        );
      })}
    </div>
  );
}

function headline({ test, final }: Decision) {
  if (final === null) return "Both fixes tested.";
  if (test.success !== final) return test.results[final].title + ".";
  if (test.turn === 0)
    return test.success === 0 ? "Paid just once." : "Payment saved.";
  return test.turn === 1 ? "Order packed." : "Lane cleared.";
}
export function Reveal({
  row,
  next,
  live = false,
  actions,
  room,
  nextLabel,
  roomTitle,
  replay,
}: {
  row: Decision;
  next?: () => void;
  live?: boolean;
  actions?: ReactNode;
  room?: ReactNode;
  nextLabel?: string;
  roomTitle?: string;
  replay?: ReactNode;
}) {
  const [inspect, setInspect] = useState(false);
  const { test, first, final } = row;
  const { turn, clue, success } = test;
  const { initial, final: last } = echoCalls(turn, clue);
  const to = nextTurn(turn);
  const missed = final !== null && final !== success;
  return (
    <main aria-label={pairedLabel("Order")} className="call-reveal">
      <div className="call-verdict">
        <Docket turn={turn} tag="Both fixes tested" />
        <h1
          className={"call-headline" + (missed ? " missed" : "")}
          data-call-title
          tabIndex={-1}
        >
          {roomTitle ?? headline(row)}
        </h1>
        <p className="reveal-fact">{clue.detail}</p>
      </div>
      <OutcomeTickets row={row} />
      <div className="call-comparison">
        {room}
        <div className="duel">
          {!roomTitle && (
            <CallsLine first={first} final={final} success={success} />
          )}
          <CallsLine
            first={initial.answer.pick}
            final={last.answer.pick}
            success={success}
            echo
          />
          {replay}
        </div>
        <p className="echo-quote">
          <Bot />{" "}
          <span>
            <b>Echo · recorded AI</b> “{last.answer.radio}”
          </span>
        </p>
        <div className="reveal-actions">
          {next && (
            <button className="primary" onClick={next}>
              {nextLabel ??
                (to === null ? "See results" : "Next · " + calls[to].place)}
              <ArrowRight />
            </button>
          )}
          {actions}
          <button
            className="inspect-tests"
            aria-haspopup="dialog"
            onClick={() => setInspect(true)}
          >
            <ClipboardList />
            Inspect tests
          </button>
        </div>
        {missed && (
          <div className="replay-note">
            <CornerDownRight />
            We continue with {letter[success]}, the fix that passed.
          </div>
        )}
      </div>
      {inspect && (
        <InspectCall row={row} close={() => setInspect(false)} live={live} />
      )}
    </main>
  );
}

// The score belongs to the same subject as the headline. A voter keeps
// a personal score for this order. Only the room keeps totals across orders.
export function ScoreHeader({
  points,
  echo,
  complete,
  combined,
  room = false,
  children,
}: {
  points: number;
  echo: number;
  complete: boolean;
  combined?: ComparisonResult;
  room?: boolean;
  children: ReactNode;
}) {
  const pair = typeof combined === "object" ? combined : null;
  const overall = pair && pair.room === room ? pair : null;
  const person = overall?.human.total ?? points;
  const opponent = overall?.echo.total ?? echo;
  const max = overall ? 6 : 3;
  const settled = overall?.complete ?? complete;
  const verdict =
    combined === "pending"
      ? "Scoring…"
      : !settled
        ? overall
          ? "Orders shipped."
          : "Order shipped."
        : person === opponent
          ? room
            ? "A tie with Echo."
            : "You tied Echo."
          : person > opponent
            ? room
              ? "Room beats Echo."
              : "You beat Echo."
            : "Echo wins.";
  const Player = room ? Users : UserRound;
  const label = overall
    ? "Last two orders"
    : combined
      ? "This order"
      : "Order " + ticket;
  return (
    <div className="score-copy">
      <div className="docket">
        <span>{label}</span>
        <i />
        <Check /> Shipped
      </div>
      <h1
        className="call-headline"
        tabIndex={-1}
        data-call-title
        aria-live="polite"
      >
        {verdict}
      </h1>
      <div className="final-pair" role="group" aria-label={label}>
        <div>
          <Player />
          {room ? "Room" : "You"}{" "}
          <b>
            {person}
            <small>/{max}</small>
          </b>
        </div>
        <div>
          <Bot />
          Echo{" "}
          <b>
            {opponent}
            <small>/{max}</small>
          </b>
        </div>
      </div>
      {pair ? (
        <div className="combined-score">
          <span>{overall ? "This order" : "Last two orders"}</span>
          <b>
            {pair.room ? "Room" : "You"}{" "}
            {overall ? points + "/3" : pair.human.total + "/6"}
          </b>
          <b>Echo {overall ? echo + "/3" : pair.echo.total + "/6"}</b>
          {!pair.complete && <small>Some stops had no final votes.</small>}
        </div>
      ) : combined === "error" ? (
        <p>Couldn’t score the previous order.</p>
      ) : combined ? (
        <p>Checking the previous order…</p>
      ) : (
        <p>{children}</p>
      )}
    </div>
  );
}

export type ScoreActions = (match?: Comparison) => ReactNode;

export function Score({
  history,
  live = false,
  actions,
  room,
  comparison,
}: {
  history: Decision[];
  live?: boolean;
  actions: ScoreActions;
  room?: ReactNode;
  comparison?: Rematch;
}) {
  const [view, setView] = useState<Decision | null>(null);
  const combined = useComparison(comparison);
  const { human, echo } = score(history);
  const partial = history.some((row) => row.final === null);
  return (
    <main aria-label={pairedLabel("Order")} className="call-score">
      <ScoreHeader
        points={human.final}
        echo={echo.final}
        complete={!partial}
        combined={comparison ? combined : undefined}
      >
        {partial
          ? "Only your final votes counted."
          : human.saved
            ? "You fixed " +
              (human.saved === 1 ? "one call" : human.saved + " calls") +
              " after seeing the clues."
            : human.final === 3
              ? "Three good calls. You read every clue right."
              : "The working fixes carried the order through."}
      </ScoreHeader>
      <section className="order-ledger" aria-label="Order history">
        {room}
        <div className="ledger-head">
          <strong>Order log</strong>
          <span>First</span>
          <span>Final</span>
        </div>
        {history.map((row) => {
          const { test, first, final } = row;
          const result = test.results[test.success];
          return (
            <button
              className="ledger-row"
              key={test.turn}
              onClick={() => setView(row)}
              aria-haspopup="dialog"
            >
              <span>
                <strong>{calls[test.turn].place}</strong>
                <small>{result.title}</small>
              </span>
              <span className="vote-tile">
                {first === null ? "·" : letter[first]}
              </span>
              <ArrowRight />
              <span
                className={
                  "vote-tile " +
                  (final === null ? "" : final === test.success ? "ok" : "down")
                }
              >
                {final === null ? "·" : letter[final]}
              </span>
              <ChevronRight />
            </button>
          );
        })}
        <div className="delivery-action">
          <WatchDelivery data={{ scope: "self", rows: history }} />
          {comparison ? (
            <CompareOrders data={combined} />
          ) : (
            <p>Open a stop to inspect both tests.</p>
          )}
        </div>
      </section>
      <div className="score-actions">
        {actions(
          typeof combined === "object" && !combined.room ? combined : undefined,
        )}
      </div>
      {view && (
        <InspectCall row={view} close={() => setView(null)} live={live} />
      )}
    </main>
  );
}
