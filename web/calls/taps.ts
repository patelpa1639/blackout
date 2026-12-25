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
  return (
    prev?.target === target &&
    at >= prev.at &&
    at - prev.at < 320 &&
    Math.hypot(x - prev.x, y - prev.y) < 34
  );
}
