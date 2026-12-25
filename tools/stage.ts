// The production deploy script is separate. Refuse to upload even a test
// build through this entrypoint unless Convex resolves both local addresses.
import { checkLocal } from "./local";
import { matchesOrder, orderPath, reproduceOrder } from "../lab/order";
import { callCount } from "../game/calls";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
checkLocal("production");
const require = createRequire(import.meta.url);
const convex = resolve(
  dirname(require.resolve("convex/package.json")),
  "bin/main.js",
);
const hosting = resolve(
  dirname(require.resolve("@convex-dev/static-hosting/package.json")),
  "dist/cli/index.js",
);
const env = { ...process.env, CONVEX_AGENT_MODE: "anonymous" };
const target = JSON.parse(
  execFileSync(
    process.execPath,
    [
      convex,
      "run",
      "--component",
      "staticHosting",
      "lib:getUrls",
      "{}",
      "--typecheck=disable",
      "--codegen=disable",
    ],
    { env, encoding: "utf8" },
  ),
) as { cloudUrl: string; siteUrl: string };
const api = new URL(target.cloudUrl),
  site = new URL(target.siteUrl);
if (
  api.origin !== "http://127.0.0.1:3210" ||
  site.origin !== "http://127.0.0.1:3211"
)
  throw Error(
    "Staging requires the local Convex dev server on ports 3210 and 3211.",
  );
console.log("Local staging destination verified", site.origin);
execFileSync(process.execPath, [hosting, "upload", "--build"], {
  env,
  stdio: "inherit",
});
for (const path of [
  "index.html",
  "echo.html",
  ...readdirSync("dist/film").map((name) => "film/" + name),
]) {
  const response = await fetch(
    site.origin + (path === "index.html" ? "/" : "/" + path),
  );
  if (
    !response.ok ||
    !readFileSync("dist/" + path).equals(
      Buffer.from(await response.arrayBuffer()),
    )
  )
    throw Error("Hosted file differs from the local build for " + path);
}
console.log("Game, playable clip, video files and captions verified");
// Verify every code file, including optional lazy chunks. Node fetch decodes
// Brotli before comparing bytes so this checks the full delivery path.
const chunks = readdirSync("dist/code").filter((name) =>
  /\.(js|css)$/.test(name),
);
if (!chunks.length) throw Error("The build did not produce any code.");
for (const name of chunks) {
  for (const mode of ["br", "identity"]) {
    const response = await fetch(site.origin + "/code/" + name, {
      headers: { "Accept-Encoding": mode },
    });
    const encoding = response.headers.get("Content-Encoding") ?? "identity";
    if (
      response.status !== 200 ||
      encoding !== mode ||
      !readFileSync("dist/code/" + name).equals(
        Buffer.from(await response.arrayBuffer()),
      )
    )
      throw Error(
        "Hosted code differs from the local build for " +
          name +
          " (" +
          mode +
          ").",
      );
  }
}
console.log(chunks.length + " chunks verified with and without compression");
const sample = await fetch(site.origin + "/trial/checkout?fix=payments");
if (sample.status !== 201 || (await sample.json()).receipt !== "B-417")
  throw Error("The test route is missing.");
console.log("Static site and HTTP trial verified at " + site.origin);
for (let seed = 0; seed < callCount; seed++) {
  const reply = await fetch(site.origin + orderPath(seed));
  if (
    !reply.ok ||
    !matchesOrder(await reproduceOrder(seed), await reply.json())
  )
    throw Error("Order replay differs at " + orderPath(seed));
}
console.log(
  "All " + callCount * 6 + " order outcomes match independent local runs.",
);
