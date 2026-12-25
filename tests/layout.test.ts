import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { pose } from "../web/city/camera";
import { positions } from "../web/city/atlas";
import { framing, placeLabels } from "../web/city/layout";

// Sweep the full orbit in both zoom extremes and the default framing. Labels
// have to stay on-screen, with two pixels of space between hit targets.
const sizes = [
  [320, 568, 304, 179, 88, 28],
  [320, 730, 304, 245, 94, 31],
  [375, 667, 356, 213, 88, 28],
  [390, 844, 370, 300, 94, 31],
  [810, 1080, 770, 410, 94, 31],
  [740, 350, 358, 232, 89, 29],
  [750, 570, 345, 406, 112, 34],
  [840, 730, 412, 503, 112, 34],
  [1366, 820, 874, 610, 128, 36],
  [2560, 1440, 1960, 1230, 128, 36],
];
for (const [width, height, w, h, bw, pinHeight] of sizes) {
  for (const band of [0, pinHeight <= 31 ? 17 : 22]) {
    const bh = pinHeight + band;
    test(
      "five reachable labels " +
        (band ? "with crew tags " : "") +
        "through every orbit at " +
        width +
        "×" +
        height,
      () => {
        const area = { x: width - w - 8, y: 65, w, h };
        const camera = new PerspectiveCamera(32, 1, 0.5, 680);
        const anchors = positions.map(([x, y, z]) => new Vector3(x, y, z));
        const p = new Vector3();
        for (const zoom of [0.82, 1, 1.24])
          for (let degree = 0; degree < 360; degree++) {
            const view = framing(
              width,
              height,
              area,
              false,
              (degree * Math.PI) / 180,
              zoom,
            );
            pose(camera, view, width, height);
            const pins = anchors.map((v) => {
              p.copy(v).project(camera);
              return {
                x: ((p.x + 1) * width) / 2,
                y: ((1 - p.y) * height) / 2,
                depth: p.z,
              };
            });
            const labels = placeLabels(pins, area, bw, bh);
            const info = zoom + "× at " + degree + "°";
            for (const [i, a] of labels.entries()) {
              assert(
                a.x >= area.x + bw / 2 && a.x <= area.x + w - bw / 2,
                info,
              );
              assert(
                a.y >= area.y + bh / 2 && a.y <= area.y + h - bh / 2,
                info,
              );
              for (const b of labels.slice(i + 1)) {
                assert(
                  Math.abs(a.x - b.x) >= bw + 2 ||
                    Math.abs(a.y - b.y) >= bh + 2,
                  info,
                );
              }
            }
          }
      },
    );
  }
}
