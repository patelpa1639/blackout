import { voteHash } from "./routing";

// Only a same-origin rehearsal can show these controls. It can't confer
// either role. Each embedded page still joins Convex with its own key.
export function pairedView(code: string) {
  const frame = window.frameElement;
  if (
    !frame ||
    frame.getAttribute("data-pair") !== code ||
    window.parent.location.hash !== voteHash("rehearse", code)
  )
    return null;
  const send = (event: string) => window.parent.dispatchEvent(new Event(event));
  return {
    exit: () => send("blackout:end-rehearsal"),
    host: () => send("blackout:show-host"),
  };
}

// A screen reader's list of landmarks can span both frames.
export function pairedLabel(label: string) {
  const frame = window.frameElement;
  return frame?.hasAttribute("data-pair")
    ? frame.getAttribute("title") + " · " + label
    : undefined;
}
