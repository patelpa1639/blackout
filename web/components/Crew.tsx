import { CrewGrid, type Seats } from "./CrewGrid";
import { GroupStart, useLineup } from "./GroupStart";
import type { Board } from "../../game/blackouts";
import { useState } from "react";
import { Check, Play, Users, Eye, LoaderCircle } from "lucide-react";
import { type Shift } from "../../game/engine";
import { type Race } from "../../game/recording";
import { briefs } from "../../game/catalog";
import { CrewLinks } from "./Common";
import { crewAction } from "../session";

export function CrewRoom({
  state,
  board,
  roster,
  seat,
  connected,
  race,
  url,
}: Seats & {
  state: Shift;
  board: Board | null;
  connected: boolean;
  race: Race | null;
  url: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const group = useLineup(board);
  // Numbered waiting rooms belong to a group. The room may arrive one
  // subscription update before its board, especially after a reconnect.
  const queued = !!state.contest?.team;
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
            {queued
              ? "Crew " + state.contest!.team
              : state.rewind?.lesson !== undefined
                ? "Echo · Step " + (state.rewind.lesson + 1)
                : race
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
              ? "You’re watching the crew. Their inspections and repairs will appear here."
              : queued
                ? host
                  ? "Invite teammates here. All crews start when the countdown ends."
                  : "Tell Kite when you’re ready. All crews start together."
                : state.rewind?.lesson !== undefined
                  ? host
                    ? "Invite your crew to take over from Echo at test " +
                      state.rewind.test +
                      "."
                    : "Take over from Echo at test " +
                      state.rewind.test +
                      ". Tell Kite when you’re ready."
                  : host
                    ? "Invite your crew. The incident starts when you say go."
                    : "Let Kite know you’re ready. Everyone starts together."}
          </p>
          {queued && state.contest && group && (
            <GroupStart group={group} id={state.contest.id} controls={host} />
          )}
          <CrewGrid roster={roster} seat={seat} waiting />
          {queued && (host || watching) ? null : watching ? (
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
          {!watching && url && <CrewLinks url={url} />}
        </section>
      </div>
    </main>
  );
}
