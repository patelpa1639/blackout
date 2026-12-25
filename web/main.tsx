import { practice } from "./practice";
import { useOnline } from "./connectivity";
import { portable } from "./assets";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Volume2,
  VolumeX,
  Settings2,
  HelpCircle,
  Users,
  Eye,
  Check,
  ChevronRight,
  Radio,
  LoaderCircle,
  Maximize,
  Minimize,
  ZapOff,
} from "lucide-react";
import "./fonts.css";
import "./style.css";
import "./board.css";
import "./crew.css";
import { CrewRoom } from "./components/Crew";
import { GuidedDrill } from "./components/Lesson";
import { Solo } from "./calls/SoloCall";
import { CallHelp } from "./calls/Stage";
import { VoteRoom } from "./calls/VoteRoom";
import { RaceWall } from "./components/RaceWall";
import { CrewGrid } from "./components/CrewGrid";
import { Signals } from "./components/Signals";
import { Designer, Scoreboard, StandingsButton } from "./components/Board";
import { useDesigner } from "./useDesigner";
import {
  gathering,
  isBlackout,
  type Blackout,
  type BoardId,
} from "../game/blackouts";
import { statusMap } from "./city/signals";
import { callRoute } from "./city/route";
import { City, type Display } from "./city/City";
import {
  useSession,
  startRouting,
  createPuzzle,
  openLesson,
  openCall,
  showFilm,
  openVote,
  allModes,
  leave,
  start,
  send,
  clearError,
  practiceFrom,
  previousResults,
  link,
  invitation,
  reviewLink,
  sharedAvailable,
} from "./session";
import {
  districtIds,
  districts,
  incidentIds,
  briefs,
  callsigns,
  type District,
  type Scenario,
  isIncident,
} from "../game/catalog";
import { finished, timeline, type Shift, type Mode } from "../game/engine";
import { clock } from "./format";
import { Home } from "./components/Home";
import { Opening } from "./components/Opening";
import { Film } from "./components/Film";
import {
  Inspector,
  Outcome,
  Replay,
  Stats,
  RaceBar,
  useElapsed,
  momentText,
} from "./components/Console";
import {
  Settings,
  Share,
  Help,
  Picker,
  Insignia,
  Wordmark,
  Modal,
} from "./components/Common";
import { Proof } from "./components/Proof";
import Report from "./components/Report";
import { CompareRepairs, CompareRace, RivalRadio } from "./components/Review";
import { echo, type Race } from "../game/recording";
import { Voice } from "./components/Voice";
import { read, write } from "./storage";
import { setSound, cue } from "./audio";
import { icons } from "./icons";

type Dialog =
  | "help"
  | "settings"
  | "pick"
  | "crew"
  | "echo"
  | "leave"
  | "invite"
  | "challenge"
  | "share"
  | "proof"
  | "report"
  | "compare"
  | "board"
  | "services"
  | "log"
  | "voice";
function RivalStatus({ state, race }: { state: Shift; race: Race }) {
  return <RivalRadio race={race} time={useElapsed(state)} />;
}
function App() {
  const session = useSession();
  const designer = useDesigner();
  const draft = designer.draft;
  const pendingShare = useRef(false);
  const {
    id,
    watchId,
    state: s,
    loading,
    seat,
    roster,
    connected,
    source,
    error,
    race,
    challengeState,
    campaign,
    puzzle,
    board,
    boardId,
  } = session;
  const [dialog, open] = useState<Dialog | null>(null);
  const [selected, select] = useState<District | null>(null);
  const [sending, lock] = useState(false);
  const [selectedEvent, setReplay] = useState<number | null | undefined>();
  // An explicit null closes a shared replay to its results. Undefined starts
  // on the position from the incoming URL without flashing the final order.
  const replay =
    selectedEvent === undefined
      ? (session.review?.position ?? null)
      : selectedEvent;
  const [audio, listen] = useState(false);
  const [message, notify] = useState("");
  const [intent, setIntent] = useState<{
    id: Scenario;
    mode: Mode;
    rival: "echo" | "friend" | null;
  }>({ id: "checkout", mode: "timed", rival: null });
  const [shortcuts, setShortcuts] = useState(() => read("shortcuts") !== "no");
  const [motion, setMotion] = useState(() =>
    read("motion") !== null
      ? read("motion") === "yes"
      : !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [display, setDisplay] = useState<Display>(
    () => (read("display") as Display) ?? "auto",
  );
  const [full, setFull] = useState(!!document.fullscreenElement);
  const prev = useRef<Shift | null>(null);
  const busy = useRef(false);
  const network = useOnline();
  const home =
    !s &&
    !loading &&
    !draft &&
    !session.lesson &&
    !session.film &&
    !session.wall &&
    !session.call &&
    !session.vote;
  const waiting = s?.phase === "waiting";
  const opening = home && session.opening !== null;
  const ended = !!s && finished(s);
  // Custom cases use Echo as a reference. Keep its decisions hidden until
  // the crew has finished, and never create a leaderboard row for it.
  const opponent = useMemo(
    () =>
      race ??
      (ended && s?.mode === "timed" && isBlackout(s.incident)
        ? echo(s.incident)
        : null),
    [race, ended, s?.mode, s?.incident],
  );
  const frames = s ? timeline(s) : [];
  const position = replay ?? frames.length - 1;
  const event = frames[position];
  const currentTurn =
    replay !== null && event ? event.index : (s?.turns.length ?? 0) - 1;
  const report = s?.turns[currentTurn]?.report;
  const watching = seat < 0;
  const replayId = id ?? watchId ?? session.review?.id;
  const following =
    watching && !selected && !ended && s
      ? roster
          .filter((member) => member.focus && member.at >= s.changedAt)
          .sort((a, b) => b.at - a.at)[0]
      : null;
  const focus =
    replay !== null && event
      ? event.kind === "inspect"
        ? event.discovery.node
        : event.kind === "test"
          ? event.turn.node
          : null
      : (selected ?? following?.focus ?? null);
  const snapshot =
    replay !== null && event
      ? event.at + (event.kind === "test" ? event.turn.penalty : 0)
      : undefined;
  const previous =
    s?.rewind && session.previous
      ? () => {
          clean();
          previousResults();
        }
      : undefined;
  const mystery =
    s &&
    isBlackout(s.incident) &&
    (!ended || (replay !== null && !report?.passed));
  const signals = statusMap(
    report,
    draft,
    mystery && !waiting ? frames.slice(0, position + 1) : null,
    focus,
  );
  if (opening) signals.payments = "down";
  const contest =
    puzzle ?? (s && isBlackout(s.incident) && s.contest ? s.incident : null);
  const canAct = seat >= 0 && connected;
  const visible = !!s && !!report && !loading;
  const close = () => open(null);
  function clean() {
    window.scrollTo(0, 0);
    busy.current = false;
    designer.reset();
    lock(false);
    setReplay(undefined);
    close();
    select(null);
    notify("");
    prev.current = null;
  }
  function menu() {
    pendingShare.current = false;
    clean();
    leave();
  }
  function play(
    id: Scenario,
    mode: Mode = "timed",
    rival: "echo" | "friend" | null = null,
    solo = false,
    contestId?: BoardId,
    together = false,
  ) {
    clean();
    setIntent({ id, mode, rival });
    void start(id, mode, rival, solo, contestId, together);
  }
  async function fork(index: number) {
    if (busy.current) return;
    busy.current = true;
    lock(true);
    try {
      if (await practiceFrom(index)) clean();
    } catch {
      notify("Couldn’t start practice. Your original replay is intact.");
    } finally {
      busy.current = false;
      lock(false);
    }
  }
  function choose() {
    open("pick");
  }
  function make(code: Blackout, group: boolean) {
    clean();
    setIntent({ id: code, mode: "timed", rival: null });
    pendingShare.current = true;
    void createPuzzle(code, group ? "group" : "standard");
  }
  useEffect(() => {
    if (pendingShare.current && !loading && puzzle && !error) {
      pendingShare.current = false;
      open("board");
    }
  }, [loading, puzzle, error]);
  function launch() {
    if (puzzle)
      play(puzzle, "timed", null, !sharedAvailable, boardId ?? undefined);
    else if (challengeState) play(challengeState.incident, "timed", "friend");
    else play(campaign ?? "checkout");
  }
  function together() {
    if (puzzle) play(puzzle, "timed", null, false, boardId ?? undefined, true);
    else if (challengeState)
      play(challengeState.incident, "timed", "friend", false, undefined, true);
    else if (campaign) play(campaign, "timed", null, false, undefined, true);
    else open("crew");
  }
  function retry() {
    if (!s) return;
    play(
      s.incident,
      s.mode,
      race ? (race.name === "Echo" ? "echo" : "friend") : null,
      source === "solo",
      s.contest?.id,
    );
  }
  function next() {
    if (!s) return;
    if (!isIncident(s.incident)) {
      choose();
      return;
    }
    const n = incidentIds.indexOf(s.incident) + 1;
    if (n === incidentIds.length) choose();
    else
      play(
        incidentIds[n],
        s.mode,
        race?.name === "Echo" ? "echo" : null,
        source === "solo",
      );
  }
  function inspect(node: District) {
    if (!s || ended || !report) return;
    close();
    select(node);
    cue("focus");
    if (canAct && s.phase === "live") {
      void send("look", node, s.turns.length).catch(() =>
        notify("Report opened locally. Crew update failed."),
      );
    }
  }
  async function act(node: District) {
    if (busy.current || !s || !canAct || s.phase !== "live") return;
    busy.current = true;
    lock(true);
    close();
    try {
      const accepted = await send("act", node, s.turns.length);
      if (!accepted) notify("The room changed. Check the latest test.");
    } catch {
      notify("No reply from the room. Check the latest test before retrying.");
    } finally {
      busy.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    if (!s) {
      prev.current = null;
      if (loading) clean();
      return;
    }
    const p = prev.current;
    if (p?.phase === "waiting" && s.phase !== "waiting") {
      window.scrollTo(0, 0);
      close();
    }
    if (s.turns.length && s.turns.length !== (p?.turns.length ?? 0)) {
      const t = s.turns.at(-1)!;
      if (t.node === null && !finished(s)) cue("trip");
      else if (s.phase === "won" && p) cue("restore");
      else if (t.penalty) cue("miss");
      else if (p) cue("focus");
      if (p && s.turns.length > 1 && !finished(s)) select(null);
    }
    if (finished(s) && !finishedOrEmpty(p)) {
      window.scrollTo(0, 0);
      close();
      select(null);
      if (s.phase === "lost") cue("miss");
    }
    prev.current = s;
  }, [s, loading]);
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => notify(""), 4200);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        session.lesson ||
        session.film ||
        session.call ||
        session.vote ||
        session.wall ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        e.isComposing ||
        e.defaultPrevented ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            e.target.matches("input, select, textarea, a"))) ||
        (!shortcuts && e.key !== "Escape") ||
        dialog ||
        error ||
        loading ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key === "?") {
        open("help");
        return;
      }
      if (e.key === "Escape") {
        if (opening) allModes();
        else if (draft || puzzle || campaign) menu();
        else if (replay !== null) setReplay(null);
        else if (selected) select(null);
        else if (s) ended ? menu() : open("leave");
        return;
      }
      if (opening && session.opening !== null && /^[ab12]$/i.test(e.key)) {
        e.preventDefault();
        openCall(session.opening, /^[a1]$/i.test(e.key) ? 0 : 1);
        return;
      }
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        if (home) {
          if (puzzle || campaign || challengeState) launch();
          else openCall(session.opening ?? undefined);
        } else if (selected) void act(selected);
        return;
      }
      if (draft && /^[1-5]$/.test(e.key))
        designer.change(districtIds[Number(e.key) - 1]);
      if (!s || ended || !report) return;
      if (/^[1-5]$/.test(e.key)) {
        // Move keyboard focus with the selection. A following Enter should
        // activate this repair, even after a different button had focus.
        flushSync(() => inspect(districtIds[Number(e.key) - 1]));
        document.querySelector<HTMLButtonElement>(".repair")?.focus();
      }
      if (e.key.toLowerCase() === "v" && canAct) open("voice");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const phase = draft
    ? "design"
    : home
      ? "home"
      : ended
        ? replay !== null
          ? "review"
          : s!.phase
        : "play";
  const joining = loading || (!home && !draft && !report && !waiting);
  const showCrew = visible && source === "room" && !ended;
  function toggleSound() {
    setSound(!audio);
    listen(!audio);
  }
  function fullscreen() {
    void (
      full
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => notify("Fullscreen is unavailable in this window."));
  }
  // The guide mounts its own camera. The audience display needs no 3D
  // context at all. Avoid allocating a temporary city while either loads.
  if (loading && session.pendingPage) {
    return (
      <main className="app">
        <div className="joining" role="status">
          <LoaderCircle className="spin" />
          {session.pendingPage === "demo"
            ? "Opening the guide…"
            : "Connecting to the race…"}
        </div>
      </main>
    );
  }
  const callControls = {
    display,
    motion,
    audio,
    toggleSound,
    full,
    fullscreen,
    shortcuts,
    exit: menu,
  };
  if (session.vote) {
    return <VoteRoom route={session.vote} controls={callControls} />;
  }
  if (session.film) {
    return (
      <Film
        key={session.film.mode + session.film.seed}
        {...session.film}
        online={network && sharedAvailable}
        shortcuts={shortcuts}
      />
    );
  }
  if (session.call) {
    return (
      <Solo
        key={session.call.visit}
        seed={session.call.seed}
        controls={callControls}
        play={() => play("midnight")}
      />
    );
  }
  if (session.wall && boardId) {
    return (
      <RaceWall
        id={boardId}
        wall={session.wall}
        connected={connected && network}
        full={full}
        fullscreen={fullscreen}
        message={message}
        exit={menu}
      />
    );
  }
  if (session.lesson) {
    const { incident } = session.lesson.state;
    return (
      <GuidedDrill
        key={incident + "-" + session.lesson.step}
        lesson={session.lesson}
        display={display}
        motion={motion}
        audio={audio}
        toggleSound={toggleSound}
        exit={menu}
        play={() =>
          play(incident, "timed", isIncident(incident) ? "echo" : null)
        }
      />
    );
  }
  return (
    <div
      className={
        "app " +
        phase +
        (opening ? " first-call" : "") +
        (waiting ? " waiting" : "") +
        (motion ? "" : " no-motion")
      }
    >
      <City
        home={home || waiting}
        spotlight={
          opening ? { district: "payments", label: "Checkout" } : undefined
        }
        delivery={opening ? callRoute(0, false) : undefined}
        report={draft ? designer.preview : report}
        signals={signals}
        designing={!!draft}
        selected={focus}
        onSelect={draft ? designer.change : inspect}
        display={display}
        motion={motion}
        roster={ended ? [] : roster}
        seat={seat}
        interactive={!!draft || (visible && !ended)}
      />
      <header className="header">
        {home ? (
          <div className="brand">
            <Insignia />
            <span>PORT MERIDIAN</span>
          </div>
        ) : (
          <button
            className="back"
            aria-label="Blackout, back to menu"
            onClick={() => (draft || ended || loading ? menu() : open("leave"))}
          >
            <ArrowLeft />
            <Wordmark />
          </button>
        )}
        {visible && <Stats state={s} snapshot={snapshot} />}
        <nav aria-label="Game controls">
          {showCrew && watching && (
            <button
              className="invite spectator"
              aria-label="Watching, open crew activity"
              title="Watching, open crew activity"
              onClick={() => open("log")}
            >
              <Eye /> <b>Watching</b>
            </button>
          )}
          {showCrew && !watching && (
            <button
              className="invite"
              title="Invite crew"
              aria-description="Invite crew members"
              onClick={() => open("invite")}
            >
              <Users /> <b>Invite</b> <span>{roster.length || 1}/4</span>
            </button>
          )}
          {opening && sharedAvailable && network && (
            <button
              className="guide-link join-direct"
              aria-label="Join a vote"
              title="Join a vote"
              onClick={() => openVote("vote")}
            >
              <Users />
              <span>Join a vote</span>
            </button>
          )}
          {home &&
            !opening &&
            sharedAvailable &&
            network &&
            !gathering(board) && (
              <button
                className="guide-link crew-link"
                aria-label="Play together"
                title="Play together"
                onClick={together}
              >
                <Users />
                <span>Play together</span>
              </button>
            )}
          {home && !opening && !puzzle && !campaign && !challengeState && (
            <button
              className="guide-link maker-link"
              aria-label="Break the city"
              title="Break the city"
              onClick={() => designer.show()}
            >
              <ZapOff />
              <span>Break the city</span>
            </button>
          )}
          {home && (
            <button
              className="guide-link"
              aria-label="How to play"
              onClick={() => open("help")}
            >
              <HelpCircle /> <span>How to play</span>
            </button>
          )}
          <button
            aria-label={audio ? "Mute sound" : "Enable sound"}
            title={audio ? "Mute sound" : "Enable sound"}
            className="circle audio"
            onClick={toggleSound}
          >
            {audio ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            aria-label="Settings"
            title="Settings"
            className="circle"
            onClick={() => open("settings")}
          >
            <Settings2 />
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
        </nav>
      </header>
      {opening && session.opening !== null ? (
        <Opening seed={session.opening} online={network && sharedAvailable} />
      ) : (
        home && (
          <Home
            challenge={challengeState}
            campaign={campaign}
            puzzle={puzzle}
            board={board}
            onBoard={() => open("board")}
            onChoose={choose}
            onEcho={() => open("echo")}
            onStart={launch}
            onExit={menu}
          />
        )
      )}
      {home && (
        <footer className="footer-home">
          <span className="health">
            <i />{" "}
            {!network
              ? "Offline"
              : !connected
                ? "Reconnecting"
                : sharedAvailable
                  ? "City online"
                  : "Solo mode"}
          </span>
          <span className="credit">
            {practice ? (
              <>Practice</>
            ) : portable ? (
              <>Offline edition</>
            ) : (
              <>
                Powered by <strong>Convex</strong>
              </>
            )}
          </span>
        </footer>
      )}
      {waiting && (
        <CrewRoom
          state={s}
          board={board}
          roster={roster}
          seat={seat}
          connected={connected}
          race={race}
          url={id ? invitation(id, race, session.rivalRoom) : null}
        />
      )}
      {joining && !error && (
        <div className="joining" role="status">
          <LoaderCircle className="spin" />
          Preparing the test order…
        </div>
      )}
      {draft && (
        <main className="operation">
          <div className="rail">
            <Designer
              draft={draft}
              preview={designer.preview}
              toggle={designer.change}
              set={designer.set}
              finish={make}
            />
          </div>
        </main>
      )}
      {visible && (
        <main className="operation">
          <div className="rail">
            {ended ? (
              replay !== null ? (
                <Replay
                  state={s}
                  position={replay}
                  onPractice={fork}
                  busy={sending}
                  setPosition={setReplay}
                  onClose={() => setReplay(null)}
                  onProof={() => open("proof")}
                  onShare={replayId ? () => open("share") : undefined}
                />
              ) : (
                <Outcome
                  state={s}
                  race={opponent}
                  previous={previous}
                  onBoard={s.contest ? () => open("board") : undefined}
                  compare={() => open("compare")}
                  report={() => open("report")}
                  proof={() => open("proof")}
                  replay={() => setReplay(0)}
                  canShare={!!replayId}
                  watching={watching}
                  share={() =>
                    open(
                      !watching &&
                        !s.contest &&
                        s.phase === "won" &&
                        s.mode === "timed"
                        ? "challenge"
                        : "share",
                    )
                  }
                  retry={retry}
                  next={next}
                />
              )
            ) : (
              <Inspector
                state={s}
                selected={focus}
                roster={roster}
                seat={seat}
                onLog={() => open("log")}
                spectator={
                  watching
                    ? {
                        following: following ? callsigns[following.seat] : null,
                        resume: selected ? () => select(null) : null,
                      }
                    : undefined
                }
                canAct={canAct}
                busy={sending || s.phase === "checking"}
                onLook={inspect}
                onAct={act}
                onProof={() => open("proof")}
                onGuide={() => open("services")}
                onVoice={() => open("voice")}
                voice={dialog === "voice"}
                showVoice={true}
              />
            )}
          </div>
          {!ended && s.contest && (
            <StandingsButton
              board={board}
              team={s.contest.team}
              open={() => open("board")}
            />
          )}
          {!ended && race && (
            <RaceBar state={s} race={race} onLog={() => open("log")} />
          )}
          {!ended && (
            <button
              className="history"
              onClick={() => open("log")}
              title="Open activity log"
              aria-description="Open activity log"
            >
              <Radio />{" "}
              <span>
                {source === "solo"
                  ? "Solo"
                  : seat < 0
                    ? "Watching"
                    : callsigns[seat]}
              </span>
              <i />
              <b>{event ? momentText(event) : "Waiting"}</b>
              <ChevronRight />
            </button>
          )}
          {ended && (
            <div
              className={"result-banner " + (s.phase === "won" ? "ok" : "down")}
            >
              {replay !== null ? (
                "REPLAY"
              ) : s.phase === "won" ? (
                <>
                  <Check />
                  All services online
                </>
              ) : (
                "Incident unresolved"
              )}
            </div>
          )}
        </main>
      )}
      {(!connected || message) && !loading && (
        <div className="toast" role="status">
          {!connected
            ? home
              ? "Reconnecting to the board…"
              : "Reconnecting to the room…"
            : message}
        </div>
      )}
      {error ? (
        <Modal title="Room unavailable" onClose={menu}>
          <p>{error}</p>
          {location.hash && (
            <button
              className="secondary full"
              onClick={() => location.reload()}
            >
              Retry this link
            </button>
          )}
          <button
            className="primary full"
            onClick={() => {
              clearError();
              play(
                puzzle ?? intent.id,
                intent.mode,
                intent.rival === "echo" ? "echo" : null,
                true,
              );
            }}
          >
            Play solo <ArrowRight />
          </button>
          <button className="soft" onClick={menu}>
            Back to menu
          </button>
        </Modal>
      ) : (
        <>
          {dialog === "board" && contest && (
            <Scoreboard
              incident={contest}
              board={board}
              id={boardId ?? s?.contest?.id ?? null}
              team={seat >= 0 ? s?.contest?.team : undefined}
              score={seat >= 0 && s?.phase === "won" ? s.spent : undefined}
              onStart={home ? launch : undefined}
              onLog={s && !ended ? () => open("log") : undefined}
              close={close}
            />
          )}
          {dialog === "help" && opening && (
            <CallHelp
              close={close}
              live={false}
              trailer={() => {
                clean();
                showFilm();
              }}
            />
          )}
          {dialog === "help" && !opening && (
            <Help
              close={close}
              guide={
                home && !puzzle && !campaign && !challengeState
                  ? () => {
                      clean();
                      openLesson();
                    }
                  : undefined
              }
            />
          )}
          {dialog === "settings" && (
            <Settings
              close={close}
              display={display}
              motion={motion}
              shortcuts={shortcuts}
              setShortcuts={(value) => {
                write("shortcuts", value ? "yes" : "no");
                setShortcuts(value);
              }}
              setDisplay={(value) => {
                write("display", value);
                setDisplay(value);
              }}
              setMotion={(value) => {
                write("motion", value ? "yes" : "no");
                setMotion(value);
              }}
            />
          )}
          {(dialog === "pick" || dialog === "echo" || dialog === "crew") && (
            <Picker
              initial={dialog === "echo" ? "echo" : (s?.mode ?? "timed")}
              together={dialog === "crew"}
              onGuide={(id, step) => {
                clean();
                openLesson(id, step);
              }}
              onPlay={(id, mode, rival) =>
                play(id, mode, rival, false, undefined, dialog === "crew")
              }
              close={close}
            />
          )}
          {dialog === "leave" && (
            <Modal
              title={waiting ? "Leave the ready room?" : "Leave this drill?"}
              onClose={close}
            >
              <p>
                {watching
                  ? "Your crew can keep playing. Use the same link to watch again."
                  : waiting
                    ? seat === 0
                      ? "Only you can start this incident. Keep the room link to return in this tab."
                      : "Keep the room link to rejoin the crew."
                    : id
                      ? "Keep the room link to return. Other responders can keep playing."
                      : "Leaving ends your solo session."}
                {!waiting && s?.mode === "timed"
                  ? " The clock keeps running."
                  : ""}
              </p>
              <button className="primary full" onClick={close}>
                {watching
                  ? "Keep watching"
                  : waiting
                    ? "Stay here"
                    : "Keep playing"}
              </button>
              <button className="soft" onClick={menu}>
                {waiting ? "Leave room" : "Leave drill"}
              </button>
            </Modal>
          )}
          {(dialog === "invite" ||
            dialog === "challenge" ||
            dialog === "share") &&
            replayId && (
              <Share
                seat={seat}
                roster={roster}
                replayEvent={(replay ?? 0) + 1}
                type={
                  dialog === "invite"
                    ? "join"
                    : dialog === "share"
                      ? "replay"
                      : "race"
                }
                url={
                  dialog === "share" || !id
                    ? reviewLink(replayId, replay ?? 0, race)
                    : dialog === "challenge"
                      ? link("challenge", id)
                      : invitation(id, race, session.rivalRoom)
                }
                close={close}
              />
            )}
          {dialog === "compare" && s && s.rewind && (
            <CompareRepairs state={s} previous={previous} close={close} />
          )}
          {dialog === "compare" && s && opponent && (
            <CompareRace state={s} race={opponent} close={close} />
          )}
          {dialog === "report" && s && ended && (
            <Report
              state={s}
              race={opponent}
              onPractice={fork}
              busy={sending}
              close={close}
              proof={() => open("proof")}
            />
          )}
          {dialog === "proof" && s && report && (
            <Proof
              s={s}
              index={currentTurn}
              close={close}
              inspect={(node) => {
                flushSync(() => inspect(node));
                const target = document.querySelector<HTMLButtonElement>(
                  canAct ? ".repair" : "[data-node=" + node + "]",
                );
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: "nearest" });
              }}
            />
          )}
          {dialog === "services" && report && (
            <Modal
              title="All services"
              kicker="Select to inspect"
              onClose={close}
            >
              <div className="choices services">
                {districtIds.map((node, i) => {
                  const Icon = icons[node];
                  return (
                    <button
                      key={node}
                      className="mission-row"
                      onClick={() => inspect(node)}
                    >
                      <Icon className={signals[node]} />
                      <span>
                        <b>{districts[node].name}</b>
                        <small>{districts[node].role}</small>
                      </span>
                      <kbd>{i + 1}</kbd>
                      <ChevronRight />
                    </button>
                  );
                })}
              </div>
            </Modal>
          )}
          {dialog === "log" && s && (
            <Modal
              title="Activity log"
              kicker={briefs[s.incident].title}
              onClose={close}
            >
              {race && <RivalStatus race={race} state={s} />}
              {watching && <CrewGrid roster={roster} seat={seat} />}
              <Signals roster={roster} seat={seat} onLook={inspect} all />
              <div className="event-list">
                {frames
                  .slice()
                  .reverse()
                  .map((ev, i) => (
                    <div key={frames.length - i}>
                      <time>+{clock(ev.at)}</time>
                      <section>
                        <b>{momentText(ev)}</b>
                        {ev.kind === "test" && (
                          <small>{ev.turn.report.summary}</small>
                        )}
                      </section>
                    </div>
                  ))}
              </div>
              <button className="secondary full" onClick={() => open("proof")}>
                See order trace <ArrowRight />
              </button>
            </Modal>
          )}
          {dialog === "voice" && (
            <Voice
              close={close}
              confirm={(cmd) =>
                cmd.kind === "look" ? inspect(cmd.node) : void act(cmd.node)
              }
            />
          )}
        </>
      )}
    </div>
  );
}
function finishedOrEmpty(s: Shift | null) {
  return !s || finished(s);
}
// WebKit may finish a module before a stylesheet at the end of the body.
// Keep the launch screen until the actual controls have their layout.
async function startApp() {
  const css = document.querySelectorAll<HTMLLinkElement>(
    "link[data-game-style]",
  );
  for (const link of css) {
    // A failed fetch can still leave a CSSStyleSheet object on the link.
    if (link.dataset.failed) return;
    if (link.sheet) continue;
    if (document.readyState === "complete") return;
    const loaded = await new Promise<boolean>((resolve) => {
      link.addEventListener("load", () => resolve(true), { once: true });
      link.addEventListener("error", () => resolve(false), { once: true });
    });
    if (!loaded) return;
  }
  startRouting();
  createRoot(document.getElementById("root")!).render(<App />);
}
void startApp();
