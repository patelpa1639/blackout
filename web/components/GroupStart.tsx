import { useEffect, useState } from "react";
import { Flag, LoaderCircle, Timer } from "lucide-react";
import {
  accepting,
  countdownMs,
  gathering,
  groupLimit,
  type Board,
  type BoardId,
} from "../../game/blackouts";
import { clock } from "../format";
import { canStartGroup, serverTime, startGroup, useSession } from "../session";
import { useOnline } from "../connectivity";
import "./group-start.css";

// The display counts down to the server time. Only the scheduled Convex
// mutation can start the tests, even if a device clock jumps or a tab sleeps.
export function useLineup(board?: Board | null) {
  const group = gathering(board);
  const at = group?.startsAt;
  const [, tick] = useState(0);
  useEffect(() => {
    if (at === undefined) return;
    // Refresh only when the displayed second changes. Re-read the offset
    // after calibration instead of counting ticks in a background tab.
    const timer = window.setInterval(
      () => tick(Math.max(0, Math.ceil((at - serverTime()) / 1000))),
      125,
    );
    return () => window.clearInterval(timer);
  }, [at]);
  if (!group) return null;
  const now = serverTime();
  const remaining = at === undefined ? null : Math.max(0, at - now);
  const counting = remaining !== null && remaining <= countdownMs;
  return {
    count: group.count,
    accepting: accepting(group, now),
    counting,
    seconds: remaining !== null ? Math.ceil(remaining / 1000) : null,
    label:
      remaining === null
        ? "Open"
        : remaining === 0
          ? "Starting…"
          : counting
            ? "Starts in " + Math.ceil(remaining / 1000)
            : "Auto in " + clock(remaining, true),
  };
}

export type Group = NonNullable<ReturnType<typeof useLineup>>;

export function GroupStart({
  group,
  id,
  controls = false,
}: {
  group: Group;
  id: BoardId;
  controls?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { connected } = useSession();
  const online = useOnline() && connected;
  const organizer = controls && canStartGroup(id);
  async function begin() {
    if (busy || !online) return;
    setError(false);
    setBusy(true);
    try {
      await startGroup(id);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={"group-start" + (group.counting ? " counting" : "")}
      aria-label="Group start"
    >
      <div>
        <b>
          <Flag /> {group.count}/{groupLimit} crews
        </b>
        <span role="timer">{online ? group.label : "Reconnecting"}</span>
      </div>
      {organizer && !group.counting && (
        <>
          <button
            className="primary full"
            disabled={!group.count || busy || !online}
            onClick={begin}
          >
            {busy ? <LoaderCircle className="spin" /> : <Timer />}
            {group.count
              ? "Start " + countdownMs / 1000 + "s countdown"
              : "Waiting for a crew"}
          </button>
          {error && (
            <p role="alert">
              Couldn’t start the countdown. Reconnect or wait for the automatic
              start.
            </p>
          )}
        </>
      )}
    </section>
  );
}
