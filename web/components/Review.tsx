import {
  ArrowRight,
  Bot,
  Check,
  Flag,
  GitBranch,
  Radio,
  RotateCcw,
  X,
} from "lucide-react";
import { districts, briefs } from "../../game/catalog";
import { pathAfter, type PathStep, type Shift } from "../../game/engine";
import {
  challenge,
  headStart,
  type Race,
  type RivalMove,
} from "../../game/recording";
import { short } from "../format";
import { Modal } from "./Common";

function Route({ title, steps }: { title: string; steps: PathStep[] }) {
  const restored = steps.at(-1)?.passed;
  return (
    <section className="route-steps">
      <h3>
        {title}
        <span className={restored ? "ok" : "down"}>
          {restored ? "Restored" : "Unresolved"}
        </span>
      </h3>
      <ol>
        {steps.map((t, i) => {
          const Marker = t.passed ? Check : t.progress ? ArrowRight : X;
          return (
            <li key={i}>
              <Marker
                className={t.passed ? "ok" : t.progress ? "warning" : "down"}
                aria-hidden="true"
              />
              <div>
                <b>{districts[t.node].action}</b>
                <small>
                  {t.passed
                    ? "B-417 dispatched"
                    : (t.progress ? "Progress" : "No change") +
                      " · " +
                      t.summary}
                </small>
              </div>
            </li>
          );
        })}
        {!steps.length && <li>No further repairs before the deadline.</li>}
      </ol>
    </section>
  );
}
function repairCount(n: number) {
  return n + " repair" + (n === 1 ? "" : "s");
}
export function comparisonText(state: Shift) {
  const original = state.rewind?.original;
  if (!original) return "";
  const revised = pathAfter(state);
  const diff = original.length - revised.length;
  if (state.phase !== "won") return "This attempt ran out of tries.";
  if (!original.at(-1)?.passed) return "You rescued an unresolved order.";
  if (!diff) {
    return original.every((step, i) => step.node === revised[i].node)
      ? "The same repairs worked again."
      : "A different route used the same number of repairs.";
  }
  return (
    "You restored service with " +
    (Math.abs(diff) === 1 ? "one" : Math.abs(diff)) +
    (diff > 0 ? " fewer " : " more ") +
    (Math.abs(diff) === 1 ? "repair." : "repairs.")
  );
}
export function CompareRepairs({
  state,
  close,
  previous,
}: {
  state: Shift;
  close: () => void;
  previous?: () => void;
}) {
  const base = state.rewind!;
  return (
    <Modal
      title="Compare repairs"
      kicker={briefs[state.incident].title}
      onClose={close}
      wide
    >
      <div className="notice">
        <GitBranch />
        <span>
          Both runs start at test {base.test}. {comparisonText(state)}
        </span>
      </div>
      <div className="comparisons">
        <Route
          title={base.lesson !== undefined ? "Echo" : "Original"}
          steps={base.original}
        />
        <Route title="This run" steps={pathAfter(state)} />
      </div>
      <p className="fine">
        Only repairs after the chosen test are shown. Practice has no score. The
        original replay is unchanged.
      </p>
      {previous && (
        <button className="secondary full" onClick={previous}>
          <RotateCcw />
          {base.lesson !== undefined ? "Back to guide" : "Previous results"}
        </button>
      )}
      <button className="primary full" onClick={close}>
        Done <Check />
      </button>
    </Modal>
  );
}
const action = (move: RivalMove) =>
  move.kind === "inspect"
    ? "Inspect " + districts[move.node].name
    : districts[move.node].action;

function Run({
  name,
  moves,
  spent,
  solved,
}: Pick<Race, "name" | "moves" | "spent" | "solved">) {
  return (
    <section className="route-steps">
      <h3>
        {name}
        <span className={solved ? "ok" : "down"}>
          {solved ? short(spent) : "Unresolved"}
        </span>
      </h3>
      <ol>
        {moves.map((move, i) => (
          <li key={i}>
            <time>+{short(move.at)}</time>
            <div>
              <b>{action(move)}</b>
              {move.penalty > 0 && <small className="down">+30s penalty</small>}
              {move.radio && <small>“{move.radio}”</small>}
            </div>
          </li>
        ))}
        {!moves.length && <li>No actions recorded.</li>}
      </ol>
      <p className="fine">
        {repairCount(moves.filter((m) => m.kind === "repair").length)}
      </p>
    </section>
  );
}
export function CompareRace({
  state,
  race,
  close,
}: {
  state: Shift;
  race: Race;
  close: () => void;
}) {
  const echo = race.name === "Echo";
  const Icon = echo ? Bot : Flag;
  return (
    <Modal
      title={"Race against " + race.name}
      kicker={briefs[state.incident].title}
      onClose={close}
      wide
    >
      <div className="notice">
        <Icon />
        <span>
          {echo
            ? "Echo took " +
              short(race.spent - headStart) +
              " to solve this incident. You had a " +
              headStart / 1000 +
              "-second head start."
            : "The challenger played a separate copy of this incident. Both clocks pause during tests."}
        </span>
      </div>
      <div className="comparisons">
        <Run {...challenge(state)} name="Your crew" />
        <Run {...race} />
      </div>
      {echo && (
        <p className="fine">
          Mastra recorded {race.source} on a DGX Spark. Echo's times include the
          head start. Its messages came from that run.
        </p>
      )}
      {echo && (
        <a
          className="secondary full"
          href={"#demo/" + state.incident}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Bot /> Watch Echo on the map
        </a>
      )}
      <button className="primary full" onClick={close}>
        Done <Check />
      </button>
    </Modal>
  );
}
export function RivalRadio({ race, time }: { race: Race; time: number }) {
  const active = race.moves.filter((m) => m.at <= time);
  const last = active.at(-1);
  return (
    <div className="notice">
      <Radio />
      <span>
        <b>{race.name}</b> ·{" "}
        {last
          ? last.radio || action(last)
          : race.name === "Echo"
            ? "Waiting for your 20-second head start."
            : "No actions yet."}
      </span>
    </div>
  );
}
