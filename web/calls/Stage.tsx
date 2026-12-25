import { portable } from "../assets";
import { pairedLabel } from "./pairedView";
import { repeatedTap } from "./taps";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Lightbulb,
  CirclePlay,
  FileCheck2,
  Maximize,
  MessagesSquare,
  Minimize,
  Package,
  ReceiptText,
  Ship,
  Volume2,
  VolumeX,
  Radio,
  Signal,
  Split,
  MousePointerClick,
  Bot,
} from "lucide-react";
import {
  calls,
  choices,
  letter,
  ticket,
  turns,
  type Choice,
  type Clue,
  type Turn,
} from "../../game/calls";
import type { Phase } from "../../game/shipment";
import { prompts } from "../../game/recap";
import { City, type Display } from "../city/City";
import type { Signals } from "../city/signals";
import { callRoute } from "../city/route";
import { Modal, Wordmark } from "../components/Common";
import { Delivery, DeliveryProvider, useDelivery } from "./Delivery";
import "./stage.css";

export type Controls = {
  display: Display;
  motion: boolean;
  audio: boolean;
  toggleSound: () => void;
  full: boolean;
  fullscreen: () => void;
  shortcuts: boolean;
  exit: () => void;
};
const landmarks = [ReceiptText, Package, Ship];
export function CallHelp({
  close,
  live,
  trailer,
}: {
  close: () => void;
  live: boolean;
  trailer?: () => void;
}) {
  return (
    <Modal
      title="Make the call"
      kicker={"Test order " + ticket}
      onClose={close}
    >
      <div className="guide">
        <div>
          <MousePointerClick />
          <section>
            <h3>Deliver one order</h3>
            <p>
              Get past checkout, pack the order at the market and send it from
              the docks. Pick A or B at each stop.
            </p>
          </section>
        </div>
        <div>
          <Radio />
          <section>
            <h3>Read one new clue</h3>
            <p>
              Choose again. Keep your first pick or switch. Only the final call
              scores.
            </p>
          </section>
        </div>
        <div>
          <Split />
          <section>
            <h3>See both outcomes</h3>
            <p>
              We run both fixes on separate copies of the same fictional order.
              The working copy goes to the next stop. No real payment is made.
            </p>
          </section>
        </div>
        <div>
          <Bot />
          <section>
            <h3>Beat Echo</h3>
            <p>
              Echo is a recorded AI opponent. You both get the same clues. Each
              correct final call earns one point. Can you beat its score across
              three stops?
            </p>
          </section>
        </div>
      </div>
      {live && (
        <p className="fine">
          Votes are private until the reveal. The room shows totals without
          names.
        </p>
      )}
      <button className="primary full" onClick={close}>
        Got it <ArrowRight />
      </button>
      {trailer && !portable && (
        <a className="secondary full call-guide-link" href="./guide.html">
          <Lightbulb /> Play with a guide
        </a>
      )}
      {trailer && (
        <button className="secondary full" onClick={trailer}>
          <CirclePlay /> Play the six-second intro
        </button>
      )}
    </Modal>
  );
}

export function Stage({
  controls,
  turn,
  phase,
  children,
  live = false,
  presenter = false,
  tools,
  feedback,
  onNext,
  onPick,
  canLeave = true,
}: {
  controls: Controls;
  turn: Turn;
  phase: Phase | "lobby" | "testing" | "discuss";
  children: ReactNode;
  live?: boolean;
  presenter?: boolean;
  tools?: ReactNode;
  feedback?: ReactNode;
  onNext?: () => void;
  onPick?: (n: Choice) => void;
  canLeave?: boolean;
}) {
  const {
    exit,
    audio,
    toggleSound,
    display,
    motion,
    full,
    fullscreen,
    shortcuts,
  } = controls;
  const [help, showHelp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const item = calls[turn];
  const solved = phase === "reveal" || phase === "complete";
  const film = useDelivery(phase === "complete", motion);
  const location = film.focus?.stop === "ship" ? 2 : (film.focus?.stop ?? turn);
  const restored = film.focus?.fixed ?? solved;
  const signals: Signals = {
    gateway: "ok",
    database: "ok",
    payments: "ok",
    cache: "ok",
    workers: "ok",
  };
  for (const step of turns) {
    if (
      phase !== "lobby" &&
      (step > location || (step === location && !restored))
    ) {
      signals[calls[step].district] = step === location ? "down" : "warning";
    }
  }
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    // The rehearsal controller moves focus to the screen with the next turn.
    if (window.frameElement?.hasAttribute("data-pair")) return;
    if (!document.querySelector("dialog[open]"))
      root.current
        ?.querySelector<HTMLElement>("[data-call-title]")
        ?.focus({ preventScroll: true });
  }, [phase, turn]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        e.repeat ||
        document.querySelector("dialog[open]") ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            e.target.matches("input, textarea, select, a")))
      )
        return;
      if (e.key === "Escape" && canLeave) {
        exit();
        return;
      }
      if (!shortcuts) return;
      const k = e.key.toLowerCase();
      if (k === "?") showHelp(true);
      if (onPick && ["a", "b", "1", "2"].includes(k)) {
        e.preventDefault();
        onPick(k === "a" || k === "1" ? 0 : 1);
      } else if (
        onNext &&
        e.key === "Enter" &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        onNext();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div
      ref={root}
      className={
        "call-stage " +
        (motion ? "" : "no-motion ") +
        (live ? "call-live" : "call-solo") +
        (presenter ? " projector" : "")
      }
      data-phase={phase}
      data-stop={turn}
      data-delivery={film.current ? "open" : undefined}
      onClickCapture={(e) => {
        if (!(e.target instanceof Element)) return;
        const target = e.target.closest("button");
        if (!target) return;
        // A tap in WebKit does not focus the trigger by default. The shared
        // dialog restores whichever element held focus before it opened.
        if (target.getAttribute("aria-haspopup") === "dialog")
          target.focus({ preventScroll: true });
        // Answer buttons handle the guard themselves so the player can
        // see when a second tap did not submit the new decision.
        if (target.matches(".call-choice")) return;
        const action = target.matches(
          ".lobby-start .primary,.vote-status .primary,.room-next",
        )
          ? "host"
          : null;
        if (repeatedTap(e, action)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }}
    >
      <City
        label={pairedLabel("City map")}
        home
        signals={signals}
        designing={false}
        selected={null}
        onSelect={() => {}}
        motion={motion && (!film.current || film.current.playing)}
        display={display}
        roster={[]}
        seat={-1}
        interactive={false}
        delivery={phase === "lobby" ? undefined : callRoute(location, restored)}
        replay={film.focus}
        spotlight={
          phase === "complete" || phase === "lobby"
            ? undefined
            : { district: item.district, label: item.place }
        }
      />
      <header aria-label={pairedLabel("Controls")} className="call-header">
        <button
          className="call-home"
          onClick={exit}
          aria-label="Blackout, back to menu"
          title="Back to menu"
        >
          <ArrowLeft />
          <Wordmark />
        </button>
        <nav
          aria-label={pairedLabel("Order progress") ?? "Order progress"}
          className="call-path"
        >
          {turns.map((i) => {
            const Icon = landmarks[i];
            const done =
              phase !== "lobby" && (i < turn || (i === turn && solved));
            return (
              <div
                key={i}
                className={done ? "delivered" : i === turn ? "here" : ""}
                aria-current={turn === i ? "step" : undefined}
              >
                <span>{done ? <Check /> : <Icon />}</span>
                <b>{calls[i].place}</b>
                {done && <span className="sr-text">complete</span>}
              </div>
            );
          })}
        </nav>
        <div className="call-tools">
          {tools}
          <button
            className="circle"
            aria-label="How to play"
            title="How to play"
            aria-haspopup="dialog"
            onClick={() => showHelp(true)}
          >
            <CircleHelp />
          </button>
          <button
            className="circle"
            aria-label={audio ? "Mute sound" : "Enable sound"}
            title={audio ? "Mute sound" : "Enable sound"}
            onClick={toggleSound}
          >
            {audio ? <Volume2 /> : <VolumeX />}
          </button>
          {document.fullscreenEnabled && (
            <button
              className="circle fullscreen"
              aria-label={full ? "Exit fullscreen" : "Fullscreen"}
              title={full ? "Exit fullscreen" : "Fullscreen"}
              onClick={fullscreen}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      </header>
      <DeliveryProvider value={film.start}>{children}</DeliveryProvider>
      {feedback}
      {help && <CallHelp close={() => showHelp(false)} live={live} />}
      {film.current && (
        <Delivery
          player={{ ...film, current: film.current }}
          audio={audio}
          toggleSound={toggleSound}
          shortcuts={shortcuts}
        />
      )}
    </div>
  );
}

export function Docket({ turn, tag }: { turn: Turn; tag?: string }) {
  return (
    <div className="docket">
      <span>Test order {ticket}</span>
      <i />
      {tag ?? "Stop 0" + (turn + 1) + " / 03"}
      <i />
      {calls[turn].place}
    </div>
  );
}

export function Question({
  turn,
  first,
  clue,
  pick,
  pending = false,
  extra,
  below,
  privatePick = null,
  prompt,
  hint,
  discuss = false,
}: {
  turn: Turn;
  first: Choice | null;
  clue: Clue | null;
  pick?: (n: Choice) => void;
  pending?: boolean;
  extra?: ReactNode;
  below?: ReactNode;
  privatePick?: Choice | null;
  prompt?: string;
  hint?: string;
  discuss?: boolean;
}) {
  const item = calls[turn];
  const final = !!clue;
  const [ignored, remind] = useState<number | null>(null);
  const retry = ignored !== null && !!pick && !pending;
  useEffect(() => {
    if (ignored === null) return;
    const timer = window.setTimeout(() => remind(null), 2600);
    return () => window.clearTimeout(timer);
  }, [ignored]);
  useEffect(() => remind(null), [turn, final, privatePick, discuss]);
  return (
    <main
      aria-label={pairedLabel("Order")}
      className={"call-question" + (final ? " final" : "")}
    >
      <div className="question-copy">
        <Docket turn={turn} />
        <h1 className="call-headline" data-call-title tabIndex={-1}>
          {item.title}
        </h1>
        <p className="call-report">{item.report}</p>
        {clue && (
          <div className="call-clue" role="status">
            <div>
              <Signal /> New clue <i /> {clue.source}
            </div>
            <p>{clue.detail}</p>
          </div>
        )}
        {extra}
      </div>
      <div
        className="call-options"
        role="group"
        aria-label={
          discuss ? "Discuss the clue" : final ? "Final call" : "First call"
        }
      >
        <div className="call-instruction">
          {retry ? (
            <strong role="status" className="warning">
              Double tap ignored. Pick again.
            </strong>
          ) : (
            <strong>
              {prompt ??
                (final ? "Make your final call" : "Make your first call")}
            </strong>
          )}
          {!retry && (
            <span>
              {hint ??
                (discuss
                  ? "No timer"
                  : prompt
                    ? final
                      ? "Only this one scores"
                      : "Vote on your device"
                    : final
                      ? first === null
                        ? "Choose a fix"
                        : "Stay or switch"
                      : "You’ll get one clue")}
            </span>
          )}
        </div>
        {choices.map((n) => {
          const fix = item.fixes[n];
          const committed = privatePick === n;
          const remembered = first === n && final;
          const text = (
            <>
              <span className="choice-key">{letter[n]}</span>
              <span className="choice-copy">
                <strong>
                  {fix.name}
                  {(remembered || committed) && (
                    <small>{committed ? "Locked" : "First pick"}</small>
                  )}
                </strong>
                <span>{fix.effect}</span>
              </span>
              {committed ? <Check /> : pick && <ChevronRight />}
            </>
          );
          const className =
            "call-choice" +
            (committed ? " voted" : "") +
            (remembered ? " prior" : "");
          return pick ? (
            <button
              key={n}
              data-fix={n}
              className={className}
              disabled={pending}
              onClick={(e) => {
                // A second contact can reach a newly mounted button, even
                // when the browser reports two separate single clicks.
                if (repeatedTap(e, "answer") || e.detail > 1) {
                  e.preventDefault();
                  remind(e.timeStamp);
                  return;
                }
                remind(null);
                pick(n);
              }}
            >
              {text}
            </button>
          ) : (
            <div key={n} className={className} data-fix={n}>
              {text}
            </div>
          );
        })}
        <div className={"call-caption" + (discuss ? " discuss-question" : "")}>
          {discuss ? <MessagesSquare /> : <FileCheck2 />}
          <span>
            {discuss ? prompts[turn] : item.goal}{" "}
            {!final && !below && "Only your final call counts."}
          </span>
        </div>
        {below}
      </div>
    </main>
  );
}
