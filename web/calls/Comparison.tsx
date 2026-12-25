import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Bot,
  Check,
  FlipHorizontal,
  LoaderCircle,
  Minus,
  Users,
  UserRound,
  X,
} from "lucide-react";
import { calls, isChoice, letter, turns, type Turn } from "../../game/calls";
import {
  compareOrders,
  contrasts,
  type ComparedCall,
  type Comparison,
  type Rematch,
} from "../../game/comparison";
import { Modal } from "../components/Common";
import "./comparison.css";

function CallMark({ pass }: { pass: boolean | null }) {
  return pass === null ? (
    <Minus className="draw" role="img" aria-label="No point" />
  ) : pass ? (
    <Check className="ok" role="img" aria-label="Correct" />
  ) : (
    <X className="down" role="img" aria-label="Miss" />
  );
}

function Order({ data, name }: { data: ComparedCall; name: string }) {
  const { test, final, echo } = data;
  const { success, turn } = test;
  const solo = isChoice(final);
  const tied = !solo && final.correct * 2 === final.total;
  return (
    <section className="compare-order">
      <h3>{name}</h3>
      <p>{test.clue.detail}</p>
      <strong>
        <b>{letter[success]}</b> {calls[turn].fixes[success].name}
      </strong>
      <div>
        {solo ? (
          <span>
            You <b>{letter[final]}</b>
          </span>
        ) : final.total ? (
          <span>
            Room{" "}
            <b>
              {final.correct}/{final.total}
            </b>{" "}
            right
          </span>
        ) : (
          <span>No votes</span>
        )}
        <CallMark pass={tied ? null : data.point} />
      </div>
      <div>
        <span>
          Echo <b>{letter[echo]}</b>
        </span>{" "}
        <CallMark pass={data.echoPoint} />
      </div>
    </section>
  );
}

function Breakdown({ data }: { data: Comparison }) {
  const [stop, choose] = useState<Turn>(0);
  const { room, stops, human, echo } = data;
  const [last, now] = stops[stop];
  const Player = room ? Users : UserRound;
  const subject = room ? "Room" : "You";
  return (
    <div className="comparison">
      <table>
        <caption className="sr-text">
          Final scores on the last two orders
        </caption>
        <thead>
          <tr>
            <th>Finals</th>
            <th>Previous</th>
            <th>Now</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              <Player /> {subject}
            </th>
            <td>{human.first}/3</td>
            <td>{human.second}/3</td>
            <td>{human.total}/6</td>
          </tr>
          <tr>
            <th scope="row">
              <Bot /> Echo
            </th>
            <td>{echo.first}/3</td>
            <td>{echo.second}/3</td>
            <td>{echo.total}/6</td>
          </tr>
        </tbody>
      </table>
      <div className="both-right">
        <span>Right on both orders</span>
        <b>
          {subject} {human.both}/3
        </b>
        <b>Echo {echo.both}/3</b>
      </div>
      <div className="compare-tabs" role="group" aria-label="Compare a stop">
        {turns.map((t) => (
          <button key={t} aria-pressed={stop === t} onClick={() => choose(t)}>
            {calls[t].place}
          </button>
        ))}
      </div>
      <div
        role="region"
        aria-live="polite"
        aria-atomic="true"
        aria-label="Clues and working fixes"
      >
        <p>{contrasts[stop]}</p>
        <div className="compare-orders">
          <Order name="Previous order" data={last} />
          <Order name="This order" data={now} />
        </div>
      </div>
      {room && (
        <p className="compare-note">
          A point needs more than half the final votes. Voters can differ
          between orders.
        </p>
      )}
    </div>
  );
}

// One set of tests supplies the visible result and the detailed comparison.
// The summary belongs to the room even on a voter's personal result screen.
export type ComparisonResult = Comparison | "pending" | "error";
export function useComparison(match?: Rematch): ComparisonResult {
  const [last, set] = useState<{ source: Rematch; result: ComparisonResult }>();
  const previous = match?.previous;
  const rows = match?.rows;
  useEffect(() => {
    if (!match) return;
    let current = true;
    compareOrders(match)
      .then((value) => {
        if (current) set({ source: match, result: value });
      })
      .catch(() => {
        if (current) set({ source: match, result: "error" });
      });
    return () => {
      current = false;
    };
  }, [previous, rows]);
  return last && last.source.previous === previous && last.source.rows === rows
    ? last.result
    : "pending";
}

function CompareDialog({
  data,
  close,
}: {
  data: ComparisonResult;
  close: () => void;
}) {
  const title =
    typeof data === "string" || !data.complete
      ? "Two orders, six calls."
      : data.human.total === data.echo.total
        ? "A tie across both orders."
        : data.human.total > data.echo.total
          ? data.room
            ? "The room wins overall."
            : "You beat Echo overall."
          : "Echo wins overall.";
  return (
    <Modal title={title} kicker="Two orders · Final calls" onClose={close} wide>
      {data === "error" ? (
        <p role="alert">Couldn’t replay the first order. Your score is safe.</p>
      ) : data !== "pending" ? (
        <Breakdown data={data} />
      ) : (
        <p role="status">
          <LoaderCircle className="spin" /> Testing the previous order…
        </p>
      )}
      <button className="secondary full" onClick={close}>
        <ArrowLeft /> Back to results
      </button>
    </Modal>
  );
}

export function CompareOrders({ data }: { data: ComparisonResult }) {
  const [selected, select] = useState(false);
  return (
    <>
      <button
        className="compare-trigger"
        aria-haspopup="dialog"
        onClick={() => select(true)}
      >
        <FlipHorizontal /> Compare orders
      </button>
      {selected &&
        createPortal(
          <CompareDialog data={data} close={() => select(false)} />,
          document.body,
        )}
    </>
  );
}
