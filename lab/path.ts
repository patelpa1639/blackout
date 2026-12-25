import type { Scenario, District } from "../game/catalog";

// Share a reproducible test, never a room key. A fixed set of operations against
// the throwaway fixture is the entire input. There is no URL or code parameter.
export function trialPath(incident: Scenario, actions: readonly District[]) {
  return (
    "/trial/" + incident + (actions.length ? "?fix=" + actions.join(",") : "")
  );
}
