import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  ChevronDown,
  CirclePlay,
  Clapperboard,
  LoaderCircle,
  Play,
  Radio,
  RotateCcw,
} from "lucide-react";
import { asset, portable } from "../assets";
import { focusFilm } from "../audio";
import { useOnline } from "../connectivity";
import { openCall, openVote, showFilm, exitFilm } from "../session";
import { Wordmark } from "./Common";
import { OpeningChoices } from "./Opening";
import transcript from "../../public/film/blackout.vtt?raw";
import "./film.css";

const chapters = [
  { at: 0, label: "The frozen payment" },
  { at: 15.2, label: "Test both choices" },
  { at: 28.75, label: "Change the clue" },
  { at: 38.8, label: "Catch Echo’s mistake" },
  { at: 48.4, label: "Vote together" },
  { at: 67.4, label: "The delivery" },
];
const lines = transcript
  .trim()
  .split(/\n\s*\n/)
  .slice(1)
  .map((block) => {
    const [, range, ...words] = block.split("\n");
    const [h, m, s] = range.split(" --> ")[0].split(":").map(Number);
    return { at: 3600 * h + 60 * m + s, text: words.join(" ") };
  });
const time = (n: number) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
const label = (full: boolean) => (full ? "Watch the demo" : "Play the intro");
type State = "ready" | "loading" | "playing" | "ended" | "error";

export function Film({
  mode,
  seed,
  play,
  online,
  shortcuts,
}: {
  mode: "intro" | "demo";
  seed: number | null;
  play: boolean;
  online: boolean;
  shortcuts: boolean;
}) {
  const full = mode === "demo";
  const connected = useOnline();
  const [state, setState] = useState<State>("ready");
  const [part, select] = useState(0);
  const movie = useRef<HTMLVideoElement>(null);
  const first = useRef<HTMLHeadingElement>(null);
  const requested = useRef(0);
  const before = useRef<HTMLDivElement>(null);
  const started = state === "playing" || state === "loading";
  const ending = state === "ended";
  const failed = state === "error";
  const src = full ? "film/blackout.mp4" : "film/pay.mp4";
  useEffect(() => {
    const el = movie.current!;
    const token = requested;
    focusFilm(true);
    first.current?.focus({ preventScroll: true });
    function hide() {
      if (document.hidden) el.pause();
    }
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing ||
        e.repeat ||
        e.defaultPrevented ||
        document.fullscreenElement
      )
        return;
      if (e.key === "Escape") {
        exitFilm();
        return;
      }
      if (!shortcuts || full || !/^[ab12]$/i.test(e.key)) return;
      e.preventDefault();
      openCall(seed ?? 0, /^[a1]$/i.test(e.key) ? 0 : 1);
    }
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hide);
    return () => {
      token.current++;
      el.pause();
      el.removeAttribute("src");
      el.load();
      focusFilm(false);
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [full, shortcuts, seed]);

  useEffect(() => {
    if (play) start();
  }, [play]);

  function start(t = 0) {
    const el = movie.current!;
    const serial = ++requested.current;
    if (!el.hasAttribute("src") || el.error) {
      // Do not request a single frame until the viewer opts in.
      el.src = asset(src);
    }
    setState("loading");
    el.currentTime = t;
    void el
      .play()
      .then(() => {
        if (serial === requested.current) setState("playing");
      })
      .catch((error) => {
        if (serial === requested.current)
          setState(error?.name === "NotAllowedError" ? "ready" : "error");
      });
  }
  function jump(t: number) {
    start(t);
    before.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  function stop() {
    requested.current++;
    const el = movie.current!;
    el.pause();
    el.removeAttribute("src");
    el.load();
    setState("ready");
  }
  return (
    <main className="cinema" aria-label="Blackout film" data-mode={mode}>
      <div className="cinema-inner">
        <div className="cinema-top">
          <button onClick={exitFilm} aria-label="Back to Blackout">
            <ArrowLeft />
            <Wordmark />
          </button>
          <span>
            PORT MERIDIAN <i /> B-417{" "}
          </span>
        </div>
        <div className="cinema-grid">
          <div className="cinema-left">
            <div className="cinema-frame" ref={before}>
              <video
                ref={movie}
                playsInline
                preload="none"
                controls={state === "playing"}
                aria-label={
                  full
                    ? "Blackout demo with English captions"
                    : "A simulated payment with English captions"
                }
                poster={asset("film/pay.jpg")}
                onError={(e) => {
                  if (e.currentTarget.hasAttribute("src")) setState("error");
                }}
                onTimeUpdate={(e) => {
                  const now = e.currentTarget.currentTime;
                  select(
                    chapters.reduce((i, ch, j) => (ch.at <= now ? j : i), 0),
                  );
                }}
                onEnded={() => setState("ended")}
              />
              {!started && (
                <button className="cinema-hit" onClick={() => start()}>
                  <span className="cinema-play">
                    {failed || ending ? (
                      <RotateCcw />
                    ) : (
                      <Play fill="currentColor" />
                    )}
                    {failed ? "Retry video" : ending ? "Replay" : label(full)}
                    <span>{full ? "1:21" : "0:06"}</span>
                  </span>
                </button>
              )}
              {state === "loading" && (
                <button className="cinema-play" onClick={stop}>
                  <LoaderCircle className="spin" /> Cancel playback
                </button>
              )}
            </div>
            <div className="cinema-info" role="status">
              <Captions />
              {failed
                ? "Video unavailable. You can still play."
                : ending
                  ? full
                    ? "Your turn to play."
                    : "Your turn. Choose A or B."
                  : full
                    ? "English captions · 64 scripted voters"
                    : "English captions · Simulated payment"}
            </div>
          </div>
          <section className="cinema-right" aria-labelledby="film-title">
            <div className="eyebrow">
              <i />
              {full ? "Inside the game" : "Your first call"}
            </div>
            <h1 id="film-title" tabIndex={-1} ref={first}>
              {full ? "Play the film." : "Would you charge again?"}
            </h1>
            {full ? (
              <>
                <div
                  aria-label="Jump to chapter"
                  role="group"
                  className="cinema-chapters"
                >
                  {chapters.map(({ label, at }, i) => (
                    <button
                      key={at}
                      onClick={() => jump(at)}
                      aria-current={part === i && started ? "true" : undefined}
                    >
                      <span>{time(at)}</span>
                      {label}
                      <CirclePlay />
                    </button>
                  ))}
                </div>
                {part === 4 && online ? (
                  <button
                    className="primary full"
                    onClick={() => openVote("rehearse")}
                  >
                    <Radio /> Try both roles <ArrowRight />
                  </button>
                ) : (
                  <button
                    className="primary full"
                    onClick={() => openCall(part >= 2 ? 7 : 0)}
                  >
                    {part >= 2 ? "Play Echo’s mistake" : "Play this order"}
                    <ArrowRight />
                  </button>
                )}
              </>
            ) : (
              <>
                <p>
                  A customer tapped Pay for $12.99. The screen froze. No receipt
                  came back.
                </p>
                <OpeningChoices seed={seed ?? 0} />
                <p className="cinema-tip">
                  One clue follows. Only your final call counts.
                </p>
              </>
            )}
          </section>
        </div>
        <div className="cinema-more">
          <details>
            <summary>
              Read transcript <ChevronDown />
            </summary>
            <div>
              {chapters
                .slice(0, full ? chapters.length : 1)
                .map(({ at, label }, i) => (
                  <section key={at}>
                    <h2>
                      <span>{time(at)}</span>
                      {label}
                    </h2>
                    <p>
                      {lines
                        .filter(
                          (l) =>
                            l.at >= at &&
                            l.at <
                              (full ? (chapters[i + 1]?.at ?? Infinity) : 6.4),
                        )
                        .map((l) => l.text)
                        .join(" ")}
                    </p>
                  </section>
                ))}
            </div>
          </details>
          {!portable && (full || connected) && (
            <button className="cinema-switch" onClick={() => showFilm(!full)}>
              <Clapperboard />
              {full ? "Try the intro" : "Full demo with answers"}{" "}
              <span>{full ? "0:06" : "1:21"}</span>
            </button>
          )}
        </div>
        {full && (
          <p className="film-facts">
            Simulated orders. Recorded AI. The vote used 64 scripted players on
            a local Convex server. Footage edited for time.
          </p>
        )}
      </div>
    </main>
  );
}
