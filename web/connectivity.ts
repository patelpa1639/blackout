import { useSyncExternalStore } from "react";

// This is a hint for starting new games. A live room relies on the Convex
// connection state and never switches to a divergent local simulation.
export function online() {
  return navigator.onLine !== false;
}
function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}
export function useOnline() {
  return useSyncExternalStore(subscribe, online);
}
