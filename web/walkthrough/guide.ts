import { isTurn, type Choice } from "../../game/calls";
import * as tips from "./lines";
declare const GUIDE_CLUES: [string, Choice][];
const clues = new Map(GUIDE_CLUES);
const get = (id: string) => document.getElementById(id)!;
const screen = get("screen");
const file = get("game");
const game = file
  ? new TextDecoder().decode(
      Uint8Array.from(atob(file.textContent!), (b) => b.charCodeAt(0)),
    )
  : null;
file?.remove();
const guide = get("guide");
const toggle = get("show");
function visible(on: boolean) {
  guide.hidden = !on;
  document.body.classList.toggle("clean", !on);
  toggle.textContent = on ? "Hide guide" : "Show guide";
  toggle.setAttribute("aria-expanded", String(on));
  toggle.setAttribute("aria-label", toggle.textContent);
}
toggle.onclick = () => visible(guide.hidden);

get("back").onclick = () => document.querySelector("dialog")!.close();
get("more").onclick = () => {
  get("detail-title").textContent = get("tip").textContent;
  get("details").textContent = get("explain").textContent;
  get("words").textContent = get("line").textContent;
  document.querySelector("dialog")!.showModal();
};
let previous = "";
function present(t: tips.Tip) {
  const next = JSON.stringify(t);
  if (next === previous) return;
  previous = next;
  get("stop").textContent = t.label;
  get("tip").textContent = t.headline;
  get("explain").textContent = t.why;
  get("task").textContent = t.action;
  get("action").hidden = !t.action;
  get("line").textContent = "“" + t.say + "”";
  guide.scrollTop = 0;
}
function observe(doc: Document) {
  let tested = false,
    replayed = false,
    played = false;
  const has = (s: string) => Boolean(doc.querySelector(s));
  function read(): tips.Tip | undefined {
    if (has(".opening-choices")) return tips.opening;
    const stage = doc.querySelector<HTMLElement>(".call-stage");
    if (!stage) return tips.other;
    const turn = Number(stage.dataset.stop);
    if (!isTurn(turn)) return;
    const phase = stage.dataset.phase;
    if (has(".vote-replay")) {
      replayed = true;
      return tips.switches;
    }
    if (has(".return-experiment")) {
      tested = true;
      const trial = doc.querySelector<HTMLElement>(".tap-lab");
      if (trial)
        return tips.taps(
          trial.dataset.paid === "true",
          Number(trial.dataset.count),
        );
      if (
        turn === 0 &&
        has(".experiment-switches button:nth-child(2)[aria-pressed=true]")
      ) {
        return {
          ...tips.experiment,
          headline: "Same fix, different cost.",
          why: "One customer would pay twice. The other would pay once.",
          action: "Back to your order",
        };
      }
      if (has(".repeat-test[aria-pressed=true]")) {
        return {
          label: "Checkout · Extra test",
          headline: "One ID, no extra charge.",
          why: "The store returns a receipt it already has. It refuses a repeat of the closed unpaid attempt.",
          action: "Back to your order",
          say: "Repeating the original payment request does not make a new charge in this store.",
        };
      }
      return turn === 0
        ? tips.experiment
        : {
            ...tips.experiment,
            label: "Extra test",
            why: "Try each fix with the two clues. Compare which one works.",
            action: "Back to your order",
            say: "The right fix depends on the evidence.",
          };
    }
    if (has(".test-switches")) return tips.evidence;
    if (has(".compare-orders")) return tips.done;
    if (has(".delivery-dialog")) {
      played = true;
      return tips.voyage;
    }
    if (phase === "complete") {
      const paired = has(".compare-trigger");
      return played && !paired ? tips.rematch : tips.finish(paired);
    }
    if (phase === "first") {
      tested = false;
      replayed = false;
      played = false;
      return tips.question(turn);
    }
    if (phase === "final") {
      const answer = clues.get(
        doc.querySelector(".call-clue p")?.textContent ?? "",
      );
      if (answer === undefined) return;
      const first = has(".prior[data-fix='1']") ? 1 : 0;
      return tips.decision(turn, answer, first);
    }
    if (phase === "reveal" && has(".call-ticket.safe")) {
      const answer = has(".call-ticket.safe[aria-label='Test A']") ? 0 : 1;
      const miss = has(".call-headline.missed");
      return tips.receipt(turn, answer, miss, tested, replayed);
    }
  }
  function update() {
    const t = read();
    if (t) present(t);
  }
  const observer = new MutationObserver(update);
  observer.observe(doc.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "data-phase",
      "data-stop",
      "open",
      "aria-pressed",
      "data-count",
      "data-paid",
    ],
  });
  update();
  return observer;
}
let observer: MutationObserver | undefined;
function start() {
  observer?.disconnect();
  visible(true);
  present(tips.opening);
  const frame = document.createElement("iframe");
  frame.title = game ? "Blackout offline game" : "Blackout practice game";
  frame.setAttribute("data-blackout-guide", "");
  frame.allowFullscreen = true;
  frame.addEventListener(
    "load",
    () => {
      const doc = frame.contentDocument;
      if (!doc || !frame.contentWindow || screen.firstChild !== frame) return;
      if (game) frame.contentWindow.location.hash = "#start/beacon";
      observer = observe(doc);
    },
    { once: true },
  );
  if (game) frame.srcdoc = game;
  else frame.src = "./#start/beacon";
  screen.replaceChildren(frame);
}
get("reset").onclick = start;
start();
