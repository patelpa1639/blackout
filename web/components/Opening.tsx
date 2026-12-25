import {
  ArrowRight,
  ChevronRight,
  CirclePlay,
  Lightbulb,
  LayoutGrid,
  Radio,
} from "lucide-react";
import { calls, choices, letter } from "../../game/calls";
import { audienceLimit } from "../../game/audience";
import { openCall, openVote, allModes, playIntro } from "../session";
import { repeatedTap } from "../calls/taps";
import { Wordmark } from "./Common";
import "./opening.css";

export function Opening({ seed, online }: { seed: number; online: boolean }) {
  return (
    <main className="landing opening" aria-label="Blackout">
      <div className="opening-title">
        <div className="eyebrow">
          <i />
          One order · You vs AI
        </div>
        <h1>
          <Wordmark large />
        </h1>
      </div>
      <div className="opening-play">
        <h2>A $12.99 payment froze.</h2>
        <p>No receipt. What do you do?</p>
        <OpeningChoices seed={seed} />
        <p className="opening-hint">
          <Lightbulb />
          Pick now. You can switch after one clue.
        </p>
        <div className="opening-links">
          {online && (
            <button
              aria-description={"One to " + audienceLimit + " voters"}
              className="open-host"
              onClick={() => openVote("host")}
            >
              <Radio /> Host a vote <span>1–{audienceLimit}</span>
            </button>
          )}
          <button
            className="open-intro"
            onClick={() => playIntro(seed)}
            aria-label="Play intro, 6 seconds"
          >
            <CirclePlay /> Intro <span>0:06</span>
          </button>
          <button onClick={allModes}>
            <LayoutGrid />
            All modes
            <ArrowRight />
          </button>
        </div>
      </div>
    </main>
  );
}

export function OpeningChoices({ seed }: { seed: number }) {
  return (
    <div
      className="opening-choices"
      role="group"
      aria-label="Make your first call"
    >
      {choices.map((n) => (
        <button
          type="button"
          key={n}
          aria-keyshortcuts={letter[n]}
          onClick={(e) => {
            if (!repeatedTap(e, "answer")) openCall(seed, n);
          }}
        >
          <kbd aria-hidden="true">{letter[n]}</kbd>
          {calls[0].fixes[n].name}
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
