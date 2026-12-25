import { services } from "./engine";
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const sites = [
  [0, 0],
  [-2, 1],
  [1, -2],
  [2, 1],
  [-2, -2],
];
export function draw(down, selected, inspect) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  canvas.width = w * d;
  canvas.height = h * d;
  const scale = Math.min(w / 910, h / 610);
  ctx.setTransform(d * scale, 0, 0, d * scale, (w * d) / 2, h * d * 0.6);
  let seed = 72;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const project = (x, y, z = 0) => [(x - y) * 60, (x + y) * 30 - z];
  function poly(points, fill, stroke) {
    ctx.beginPath();
    points.forEach((p) => ctx.lineTo(...p));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function tile(x, y, r, z, color, line) {
    poly(
      [
        [x - r, y - r],
        [x + r, y - r],
        [x + r, y + r],
        [x - r, y + r],
      ].map(([a, b]) => project(a, b, z)),
      color,
      line,
    );
  }
  function tower(x, y, r, z, id) {
    const key = id >= 0,
      fail = down.includes(id),
      light = fail ? "#ff654f" : "#55efdb";
    const [a, b] = project(x, y),
      l = r * 60;
    for (const sign of [-1, 1]) {
      const p = (u, t) => [a + sign * u, b + l - u / 2 - t];
      poly(
        [p(0, 0), p(l * 2, 0), p(l * 2, z), p(0, z)],
        fail
          ? sign < 0
            ? "#752c32"
            : "#471f2d"
          : sign < 0
            ? "#1a4056"
            : "#102338",
        "#28506a",
      );
      for (let j = 6; j < z - 4; j += 6)
        for (let i = 3; i < 2 * l - 2; i += 5) {
          const v = rand();
          if (v < 0.42) continue;
          poly(
            [p(i, j), p(i + 3, j), p(i + 3, j + 2), p(i, j + 2)],
            key
              ? light
              : v > 0.94
                ? "#ffe5a4"
                : v > 0.76
                  ? "#67accc"
                  : "#27516c",
          );
        }
    }
    if (key) {
      ctx.shadowColor = light;
      ctx.shadowBlur = 14;
    }
    tile(
      x,
      y,
      r,
      z,
      key ? (fail ? "#b44238" : "#268d93") : "#25465e",
      key ? light : "#38627b",
    );
    if (key) {
      tile(x, y, r * 0.55, z + 2, light);
      ctx.shadowBlur = 0;
    }
  }
  for (let sum = -6; sum <= 6; sum++)
    for (let x = -3; x <= 3; x++) {
      const y = sum - x;
      if (Math.abs(y) > 3) continue;
      const id = sites.findIndex(([a, b]) => a === x && b === y);
      tile(x, y, 0.48, 0, "#0e2435", "#28607a");
      tile(x, y, 0.425, 1, "#142c40", "#274558");
      if (id >= 0) {
        tower(x, y, 0.32, id === 0 ? 132 : 90, id);
        continue;
      }
      for (const [i, j] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ])
        tower(x + i * 0.2, y + j * 0.2, 0.15, 6 + Math.floor(rand() * 42), -1);
    }
  const pins = document.querySelector("#pins");
  pins.replaceChildren();
  sites.forEach(([x, y], id) => {
    const [a, b] = project(x, y, id === 0 ? 150 : 108),
      btn = document.createElement("button");
    btn.textContent = "● " + services[id];
    btn.className =
      (down.includes(id) ? "bad " : "") + (selected === id ? "active" : "");
    btn.style.left = w / 2 + a * scale + "px";
    btn.style.top = h * 0.6 + b * scale + "px";
    btn.onclick = () => inspect(id);
    pins.append(btn);
  });
}
