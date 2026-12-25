import { pairedLabel } from "./pairedView";
import { useState, type ReactNode } from "react";
import { ArrowRight, Bot, Check, ChevronRight, Users } from "lucide-react";
import { calls, ticket, type Choice, type Pair } from "../../game/calls";
import { crowdScore, distribution, type Review } from "../../game/audience";
import { score } from "../../game/recap";
import type { Decision } from "../../game/recap";
import { InspectCall } from "./Evidence";
import { WatchDelivery } from "./Delivery";
import { CompareOrders } from "./Comparison";
import type { Rematch } from "../../game/comparison";

function VoteBar({
  votes,
  label,
  correct,
}: {
  votes: Pair<number>;
  label: string;
  correct: Choice;
}) {
  const [a, b] = votes;
  return (
    <div
      className="vote-bar"
      role="img"
      aria-label={label + " votes. A received " + a + ". B received " + b + "."}
    >
      <strong>{label}</strong>
      <span>
        A <b>{a}</b>
      </span>
      <div className="vote-split">
        {a + b > 0 && (
          <>
            <i
              className={correct === 0 ? "ok" : "down"}
              style={{ width: (100 * a) / (a + b) + "%" }}
            />
            <i
              className={correct === 1 ? "ok" : "down"}
              style={{ width: (100 * b) / (a + b) + "%" }}
            />
          </>
        )}
      </div>
      <span>
        <b>{b}</b> B
      </span>
    </div>
  );
}
export function roomHeadline({ test, totals }: Review) {
  const d = distribution(totals, test.success);
  return d.finalCount
    ? d.correct + " of " + d.finalCount + " right."
    : "No final votes.";
}
export function VoteBars({
  row,
  personal = false,
  replay,
}: {
  row: Review;
  personal?: boolean;
  replay?: ReactNode;
}) {
  const d = distribution(row.totals, row.test.success);
  const text =
    d.paired === 0 ? (
      "No paired votes."
    ) : d.changed === 0 ? (
      d.paired === 1 ? (
        "One voter stayed."
      ) : (
        "All " + d.paired + " stayed."
      )
    ) : (
      <>
        {d.changed} switched
        <span className="vote-improved"> · {d.improved} improved</span>
      </>
    );
  return (
    <section className="vote-bars" aria-label="Group results">
      {personal && (
        <div className="group-title">
          <Users />
          Room ·{" "}
          {d.finalCount
            ? d.correct + "/" + d.finalCount + " right"
            : "No final votes"}
        </div>
      )}
      <VoteBar label="First" votes={d.first} correct={row.test.success} />
      <VoteBar label="Final" votes={d.final} correct={row.test.success} />
      <div className="vote-shifts">
        <span>{text}</span>
        {replay}
      </div>
    </section>
  );
}
const rate = (count: number, total: number) =>
  total === 0 ? "·" : Math.round((count / total) * 100) + "%";

export function GroupScore({
  reviews,
  actions,
  comparison,
}: {
  reviews: Review[];
  actions: ReactNode;
  comparison?: Rematch;
}) {
  const [inspect, select] = useState<Review | null>(null);
  const group = crowdScore(reviews);
  const records: Decision[] = reviews.map(({ test }) => ({
    test,
    first: null,
    final: null,
  }));
  const { echo } = score(records);
  const label =
    group.majority === echo.final
      ? "A tie with Echo."
      : group.majority > echo.final
        ? "Room beats Echo."
        : "Echo wins.";
  return (
    <main aria-label={pairedLabel("Order")} className="call-score group-score">
      <div className="score-copy">
        <div className="docket">
          <span>Order {ticket}</span>
          <i />
          <Check />
          Shipped
        </div>
        <h1 className="call-headline" tabIndex={-1} data-call-title>
          {group.votes ? label : "Order shipped."}
        </h1>
        <div className="final-pair">
          <div>
            <Users />
            Room{" "}
            <b>
              {group.majority}
              <small>/3</small>
            </b>
          </div>
          <div>
            <Bot />
            Echo{" "}
            <b>
              {echo.final}
              <small>/3</small>
            </b>
          </div>
        </div>
        <p>
          The room scores a stop when more than half the final votes pick the
          working fix.
        </p>
      </div>
      <section
        className="order-ledger group-log"
        aria-label="Group score by stop"
      >
        <div className="ledger-head">
          <strong>Correct votes</strong>
          <span>First</span>
          <span>Final</span>
        </div>
        {reviews.map((row) => {
          const { test, totals } = row;
          const d = distribution(totals, test.success);
          return (
            <button
              key={test.turn}
              className="ledger-row"
              aria-haspopup="dialog"
              onClick={() => select(row)}
            >
              <span>
                <strong>{calls[test.turn].place}</strong>
                <small>
                  {d.finalCount
                    ? d.correct + " of " + d.finalCount + " right"
                    : "No final votes"}
                </small>
              </span>
              <b>{rate(d.first[test.success], d.firstCount)}</b>
              <ArrowRight />
              <b
                className={
                  d.finalCount === 0
                    ? ""
                    : d.correct > d.finalCount / 2
                      ? "ok"
                      : d.correct === d.finalCount / 2
                        ? "warning"
                        : "down"
                }
              >
                {rate(d.correct, d.finalCount)}
              </b>
              <ChevronRight />
            </button>
          );
        })}
        <div className="delivery-action">
          <WatchDelivery data={{ scope: "room", rows: reviews }} />
          {comparison ? (
            <CompareOrders match={comparison} />
          ) : (
            <p>
              {group.improved} {group.improved === 1 ? "miss" : "misses"}{" "}
              corrected in {group.paired} paired{" "}
              {group.paired === 1 ? "vote" : "votes"}.
            </p>
          )}
        </div>
      </section>
      <div className="score-actions">{actions}</div>
      {inspect && (
        <InspectCall
          live
          row={records[inspect.test.turn]}
          close={() => select(null)}
          summary={<VoteBars row={inspect} />}
        />
      )}
    </main>
  );
}
