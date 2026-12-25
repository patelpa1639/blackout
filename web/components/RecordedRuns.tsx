import { useState } from "react";
import { Check, ChevronRight, GitBranch } from "lucide-react";
import { briefs, incidentIds, type Scenario } from "../../game/catalog";
import { blackouts, codename, isBlackout } from "../../game/blackouts";
import { recording } from "../../game/echo";
import { short } from "../format";
import "./recorded-runs.css";

export type ChooseRun = (id: Scenario, step: number) => void;

export function FeaturedTakeover({ onChoose }: { onChoose: ChooseRun }) {
  const take = recording("north");
  const step = take.moves.findIndex((move) => move.penalty > 0) + 1;
  if (!step || step === take.moves.length) return null;
  const remaining = take.moves
    .slice(step)
    .filter((move) => move.kind === "repair").length;
  return (
    <button
      className="featured-takeover"
      onClick={() => onChoose(take.incident, step)}
    >
      <GitBranch aria-hidden />
      <span>
        <b>Play Echo’s mistake</b>
        <small>North · Can you beat {remaining} repairs?</small>
      </span>
      <strong>{take.moves[step - 1].penalty / 1000}s lost</strong>
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}

export function RecordedRuns({
  current,
  onChoose,
}: {
  current: Scenario;
  onChoose: ChooseRun;
}) {
  const [outages, setOutages] = useState(isBlackout(current));
  return (
    <>
      <FeaturedTakeover onChoose={onChoose} />
      <p className="fine">
        Or start at the first test. Pause at any step to try your own repairs.
      </p>
      <div className="switches" role="group" aria-label="Recording type">
        <button aria-pressed={!outages} onClick={() => setOutages(false)}>
          Incidents · {incidentIds.length}
        </button>
        <button aria-pressed={outages} onClick={() => setOutages(true)}>
          Outages · {blackouts.length}
        </button>
      </div>
      <div className={"recorded-runs" + (outages ? " outages" : "")}>
        {(outages ? blackouts : incidentIds).map((id) => {
          const { moves, spent } = recording(id);
          return (
            <button
              key={id}
              onClick={() => onChoose(id, 0)}
              aria-current={current === id ? "true" : undefined}
            >
              <span>
                <b>{isBlackout(id) ? codename(id) : briefs[id].title}</b>
                <small>
                  {moves.length} {moves.length === 1 ? "move" : "moves"} ·{" "}
                  {short(spent)}
                </small>
              </span>
              {current === id ? (
                <Check aria-hidden />
              ) : (
                <ChevronRight aria-hidden />
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
