import type { Light, Slot } from "../../game/voteReplay";

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => n * n * (3 - 2 * n);
const blend = (a: number, b: number, t: number) => a + (b - a) * t;

// The closing and opening rows fill from the centre. The same grid serves
// a single voter, a full room and a full reversal in either direction.
const centre = [3, 4, 2, 5, 1, 6, 0, 7];
export function point({ side, at }: Slot) {
  const x = 17 + 21 * centre[at % 8];
  return {
    x: side === 0 ? x : 592 - x,
    y: 17 + 21 * centre[Math.floor(at / 8)],
  };
}

export function position(light: Light, t: number) {
  if (light.kind !== "switch") {
    const alpha =
      light.kind === "stay"
        ? 1
        : light.kind === "enter"
          ? ease(clamp((t - 0.54) / 0.28))
          : 1 - ease(clamp((t - 0.18) / 0.28));
    return {
      ...point(light.slot),
      side: light.slot.side,
      alpha,
      moving: false,
    };
  }
  const { from, to, index, count } = light;
  const a = point(from),
    b = point(to);
  const lag = count === 1 ? 0.19 : (index / (count - 1)) * 0.44;
  const u = ease(clamp((t - 0.075 - lag) / 0.41));
  // Separate lanes for B → A (above) and A → B (below). Positions between
  // the two snapshots illustrate direction, never a claim about arrival time.
  const lane = (from.side === 0 ? 119 : 62) + ((index % 3) - 1) * 6.5;
  const entry = ease(clamp(u * 3.4)),
    exit = ease(clamp((u - 0.706) * 3.4));
  return {
    x: blend(a.x, b.x, u),
    y: blend(blend(a.y, lane, entry), b.y, exit),
    side: u < 0.5 ? from.side : to.side,
    alpha: 1,
    moving: u > 0 && u < 1,
  };
}
