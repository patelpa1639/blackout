import type { Choice, Turn, Clue } from "../game/calls";

// Repeat the 64 scripted seats in the demo. The last seat in the
// original recording played in a browser. The other 63 used a fixed split, then responded to the public
// clue. This exercises real ballots without providing the clients a seed.
export function replayPick(
  seat: number,
  turn: Turn,
  clue: Clue | null,
): Choice {
  const i = (seat * 25 + 11 * turn) % 63;
  if (!clue)
    return seat === 63 ? (turn === 0 ? 1 : 0) : i < [34, 41, 30][turn] ? 1 : 0;
  const correct: Choice = [
    /^One \$12\.99/,
    /12,402/,
    /^All 8 connections are idle/,
  ][turn].test(clue.detail)
    ? 0
    : 1;
  if (seat !== 63 && (i % 5 === 0 || i === 3)) return correct === 0 ? 1 : 0;
  return correct;
}
