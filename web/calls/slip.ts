import { slipTitle, type MatchSlip, type Slip } from "../../game/recap";
import { ticket } from "../../game/calls";
import { artwork } from "../scorecard";

// A typical deployment link has 33 modules plus four quiet modules on
// each edge. At six pixels per module the grid stays sharp when shared.
export const slipCodeSize = 41 * 6;

const ink = "#060d19",
  dark = "#111b23",
  paper = "#faf6e9",
  accent = "#ffbc4b",
  green = "#00654b";
const display = "Anton, Impact, sans-serif",
  sans = '"Inter Variable",sans-serif',
  mono = '"IBM Plex Mono",monospace';

// One portrait for a post or a phone. Its inputs contain no votes,
// test details, host information, or references to the current page.
export async function printSlip(s: Slip | MatchSlip, qr?: HTMLCanvasElement) {
  const pair = "both" in s;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const g = canvas.getContext("2d");
  if (!g) throw Error("No image canvas.");
  const scene = await artwork(true);
  function label(
    value: string,
    x: number,
    y: number,
    font: string,
    colour = paper,
    spacing = 0,
    width = 945,
    align: CanvasTextAlign = "left",
  ) {
    g!.font = font;
    g!.textAlign = align;
    g!.letterSpacing = spacing + "px";
    g!.fillStyle = colour;
    g!.fillText(value, x, y, width);
  }
  function rule(y: number) {
    g!.fillStyle = "#2436496b";
    for (let x = 110; x + 11 <= 970; x += 21) g!.fillRect(x, y, 11, 2);
  }

  g.fillStyle = ink;
  g.fillRect(0, 0, 1080, 1350);
  if (scene) g.drawImage(scene, -72, 68, 1224, 765);
  else {
    // No connection and no cached poster. Keep the card self-contained.
    g.strokeStyle = "#243746";
    g.lineWidth = 2;
    for (let x = 0; x < 1100; x += 60) {
      g.beginPath();
      g.moveTo(x, 100);
      g.lineTo(x, 800);
      g.stroke();
    }
    for (let y = 100; y <= 800; y += 60) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(1080, y);
      g.stroke();
    }
    g.save();
    g.translate(344, 154);
    g.scale(11, 11);
    g.fillStyle = accent;
    g.fill(
      new Path2D(
        "M2 29V17l5-3v15zm7 0V10l5-3v22zm7 0V5l5-3v27zm7 0V12l5-3v20zm7 0v-9l4-2v11z M2 31h32v2H2z",
      ),
    );
    g.restore();
  }
  const veil = g.createLinearGradient(0, 0, 0, 845);
  for (const [y, colour] of [
    [0, ink],
    [0.079, ink],
    [0.25, ink + "4a"],
    [0.42, ink + "00"],
    [0.59, ink + "09"],
    [0.74, ink + "c4"],
    [0.9, ink + "f0"],
    [1, ink],
  ] as const)
    veil.addColorStop(y, colour);
  g.fillStyle = veil;
  g.fillRect(0, 0, 1080, 850);

  g.save();
  g.translate(66, 106);
  g.transform(1, 0, -0.105, 1, 0, 0);
  let x = 0;
  for (const word of ["BLACK", "O", "UT"]) {
    label(
      word,
      x,
      0,
      "400 66px " + display,
      word === "O" ? accent : paper,
      -1.7,
    );
    x += g.measureText(word).width;
  }
  g.restore();
  label("PORT MERIDIAN", 1015, 78, "780 24px " + sans, paper, 4, 450, "right");
  label(
    pair ? "TWO ORDERS  /  " + ticket : "TEST ORDER  /  " + ticket,
    1015,
    114,
    "400 23px " + mono,
    accent,
    2,
    450,
    "right",
  );

  const ribbon = s.room ? "ROOM RESULT" : "PLAYER RESULT";
  g.fillStyle = accent;
  g.fillRect(72, 561, 38, 4);
  label(ribbon, 130, 573, "580 24px " + sans, accent, 3.5);
  g.shadowColor = "#050a15b8";
  g.shadowBlur = 27;
  label(
    slipTitle(s).toUpperCase(),
    65,
    723,
    "400 151px " + display,
    paper,
    -3,
    948,
  );
  g.shadowBlur = 0;

  g.fillStyle = paper;
  g.beginPath();
  g.moveTo(68, 781);
  g.lineTo(1012, 781);
  g.lineTo(1012, 1271);
  for (let k = 39; k >= 0; k--) {
    const edge = 68 + k * 23.6;
    g.lineTo(edge + 11.8, 1283);
    g.lineTo(edge, 1271);
  }
  g.closePath();
  g.fill();
  g.fillStyle = "#61e8bf";
  g.fillRect(68, 771, 944, 12);
  label(
    pair ? "SIX FINAL CALLS" : "FINAL CALLS",
    110,
    842,
    "400 29px " + mono,
    dark,
    2.7,
  );
  g.beginPath();
  g.arc(760, 833, 10, 0, 2 * Math.PI);
  g.fillStyle = green;
  g.fill();
  label("SHIPPED", 968, 842, "750 27px " + sans, green, 3, 168, "right");
  rule(871);

  const left = s.room ? "OUR ROOM" : "MY SCORE";
  const subjects = [left, "ECHO · AI"];
  const values = [s.points, s.echo];
  subjects.forEach((name, i) => {
    const x = 111 + i * 295;
    label(name, x, 947, "750 29px " + sans, dark, 0.6, 252);
    label(
      String(values[i]),
      x - 3,
      1095,
      "400 139px " + display,
      i === 0 ? green : dark,
      -1,
      123,
    );
    label(
      pair ? "/6" : "/3",
      x + 83,
      1093,
      "400 71px " + display,
      "#526069",
      -1,
    );
  });
  if (qr) {
    g.imageSmoothingEnabled = false;
    g.drawImage(qr, 720, 878, slipCodeSize, slipCodeSize);
    g.imageSmoothingEnabled = true;
    label(
      pair ? "PLAY BOTH" : "PLAY THIS ORDER",
      843,
      1144,
      "500 19px " + mono,
      dark,
      1,
      230,
      "center",
    );
  } else {
    const widths = [2, 3, 1, 2, 2, 3, 2, 1, 4, 1, 2, 3, 1, 1, 2, 3, 4, 1, 1, 2];
    g.fillStyle = dark;
    for (let x = 713, i = 0; x < 962; i++) {
      const width = 2 * widths[i % widths.length];
      if (i % 2 === 0) g.fillRect(x, 924, width, 123);
      x += width;
    }
    label("B  4  1  7", 841, 1093, "400 24px " + mono, dark, 4, 249, "center");
  }
  rule(1154);
  const detail = pair
    ? s.complete
      ? "Right on both orders   /   " +
        (s.room ? "Room " : "Me ") +
        s.both +
        "/3   /   Echo " +
        s.echoBoth +
        "/3"
      : "Some stops had no final votes."
    : (s.room
        ? s.answered + " final " + (s.answered === 1 ? "vote" : "votes")
        : s.answered + " of 3 calls made") +
      "   /   " +
      s.switches +
      " switched   /   " +
      s.corrected +
      " corrected";
  label(detail, 109, 1224, "560 31px " + sans, dark, -0.5, 862);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Image export failed."))),
      "image/png",
    ),
  );
}
