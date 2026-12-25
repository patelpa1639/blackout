import type { Turn } from "../../game/calls";
import { clamp, type Point } from "./atlas";
import type { Box } from "./layout";
import type { View } from "./renderer";

export const shippingLane = 84;
export const buoyRadius = (index: number) => (index === 1 ? 62 : 54);
export const closeups = [
  "island-checkout-down.webp",
  "island-checkout-up.webp",
  "island-market-down.webp",
  "island-market-up.webp",
  "island-docks-down.webp",
  "island-docks-up.webp",
  "island-departure.webp",
] as const;

// The final shot tracks the freighter along the east quay. The first
// derivative is zero at departure. The hull eases away before turning.
export function departure(t: number) {
  const u = clamp(t);
  const travel = u * u * (1.7 - 0.7 * u);
  const forward = 23 * travel;
  const out = 0.017 * forward * forward;
  return {
    x: 48.72 + out,
    z: 12.6 + forward,
    yaw: Math.atan(0.034 * forward),
    speed: u * (3.4 - 2.1 * u),
  };
}
export type ReplayFocus = {
  stop: Turn | "ship";
  fixed: boolean;
  animated: boolean;
  index: number;
  progress: { current: number };
};
export type DispatchShot = {
  view: View;
  aim: Point;
  ship: number | null;
};

export function dispatchShot(
  focus: ReplayFocus,
  area: Box,
  w: number,
  h: number,
): DispatchShot {
  const t = focus.animated ? clamp(focus.progress.current) : 0.5;
  const { stop, fixed } = focus;
  const ending = stop === "ship";
  const ship = ending ? t : stop === 2 ? 0 : null;
  const offset = fixed ? 1 + t : t;
  // Leave room for the route captions. Fit a landscape and a portrait
  // aperture against the same two constraints instead of cropping the aim.
  const target = (
    aim: Point,
    wide: number,
    high: number,
    yaw: number,
    tilt: number,
  ): DispatchShot => ({
    aim,
    ship,
    view: {
      cx: (area.x + area.w * 0.5) / w,
      cy: (area.y + area.h * 0.5) / h,
      width: Math.max((wide * w) / area.w, (high * w) / area.h),
      yaw,
      tilt,
    },
  });
  if (stop === 0)
    return target(
      [0, 14.7, 0],
      51 - 3 * offset,
      42 - 2 * offset,
      0.45 + 0.22 * offset,
      0.34 + 0.02 * offset,
    );
  if (stop === 1)
    return target(
      [10, 4.2, 30],
      30 + 3 * offset,
      24 + offset,
      1.07 - 0.25 * offset,
      0.39 + 0.09 * offset,
    );
  if (stop === 2)
    return target(
      [37.8, 4.4, 12],
      49 - 3 * offset,
      29 - 2 * offset,
      0.34 + 0.26 * offset,
      0.45 - 0.04 * offset,
    );
  const { x, z } = departure(t);
  return target(
    [x, 2.1, z],
    32 + 5 * t,
    19 + 4 * t,
    1.22 - 0.18 * t,
    0.33 + 0.11 * t,
  );
}
