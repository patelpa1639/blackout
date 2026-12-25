import { isScenario, isDistrict, maxActions } from "./catalog";
import { testActions, type Shift } from "./engine";

type IssueGroup = {
  label: string;
  fingerprint: string;
  first: number;
  latest: number;
  count: number;
};

// The grouping keys come from the Sentry events themselves. Stop at the
// selected test so reviewing one point in time cannot expose a later fault.
export function issuesThrough(s: Shift, index: number): IssueGroup[] {
  const seen = new Map<string, IssueGroup>();
  s.turns.slice(0, index + 1).forEach(({ report: { issue } }, i) => {
    if (!issue) return;
    const known = seen.get(issue.fingerprint);
    if (known) {
      known.latest = i;
      known.count++;
    } else
      seen.set(issue.fingerprint, {
        label: issue.type,
        fingerprint: issue.fingerprint,
        first: i,
        latest: i,
        count: 1,
      });
  });
  return [...seen.values()];
}

// Local practice can be resumed from tab storage. Check the fixed vocabulary
// again before offering any text a player might paste into a terminal.
export function reproduceCommand(s: Shift, index: number) {
  if (
    !isScenario(s.incident) ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index >= s.turns.length
  )
    return null;
  const steps = testActions(s, index);
  if (!steps.every(isDistrict) || steps.length > maxActions) return null;
  return [
    "npm run reproduce --",
    s.incident,
    steps.length ? steps.join(" ") : "--initial",
  ].join(" ");
}
