import { CrewGrid, type Seats } from "./CrewGrid";
import { useState } from "react";
import { Check, Play, Users, Eye, LoaderCircle } from "lucide-react";
import { type Shift } from "../../game/engine";
import { type Race } from "../../game/recording";
import { briefs } from "../../game/catalog";
import { CopyButton } from "./Common";
import { InviteOptions } from "./Invite";
import { crewAction, localServer } from "../session";

export function CrewRoom({
  state,
  roster,
  seat,
  connected,
  race,
  url,
}: Seats & {
  state: Shift;
  connected: boolean;
  race: Race | null;
  url: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const host = seat === 0,
    watching = seat < 0;
  const ready = roster.find((p) => p.seat === seat)?.ready === true;
  async function signal() {
    if (busy || !connected || watching) return;
    setMessage("");
    setBusy(true);
    try {
      await crewAction(host ? null : !ready);
    } catch (error) {
      setMessage(
        error instanceof Error &&
          error.message === "This challenge has expired."
          ? error.message
          : "We couldn’t reach the room. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="operation">
      <div className="rail">
        <section className="panel console assembly" aria-label="Ready room">
          <div className="eyebrow">
            <Users />
            Ready room <span>{roster.length || 1} / 4</span>
          </div>
          <h1>{briefs[state.incident].title}</h1>
          <p className="crew-mode">
            {race
              ? "Race " + race.name
              : state.contest
                ? "Crew challenge"
                : state.mode === "practice"
                  ? "Practice"
                  : "Timed incident"}{" "}
            · {state.mode === "practice" ? "No clock" : "5 minutes"}
          </p>
          <p>
            {watching
              ? "All four seats are taken. You can watch the crew play."
              : host
                ? "Invite your crew. The incident starts when you say go."
                : "Let Kite know you’re ready. Everyone starts together."}
          </p>
          <CrewGrid roster={roster} seat={seat} waiting />
          {watching ? (
            <div className="spectate">
              <Eye />
              Waiting for the host
            </div>
          ) : (
            <button
              className="primary full"
              onClick={signal}
              disabled={!connected || busy}
              aria-pressed={host ? undefined : ready}
            >
              {busy ? (
                <LoaderCircle className="spin" />
              ) : host ? (
                <Play fill="currentColor" />
              ) : (
                <Check />
              )}
              {host ? "Start together" : ready ? "Ready · Undo" : "I’m ready"}
            </button>
          )}
          {message && (
            <p className="fine" role="status">
              {message}
            </p>
          )}
          <CopyButton label="Copy room link" text={url} secondary />
          <InviteOptions url={url} demo />
          <p className="fine invite-note">
            {localServer
              ? "Local game. This link works on this computer."
              : "Anyone with this link can join. Extra players can watch."}
          </p>
        </section>
      </div>
    </main>
  );
}
