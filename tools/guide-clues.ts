import { callCount, turns } from "../game/calls";
import { testBoth } from "../lab/calls";

export async function guideClues() {
  // Derive the six explanations from the actual store. No event identifiers,
  // request data or answer keys for individual orders travel to the guide.
  const answers = new Map<string, number>();
  for (const seed of [0, callCount - 1]) {
    for (const turn of turns) {
      const { clue, success } = await testBoth(seed, turn);
      answers.set(clue.detail, success);
    }
  }
  if (answers.size !== 6)
    throw Error("The guide needs a unique explanation for each clue.");
  return [...answers];
}
