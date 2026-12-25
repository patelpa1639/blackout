import { useEffect, useRef, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import {
  audienceLimit,
  isCode,
  isOpen,
  validBallots,
  type AudienceView,
  type Pace,
  type Vote,
} from "../../game/audience";
import type { Choice } from "../../game/calls";
import { liveClient, openVote } from "../session";
import { read, write } from "../storage";
import { useOnline } from "../connectivity";

const f = api.votes;
type Raw = NonNullable<FunctionReturnType<typeof f.watch>>;
type Count = NonNullable<FunctionReturnType<typeof f.participation>>;
type Role = FunctionReturnType<typeof f.join>["role"];

function view(data: Raw): AudienceView {
  return {
    ...data,
    history: data.history.map(({ test, totals }) => {
      const [a, b] = test.results;
      return { test: { ...test, results: [a, b] }, totals };
    }),
  };
}
function keyFor(code: string, host: boolean) {
  const name = (host ? "vote-owner-" : "ballot-") + code;
  const known = read(name, true);
  if (known && /^[a-f0-9-]{36}$/.test(known)) return known;
  if (host) return null;
  const key = crypto.randomUUID();
  write(name, key, true);
  return key;
}
function humanError(err: unknown, message: string) {
  return err instanceof ConvexError && typeof err.data === "string"
    ? err.data
    : message;
}

// The invitation is reusable, but the control to re-enter a room is shown
// only when the server still recognizes the host key held by this tab.
const lastHost = "last-vote-room";
export function useLastHost(enabled: boolean) {
  const [recent, offer] = useState<string | null>(null);
  useEffect(() => {
    const code = read(lastHost, true);
    if (!enabled || !code || !isCode(code)) return;
    const key = keyFor(code, true);
    if (!key) return;
    return liveClient().onUpdate(
      f.mine,
      { code, key },
      (entry) => offer(entry?.host ? code : null),
      () => offer(null),
    ).unsubscribe;
  }, [enabled]);
  return enabled ? recent : null;
}

export function useCreateRoom() {
  const [error, setError] = useState("");
  const [creating, pending] = useState(false);
  const token = useRef<string | null>(null);
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  async function create(seconds: Pace, rehearsal = false) {
    if (creating) return;
    if (rehearsal) {
      try {
        // The two same-origin clients share this tab, never URL credentials.
        const check = "blackout:v2:check-room";
        sessionStorage.setItem(check, "1");
        sessionStorage.removeItem(check);
      } catch {
        setError(
          "Rehearsal needs tab storage. You can still play a solo order.",
        );
        return;
      }
    }
    const key = (token.current ??= crypto.randomUUID());
    const request = ++attempt.current;
    pending(true);
    setError("");
    const timeout = window.setTimeout(() => {
      if (attempt.current === request) {
        attempt.current++;
        setError(
          "The room didn’t open in time. Check your connection and try again.",
        );
        pending(false);
      }
    }, 10000);
    try {
      const { code } = await liveClient().mutation(f.create, { seconds, key });
      if (attempt.current !== request) return;
      write("vote-owner-" + code, key, true);
      if (rehearsal) write("rehearsal-" + code, "yes", true);
      else write(lastHost, code, true);
      openVote(rehearsal ? "rehearse" : "host", code);
    } catch (e) {
      if (attempt.current === request) {
        setError(
          humanError(
            e,
            "Couldn’t open a room. Check the connection and try again.",
          ),
        );
        pending(false);
      }
    } finally {
      window.clearTimeout(timeout);
    }
  }
  return { error, creating, create };
}

type Join = { role: Role; offset: number };
export function useVoteRoom(code: string, host: boolean, rehearsal = false) {
  const [key] = useState(() => keyFor(code, host));
  const [identity, identify] = useState<Join | null>(null);
  const [board, show] = useState<AudienceView | null>(null);
  const [count, participation] = useState<Count | null>(null);
  const [votes, own] = useState<Vote[] | null>(null);
  const [connected, connect] = useState(false);
  const [issue, report] = useState("");
  const [expired, close] = useState(false);
  const [retry, again] = useState(0);
  const [busy, wait] = useState(false);
  const [notice, notify] = useState("");
  const active = useRef(0);
  const reentered = useRef(-1);
  const network = useOnline();

  useEffect(() => {
    if (!key) return;
    const c = liveClient();
    const person = { code, key };
    let alive = true;
    const pending = new Set(["watch", "participation", "mine"]);
    const stops: Array<() => void> = [];
    const slow = window.setTimeout(() => {
      if (alive && pending.size)
        report("No reply from the room. Check your connection and try again.");
    }, 10000);
    function arrived(feed: string) {
      if (pending.delete(feed) && !pending.size) {
        window.clearTimeout(slow);
        report("");
      }
    }
    function fail(error: unknown) {
      window.clearTimeout(slow);
      if (alive)
        report(
          humanError(
            error,
            "Couldn’t reach the vote. Check your connection and try again.",
          ),
        );
    }
    function ended() {
      if (!alive) return;
      window.clearTimeout(slow);
      if (host && read(lastHost, true) === code) write(lastHost, "", true);
      close(true);
    }
    const start = Date.now();
    connect(c.connectionState().isWebSocketConnected);
    const unsubscribe = c.subscribeToConnectionState((info) => {
      if (alive) connect(info.isWebSocketConnected);
    });
    c.mutation(f.join, person)
      .then(async ({ role, now }) => {
        if (!alive) return;
        const end = Date.now();
        const offset = now - Math.round((end + start) / 2);
        if (host && role !== "host") {
          ended();
          return;
        }
        identify({ role, offset });
        report("");
        if (role !== "player") arrived("mine");
        stops.push(
          c.onUpdate(
            f.watch,
            { code },
            (data) => {
              if (!alive) return;
              if (!data) {
                ended();
                return;
              }
              arrived("watch");
              if (host && !rehearsal) {
                if (data.phase !== "complete") write(lastHost, code, true);
                else if (read(lastHost, true) === code)
                  write(lastHost, "", true);
              }
              show(view(data));
            },
            fail,
          ).unsubscribe,
        );
        stops.push(
          c.onUpdate(
            f.participation,
            { code },
            (data) => {
              if (!data) {
                ended();
                return;
              }
              if (alive) {
                arrived("participation");
                participation(data);
              }
            },
            fail,
          ).unsubscribe,
        );
        if (role === "player")
          stops.push(
            c.onUpdate(
              f.mine,
              person,
              (data) => {
                if (!alive) return;
                if (!data?.votes || !validBallots(data.votes)) {
                  ended();
                  return;
                }
                arrived("mine");
                own(data.votes);
              },
              fail,
            ).unsubscribe,
          );
        // An initial join may have spent most of its time waiting for a
        // socket. A second idempotent sample uses the established connection.
        if (end - start > 1000) {
          const t = Date.now();
          const extra = await c.mutation(f.join, person).catch(() => null);
          const u = Date.now();
          if (alive && extra?.role === role && u - t < end - start)
            identify({ role, offset: extra.now - Math.round((t + u) / 2) });
        }
      })
      .catch(fail);
    return () => {
      alive = false;
      active.current++;
      window.clearTimeout(slow);
      unsubscribe();
      stops.forEach((stop) => stop());
    };
  }, [code, host, key, retry, rehearsal]);
  useEffect(() => {
    active.current++;
    notify("");
    wait(false);
  }, [board?.revision]);
  useEffect(() => {
    // A viewer who arrived at the score screen can take an available
    // voting seat when the host starts a rematch.
    if (
      identity?.role === "audience" &&
      board?.phase === "lobby" &&
      board.revision > reentered.current &&
      count?.revision === board.revision &&
      count.joined < audienceLimit
    ) {
      reentered.current = board.revision;
      again((value) => value + 1);
    }
  }, [identity?.role, board?.phase, board?.revision, count]);

  function reconnect() {
    show(null);
    identify(null);
    own(null);
    participation(null);
    report("");
    close(false);
    wait(false);
    again((r) => r + 1);
  }
  const ready = connected && network;
  async function send(action: "advance" | "end" | "rematch" | Choice) {
    if (!key || !board || !ready || busy || !identity) return;
    const { revision } = board;
    const id = ++active.current;
    const person = { code, key };
    wait(true);
    notify("");
    const timeout = window.setTimeout(() => {
      if (id === active.current) {
        wait(false);
        notify(
          "Waiting for the server. Check the latest vote before retrying.",
        );
      }
    }, 8500);
    try {
      const c = liveClient();
      if (action === "end") {
        await c.mutation(f.close, person);
        if (active.current === id) close(true);
        return;
      }
      const ok =
        action === "rematch"
          ? await c.mutation(f.rematch, { ...person, revision })
          : action === "advance"
            ? await c.mutation(f.proceed, { ...person, revision })
            : await c.mutation(f.cast, { ...person, revision, pick: action });
      if (!ok && active.current === id)
        notify("This round has already moved on or your vote is locked.");
    } catch (e) {
      if (active.current === id)
        notify(
          humanError(
            e,
            "The server didn’t confirm that action. Check the screen before trying again.",
          ),
        );
    } finally {
      window.clearTimeout(timeout);
      if (active.current === id) wait(false);
    }
  }
  const seat = identity?.role;
  const turn = board?.turn ?? 0;
  const vote = votes?.[turn] ?? null;
  const voted =
    board && isOpen(board.phase) ? (vote?.[board.phase] ?? null) : null;
  const hasKey = !!key;
  const controls = {
    canVote: !!(
      vote &&
      seat === "player" &&
      board &&
      isOpen(board.phase) &&
      voted === null &&
      ready &&
      !busy
    ),
    host: seat === "host",
    readonly: seat === "audience",
    ready,
    busy,
    choose: (n: Choice) => send(n),
    advance: () => send("advance"),
    rematch: () => send("rematch"),
    erase: () => send("end"),
    reconnect,
  };
  return {
    board,
    count: count && board?.revision === count.revision ? count : null,
    identity,
    hasKey,
    issue,
    expired,
    notice,
    votes,
    vote,
    controls,
  };
}
