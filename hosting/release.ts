import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFile, writeFile, readdir, appendFile } from "node:fs/promises";
import { build } from "esbuild";

// Vite collects JS and CSS module notices. Inter is loaded through a direct
// Latin-only URL so that the other language subsets are not shipped unused.
async function notices(dir: string) {
  const file = join(dir, "notices.txt");
  const vite = await readFile(file, "utf8");
  if (!vite.includes("@fontsource-variable/inter")) {
    const pkg = "node_modules/@fontsource-variable/inter/";
    const meta = JSON.parse(await readFile(pkg + "package.json", "utf8"));
    const license = await readFile(pkg + "LICENSE", "utf8");
    await appendFile(
      file,
      "\n\n## " +
        meta.name +
        " - " +
        meta.version +
        " (" +
        meta.license +
        ")\n\n" +
        license,
    );
  }
}

export async function finishRelease(dir: string) {
  await notices(dir);
  // Cache only public files from known asset families. Never glob the repo.
  const files = (await readdir(dir, { recursive: true }))
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) =>
      /^(?:index\.html|notices\.txt|blackout\.webmanifest|mark\.svg|icon-\d+\.png|island[-a-z]*\.webp|code\/[a-zA-Z0-9_-]+\.(?:js|css)|assets\/[a-zA-Z0-9_-]+\.woff2|sound\/[a-z]+\.mp3)$/.test(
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
