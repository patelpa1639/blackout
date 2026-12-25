import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Copy,
  FlipHorizontal,
  LoaderCircle,
  RotateCcw,
  Radio,
} from "lucide-react";
import { mirror } from "../../game/calls";
import { cue } from "../audio";
import {
  callLink,
  localServer,
  openCall,
  openVote,
  sharedAvailable,
} from "../session";
import { useOnline } from "../connectivity";
import { portable } from "../assets";
import { CopyButton, Modal } from "../components/Common";
import { Question, Stage, type Controls } from "./Stage";
import { Reveal, Score } from "./Results";
import { useSoloCall } from "./useSoloCall";

function Finish({ seed, play }: { seed: number; play: () => void }) {
  const [sharing, setShare] = useState(false);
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
        {!portable && (
          <button aria-haspopup="dialog" onClick={() => setShare(true)}>
            <Copy />
            Share this order
          </button>
        )}
      </div>
      {sharing && (
        <Modal
          onClose={() => setShare(false)}
          title="Share this order"
          kicker="Make the call"
        >
          <p>
            Give someone the same three decisions. Your picks and the test
            results stay out of the link.
          </p>
          <CopyButton text={callLink(seed)} label="Copy link" />
          {localServer && (
            <p className="fine">This local link works only on this computer.</p>
          )}
        </Modal>
      )}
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
      if (phase === "reveal" && row)
        cue(row.final === row.test.success ? "focus" : "miss");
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
        <Score history={history} actions={<Finish seed={seed} play={play} />} />
      ) : phase === "reveal" && row ? (
        <Reveal row={row} next={proceed} />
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
