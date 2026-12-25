import type { IncidentReport } from "../game/report";
import type { Race } from "../game/recording";
import { raceTime, money, short } from "./format";
import { asset } from "./assets";

const white = "#f8f6ed",
  gold = "#ffbe50",
  teal = "#6afce1",
  red = "#ff8071",
  blue = "#afc4dd";
const mono = '"IBM Plex Mono",monospace',
  sans = '"Inter Variable",sans-serif',
  display = "Anton,Impact,sans-serif";

// The large poster can be absent on a phone that went offline mid-game.
// Keep the score usable if a font fails or a download stalls.
export async function artwork(won: boolean) {
  const scene = new Image();
  scene.src = asset(won ? "island.webp" : "island-dark.webp");
  const resources = Promise.allSettled([
    scene.decode(),
    document.fonts.load("400 128px " + display),
    document.fonts.load("750 48px " + sans),
    document.fonts.load("400 24px " + mono),
  ]);
  let timer = 0;
  await Promise.race([
    resources,
    new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, 2500);
    }),
  ]);
  window.clearTimeout(timer);
  return scene.complete && scene.naturalWidth ? scene : null;
}

// A public, spoiler-free graphic. The optional code opens only a public
// puzzle or guide.
export async function scorecard(
  r: IncidentReport,
  race: Race | null,
  play?: { canvas: HTMLCanvasElement; guide: boolean },
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const g = canvas.getContext("2d");
  if (!g) throw Error("No drawing surface");
  const scene = await artwork(r.won);
  const accent = r.won ? teal : red;
  const ink = "#050c18";
  g.fillStyle = ink;
  g.fillRect(0, 0, 1600, 900);
  if (scene) g.drawImage(scene, 468, 81, 1136, 710);
  const left = g.createLinearGradient(432, 0, 836, 0);
  left.addColorStop(0, ink);
  left.addColorStop(0.28, "#050c18ed");
  left.addColorStop(1, "#050c1800");
  g.fillStyle = left;
  g.fillRect(0, 0, 1600, 900);
  const band = g.createLinearGradient(0, 0, 0, 798);
  for (const [at, opacity] of [
    [0, "ff"],
    [0.12, "d0"],
    [0.27, "00"],
    [0.78, "00"],
    [0.96, "ed"],
    [1, "ff"],
  ] as const)
    band.addColorStop(at, ink + opacity);
  g.fillStyle = band;
  g.fillRect(0, 0, 1600, 900);
  function label(
    content: string,
    x: number,
    y: number,
    style: string,
    color = white,
    spacing = 0,
    align: CanvasTextAlign = "left",
    max = 1480,
  ) {
    g!.font = style;
    g!.textAlign = align;
    g!.fillStyle = color;
    g!.letterSpacing = spacing + "px";
    g!.fillText(content, x, y, max);
  }
  function rect(x: number, y: number, w: number, h: number, c: string) {
    g!.fillStyle = c;
    g!.fillRect(x, y, w, h);
  }
  function dot(x: number, y: number, r: number, c: string) {
    g!.beginPath();
    g!.arc(x, y, r, 0, 2 * Math.PI);
    g!.fillStyle = c;
    g!.fill();
  }
  if (!scene) {
    // A paper ticket built entirely from paths and type. No failure
    // details, player IDs or diagnostic data are printed on the stub.
    const stamp = r.won ? "DISPATCHED" : "UNDELIVERED";
    g.save();
    g.translate(1120, 445);
    g.rotate(-0.078);
    const sheet = "#f5efdf";
    const print = "#183042";
    g.shadowColor = accent + "30";
    g.shadowBlur = 86;
    g.beginPath();
    g.roundRect(-349, -224, 698, 448, 20);
    g.fillStyle = sheet;
    g.fill();
    g.clip();
    g.shadowBlur = 0;
    rect(-349, -153, 698, 4, print);
    label("PORT MERIDIAN", -307, -174, "800 23px " + sans, print, 3);
    label("TEST ORDER", 309, -174, "500 20px " + mono, print, 1.7, "right");
    label("B-417", -309, 33, "400 167px " + display, ink, -3, "left", 419);
    label("$12.99", 309, 28, "750 42px " + sans, ink, -1.3, "right", 166);
    for (let x = -342; x < 335; x += 28) rect(x, 79, 16, 3, "#18304271");
    for (const x of [-349, 349]) dot(x, 80, 19, ink);
    rect(-306, 121, 609, 66, print);
    label(stamp, -2, 166, "750 34px " + sans, accent, 6, "center");
    g.restore();
  }
  // The five towers follow the in-game Port Meridian insignia.
  g.save();
  g.translate(62, 45);
  g.scale(1.6, 1.6);
  g.fillStyle = gold;
  g.fill(
    new Path2D(
      "M2 29V17l5-3v15zm7 0V10l5-3v22zm7 0V5l5-3v27zm7 0V12l5-3v20zm7 0v-9l4-2v11z M2 31h32v2H2z",
    ),
  );
  g.restore();
  label("PORT MERIDIAN", 135, 86, "800 25px " + sans, white, 3);
  const status = r.won
    ? "POWER RESTORED"
    : r.practice
      ? "NO TRIES LEFT"
      : "TIME EXPIRED";
  const flagFont = "400 23px " + mono;
  label(status, 1526, 86, flagFont, accent, 3, "right");
  const point = 1526 - g.measureText(status).width - 26;
  dot(point, 78, 15, accent + "19");
  dot(point, 78, 7, accent);
  rect(68, 134, 1460, 2, "#a9c2e23d");
  g.save();
  g.translate(64, 330);
  g.transform(1, 0, -0.1, 1, 0, 0);
  const title = "400 145px " + display;
  g.font = title;
  g.scale(Math.min(1, 595 / g.measureText("BLACKOUT").width), 1);
  label("BLACK", 0, 0, title, white, -2);
  const start = g.measureText("BLACK").width;
  label("O", start, 0, title, gold, -2);
  label("UT", start + g.measureText("O").width, 0, title, white, -2);
  g.restore();
  const flavor = r.from
    ? "REWIND / TEST " + r.from
    : r.team
      ? "CREW " + r.team
      : race
        ? "RACE / " + race.name.toUpperCase()
        : r.practice
          ? "PRACTICE"
          : "TIMED INCIDENT";
  const shift = play ? 40 : 0;
  label(flavor, 72, 433 - shift, "400 21px " + mono, gold, 3);
  label(r.title, 69, 505 - shift, "750 60px " + sans, white, -2, "left", 555);
  const big = r.practice ? String(r.fixes) : money(r.won ? r.saved : r.lost);
  label(
    big,
    68,
    644,
    "400 105px " + display,
    accent,
    -1,
    "left",
    play ? 365 : 495,
  );
  label(
    r.practice
      ? "REPAIR ATTEMPTS"
      : "SIMULATED SALES " + (r.won ? "SAVED" : "LOST"),
    73,
    692,
    "400 21px " + mono,
    blue,
    2,
  );
  if (play) {
    const x = 462,
      y = 493,
      side = 202;
    g.save();
    g.beginPath();
    g.roundRect(x - 10, y - 10, side + 20, side + 52, 13);
    g.fillStyle = ink;
    g.fill();
    g.strokeStyle = "#54728b";
    g.lineWidth = 2;
    g.stroke();
    g.imageSmoothingEnabled = false;
    g.drawImage(play.canvas, x, y, side, side);
    label(
      play.guide ? "TAKE OVER" : "PLAY THIS",
      x + side / 2,
      y + side + 29,
      "700 19px " + sans,
      gold,
      2.5,
      "center",
    );
    g.restore();
  }
  rect(68, 748, 1460, 2, "#a9c2e23d");
  function stat(x: number, key: string, value: string, color = white) {
    label(key, x, 799, "400 18px " + mono, blue, 2);
    label(value, x, 852, "720 34px " + sans, color, -0.5);
  }
  if (r.practice) {
    stat(70, "MODE", r.from ? "Rewind" : "Practice");
    stat(445, "TESTS", String(r.steps.length));
  } else {
    stat(70, "SCORED TIME", raceTime(r.score));
    stat(445, "REPAIRS", String(r.fixes));
  }
  stat(740, "MISSES", String(r.misses));
  if (race && r.won) {
    const margin = race.spent - r.score;
    stat(
      1025,
      "VS " + race.name.toUpperCase(),
      margin === 0
        ? "Tie"
        : short(Math.abs(margin)) + (margin > 0 ? " ahead" : " behind"),
      margin >= 0 ? teal : gold,
    );
  } else stat(1025, "TEST ORDER", "B-417");
  // One tick per test, in chronological order. Only show progress and misses.
  const gap = 6,
    w = Math.min(22, (175 - (r.steps.length - 1) * gap) / r.steps.length);
  for (const [i, t] of r.steps.entries()) {
    const h = t.passed ? 56 : t.progress ? 42 : t.penalty ? 18 : 30;
    rect(
      1526 - (r.steps.length - i) * (w + gap) + gap,
      849 - h,
      w,
      h,
      t.passed || t.progress ? teal : t.penalty ? red : gold,
    );
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("No image data."))),
      "image/png",
    ),
  );
}
