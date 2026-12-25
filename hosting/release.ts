import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { build } from "esbuild";

// Vite can miss fonts loaded by CSS @import and direct Latin-only URLs.
// Keep both standalone files and the hosted site on the same license list.
export async function notices(vite: string) {
  for (const name of [
    "@fontsource/anton",
    "@fontsource/ibm-plex-mono",
    "@fontsource-variable/inter",
  ]) {
    if (vite.includes("## " + name + " - ")) continue;
    const pkg = "node_modules/" + name + "/";
    const meta = JSON.parse(await readFile(pkg + "package.json", "utf8"));
    const license = await readFile(pkg + "LICENSE", "utf8");
    vite += `\n\n## ${meta.name} - ${meta.version} (${meta.license})\n\n${license}`;
  }
  return vite;
}

export async function finishRelease(dir: string) {
  const file = join(dir, "notices.txt");
  await writeFile(file, await notices(await readFile(file, "utf8")));
  // Cache only public files from known asset families. Never glob the repo.
  const files = (await readdir(dir, { recursive: true }))
    .map((name) => name.replaceAll("\\", "/"))
    // Save the short opening and its still. The full walkthrough and the
    // separate takeover player remain outside the opt-in game cache.
    .filter((name) => !name.startsWith("code/echo-"))
    .filter((name) =>
      /^(?:(?:index|guide)\.html|notices\.txt|blackout\.webmanifest|mark\.svg|icon-\d+\.png|film\/pay\.(?:mp4|jpg)|island[-a-z]*\.webp|code\/[a-zA-Z0-9_-]+\.(?:js|css)|assets\/[a-zA-Z0-9_-]+\.woff2|sound\/[a-z]+\.mp3)$/.test(
        name,
      ),
    )
    .sort();
  if (
    !files.includes("index.html") ||
    !files.some(
      (name) => name.startsWith("code/index-") && name.endsWith(".js"),
    )
  )
    throw new Error("Missing entry point for the offline build.");
  const revision = createHash("sha256");
  for (const name of files)
    revision.update(name).update(await readFile(join(dir, name)));
  const result = await build({
    entryPoints: ["hosting/offline-worker.ts"],
    bundle: true,
    write: false,
    target: "es2022",
    format: "iife",
    minify: true,
    define: {
      BLACKOUT_BUILD: JSON.stringify(revision.digest("hex").slice(0, 24)),
      BLACKOUT_FILES: JSON.stringify(files),
    },
  });
  await writeFile(
    join(dir, "blackout-worker.js"),
    result.outputFiles[0].contents,
  );
}
