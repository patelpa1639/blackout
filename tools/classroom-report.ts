import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Choice } from "../game/calls";
import { audienceLimit } from "../game/audience";
import { recordedVotes } from "../game/voteReplay";

export type Sample = {
  engine: string;
  width: number;
  height: number;
  initial: Choice;
  chosen: Choice;
  first: string;
  final: string;
  reveal: string;
};

export async function classReport(run: {
  started: number;
  ballots: number;
  restored: number;
  screens: Sample[];
}) {
  const expected = recordedVotes(0, 0);
  const rows = run.screens;
  if (
    rows.length !== audienceLimit ||
    run.ballots !== audienceLimit * 12 ||
    rows.filter((s) => !s.initial).length !== expected.firstA ||
    rows.filter((s) => !s.chosen).length !== expected.finalA ||
    rows.filter((s) => s.initial === 0 && s.chosen === 1).length !==
      expected.aToB ||
    rows.filter((s) => s.initial === 1 && s.chosen === 0).length !==
      expected.bToA ||
    rows.some((s) =>
      [s.first, s.final, s.reveal].some((img) => !img.startsWith("/9j/")),
    )
  )
    throw Error("The rehearsal is missing votes or screen captures.");
  const html = await readFile("tools/classroom.html", "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw Error("Missing report script");
  const hash = createHash("sha256")
    .update(script.replaceAll("\r\n", "\n"))
    .digest("base64");
  let fonts = "",
    notices = "";
  for (const [pkg, file, family, weight] of [
    ["@fontsource/anton", "anton-latin-400-normal", "Anton", "400"],
    [
      "@fontsource-variable/inter",
      "inter-latin-wght-normal",
      "Inter",
      "100 900",
    ],
  ]) {
    const path = join("node_modules", pkg);
    const data = await readFile(join(path, "files", file + ".woff2"));
    fonts +=
      "@font-face{font-family:" +
      family +
      ";font-weight:" +
      weight +
      ";font-display:swap;src:url(data:font/woff2;base64," +
      data.toString("base64") +
      ") format('woff2')}\n";
    notices +=
      family + "\n" + (await readFile(join(path, "LICENSE"), "utf8")) + "\n";
  }
  const out = html
    .replace("SCRIPT_HASH", () => hash)
    .replace("/* FONTS */", () => fonts)
    .replace("RUN_DATA", () =>
      JSON.stringify({ ...run, notices }).replaceAll("<", "\\u003c"),
    );
  if (out.length < 1000000) throw Error("Report is incomplete");
  const file = join("release", "Blackout-Classroom.html");
  await mkdir("release", { recursive: true });
  await writeFile(file, out);
  return file;
}
