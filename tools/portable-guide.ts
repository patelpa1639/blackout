import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { callCount, turns } from "../game/calls";
import { testBoth } from "../lab/calls";

const scriptHash = (source: string) =>
  "'sha256-" + createHash("sha256").update(source).digest("base64") + "'";

// The frame runs the same portable file as an independent player. The guide
// reads public screen elements. It neither changes votes nor drives the game.
export async function walkthrough(standalone: string, icon: string) {
  // Derive the six explanations from the actual store. No event identifiers,
  // request data or answer keys for individual orders travel to the guide.
  const answers = new Map<string, number>();
  for (const seed of [0, callCount - 1]) {
    for (const turn of turns) {
      const { clue, success } = await testBoth(seed, turn);
      answers.set(clue.detail, success);
    }
  }
  if (answers.size !== 6)
    throw Error("The guide needs a unique explanation for each clue.");
  const [bundle, markup, css] = await Promise.all([
    build({
      entryPoints: ["web/walkthrough/guide.ts"],
      bundle: true,
      minify: true,
      target: "es2022",
      define: { GUIDE_CLUES: JSON.stringify([...answers]) },
      format: "iife",
      write: false,
    }),
    readFile("web/walkthrough/index.html", "utf8"),
    readFile("web/walkthrough/style.css", "utf8"),
  ]);
  const script = bundle.outputFiles[0].text;
  const gamePolicy = standalone.match(
    /script-src ('sha256-[A-Za-z0-9+/=]+')"/,
  )?.[1];
  if (
    !gamePolicy ||
    /<\/script|<!--/i.test(script) ||
    /<\/style|@import|url\(/i.test(css)
  )
    throw Error("Invalid guide bundle.");
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'self' about:",
    "img-src data: blob:",
    "media-src data:",
    "font-src data:",
    "style-src 'unsafe-inline'",
    "script-src " + scriptHash(script) + " " + gamePolicy,
  ].join("; ");
  const fonts = await Promise.all(
    [
      [
        "Plex",
        "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal",
        "400",
      ],
      [
        "Inter",
        "@fontsource-variable/inter/files/inter-latin-wght-normal",
        "100 900",
      ],
    ].map(async ([face, file, weight]) => {
      const data = await readFile("node_modules/" + file + ".woff2");
      return (
        "@font-face{font-family:" +
        face +
        ";font-weight:" +
        weight +
        ";font-display:swap;src:url(data:font/woff2;base64," +
        data.toString("base64") +
        ") format('woff2')}"
      );
    }),
  );
  return markup
    .replace("<!-- HEAD -->", () =>
      [
        '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
        '<link rel="icon" href="' + icon + '">',
        "<style>" + fonts.join("") + css + "</style>",
      ].join("\n"),
    )
    .replace("<!-- GAME -->", () =>
      [
        '<script type="text/plain" id="game">' +
          Buffer.from(standalone).toString("base64") +
          "</script>",
        "<script>" + script + "</script>",
      ].join("\n"),
    );
}
