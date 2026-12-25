import type { MouseEvent } from "react";

// The first tap can unmount the opening screen. Keep the last pointer
// position across that transition so a second tap can't skip the clue.
let prior: { at: number; x: number; y: number } | null = null;
export function repeatedTap(e: MouseEvent) {
  if (!e.detail) return false;
  const prev = prior;
  const { clientX: x, clientY: y, timeStamp: at } = e;
  prior = { at, x, y };
  return (
    !!prev &&
    at >= prev.at &&
    at - prev.at < 320 &&
    Math.hypot(x - prev.x, y - prev.y) < 34
  );
}
