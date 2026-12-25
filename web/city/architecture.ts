import { positions, region, rng, tau, type Point } from "./atlas";
import { Batch, lamp, metal, tower, glass, accent } from "./geometry";

const turquoise = 0x51ecdf,
  orange = 0xffb858,
  red = 0xff4227,
  ice = 0x8ccfff,
  ivory = 0xffe4ab;
const slate = 0x203750,
  blue = 0x284563,
  ink = 0x142439;
export const shore = 1.08;
export function occupied(x: number, z: number) {
  if (Math.abs(x) > 3 || Math.abs(z) > 3) return false;
  return !(
    (x === 3 && z === 3) ||
    (x === -3 && z === 3) ||
    (x === 3 && z === -3) ||
    (x === -3 && z === -3) ||
    (x === -2 && z === -3)
  );
}
type Rand = () => number;
const paint = [
  0x142740, 0x223e58, 0x182f49, 0x212d46, 0x193553, 0x26364f, 0x162941,
];
function arch(
  b: Batch,
  x: number,
  z: number,
  y: number,
  w: number,
  d: number,
  h: number,
  r: Rand,
  style = tower,
) {
  const tone = paint[Math.floor(r() * paint.length)];
  b.seed = r();
  b.box(x, y, z, w, h, d, tone, style);
  const roof = y + h;
  b.box(x, roof, z, w + 0.07, 0.09, d + 0.07, 0x203952);
  if (h > 6) {
    for (const side of [-1, 1]) {
      b.box(x + side * (w / 2 - 0.06), roof + 0.08, z, 0.11, 0.16, d, slate);
      b.box(x, roof + 0.08, z + side * (d / 2 - 0.06), w, 0.16, 0.11, slate);
    }
    if (b.seed < 0.38)
      for (let j = 1; j < 5; j++) {
        b.box(
          x - w / 2 + (j * w) / 5,
          y,
          z + d / 2 + 0.026,
          0.085,
          h,
          0.074,
          0x344960,
        );
      }
  }
  const width = w * (0.3 + 0.26 * r()),
    depth = d * (0.32 + 0.31 * r());
  b.box(
    x - w * 0.08,
    roof + 0.08,
    z - d * 0.07,
    width,
    0.2 + r() * 0.55,
    depth,
    slate,
  );
  for (let j = 0; j < 2; j++)
    b.box(
      x + w * 0.27,
      roof + 0.08,
      z + (j - 0.65) * 0.48,
      0.36,
      0.3,
      0.38,
      0x3b4b5e,
    );
  if (h > 5) {
    const beacon = r() > 0.75;
    const height = beacon ? 1.4 : 0.47;
    b.box(
      x - w * 0.32,
      roof + 0.09,
      z + d * 0.33,
      0.064,
      height,
      0.064,
      0x526675,
    );
    if (beacon)
      b.light(
        x - w * 0.32,
        roof + height + 0.13,
        z + d * 0.33,
        0.78,
        red,
        r() * 5 + 0.3,
      );
    if (r() < 0.28) {
      const c = r() < 0.7 ? 0x4289ac : 0xdf905a;
      b.box(x, roof - 0.31, z, w + 0.02, 0.065, d + 0.02, c, lamp);
    }
  }
  if (h > 3 && w >= 3) {
    const sign = r() > 0.4 ? 0xffb465 : r() > 0.55 ? 0x5adfd2 : 0xc374bc;
    b.box(x, y + 0.67, z + d / 2 + 0.04, w * 0.53, 0.105, 0.18, sign, lamp);
    b.light(x, y + 0.7, z + d / 2 + 0.2, 1.7, sign, 0, 0.52);
  }
}
function spruce(b: Batch, x: number, z: number, r: Rand) {
  const h = 0.7 + 0.91 * r();
  b.box(x, shore, z, 0.09, h * 0.5, 0.09, 0x352c28);
  b.cylinder(
    x,
    shore + h * 0.19,
    z,
    h * 0.32,
    h * 0.95,
    r() > 0.5 ? 0x114648 : 0x10323e,
    metal,
    5,
    0,
  );
}
function park(b: Batch, x: number, z: number, r: Rand) {
  b.strip(x, shore + 0.01, z, 7.7, 7.7, 0x102d36);
  b.strip(x, shore + 0.02, z, 7.65, 0.48, 0x395563);
  b.strip(x, shore + 0.03, z, 0.48, 7.65, 0x395563);
  for (let i = 0; i < 18; i++) {
    const a = r() * tau,
      dist = 1.7 + r() * 1.9;
    spruce(b, x + Math.cos(a) * dist, z + Math.sin(a) * dist, r);
  }
  b.cylinder(x, shore, z, 1.22, 0.21, 0x46606b, metal, 16);
  b.cylinder(x, shore + 0.21, z, 1.07, 0.04, 0x349baf, lamp, 16);
  b.light(x, shore + 0.45, z, 3, turquoise, 0, 0.6);
}
function block(b: Batch, x: number, z: number, r: Rand) {
  const core = Math.exp(-0.0019 * (x * x + z * z));
  const h = 2.15 + core * 11.1;
  const big = r() < 0.45 + core * 0.35;
  if (big) {
    const rise = h * (0.59 + r() * 0.7) + 1.2;
    const w = 3.1 + r() * 1.6,
      d = 3.7 + r() * 1.6;
    const left = x - 3.55 + w * 0.5,
      back = z - 3.62 + d * 0.5;
    arch(b, left, back, shore, w, d, rise, r, r() > 0.59 ? glass : tower);
    if (rise > 7 && r() > 0.46)
      arch(
        b,
        left,
        back,
        shore + rise + 0.1,
        w * 0.78,
        d * 0.78,
        1.6 + r() * 2.1,
        r,
        glass,
      );
    arch(b, x + 2.12, z + 2.22, shore, 2.75, 2.7, 1 + r() * h * 0.51, r);
    arch(b, x - 1.55, z + 2.78, shore, 3.94, 1.68, 1.6 + r() * 2.7, r);
    if (w < 4.2)
      arch(b, x + 2.47, z - 1.78, shore, 1.97, 3.6, 2.5 + r() * h * 0.72, r);
    else {
      spruce(b, x + 2.58, z - 0.8, r);
      spruce(b, x + 2.62, z - 2, r);
    }
  } else {
    for (const a of [-1, 1])
      for (const c of [-1, 1]) {
        const w = 2.54 + 0.91 * r(),
          d = 2.64 + 0.83 * r();
        arch(
          b,
          x + 1.87 * a,
          z + 1.89 * c,
          shore,
          w,
          d,
          h * (0.35 + 0.7 * r()) + 0.68,
          r,
        );
      }
  }
}
function cell(b: Batch, x: number, z: number) {
  b.box(x, -0.6, z, 10, 1.52, 10, 0x172537, metal, 0x131f30);
  b.box(x, 0.92, z, 7.96, 0.16, 7.96, 0x273c51, metal, 0x1b3044);
  for (const side of [-1, 1]) {
    if (side === 1 || !occupied(x / 10, z / 10 - 1))
      b.road(x, 0.93, z + side * 5, 8, 2, true);
    if (side === 1 || !occupied(x / 10 - 1, z / 10))
      b.road(x + side * 5, 0.937, z, 2, 8, false);
    for (const corner of [-1, 1]) {
      const a = x + side * 3.84,
        c = z + corner * 3.84;
      b.box(a, shore, c, 0.052, 0.57, 0.052, 0x3c4d5d);
      b.light(a, shore + 0.61, c, 2.1, 0xffb868, 0, 1);
      b.light(
        a + side * 0.32,
        1.01,
        c + corner * 0.37,
        3.15,
        0xff993d,
        0,
        0.33,
      );
      b.strip(
        x + side * 3.15,
        shore + 0.013,
        z + corner * 3.89,
        0.75,
        0.065,
        0xa4764c,
        lamp,
      );
      for (let j = -2; j < 3; j++) {
        b.strip(
          x + side * 3.64,
          0.964,
          z + corner * 5 + j * 0.3,
          0.27,
          0.105,
          0x56627a,
        );
        b.strip(
          x + side * 5 + j * 0.3,
          0.964,
          z + corner * 3.64,
          0.105,
          0.27,
          0x56627a,
        );
      }
    }
  }
  // Stone quay, edge lighting and fenders on coast-facing sides only.
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    if (occupied(x / 10 + dx, z / 10 + dz)) continue;
    const X = x + dx * 4.93,
      Z = z + dz * 4.93;
    b.box(X, 0.13, Z, dx ? 0.36 : 10, 0.93, dx ? 10 : 0.36, 0x32445b);
    b.box(X, 1.06, Z, dx ? 0.13 : 9.97, 0.07, dx ? 9.97 : 0.13, 0x527287);
    for (let j = -4; j <= 4; j += 2) {
      b.box(
        X + dx * 0.21 + j * dz,
        -0.14,
        Z + dz * 0.21 + j * dx,
        0.23,
        1.5,
        0.23,
        0x162941,
      );
      b.light(
        X + dx * 0.24 + j * dz,
        1.38,
        Z + dz * 0.24 + j * dx,
        1.8,
        j % 4 === 0 ? orange : ice,
        0,
        0.86,
      );
    }
  }
}

function exchange(b: Batch, x: number, z: number) {
  b.seed = 0.802;
  b.box(x, shore, z, 7.1, 2.48, 7.1, slate, glass);
  b.box(x, 3.45, z, 7.2, 0.14, 7.2, orange, accent);
  for (const [bottom, size, h] of [
    [3.58, 5.5, 3.4],
    [7, 4.52, 12.5],
    [19.5, 3.7, 3.25],
    [22.75, 2.87, 1.84],
    [24.6, 2, 1.32],
  ]) {
    b.box(x, bottom, z, size, h, size, 0x283f57, glass);
    b.box(
      x,
      bottom + h - 0.22,
      z,
      size + 0.04,
      0.12,
      size + 0.04,
      orange,
      accent,
    );
    for (const a of [-1, 1])
      for (const c of [-1, 1]) {
        b.box(
          x + (a * size) / 2,
          bottom,
          z + (c * size) / 2,
          0.108,
          h,
          0.108,
          0xd69347,
          accent,
        );
        b.light(
          x + (a * size) / 2,
          bottom + h - 0.09,
          z + (c * size) / 2,
          1.6,
          orange,
          0,
          0.85,
        );
      }
  }
  b.cylinder(x, 25.92, z, 0.85, 1.4, 0xffcf6f, accent, 8, 0.32);
  b.cylinder(x, 27.32, z, 0.25, 2.4, ivory, accent, 8, 0.025);
  b.light(x, 26.3, z, 7, orange, 0, 0.73);
  b.light(x, 29.74, z, 2.9, red, 2);
}
function gate(b: Batch, x: number, z: number) {
  b.seed = 0.56;
  for (const a of [-1, 1]) {
    b.box(x + a * 2.33, shore, z, 2.31, 10.25, 5.36, slate, glass);
    b.box(x + a * 2.33, 11.31, z, 2.32, 0.16, 5.39, turquoise, accent);
    b.box(x + a * 2.33, 11.47, z, 1.98, 1.64, 4.6, 0x203448, glass);
    b.box(x + a * 2.33, 13.11, z, 2.1, 0.13, 4.7, turquoise, accent);
    for (const s of [-1, 1]) {
      b.box(
        x + a * 1.22,
        shore,
        z + s * 2.72,
        0.115,
        10.42,
        0.12,
        turquoise,
        accent,
      );
      b.light(x + a * 2.33, 13.42, z + s * 2.12, 2, turquoise);
    }
  }
  b.box(x, 9.13, z, 5.14, 1.6, 3.79, 0x294559, glass, undefined, true);
  b.box(x, 10.7, z, 5.08, 0.1, 3.84, turquoise, accent);
  for (let j = -2; j <= 2; j++)
    b.strip(x + j * 0.42, shore + 0.01, z, 0.055, 7.85, 0x4bbdbc, lamp);
  b.light(x, 10.3, z + 2, 5, turquoise, 0, 0.8);
}
function archive(b: Batch, x: number, z: number) {
  b.seed = 0.48;
  b.cylinder(x, shore, z, 3.62, 1.04, blue, metal, 28);
  b.cylinder(x, 2.12, z, 2.82, 10.37, slate, tower, 32);
  for (let j = 0; j < 4; j++) {
    const y = 2.29 + 2.69 * j;
    b.cylinder(x, y, z, 3.38, 2, 0x294763, glass, 28);
    b.cylinder(x, y + 2, z, 3.45, 0.23, 0x407698, metal, 28);
    b.cylinder(x, y + 0.15, z, 3.44, 0.128, 0x6cb4ff, accent, 28);
    for (let l = 0; l < 7; l++) {
      const a = (l * tau) / 7;
      b.light(
        x + 3.45 * Math.cos(a),
        y + 0.22,
        z + 3.45 * Math.sin(a),
        1.6,
        ice,
        0,
        0.73,
      );
    }
  }
  b.cylinder(x, 12.6, z, 2.32, 0.45, ink, metal, 30);
  b.cylinder(x, 13.05, z, 1.86, 0.12, 0x86e8ff, accent, 30);
  b.cylinder(x, 13.17, z, 1.56, 0.31, slate, metal, 30);
  b.light(x, 13.62, z, 5, ice, 0, 0.65);
}
function market(b: Batch, x: number, z: number) {
  b.seed = 0.27;
  const color = 0xef89b7;
  for (let j = 0; j < 3; j++) {
    const width = 7.2 - j * 1.1,
      depth = 6.8 - j * 0.87,
      y = shore + j * 1.68;
    b.box(x, y, z, width, 1.47, depth, slate, glass);
    b.box(x, y + 1.42, z, width + 0.18, 0.21, depth + 0.15, 0x41506a);
    b.box(x, y + 1.63, z, width + 0.2, 0.068, depth + 0.18, color, accent);
  }
  b.box(x, 6.12, z, 3.7, 1.32, 3.2, ink, tower);
  for (let i = -2; i <= 2; i++)
    b.box(x + i * 0.71, 7.44, z, 0.15, 0.4, 3.2, color, accent);
  for (const s of [-1, 1])
    b.light(x + s * 2.5, 5.98, z + 2.55, 3, color, 0, 0.8);
}
function cargo(b: Batch, x: number, z: number) {
  b.seed = 0.14;
  b.box(x - 1.2, shore, z, 4.43, 3.2, 7.2, slate, tower);
  for (let i = -2; i <= 2; i++)
    b.box(x - 1.2, 4.28, z + i * 1.38, 4.4, 0.38, 1, 0x35516b);
  for (let i = 0; i < 2; i++) {
    const a = x + 1.72 + i * 1.28;
    b.cylinder(a, shore, z - 1.9, 0.51, 6.69, slate, metal, 12, 0.4);
    for (let y = 5.5; y <= 7.5; y += 0.91)
      b.cylinder(a, y, z - 1.9, 0.46, 0.25, orange, accent, 12);
    b.light(a, 7.98, z - 1.9, 1.55, red, 1);
  }
  for (let j = 0; j < 3; j++) {
    b.cylinder(
      x + 2,
      shore,
      z + 0.02 + j * 1.34,
      0.65,
      2.35,
      0x525d66,
      metal,
      14,
    );
    b.cylinder(x + 2, 3.4, z + 0.02 + j * 1.34, 0.7, 0.13, orange, accent, 14);
  }
  b.box(x - 1.2, 4.55, z + 3.46, 4.67, 0.22, 0.14, orange, accent);
}
function waterfront(b: Batch, r: Rand) {
  b.zone = 3;
  for (let i = 0; i < 3; i++) {
    const x = 34 + i * 4.35,
      z = 13;
    b.box(x, -0.65, z, 4.38, 1.51, 16.6, 0x233950, metal, 0x283848);
    for (let j = 0; j < 8; j++) {
      const c = [0x934932, 0x367f8c, 0x425a80, 0xda8641, 0x82634e][
        Math.floor(r() * 5)
      ];
      const X = x - 0.9 + (j % 2) * 1.75,
        Z = z + 0.1 + (Math.floor(j / 2) - 1.5) * 3.32;
      const h = Math.floor(r() * 3);
      for (let k = 0; k < h; k++) {
        b.box(X, 0.86 + k * 0.85, Z, 1.28, 0.81, 2.92, c);
        for (const side of [-1, 1])
          b.box(
            X + side * 0.56,
            1.665 + k * 0.85,
            Z,
            0.058,
            0.035,
            2.9,
            0x1e3444,
          );
      }
    }
  }
  b.box(45.18, 0.74, 13, 0.24, 0.19, 16.6, 0x35455a);
  b.box(38.6, 0.74, 21.26, 13.13, 0.19, 0.21, 0x35455a);
  for (let i = 0; i < 8; i++) {
    b.light(45.18, 1.06, 5.2 + i * 2.25, 1.32, orange);
    b.light(32 + i * 1.86, 1.06, 21.28, 1.32, orange);
  }
  for (const z of [8, 16]) {
    for (const x of [40, 43.6]) {
      for (const d of [-1, 1])
        b.beam(
          [x, 0.85, z + 1.39 * d],
          [42.3, 6.15, z + 0.53 * d],
          0.13,
          0xd17735,
        );
    }
    b.beam([42.4, 6.1, z], [42.4, 10.34, z], 0.19, 0xdf833d);
    b.beam([38.23, 6.3, z], [50.29, 7.74, z], 0.16, 0xee8c37);
    b.beam([42.4, 10.2, z], [50.29, 7.74, z], 0.048, 0xe0a37a);
    b.beam([42.4, 10.2, z], [38.23, 6.3, z], 0.045, 0xcb9973);
    b.beam([48.74, 7.52, z], [48.74, 3.7, z], 0.052, 0xb98258);
    b.light(42.4, 10.52, z, 1.45, red, 2);
    b.light(50.3, 7.74, z, 2, orange);
    b.light(43.7, 5.89, z, 3.4, ivory, 0, 0.62);
  }
  b.zone = 4;
  for (let j = -1; j <= 1; j++) {
    const x = -7 + j * 5.4;
    b.box(x, 0, 38.4, 1.4, 0.75, 7.4, 0x35455a);
    for (let i = 0; i < 4; i++)
      b.light(x + 0.67, 0.83, 36 + 1.8 * i, 0.8, ivory);
  }
}
export function cityBlocks(b: Batch) {
  const r = rng(73);
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      if (!occupied(i, j)) continue;
      const x = i * 10,
        z = j * 10;
      b.zone = region(x, z);
      b.seed = r();
      cell(b, x, z);
      const hero = positions.findIndex(([a, , c]) => a === x && z === c);
      if (hero >= 0) [gate, exchange, archive, cargo, market][hero](b, x, z);
      else if (
        (i === 0 && j === 2) ||
        (i === -2 && j === -1) ||
        (i === 2 && j === 1) ||
        (i === -1 && j === 3)
      )
        park(b, x, z, r);
      else block(b, x, z, r);
    }
  waterfront(b, r);
  b.zone = -1;
}
