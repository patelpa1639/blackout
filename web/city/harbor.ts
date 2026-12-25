import { buoyRadius } from "./dispatch";
import { Group } from "three";
import { rng, tau, type Point } from "./atlas";
import { Batch, lamp, glass, tower, type Materials } from "./geometry";

const frame = 0x455b75,
  deck = 0x21374c,
  gold = 0xffbf6b,
  white = 0xb4deff,
  red = 0xff4029;
type Road = (a: number, y: number, z: number) => Point;
export const west: Road = (a, y, z) => [-35 - a, y, 5 + z];
export const north: Road = (a, y, z) => [5 + z, y, -35 - a];
export const roadY = (a: number) => 0.96 + Math.min(1, a / 21) * 2.8;
function bridge(b: Batch, path: Road, len: number) {
  // Suspension cables hang between the two stone towers.
  for (let j = 0; j < len; j += 2) {
    const y = roadY(j),
      end = roadY(j + 2);
    b.quad(
      path(j, y, -1.55),
      path(j + 2, end, -1.55),
      path(j + 2, end, 1.55),
      path(j, y, 1.55),
      deck,
    );
    for (const s of [-1, 1]) {
      b.beam(
        path(j, y - 0.14, s * 1.54),
        path(j + 2, end - 0.14, s * 1.54),
        0.14,
        frame,
      );
      b.beam(
        path(j, y + 0.17, s * 1.55),
        path(j + 2, end + 0.17, s * 1.55),
        0.045,
        0xdb8f45,
        lamp,
      );
      if (j % 4 === 0) b.light(...path(j, y + 0.45, s * 1.55), 1.78, gold);
    }
    if (j % 10 === 0)
      b.beam(path(j, -0.38, 0), path(j, y - 0.1, 0), 0.61, deck);
  }
  const p = 17,
    q = 57;
  for (const a of [p, q]) {
    const [x, , z] = path(a, 0, 0);
    b.cylinder(x, -0.45, z, 2.47, 1.7, deck, 0, 12, 2.38);
    for (const s of [-1, 1]) {
      b.beam(path(a, 1.01, s * 1.96), path(a, 18.7, s * 1.52), 0.32, 0x994430);
      b.beam(
        path(a, 4.01, s * 2.26),
        path(a, 18.67, s * 1.85),
        0.052,
        0xff8745,
        lamp,
      );
      b.light(...path(a, 18.97, s * 1.52), 1.87, red, 1);
      b.light(...path(a, 4.4, s * 2.14), 3.57, gold, 0, 0.84);
    }
    for (const h of [8, 12.2, 16.31])
      b.beam(path(a, h, -1.79), path(a, h, 1.79), 0.24, 0xad5037);
  }
  function cable(a: number, s: number) {
    const h =
      a < p
        ? 1.67 + (16.72 * a) / p
        : a > q
          ? 18.39 - (14.02 * (a - q)) / 23
          : 6.29 + 12.1 * ((a - 37) / 20) ** 2;
    return path(a, h, s * 1.52);
  }
  for (const s of [-1, 1])
    for (let j = 0; j < 80; j++) {
      b.beam(cable(j, s), cable(j + 1, s), 0.082, 0xc66b48);
      if (j % 2 === 0) {
        b.beam(path(j, roadY(j), s * 1.53), cable(j, s), 0.028, 0x98745f);
        b.light(...cable(j, s), 0.94, 0xffbe77, 0, 0.84);
      }
    }
}
function outskirts(b: Batch) {
  const r = rng(1781);
  for (let i = 0; i < 150; i++) {
    const a = (i * tau) / 150;
    const radius = 132 + 22 * r(),
      x = Math.cos(a) * radius,
      z = Math.sin(a) * radius;
    const h = 3 + Math.pow(r(), 2.35) * 29;
    const width = 3 + 7 * r();
    b.seed = r();
    b.box(x, -1, z, width, h, width * 0.9, 0x0a1a2c, tower);
    if (h > 19) {
      b.box(x, h - 1, z, width * 0.65, h * 0.23, width * 0.6, 0x102137, glass);
      b.light(x, h * 1.23, z, 2.7, red, r() * 5);
    }
    b.box(x, -1.2, z, 14, 2.23, 17, 0x122f4a);
  }
}
export function backdrop(b: Batch) {
  b.zone = -1;
  outskirts(b);
  bridge(b, west, 136);
  bridge(b, north, 136);
  // Approach lights and boats can be seen on the water on either side.
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    // The east buoy sits beyond the crane lane used by the freighter.
    const radius = buoyRadius(i);
    const x = radius * Math.cos(a),
      z = radius * Math.sin(a);
    b.cylinder(x, -0.2, z, 0.26, 0.72, 0x96392b);
    b.light(x, 0.68, z, 1.5, i % 2 === 0 ? red : 0x2fe2ae, 0.3 + i * 0.1);
  }
}

export function wheel(materials: Materials) {
  const support = new Batch();
  support.zone = 4;
  support.box(0, 0, 0, 5.12, 0.49, 2.8, deck);
  for (const s of [-1, 1]) {
    support.beam([-1.65, 0.42, s * 1.04], [0, 4.44, s * 0.51], 0.11, frame);
    support.beam([1.65, 0.42, s * 1.04], [0, 4.44, s * 0.51], 0.11, frame);
  }
  const base = support.mount(materials);
  base.position.set(-10, 1.15, 30);
  base.rotation.y = 0.59;
  const rim = new Batch();
  rim.zone = 4;
  const point = (i: number, R: number, z: number): Point => [
    R * Math.cos((i * tau) / 32),
    R * Math.sin((i * tau) / 32),
    z,
  ];
  for (let i = 0; i < 32; i++) {
    for (const z of [-0.29, 0.29]) {
      rim.beam(point(i, 3.49, z), point(i + 1, 3.49, z), 0.054, 0xffab65, lamp);
      if (i % 2 === 0)
        rim.beam([0, 0, z], point(i, 3.49, z), 0.031, 0x60a3b7, lamp);
    }
    rim.light(
      ...point(i, 3.51, 0.28),
      0.97,
      i % 4 === 0 ? 0xff8788 : gold,
      0,
      0.87,
    );
    if (i % 2 === 1) {
      const [x, y] = point(i, 3.59, 0);
      rim.box(x, y - 0.18, 0, 0.48, 0.36, 0.79, 0x995944);
      rim.box(x, y + 0.01, 0, 0.43, 0.094, 0.8, white, lamp);
    }
  }
  rim.light(0, 0, 0.44, 1.53, white);
  const spinning = rim.mount(materials);
  spinning.position.y = 4.44;
  base.add(spinning);
  return { base, spinning };
}

export function vessel(m: Materials, large: boolean): Group {
  const b = new Batch();
  const length = large ? 8 : 4.3;
  b.box(0, 0.05, 0, length, 0.59, 1.9, 0x2b415a);
  b.box(0.21, 0.64, 0, length - 0.83, 0.16, 1.87, 0xe1954b, lamp);
  b.box(-0.31, 0.8, 0, length - 1.81, 0.66, 1.69, 0x5e7989);
  b.box(-0.24, 1.12, 0, length - 1.88, 0.18, 1.72, 0xffd694, lamp);
  if (large) {
    b.box(0.84, 1.46, 0, 2.57, 0.62, 1.49, 0x537086);
    b.box(0.87, 1.81, 0, 2.56, 0.18, 1.54, 0xb7eaff, lamp);
    b.box(-1.73, 1.42, 0, 0.51, 1.19, 0.7, 0xc55b37);
  }
  b.light(length * 0.48, 0.78, 0, 2, white);
  b.light(-length * 0.47, 0.65, 0, 1.18, red);
  for (const s of [-1, 1])
    for (let j = 0; j < 12; j++) {
      const x = -j * 0.64 - length * 0.2;
      b.light(
        x,
        0.04,
        s * (0.96 + j * 0.15),
        0.89,
        0x7bbbdf,
        0,
        0.4 - j * 0.029,
      );
    }
  return b.mount(m);
}
