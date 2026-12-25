import type { MouseEvent } from "react";

// The first tap can unmount the opening screen. Keep the last pointer
// position across that transition so a second tap can't skip the clue.
type Target = "answer" | "host";
let prior: { at: number; x: number; y: number; target: Target } | null = null;
export function repeatedTap(e: MouseEvent, target: Target | null) {
  const prev = prior;
  if (!e.detail || !target) {
    prior = null;
    return false;
  }
  const { clientX: x, clientY: y, timeStamp: at } = e;
  prior = { at, x, y, target };
  // Browsers can continue a touch click count across unrelated mouse
  // clicks and different questions. Only extend the guard for a native
  // double click if the preceding action was the same kind of control.
  const gap = e.detail > 1 ? 520 : 320;
  return (
    prev?.target === target &&
    at >= prev.at &&
    at - prev.at < gap &&
    Math.hypot(x - prev.x, y - prev.y) < 34
  );
}
