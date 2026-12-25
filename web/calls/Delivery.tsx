import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Pause,
  Play,
  RotateCcw,
  Ship,
  Volume2,
  VolumeX,
  X,
  XCircle,
  CheckCircle2,
} from "lucide-react";
import { letter, ticket } from "../../game/calls";
import {
  deliveryFrames,
  frameName,
  type DeliveryFrame,
} from "../../game/delivery";
import type { Recap } from "../../game/recap";
import { cue } from "../audio";
import type { ReplayFocus } from "../city/dispatch";
import { Wordmark } from "../components/Common";
import "./delivery.css";

type Run = {
  frames: DeliveryFrame[];
  index: number;
  playing: boolean;
  finished: boolean;
};
const launch = createContext<(data: Recap) => void>(() => {});
export const DeliveryProvider = launch.Provider;

export function WatchDelivery({ data }: { data: Recap }) {
  const start = useContext(launch);
  return (
    <button
      className="watch-delivery"
      aria-haspopup="dialog"
      onClick={() => start(data)}
    >
      <CirclePlay /> Watch delivery
      <span aria-hidden="true">30 sec</span>
    </button>
  );
}

export function useDelivery(enabled: boolean, motion: boolean) {
  const [run, setRun] = useState<Run | null>(null);
  const progress = useRef(0);
  // If the host starts a new order, drop the local film and return to the
  // room. This never sends a control message or pauses another player.
  const current = enabled ? run : null;
  useLayoutEffect(() => {
    if (!enabled && run) setRun(null);
  }, [enabled, run]);
  const start = (data: Recap) => {
    if (!enabled) return;
    progress.current = 0;
    setRun({
      frames: deliveryFrames(data),
      index: 0,
      playing: motion,
      finished: false,
    });
  };
  const frame = current?.frames[current.index];
  const focus: ReplayFocus | undefined =
    current && frame
      ? {
          stop: frame.stop,
          fixed: frame.working,
          animated: motion,
          index: current.index,
          progress,
        }
      : undefined;
  return { start, focus, current, setRun, progress };
}

export function Delivery({
  player,
  audio,
  toggleSound,
  shortcuts,
}: {
  player: ReturnType<typeof useDelivery> & { current: Run };
  audio: boolean;
  toggleSound: () => void;
  shortcuts: boolean;
}) {
  const { current, setRun, progress } = player;
  const { frames, index, playing, finished } = current;
  const frame = frames[index];
  const last = frames.length - 1;
  const ref = useRef<HTMLDialogElement>(null);
  const playback = useRef<HTMLButtonElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const announce = useRef(-1);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    playback.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      // The results return to layout just after the dialog unmounts.
      queueMicrotask(() => {
        if (trigger?.isConnected && !document.querySelector("dialog[open]"))
          trigger.focus({ preventScroll: true });
      });
    };
  }, []);
  useEffect(() => {
    if (announce.current === index) return;
    announce.current = index;
    cue(frame.stop === "ship" ? "restore" : frame.working ? "focus" : "trip");
    ref.current?.scrollTo(0, 0);
  }, [index, frame]);

  // Use the same clock for the route, ship, and scrub indicator. Losing
  // visibility or pausing never skips the next outcome.
  useLayoutEffect(() => {
    const bar = fill.current;
    const paint = () => {
      if (bar) bar.style.transform = "scaleX(" + progress.current + ")";
    };
    paint();
    if (!playing) return;
    let raf = 0,
      lastTick = performance.now();
    const seen = () => {
      lastTick = performance.now();
    };
    const tick = (now: number) => {
      const delta = Math.max(0, now - lastTick);
      lastTick = now;
      if (!document.hidden)
        progress.current = Math.min(1, progress.current + delta / frame.ms);
      paint();
      if (progress.current < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (index === last) {
        setRun({ ...current, playing: false, finished: true });
      } else {
        progress.current = 0;
        setRun({ ...current, index: index + 1 });
      }
    };
    document.addEventListener("visibilitychange", seen);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [playing, index, last, current, frame.ms, progress, setRun]);
  function select(i: number, autoplay = false) {
    if (i < 0 || i > last) return;
    const button = document.activeElement?.getAttribute("aria-label");
    if (
      (button === "Next test" && i === last) ||
      (button === "Previous test" && i === 0)
    )
      playback.current?.focus({ preventScroll: true });
    progress.current = 0;
    setRun({ ...current, index: i, playing: autoplay, finished: false });
  }
  const close = () => setRun(null);
  const toggle = () => {
    if (finished) select(0, true);
    else setRun({ ...current, playing: !playing });
  };
  function keys(e: ReactKeyboardEvent) {
    if (
      !shortcuts ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.nativeEvent.isComposing
    )
      return;
    if (e.key === "ArrowLeft") select(index - 1);
    else if (e.key === "ArrowRight") select(index + 1);
    else if (e.key === "Home") select(0);
    else if (e.key === "End") select(last);
    else if (e.key.toLowerCase() === "k") toggle();
    else return;
    e.preventDefault();
  }
  const end = frame.stop === "ship";
  return (
    <dialog
      ref={ref}
      aria-label="Delivery replay"
      className="delivery-dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={keys}
      data-frame={index}
      data-playing={playing}
      data-finished={finished}
      data-outcome={end ? "shipped" : frame.working ? "passed" : "failed"}
    >
      <div className="delivery-layout">
        <header>
          <Wordmark />
          <span>
            Delivery replay <i>/</i> {ticket}
          </span>
          <div>
            <button
              className="circle"
              onClick={toggleSound}
              aria-label={audio ? "Mute sound" : "Enable sound"}
            >
              {audio ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              className="circle"
              aria-label="Close replay"
              title="Back to results"
              onClick={close}
            >
              <X />
            </button>
          </div>
        </header>
        <div
          className="delivery-caption"
          aria-live={playing ? "off" : "polite"}
          aria-atomic="true"
        >
          <div className="delivery-slug">
            {end ? <Ship /> : frame.working ? <CheckCircle2 /> : <XCircle />}
            {frame.place}
            <i>/</i>
            {end ? "Under way" : frame.working ? "Passed" : "Failed"}
          </div>
          <div className="delivery-figure">{frame.value}</div>
          <h2>{frame.title}</h2>
          <p>{frame.detail}</p>
          <div className="delivery-decision">
            <b>{frame.choice === null ? <Check /> : letter[frame.choice]}</b>
            {frame.fix}
          </div>
          <div className="delivery-picks">
            <span>{frame.human}</span>
            <span>{frame.echo}</span>
          </div>
        </div>
        <footer>
          <div className="delivery-buttons">
            <button
              className="circle"
              aria-label="Previous test"
              disabled={!index}
              onClick={() => select(index - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="circle delivery-play"
              ref={playback}
              onClick={toggle}
              aria-label={
                finished
                  ? "Watch again"
                  : playing
                    ? "Pause replay"
                    : "Play replay"
              }
            >
              {finished ? (
                <RotateCcw />
              ) : playing ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </button>
            <button
              className="circle"
              disabled={index === last}
              aria-label="Next test"
              onClick={() => select(index + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div
            role="group"
            className="delivery-sequence"
            aria-label="Choose a test"
          >
            {frames.map((f, i) => (
              <button
                key={i}
                onClick={() => select(i)}
                aria-current={i === index ? "step" : undefined}
                className={i < index ? "played" : ""}
                aria-label={frameName(f)}
                title={frameName(f)}
              >
                <span className="delivery-rail">
                  <span ref={i === index ? fill : null} />
                </span>
                <span>
                  {f.choice === null ? <Ship /> : f.working ? <Check /> : <X />}
                  <span>{f.choice === null ? "Shipped" : f.place}</span>
                  {f.choice !== null && letter[f.choice]}
                </span>
              </button>
            ))}
          </div>
          <button className="delivery-return" onClick={close}>
            Back to results <ChevronRight />
          </button>
        </footer>
      </div>
    </dialog>
  );
}
