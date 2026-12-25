// Re-render the non-WebGL fallback with the very same meshes, power levels
// and camera. This script expects the local Vite development server.
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { PerspectiveCamera, Vector3 } from "three";
import { pose } from "../web/city/camera";
import { positions } from "../web/city/atlas";

const view = { cx: 0.5, cy: 0.445, width: 104, tilt: 0.5, yaw: 0.68 };
const camera = new PerspectiveCamera(32, 1, 0.5, 680);
pose(camera, view, 1800, 1125);
function projected([x, y, z]: number[]) {
  const v = new Vector3(x, y, z).project(camera);
  return [
    Number(((v.x + 1) / 2).toFixed(5)),
    Number(((1 - v.y) / 2).toFixed(5)),
  ];
}
const browser = await chromium.launch({
  headless: true,
  channel: process.env.CI ? undefined : "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1800, height: 1125 },
  });
  await page.addInitScript(() =>
    localStorage.setItem("blackout:v2:display", "flat"),
  );
  await page.goto("http://127.0.0.1:5173/");
  for (const width of [1800, 960, 640]) {
    for (const lit of [true, false]) {
      const data = await page.evaluate(
        async ({ width, lit, view }) => {
          const path = "/web/city/renderer.ts";
          const { createScene }: typeof import("../web/city/renderer") =
            await import(path);
          const canvas = document.createElement("canvas");
          const renderer = createScene(canvas, "high");
          renderer.resize(width, width * 0.625);
          renderer.setPower(new Array(5).fill(lit ? 1 : 0), true);
          renderer.render(view, 0.001);
          const url = canvas.toDataURL(
            "image/webp",
            width === 640 ? 0.74 : lit ? 0.86 : 0.79,
          );
          renderer.dispose();
          return url;
        },
        { width, lit, view },
      );
      if (!data.startsWith("data:image/webp;base64,"))
        throw new Error("WebP encoding failed");
      const name =
        "island" +
        (lit ? "" : "-dark") +
        (width === 1800 ? "" : width === 960 ? "-small" : "-phone") +
        ".webp";
      const bytes = Buffer.from(data.split(",")[1], "base64");
      await writeFile("public/" + name, bytes);
      console.log(name, bytes.length);
    }
  }
  const points = {
    roofs: positions.map(projected),
    arrival: projected([-50, 3.7, 5]),
  };
  await writeFile(
    "web/city/poster.json",
    JSON.stringify(points, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
