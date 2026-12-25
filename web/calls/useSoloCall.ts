import { useEffect, useMemo, useRef, useState } from "react";
import { type Choice, type Clue, type Turn, turns } from "../../game/calls";
import {
  advance,
  choose,
  initial,
  restore,
  type Progress,
} from "../../game/shipment";
import { investigate, testBoth, type CallTest } from "../../lab/calls";
import { read, write } from "../storage";

type Save = { progress: Progress; tests: CallTest[]; clue: Clue | null };
const blank = (seed: number): Save => ({
  progress: initial(seed),
  tests: [],
  clue: null,
});

async function rebuild(progress: Progress) {
  const { seed, phase, turn, picks } = progress;
  const visible = turns.slice(0, Math.floor(picks.length / 2));
  const tests = await Promise.all(visible.map((t) => testBoth(seed, t)));
  const clue =
    phase === "final"
      ? await investigate(seed, turn)
      : (tests[turn]?.clue ?? null);
  return { progress, tests, clue };
}

export function useSoloCall(seed: number) {
  const [saved] = useState(() => restore(seed, read("calls", true)));
  const [pending, setPending] = useState(saved.picks.length > 0);
  const [state, setState] = useState<Save>(() =>
    saved.picks.length ? blank(seed) : { ...blank(seed), progress: saved },
  );
  const [error, setError] = useState("");
  const lock = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    let current = true;
    if (saved.picks.length) {
      rebuild(saved)
        .then((game) => {
          if (current) setState(game);
        })
        .catch(() => {
          if (current)
            setError("Couldn’t restore this order. Start again from checkout.");
        })
        .finally(() => {
          if (current) setPending(false);
        });
    }
    return () => {
      alive.current = false;
      current = false;
    };
  }, [saved]);
  function commit(game: Save) {
    if (!alive.current) return;
    write("calls", JSON.stringify(game.progress), true);
    setError("");
    setState(game);
  }
  const { progress, tests } = state;
  const { turn, phase, picks } = progress;
  async function decide(pick: Choice) {
    if (lock.current || pending || (phase !== "first" && phase !== "final"))
      return;
    lock.current = true;
    setPending(true);
    try {
      const next = choose(progress, pick);
      if (phase === "first") {
        const clue = await investigate(seed, turn);
        commit({ progress: next, tests, clue });
      } else {
        const result = await testBoth(seed, turn);
        commit({
          progress: next,
          tests: [...tests, result],
          clue: result.clue,
        });
      }
    } catch {
      if (alive.current)
        setError("The test store didn’t respond. Try your call again.");
    } finally {
      lock.current = false;
      if (alive.current) setPending(false);
    }
  }
  function proceed() {
    if (lock.current || pending || phase !== "reveal") return;
    commit({ progress: advance(progress), tests, clue: null });
  }
  function vote(t: Turn) {
    return { first: picks[t * 2] ?? null, final: picks[t * 2 + 1] ?? null };
  }
  // The rematch compares these receipts locally. Preserve them while the
  // player changes settings, opens a dialog or resizes the screen.
  const history = useMemo(
    () => tests.map((test) => ({ test, ...vote(test.turn) })),
    [tests, picks],
  );
  return {
    ...state,
    pending,
    error,
    decide,
    proceed,
    restored:
      pending &&
      !tests.length &&
      saved.picks.length > 0 &&
      !state.progress.picks.length,
    ballot: vote(turn),
    history,
  };
}
