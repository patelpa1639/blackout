import type { Pin, View } from "./renderer";
import type { Turn } from "../../game/calls";
import { clamp } from "./atlas";

export type Box = { x: number; y: number; w: number; h: number };
export type Placement = { x: number; y: number };
export const neutralYaw = 0.68;
const views = [
  [-0.055, 0, 1, 0, 0],
  [0.165, 0.055, 1.046, 0.035, -0.028],
  [-0.195, 0.066, 1.061, -0.04, -0.033],
] as const;
// Follow the order as each new district comes into view. Leave the
// interactive incident camera and the reduced-motion view stationary.
export function followStop(
  view: View,
  turn: Turn,
  area: Box,
  w: number,
  h: number,
) {
  const [yaw, tilt, scale, dx, dy] = views[turn];
  return {
    yaw: view.yaw + yaw,
    tilt: view.tilt + tilt,
    width: view.width / scale,
    cx: view.cx + (area.w * dx) / w,
    cy: view.cy + (area.h * dy) / h,
  };
}
export function framing(
  w: number,
  h: number,
  area: Box,
  home: boolean,
  rotation: number,
  zoom: number,
): View {
  const portrait = w < 820 && w < h * 1.18;
  const spanX = home ? 95 : 101;
  const spanY = home ? 61 : 73;
  return {
    cx: (area.x + area.w * 0.5) / w,
    cy: (area.y + area.h * (home ? 0.48 : 0.52)) / h,
    width: Math.max((spanX * w) / area.w, (spanY * w) / area.h) / zoom,
    tilt: home ? (portrait ? 0.5 : 0.46) : 0.555,
    yaw: neutralYaw + rotation,
  };
}

// Keep every label reachable at all camera angles, including narrow phones.
// A tether runs from the displaced label to its actual building.
export function placeLabels(
  pins: Pin[],
  area: Box,
  width: number,
  height: number,
): Placement[] {
  const minX = area.x + width / 2 + 2,
    maxX = area.x + area.w - width / 2 - 2;
  const minY = area.y + height / 2,
    maxY = area.y + area.h - height / 2;
  const bound = (p: Placement) => {
    p.x = clamp(p.x, minX, maxX);
    p.y = clamp(p.y, minY, maxY);
  };
  const labels = pins.map((p) => {
    const label = {
      x: p.x,
      y: p.y - height * 0.5 - Math.min(31, area.h * 0.048),
    };
    bound(label);
    return label;
  });
  for (let pass = 0; pass < 48; pass++) {
    let moved = false;
    for (let i = 0; i < labels.length; i++)
      for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i],
          b = labels[j],
          dx = b.x - a.x,
          dy = b.y - a.y;
        const overlapX = width + 6 - Math.abs(dx),
          overlapY = height + 8 - Math.abs(dy);
        if (overlapX <= 0.5 || overlapY <= 0.5) continue;
        moved = true;
        // A stack of three labels can keep pushing into the same edge.
        // Try the other axis when repeated nudges have failed to separate it.
        const changeAxis = pass % 10 === 9;
        const vertical =
          overlapY < overlapX !== changeAxis || area.w < width * 2 + 12;
        const amount = (vertical ? overlapY : overlapX) * 0.52 + 0.15;
        const key = vertical ? "y" : "x",
          sign = (vertical ? dy : dx) < 0 ? -1 : 1;
        a[key] -= amount * sign;
        b[key] += amount * sign;
        bound(a);
        bound(b);
      }
    if (!moved) break;
  }
  return labels;
}
