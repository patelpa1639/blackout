import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { notices } from "../hosting/release";

function data(mime: string, bytes: Buffer | string) {
  return "data:" + mime + ";base64," + Buffer.from(bytes).toString("base64");
}
const file = "release/Blackout.html";

// Build from the source entry in a separate mode. Avoid reading .env files or
// attaching a cloud URL, even when invoked inside an existing deployment.
const result = await build({
  configFile: false,
  publicDir: false,
  envDir: false,
  envPrefix: "BLACKOUT_PORTABLE_UNUSED_",
  mode: "portable",
  plugins: [react()],
  base: "./",
  logLevel: "warn",
  build: {
    target: "es2022",
    write: false,
    license: { fileName: "notices.txt" },
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 2048,
    rollupOptions: {
      input: "web/main.tsx",
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});
if (Array.isArray(result) || !("output" in result))
  throw Error("Expected a single app bundle.");
const artifacts = result.output;
const scripts = artifacts.filter((a) => a.type === "chunk");
const styles = artifacts.filter(
  (a) => a.type === "asset" && a.fileName.endsWith(".css"),
);
const licenses = artifacts.find((a) => a.fileName === "notices.txt");
if (
  scripts.length !== 1 ||
  styles.length !== 1 ||
  styles[0].type !== "asset" ||
  licenses?.type !== "asset" ||
  artifacts.length !== 3
)
  throw Error(
    "Unexpected files in the portable bundle: " +
      artifacts.map((a) => a.fileName).join(", "),
  );

const css = Buffer.from(styles[0].source).toString();
const js = scripts[0].code;
if (/<\/script/i.test(js) || /<!--/.test(js))
  throw Error("A script delimiter cannot be embedded in the HTML file.");
if (/<\/style/i.test(css) || /url\((?!["']?data:)/.test(css))
  throw Error("The portable CSS must embed every asset.");
const files: Record<string, string> = {
  "notices.txt": data(
    "text/plain",
    await notices(Buffer.from(licenses.source).toString()),
  ),
};
for (const name of ["island.webp", "island-dark.webp"])
  files[name] = data("image/webp", await readFile("public/" + name));
for (const clip of ["harbor", "focus", "trip", "miss", "restore"]) {
  const name = "sound/" + clip + ".mp3";
  files[name] = data("audio/mpeg", await readFile("public/" + name));
}
const icon = data("image/png", await readFile("public/icon-180.png"));
const hash = createHash("sha256").update(js).digest("base64");
const policy = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "connect-src 'none'",
  "img-src data: blob:",
  "media-src data:",
  "font-src data:",
  "style-src 'unsafe-inline'",
  "script-src 'sha256-" + hash + "'",
].join("; ");
const html = [
  "<!doctype html>",
  '<html lang="en"><head>',
  '<meta charset="utf-8">',
  '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=contain">',
  '<meta name="theme-color" content="#070d18">',
  '<link rel="icon" href="' + icon + '">',
  "<title>Blackout • Offline edition</title>",
  "<style>" + css + "</style>",
  '</head><body><div id="root"></div>',
  "<noscript>Open this file in a browser with JavaScript enabled to play Blackout.</noscript>",
  '<script type="application/json" id="blackout-assets">' +
    JSON.stringify(files) +
    "</script>",
  "<script>" + js + "</script>",
  "</body></html>",
  "",
].join("\n");
await mkdir("release", { recursive: true });
await writeFile(file, html);
console.log(
  file +
    " · " +
    (Buffer.byteLength(html) / 1e6).toFixed(2) +
    " MB · standalone",
);
