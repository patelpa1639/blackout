import { online } from "./connectivity";
import { portable } from "./assets";
import { deployment } from "./deployment";
import { useSyncExternalStore } from "react";
import { ConvexClient } from "convex/browser";
import { ConvexError } from "convex/values";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  type District,
  type Incident,
  type Scenario,
  isIncident,
  isScenario,
  limitMs,
} from "../game/catalog";
import {
  begin,
  elapsed,
  expire,
  finished,
  inspect,
  pendingActions,
  rewind,
  settle,
  submit,
  timeline,
  type Shift,
  type Responder,
  type CallType,
  type Mode,
} from "../game/engine";
import {
  gathering,
  isBlackout,
  type Blackout,
  type Board,
  type BoardId,
} from "../game/blackouts";
import { challenge, echo, type Race } from "../game/recording";
import { guideCheckpoint, loadLesson, type Lesson } from "../game/lesson";
import type { LiveBoard } from "../game/wall";
import {
  callHash,
  choose,
  flip,
  initial,
  type Progress,
  orderInvite,
  parseSailing,
  parseOrderInvite,
  parseShipment,
  sailingName,
} from "../game/shipment";
import { callCount, mirror, type Choice } from "../game/calls";
import { readVoteRoute, voteHash, type VoteRoute } from "./calls/routing";
import { read, write, recordBest, sessionKey } from "./storage";
import {
  loadSolo,
  parentHash,
  restoreParent,
  saveParent,
  soloHash,
} from "./solo";
// Once the landing page is interactive, starting a solo incident must not
// need another connection or an installed offline copy.
import { check } from "../lab/check";

type RoomId = Id<"shifts">;
type FeedId = Id<"feeds">;
type Source = "room" | "solo";
type Snapshot = {
  id: RoomId | null;
  watchId: FeedId | null;
  review: { id: RoomId | FeedId; position: number } | null;
  lesson: Lesson | null;
  film: { mode: "intro" | "demo"; seed: number | null; play: boolean } | null;
  opening: number | null;
  call: { seed: number; visit: number } | null;
  vote: VoteRoute | null;
  state: Shift | null;
  loading: boolean;
  pendingPage: "demo" | "wall" | null;
  connected: boolean;
  error: string;
  seat: number;
  roster: Responder[];
  source: Source;
  race: Race | null;
  rivalRoom: RoomId | null;
  previous: string | null;
  challengeId: RoomId | null;
  challengeState: Shift | null;
  campaign: Incident | null;
  puzzle: Blackout | null;
  boardId: BoardId | null;
  board: Board | null;
  wall: LiveBoard | null;
};
const { endpoint, sharedAvailable, trialBase, localServer } = deployment(
  portable ? undefined : import.meta.env.VITE_CONVEX_URL,
  portable ? undefined : import.meta.env.VITE_CONVEX_SITE_URL,
  location.hostname,
);
export { sharedAvailable, localServer, trialBase };
let convex: ConvexClient | undefined;
function client() {
  if (!sharedAvailable)
    throw new Error("Shared rooms need a Convex connection.");
  return (convex ??= new ConvexClient(endpoint!, {
    unsavedChangesWarning: false,
  }));
}
export { client as liveClient };
const empty: Snapshot = {
  id: null,
  watchId: null,
  review: null,
  lesson: null,
  film: null,
  opening: null,
  call: null,
  vote: null,
  state: null,
  loading: false,
  pendingPage: null,
  connected: true,
  error: "",
  seat: 0,
  roster: [],
  source: "room",
  race: null,
  rivalRoom: null,
  previous: null,
  challengeId: null,
  challengeState: null,
  campaign: null,
  puzzle: null,
  boardId: null,
  board: null,
  wall: null,
};
const listeners = new Set<() => void>();
let view = empty,
  epoch = 0,
  offset = 0;
const stops: Array<() => void> = [];
function emit(values: Partial<Snapshot>) {
  view = { ...view, ...values };
  for (const fn of listeners) fn();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useSession() {
  return useSyncExternalStore(subscribe, () => view);
}
export const serverTime = () => Date.now() + offset;
function reset() {
  epoch++;
  while (stops.length) stops.pop()!();
  offset = 0;
  view = empty;
  return epoch;
}
function timeout<T>(promise: Promise<T>, ms = 8000) {
  let token: number;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      token = window.setTimeout(
        () => reject(Error("The room did not respond.")),
        ms,
      );
    }),
  ]).finally(() => window.clearTimeout(token));
}
const validId = (id: string): id is RoomId => /^[a-z0-9]{24,48}$/.test(id);
function baseUrl() {
  if (portable) return "";
  return location.origin + location.pathname;
}
export function link(kind: "room" | "challenge", id: RoomId) {
  return baseUrl() + "#" + kind + "/" + id;
}
function address(hash = "") {
  // A fragment must resolve against this document, even when the browser
  // would resolve relative links against an embedding page instead.
  const url =
    !hash || hash.startsWith("#") ? location.href.split("#")[0] + hash : hash;
  history.replaceState(null, "", url);
}
function setError(error: unknown) {
  emit({
    loading: false,
    error:
      error instanceof ConvexError
        ? String(error.data)
        : "We couldn’t reach this room. Check the link or try a solo drill.",
  });
}
export function leave() {
  reset();
  address();
  emit(empty);
}
export function clearError() {
  emit({ error: "" });
}
function watchConnection(e: number) {
  const c = client();
  emit({ connected: c.connectionState().isWebSocketConnected });
  stops.push(
    c.subscribeToConnectionState(({ isWebSocketConnected }) => {
      if (e === epoch && isWebSocketConnected !== view.connected)
        emit({ connected: isWebSocketConnected });
    }),
  );
}
function watchBoard(id: BoardId, e: number, landing = false) {
  if (e !== epoch) return;
  emit({ boardId: id });
  if (landing) watchConnection(e);
  const fail = () => {
    if (e !== epoch) return;
    if (landing)
      setError(
        new ConvexError("This challenge is unavailable or has expired."),
      );
    else emit({ board: null });
  };
  const timer = window.setTimeout(() => {
    if (landing && e === epoch && view.loading) fail();
  }, 8000);
  let calibrated = false;
  stops.push(
    () => clearTimeout(timer),
    client().onUpdate(
      api.boards.watch,
      { id },
      (board) => {
        if (e !== epoch) return;
        clearTimeout(timer);
        if (!board) {
          fail();
          return;
        }
        // Players already calibrated their clock when joining a room. The
        // organizer and new visitors may still be looking at the landing page.
        if (landing && !calibrated && gathering(board)) {
          calibrated = true;
          const sent = Date.now();
          void timeout(client().mutation(api.boards.tune, { id })).then(
            (now) => {
              if (now && e === epoch)
                offset = Math.round(now - (sent + Date.now()) / 2);
            },
            () => {
              calibrated = false;
            },
          );
        }
        emit({
          board,
          ...(landing
            ? { loading: false, puzzle: board.incident, error: "" }
            : {}),
        });
      },
      fail,
    ),
  );
}
export function puzzleLink(incident: Blackout, boardId?: BoardId | null) {
  return baseUrl() + (boardId ? "#board/" + boardId : "#puzzle/" + incident);
}
export function wallLink(id: BoardId) {
  return baseUrl() + "#wall/" + id;
}
async function watchRace(id: BoardId, e: number) {
  const c = client();
  const requestTime = Date.now();
  const now = await timeout(c.mutation(api.boards.tune, { id }));
  if (e !== epoch) return;
  const fail = () => {
    if (e !== epoch) return;
    emit({ wall: null });
    setError(new ConvexError("This race board is unavailable or has expired."));
  };
  if (!now) return fail();
  offset = Math.round(now - (requestTime + Date.now()) / 2);
  emit({ boardId: id });
  watchConnection(e);
  const cancel = window.setTimeout(() => {
    if (e === epoch && view.loading) fail();
  }, 10000);
  stops.push(
    () => clearTimeout(cancel),
    c.onUpdate(
      api.boards.wall,
      { id },
      (wall) => {
        if (e !== epoch) return;
        clearTimeout(cancel);
        if (!wall) return fail();
        emit({ wall, loading: false, error: "" });
      },
      fail,
    ),
  );
}
export function openDaily() {
  if (view.loading) return;
  address("#daily");
  void loadHash();
}
export function canStartGroup(id: BoardId) {
  return !!read("organizer:" + id, true);
}
export async function startGroup(id: BoardId) {
  const startKey = read("organizer:" + id, true);
  if (!startKey || !online() || !view.connected)
    throw Error("Race control is unavailable.");
  await timeout(client().mutation(api.boards.countdown, { id, startKey }));
}
export async function createPuzzle(
  incident: Blackout,
  kind: "standard" | "local" | "group" = "standard",
) {
  if (view.loading) return;
  const e = reset();
  emit({ loading: true, puzzle: incident });
  if (kind === "local" || !sharedAvailable || !online()) {
    address("#puzzle/" + incident);
    emit({ loading: false });
    return;
  }
  try {
    const startKey = kind === "group" ? crypto.randomUUID() : undefined;
    const id = await timeout(
      client().mutation(api.boards.create, { incident, startKey }),
    );
    if (e !== epoch) return;
    if (startKey) write("organizer:" + id, startKey, true);
    address("#board/" + id);
    watchBoard(id, e, true);
  } catch (error) {
    if (e === epoch) setError(error);
  }
}
function onState(state: Shift) {
  if (state.contest && view.source === "room" && !view.boardId)
    watchBoard(state.contest.id, epoch);
  if (view.seat >= 0) recordBest(state);
  const step = state.rewind?.lesson;
  emit({
    state,
    loading: false,
    error: "",
    ...(step !== undefined
      ? { previous: "#demo/" + state.incident + "?step=" + step }
      : {}),
  });
}
function follow(
  target: { id: RoomId; seat: number } | { watchId: FeedId },
  when: number,
  requestTime: number,
  e: number,
) {
  if (e !== epoch) return;
  const c = client();
  const id = "id" in target ? target.id : target.watchId;
  offset = Math.round(when - (requestTime + Date.now()) / 2);
  emit({
    ...("id" in target
      ? { ...target, previous: read("from:" + id, true) }
      : { ...target, seat: -1 }),
  });
  watchConnection(e);
  const fail = (error: Error) => {
    if (epoch === e) setError(error);
  };
  const cancel = window.setTimeout(() => {
    if (epoch === e && view.loading) setError(null);
  }, 10000);
  stops.push(
    () => clearTimeout(cancel),
    c.onUpdate(
      api.shifts.watch,
      { id },
      (s) => {
        if (e !== epoch) return;
        clearTimeout(cancel);
        if (!s) {
          setError(null);
          return;
        }
        onState(s);
      },
      fail,
    ),
    c.onUpdate(
      api.shifts.roster,
      { id },
      (roster) => {
        if (e === epoch) emit({ roster });
      },
      fail,
    ),
  );
}
async function resolveSolo(s: Shift, e: number) {
  if (e !== epoch) return;
  const report = await check(s.incident, pendingActions(s));
  if (e !== epoch) return;
  updateSolo(settle(s, s.turns.length, report, "local", Date.now()));
}
function updateSolo(state: Shift) {
  write("solo", JSON.stringify(state), true);
  onState(state);
}
function startSolo(state: Shift, e: number) {
  address(soloHash(view.race?.name === "Echo"));
  emit({
    source: "solo",
    previous:
      state.rewind && state.rewind.lesson === undefined ? parentHash() : null,
    roster: [{ seat: 0, focus: null, at: Date.now() }],
  });
  updateSolo(expire(state, Date.now()));
  if (state.phase === "checking")
    void resolveSolo(state, e).catch((err) => {
      if (e === epoch) setError(err);
    });
  const timer = window.setInterval(() => {
    const s = view.state;
    if (s && s.phase === "live" && elapsed(s, Date.now()) >= limitMs)
      updateSolo(expire(s, Date.now()));
  }, 250);
  stops.push(() => clearInterval(timer));
}
export function openLesson(incident: Scenario = "replica", step?: number) {
  if (view.loading) return;
  address("#demo/" + incident + (step === undefined ? "" : "?step=" + step));
  void loadHash();
}
// Menu play samples the deck uniformly. A shared URL always names one
// specific shipment, so a friend can play through exactly the same clues.
function drawOrder() {
  return crypto.getRandomValues(new Uint8Array(1))[0] % callCount;
}
export function openCall(seed = drawOrder(), first?: Choice) {
  if (view.loading) return;
  const order = initial(seed);
  launchOrder(first === undefined ? order : choose(order, first));
}
// After a complete pair, deal a new set of clues. Neither order can
// repeat either of the last two, even if the player was perfect.
export function dealNextPair(seed: number) {
  const deck = Array.from({ length: callCount }, (_, i) => i).filter(
    (n) => n !== seed && n !== mirror(seed),
  );
  openCall(deck[Math.floor(Math.random() * deck.length)]);
}
export function flipOrder(completed: Progress) {
  if (!view.loading) launchOrder(flip(completed));
}
function launchOrder(progress: Progress) {
  write("calls", JSON.stringify(progress), true);
  address(callHash(progress.seed));
  void loadHash();
}
export function allModes() {
  address("#menu");
  void loadHash();
}
export function showFilm(full = false) {
  address(baseUrl() + (full && !portable ? "#film/demo" : "#film"));
  void loadHash();
}
// This transition follows a deliberate Play tap. Pasting or refreshing
// the same link preserves the mystery and always starts paused.
export function playIntro(seed: number) {
  reset();
  address("#film/" + sailingName(seed));
  emit({ film: { mode: "intro", seed, play: true } });
}
export function exitFilm() {
  const seed = view.film?.seed;
  if (seed == null) return leave();
  address("#start/" + sailingName(seed));
  void loadHash();
}
export function callLink(seed: number) {
  return baseUrl() + orderInvite(seed);
}
export function openVote(screen: VoteRoute["screen"], code?: string) {
  if (view.loading) return;
  // A screen may be projected. Leave the incoming page's query behind,
  // including when a viewer converts a pasted host URL to a voting link.
  address(baseUrl() + voteHash(screen, code));
  void loadHash();
}
export function voteLink(code: string) {
  return baseUrl() + voteHash("vote", code);
}
export function lessonLink(incident: Scenario, step?: number) {
  return (
    baseUrl() +
    "#demo/" +
    incident +
    (step === undefined ? "" : "?step=" + step)
  );
}
// Use only the handle a viewer already has. Never add the separate rival
// room, referral tags or a seat credential to a replay link.
export function reviewLink(
  id: RoomId | FeedId,
  position: number,
  race: Race | null,
) {
  return (
    baseUrl() +
    "#review/" +
    id +
    "?event=" +
    (position + 1) +
    (race?.name === "Echo" ? "&echo" : "")
  );
}
export function takeOver(step: number) {
  const example = view.lesson?.state;
  if (!example) return;
  const base = guideCheckpoint(example, step);
  if (!base) return;
  startSolo(
    { ...begin(example.incident, "practice", Date.now()), rewind: base },
    reset(),
  );
}
export async function takeOverTogether(step: number, signal: AbortSignal) {
  const example = view.lesson?.state;
  if (!example || signal.aborted) return;
  if (!online() || !sharedAvailable) throw Error("Connect to start a crew.");
  const guard = epoch;
  const requestTime = Date.now();
  const result = await timeout(
    client().action(api.guide.assemble, {
      incident: example.incident,
      step,
      key: sessionKey(),
    }),
  );
  // A slow reply must not take the player out of a different guide or a
  // solo attempt they started after dismissing the dialog.
  if (guard !== epoch || signal.aborted) return;
  const e = reset();
  emit({ loading: true });
  address("#room/" + result.id);
  follow({ id: result.id, seat: 0 }, result.now, requestTime, e);
}
// The parent link stays in this tab, never in a shared room or invite URL.
export async function practiceFrom(index: number) {
  const { state, source } = view;
  const id = view.id ?? view.watchId ?? view.review?.id;
  const originalHash = location.hash;
  const guard = epoch;
  if (!state || view.loading) return false;
  if (source === "solo") {
    const copy = rewind(state, index, Date.now());
    if (!copy) return false;
    saveParent(state, view.race?.name === "Echo");
    const e = reset();
    startSolo(copy, e);
    return true;
  }
  if (!id) return false;
  const requestTime = Date.now();
  const result = await timeout(
    client().mutation(api.shifts.branch, { id, index, key: sessionKey() }),
  );
  if (guard !== epoch) return false;
  const e = reset();
  write("from:" + result.id, originalHash, true);
  emit({ loading: true });
  address("#room/" + result.id);
  follow({ id: result.id, seat: 0 }, result.now, requestTime, e);
  return true;
}
export function previousResults() {
  const { previous, state, source } = view;
  if (!previous || !state?.rewind || !finished(state)) return;
  if (
    source === "solo" &&
    state.rewind.lesson === undefined &&
    !restoreParent()
  )
    return;
  address(previous);
  void loadHash();
}

export async function start(
  incident: Scenario,
  mode: Mode,
  rival: "echo" | "friend" | null = null,
  solo = false,
  boardId?: BoardId,
  waiting = false,
) {
  if (view.loading) return;
  const challengeId =
    rival === "friend" ? (view.challengeId ?? view.rivalRoom) : null;
  const race =
    mode === "practice"
      ? null
      : rival === "echo" && isIncident(incident)
        ? echo(incident)
        : rival === "friend"
          ? view.challengeState
            ? challenge(view.challengeState)
            : view.race
          : null;
  const e = reset();
  emit({ loading: true, race, rivalRoom: challengeId });
  try {
    if (
      !solo &&
      sharedAvailable &&
      !online() &&
      (boardId || challengeId || waiting)
    ) {
      throw new ConvexError(
        "Connect before you join a shared game. Solo runs do not affect standings.",
      );
    }
    if (solo || !sharedAvailable || !online()) {
      startSolo(begin(incident, mode, Date.now()), e);
      return;
    }
    const requestTime = Date.now();
    const result = await timeout(
      boardId && mode === "timed" && isBlackout(incident)
        ? client().mutation(api.shifts.compete, {
            id: boardId,
            waiting,
            key: sessionKey(),
          })
        : client().mutation(api.shifts.create, {
            incident,
            mode,
            waiting,
            key: sessionKey(),
          }),
    );
    if (e !== epoch) return;
    address(
      "#room/" +
        result.id +
        (rival === "echo"
          ? "?echo"
          : challengeId
            ? "?beat=" + challengeId
            : ""),
    );
    follow({ id: result.id, seat: 0 }, result.now, requestTime, e);
  } catch (error) {
    if (e === epoch) setError(error);
  }
}
async function loadHash() {
  const e = reset();
  const [route, query] = location.hash.slice(1).split("?");
  if (route === "menu") {
    emit(empty);
    return;
  }
  const filmSeed = route.startsWith("film/")
    ? parseSailing(route.slice(5))
    : null;
  if (route === "film" || route === "film/demo" || filmSeed !== null) {
    emit({
      film: {
        mode: route === "film/demo" && !portable ? "demo" : "intro",
        seed: filmSeed,
        play: false,
      },
    });
    return;
  }
  if (!route || route === "start" || route.startsWith("start/")) {
    const named = route.startsWith("start/")
      ? parseSailing(route.slice(6))
      : null;
    emit({ opening: named ?? drawOrder() });
    return;
  }
  const [kind, id] = route.split("/");
  const vote = readVoteRoute(route);
  if (vote) {
    emit({ vote });
    return;
  }
  const fresh = parseOrderInvite(route);
  if (fresh !== null) {
    write("calls", "", true);
    address(baseUrl() + callHash(fresh));
  }
  const seed = fresh ?? parseShipment(route);
  if (seed !== null) {
    emit({ call: { seed, visit: e } });
    return;
  }
  const params = new URLSearchParams(query);
  emit({
    loading: true,
    pendingPage: kind === "demo" || kind === "wall" ? kind : null,
  });
  try {
    const example = id || "replica";
    if (kind === "demo" && isScenario(example)) {
      const lesson = await loadLesson(example, params.get("step"));
      if (e === epoch) emit({ loading: false, lesson });
      return;
    }
    if (kind === "solo") {
      const state = loadSolo();
      if (!state) {
        leave();
        return;
      }
      if (params.has("echo") && isIncident(state.incident))
        emit({ race: echo(state.incident) });
      startSolo(state, e);
      return;
    }
    if (kind === "puzzle" && isBlackout(id)) {
      emit({ loading: false, puzzle: id });
      return;
    }
    if (kind === "play" && isIncident(id)) {
      emit({ loading: false, campaign: id });
      return;
    }
    if (!online())
      throw new ConvexError(
        "This link needs a connection. You can still play solo.",
      );
    if (route === "daily" && sharedAvailable) {
      const current = await timeout(client().mutation(api.boards.daily, {}));
      watchBoard(current, e, true);
      return;
    }
    if (!validId(id ?? "") || !sharedAvailable) {
      setError(null);
      return;
    }
    if (kind === "board") {
      watchBoard(id as BoardId, e, true);
      return;
    }
    if (kind === "wall") {
      await watchRace(id as BoardId, e);
      return;
    }
    // Completed histories are immutable. This route reads one snapshot and
    // never tries to join a seat or record a personal best, even in the tab
    // that ran the original incident.
    if (kind === "review") {
      const handle = id as RoomId | FeedId;
      const state = await timeout(
        client().query(api.shifts.watch, { id: handle }),
      );
      if (e !== epoch) return;
      if (!state || !finished(state)) {
        setError(
          new ConvexError(
            "This replay is unavailable. Only completed incidents have a replay.",
          ),
        );
        return;
      }
      const event = params.get("event") ?? "1";
      const position =
        /^[1-9]\d{0,2}$/.test(event) && Number(event) <= timeline(state).length
          ? Number(event) - 1
          : 0;
      emit({
        review: { id: handle, position },
        seat: -1,
        race:
          params.has("echo") &&
          state.mode === "timed" &&
          isIncident(state.incident)
            ? echo(state.incident)
            : null,
      });
      onState(state);
      return;
    }
    if (kind === "watch") {
      const watchId = id as FeedId;
      const requestTime = Date.now();
      const now = await timeout(
        client().mutation(api.shifts.tuneIn, { id: watchId }),
      );
      if (e !== epoch) return;
      if (!now) {
        setError(null);
        return;
      }
      follow({ watchId }, now, requestTime, e);
      if (params.has("echo")) {
        const state = await timeout(
          client().query(api.shifts.watch, { id: watchId }),
        );
        if (
          e === epoch &&
          state?.mode === "timed" &&
          isIncident(state.incident)
        )
          emit({ race: echo(state.incident) });
      }
      return;
    }
    const room = id as RoomId;
    if (kind === "challenge") {
      const state = await timeout(
        client().query(api.shifts.watch, { id: room }),
      );
      if (e !== epoch) return;
      if (!state || state.mode !== "timed" || state.phase !== "won") {
        setError(null);
        return;
      }
      emit({ loading: false, challengeId: room, challengeState: state });
      return;
    }
    if (kind !== "room") {
      setError(null);
      return;
    }
    const requestTime = Date.now();
    const response = await timeout(
      client().mutation(api.shifts.join, { id: room, key: sessionKey() }),
    );
    if (e !== epoch) return;
    if (!response) {
      setError(null);
      return;
    }
    follow({ id: room, seat: response.seat }, response.now, requestTime, e);
    const other = params.get("beat") ?? "";
    if (params.has("echo") || validId(other)) {
      const state = await timeout(
        client().query(api.shifts.watch, { id: room }),
      );
      if (e !== epoch || !state || state.mode !== "timed" || state.contest)
        return;
      if (params.has("echo") && isIncident(state.incident))
        emit({ race: echo(state.incident) });
      else if (validId(other)) {
        const target = await timeout(
          client().query(api.shifts.watch, { id: other }),
        );
        if (
          e === epoch &&
          target?.incident === state.incident &&
          target.phase === "won" &&
          target.mode === "timed"
        )
          emit({ race: challenge(target), rivalRoom: other });
      }
    }
  } catch (error) {
    if (e === epoch) setError(error);
  }
}
// Rebuild an invitation from known state. Drop all incidental page parameters.
export function feedLink(id: FeedId, race: Race | null) {
  return baseUrl() + "#watch/" + id + (race?.name === "Echo" ? "?echo" : "");
}
export async function openFeed() {
  const { id, race, seat, connected } = view;
  if (!id || !connected || seat < 0) throw Error("No active seat.");
  const feed = await timeout(
    client().mutation(api.shifts.openFeed, { id, key: sessionKey() }),
  );
  return feedLink(feed, race);
}
export function invitation(
  id: RoomId,
  race: Race | null,
  rival: RoomId | null,
) {
  return (
    link("room", id) +
    (race?.name === "Echo" ? "?echo" : rival ? "?beat=" + rival : "")
  );
}
export async function crewAction(ready: boolean | null) {
  const { id, state, seat, connected } = view;
  if (!id || state?.phase !== "waiting" || seat < 0 || !connected) return false;
  const identity = { id, key: sessionKey() };
  try {
    return await timeout(
      ready === null
        ? client().mutation(api.shifts.launch, identity)
        : client().mutation(api.shifts.signalReady, { ...identity, ready }),
    );
  } catch (error) {
    if (error instanceof ConvexError) throw new Error(String(error.data));
    throw error;
  }
}
export async function signalCrew(
  node: District,
  revision: number,
  kind: CallType | null,
) {
  const { id, seat, connected, state } = view;
  if (
    !id ||
    seat < 0 ||
    !connected ||
    state?.phase !== "live" ||
    revision !== state.turns.length
  )
    return false;
  return timeout(
    client().mutation(api.shifts.signal, {
      id,
      key: sessionKey(),
      revision,
      node,
      kind,
    }),
  );
}
export async function send(
  kind: "look" | "act",
  node: District,
  revision: number,
) {
  const { state, id, source, seat, connected } = view;
  if (
    !state ||
    finished(state) ||
    state.phase !== "live" ||
    seat < 0 ||
    revision !== state.turns.length ||
    !connected
  )
    return false;
  if (source === "solo") {
    const next = (kind === "look" ? inspect : submit)(
      state,
      node,
      seat,
      revision,
      Date.now(),
    );
    updateSolo(next);
    if (next.phase === "checking") await resolveSolo(next, epoch);
    return true;
  }
  if (!id) return false;
  return timeout(
    client().mutation(api.shifts[kind], {
      id,
      node,
      key: sessionKey(),
      revision,
    }),
  );
}
// A cold start can fail before there is any playable UI. Consume invitations
// and open live subscriptions only after the page is ready to render.
export function startRouting() {
  window.addEventListener("hashchange", loadHash);
  void loadHash();
}
