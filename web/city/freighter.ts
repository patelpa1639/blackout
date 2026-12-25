import { Group } from "three";
import { departure } from "./dispatch";
import { Batch, lamp, metal, type Materials } from "./geometry";
import { rng } from "./atlas";

// A small harbor feeder. The orange box on the forward deck is order B-417.
// Local +Z points toward the bow. Keep the pilot house below the crane hooks.
export function freighter(materials: Materials) {
  const body = new Batch(500);
  const navy = 0x34485d,
    paint = 0xd46737,
    ivory = 0xa3b3c4,
    deck = 0x63748a;
  const stations = [
    [-7, 1.68],
    [-6.2, 2.12],
    [4.1, 2.12],
    [6.12, 1.2],
    [7.4, 0.04],
  ];
  for (let i = 1; i < stations.length; i++) {
    const [a, wa] = stations[i - 1],
      [b, wb] = stations[i];
    body.quad([-wa, 1.1, a], [-wb, 1.1, b], [wb, 1.1, b], [wa, 1.1, a], deck);
    for (const sign of [-1, 1]) {
      const ax = wa * sign,
        bx = wb * sign;
      const shade = sign === 1 ? 1 : 0.71;
      for (const [y0, y1, w0, w1, c] of [
        [-0.55, 0.27, 0.73, 0.9, paint],
        [0.27, 0.94, 0.9, 1, navy],
        [0.94, 1.1, 1, 1, paint],
      ]) {
        const pts = [
          [ax * w0, y0, a],
          [ax * w1, y1, a],
          [bx * w1, y1, b],
          [bx * w0, y0, b],
        ] as const;
        const [p, q, r, s] = pts;
        if (sign > 0)
          body.quad([...p], [...q], [...r], [...s], c, metal, shade);
        else body.quad([...s], [...r], [...q], [...p], c, metal, shade);
      }
      body.beam([ax, 1.33, a], [bx, 1.33, b], 0.038, ivory);
      body.beam([ax, 1.03, a], [ax, 1.34, a], 0.042, deck);
      body.light(ax, 1.22, a, 1.07, 0xffdb9d, 0, 0.64);
    }
  }
  body.box(0, -0.38, -6.95, 3.35, 1.46, 0.12, navy);
  body.box(0, 1.1, -5.17, 3.22, 1.05, 2.88, ivory);
  body.box(0, 2.15, -4.81, 3.49, 0.53, 1.92, navy);
  for (const x of [-1.26, -0.63, 0, 0.63, 1.26])
    body.box(x, 2.25, -4.8, 0.5, 0.27, 1.96, 0x75c9ed, lamp);
  for (const z of [-5.39, -4.81, -4.23])
    body.box(0, 2.25, z, 3.54, 0.27, 0.42, 0x75c9ed, lamp);
  body.box(0, 2.68, -4.81, 3.78, 0.14, 2.19, ivory);
  for (const s of [-1, 1]) {
    body.box(s * 1.15, 2.04, -6.22, 0.58, 1.17, 0.6, paint);
    body.box(s * 1.15, 3.2, -6.22, 0.6, 0.18, 0.61, navy);
    body.light(s * 1.75, 2.93, -4.0, 1.4, s === 1 ? 0xff4522 : 0x45ffad);
  }
  body.light(0, 1.5, 7.17, 1.7, ivory);
  body.light(0, 1.55, -6.93, 1.21, 0xff6747);
  const cargo = [0x547a96, 0x388787, 0xb35239, 0x307490, 0x8c5251, 0xec9241];
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * 1.19,
        z = -1.94 + row * 3.26,
        k = row * 3 + col;
      const special = k === 5,
        color = cargo[k];
      const y = 1.12;
      body.box(x, y, z, 1.13, 1.04, 3.1, color);
      for (const side of [-1, 1]) {
        body.box(
          x + side * 0.506,
          y + 1.04,
          z,
          0.074,
          0.045,
          3.08,
          special ? 0xffda7f : deck,
          special ? lamp : metal,
        );
        for (let n = -3; n <= 3; n++) {
          body.box(
            x + side * 0.564,
            y + 0.09,
            z + n * 0.418,
            0.04,
            0.86,
            0.115,
            color,
          );
        }
      }
      if (special) {
        body.box(x, y + 1.055, z, 1.11, 0.045, 0.22, 0xffdd80, lamp);
        body.box(x, y + 1.058, z, 0.13, 0.045, 3.1, 0xffdd80, lamp);
        body.light(x, y + 1.2, z, 2.55, 0xffb547, 0, 0.44);
      }
    }
  body.box(0, 1.1, 4.28, 3.02, 0.32, 0.9, deck);
  body.cylinder(0, 1.15, 5.57, 0.44, 0.4, ivory, metal, 12);
  const wake = new Batch();
  const random = rng(417);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 100; j++) {
      const a = random(),
        x = s * (a * 3.24 + 1.87 + random() * 0.68);
      wake.light(
        x,
        0.042,
        4.51 - a * 19,
        0.52 + random() * 0.51,
        0x9cdcff,
        0,
        (1 - a) * (0.34 + random() * 0.52),
      );
    }
  }
  const base = new Group(),
    hull = body.mount(materials),
    foam = wake.mount(materials);
  base.add(hull, foam);
  base.visible = false;
  function sail(t: number | null, time: number) {
    base.visible = t !== null;
    if (t === null) return;
    const { x, z, yaw, speed } = departure(t);
    base.position.set(x, 0, z);
    base.rotation.y = yaw;
    hull.position.y = 0.038 * Math.sin(time * 1.76);
    hull.rotation.z = 0.015 * Math.cos(time * 1.32);
    hull.rotation.x = 0.009 * Math.sin(time * 2.15);
    foam.visible = t > 0.045;
    foam.scale.z = 0.41 + speed * 0.49;
  }
  return { base, sail };
}
