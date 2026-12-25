import { useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Share2,
  FlipHorizontal,
  LoaderCircle,
  RotateCcw,
  Radio,
} from "lucide-react";
import { mirror } from "../../game/calls";
import { cue } from "../audio";
import { openCall, openVote, sharedAvailable } from "../session";
import { useOnline } from "../connectivity";
import { portable } from "../assets";
import { SaveResult } from "./Recap";
import type { Decision } from "../../game/recap";
import { Question, Stage, type Controls } from "./Stage";
import { Reveal, Score } from "./Results";
import { useSoloCall } from "./useSoloCall";
import { WhatIf } from "./Experiment";

function Finish({
  seed,
  play,
  history,
}: {
  seed: number;
  play: () => void;
  history: Decision[];
}) {
  return (
    <>
      <button className="primary" onClick={() => openCall(mirror(seed))}>
        <FlipHorizontal />
        Play the flip side
        <ArrowRight />
      </button>
      <small>Same symptoms. Three different clues.</small>
      <div>
        <button onClick={play}>
          Start a full incident <ArrowUpRight />
        </button>
        <SaveResult data={{ scope: "self", rows: history }}>
          <Share2 />
          {portable ? "Save results" : "Share this order"}
        </SaveResult>
      </div>
    </>
  );
}
export function Solo({
  seed,
  controls,
  play,
}: {
  seed: number;
  controls: Controls;
  play: () => void;
}) {
  const game = useSoloCall(seed);
  const online = useOnline();
  const { phase, turn } = game.progress;
  const { ballot, clue, history, pending, decide, proceed, error } = game;
  const row = history[turn];
  const prior = useRef("");
  useEffect(() => {
    const marker = turn + phase;
    if (prior.current !== marker) {
      if (phase === "reveal" && row) cue("print");
      else if (phase === "complete") cue("restore");
      else if (phase === "final") cue("focus");
      else if (prior.current) cue("trip");
      prior.current = marker;
    }
  }, [turn, phase, row]);
  return (
    <Stage
      controls={controls}
      turn={turn}
      phase={phase}
      tools={
        online &&
        sharedAvailable && (
          <button
            className="vote-room-code host-link"
            title="Host a vote"
            aria-label="Host a vote"
            onClick={() => openVote("host")}
          >
            <Radio />
            <span>Host a vote</span>
          </button>
        )
      }
      onPick={
        !pending && (phase === "first" || phase === "final")
          ? decide
          : undefined
      }
      onNext={phase === "reveal" ? proceed : undefined}
      feedback={
        error && (
          <div role="alert" className="call-error">
            {error}
            <button onClick={() => openCall(seed)}>
              <RotateCcw />
              Restart
            </button>
          </div>
        )
      }
    >
      {game.restored ? (
        <main className="call-wait" role="status">
          <LoaderCircle className="spin" />
          Restoring your order…
        </main>
      ) : phase === "complete" ? (
        <Score
          history={history}
          actions={<Finish seed={seed} play={play} history={history} />}
        />
      ) : phase === "reveal" && row ? (
        <Reveal
          row={row}
          next={proceed}
          actions={<WhatIf seed={seed} row={row} />}
        />
      ) : (
        <Question
          turn={turn}
          first={ballot.first}
          clue={clue}
          pick={decide}
          pending={pending}
        />
      )}
    </Stage>
  );
}
