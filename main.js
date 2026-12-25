import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/barlow-condensed/700.css";
import "./style.css";
import { ConvexClient } from "convex/browser";
import { api } from "./convex/_generated/api";
import { missions, actions, services, elapsed } from "./engine";
import { draw } from "./city";
const $ = (id) => document.getElementById(id),
  client = new ConvexClient(import.meta.env.VITE_CONVEX_URL);
let room,
  state,
  selected = -1,
  stop,
  busy = false;
const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, "0") +
  ":" +
  String(t % 60).padStart(2, "0");
function map() {
  draw(
    state && state.end === null ? missions[state.n].down : [],
    selected,
    (i) => {
      if (state) {
        selected = i;
        render();
      }
    },
  );
}
new ResizeObserver(map).observe($("map"));
function tick() {
  if (!state) return;
  const t = elapsed(state, Date.now());
  $("timer").textContent = clock(300 - t);
  $("loss").textContent =
    "$" + Math.round((t * 10000) / 60).toLocaleString("en-US");
  if (t >= 300 && $("choices")) render();
}
function render() {
  map();
  const s = state,
    m = missions[s.n],
    won = s.end !== null,
    over = won || elapsed(s, Date.now()) >= 300;
  $("invite").hidden = false;
  $("brief").innerHTML =
    '<label class="' +
    (won ? "ok" : "") +
    '">' +
    (won ? "● RESTORED" : over ? "● TIME EXPIRED" : "● SEV 1　/　LIVE DRILL") +
    "</label><h1>" +
    m.title +
    '</h1><div class="metrics"><div>TIME LEFT<strong id="timer"></strong></div><div>SIMULATED LOSS<strong id="loss"></strong></div></div>';
  $("panel").innerHTML = over
    ? "<h2>" +
      (won ? "City back online" : "Outage unresolved") +
      "</h2><p>" +
      m.clues[m.down[0]] +
      '</p><button id="again">Retry incident</button><button class="primary" id="next">Next incident →</button>'
    : "<p>" +
      m.alert +
      " Select a service on the map to inspect it.</p><article>" +
      (selected < 0
        ? "Waiting for inspection…"
        : "<label>" + services[selected] + "</label><br>" + m.clues[selected]) +
      '</article><div id="choices"><label>RESPONSE　/　MISS +30s</label>' +
      actions
        .map(
          (a, i) =>
            '<button data-action="' + i + '">' + a + "<span>↗</span></button>",
        )
        .join("") +
      "</div>";
  if (over) {
    $("again").onclick = () => start(s.n);
    $("next").onclick = () => start((s.n + 1) % missions.length);
  } else
    document.querySelectorAll("[data-action]").forEach(
      (b) =>
        (b.onclick = async () => {
          if (busy) return;
          busy = true;
          try {
            await client.mutation(api.rooms.act, {
              id: room,
              a: Number(b.dataset.action),
              revision: s.log.length,
            });
          } catch {
            alert("Action failed. Check the Convex connection.");
          } finally {
            busy = false;
          }
        }),
    );
  $("log").innerHTML = s.log
    .slice(-3)
    .reverse()
    .map((e) => "<div><time>" + clock(e.t) + "</time>" + e.msg + "</div>")
    .join("");
  tick();
}
function join(id) {
  stop?.();
  room = id;
  selected = -1;
  history.replaceState(null, "", "#" + id);
  stop = client.onUpdate(
    api.rooms.read,
    { id },
    (s) => {
      if (!s) return invalid();
      state = s;
      render();
    },
    invalid,
  );
}
function invalid() {
  location.replace(location.pathname);
}
async function start(n) {
  if (busy) return;
  busy = true;
  try {
    join(await client.mutation(api.rooms.create, { n }));
  } catch {
    alert("Could not create room. Check Convex.");
  } finally {
    busy = false;
  }
}
$("invite").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("invite").textContent = "Link copied ✓";
    setTimeout(() => ($("invite").textContent = "Copy room link ↗"), 1800);
  } catch {
    prompt("Copy this room link", location.href);
  }
};
$("invite").hidden = true;
$("brief").innerHTML =
  "<label>TRAINING　/　01 TO 03</label><h1>Save the city</h1><p>You have five minutes. Find the failed service and restore it. Each minute costs $10,000 in simulated sales.</p>";
$("panel").innerHTML =
  "<label>CHOOSE AN INCIDENT</label>" +
  missions
    .map(
      (m, i) =>
        '<button class="' +
        (i ? "" : "primary") +
        '">0' +
        (i + 1) +
        "　" +
        m.title +
        "<span>→</span></button>",
    )
    .join("");
document
  .querySelectorAll("#panel button")
  .forEach((b, i) => (b.onclick = () => start(i)));
$("log").textContent = "All five services online. Select an incident to begin.";
if (location.hash) join(location.hash.slice(1));
setInterval(tick, 300);
