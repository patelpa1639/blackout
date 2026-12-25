import { pairedLabel } from "./pairedView";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Bot,
  Check,
  ClipboardCopy,
  ExternalLink,
  LoaderCircle,
  MonitorSmartphone,
  MessagesSquare,
  Radio,
  RefreshCw,
  Smartphone,
  Timer,
  Users,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  audienceLimit,
  discussion,
  formatCode,
  isCode,
  paces,
  type Pace,
} from "../../game/audience";
import { CopyButton, Modal } from "../components/Common";
import { localServer, openCall, openVote, voteLink } from "../session";
import { onLoopback } from "../deployment";
import { useOnline } from "../connectivity";
import { Stage, type Controls } from "./Stage";
import { useCreateRoom, useLastHost } from "./useVoteRoom";

export function WaitingPage({
  controls,
  title,
  body,
  action,
  loading = false,
}: {
  controls: Controls;
  title: string;
  body: string;
  action?: ReactNode;
  loading?: boolean;
}) {
  return (
    <Stage turn={0} phase="lobby" live controls={controls}>
      <main aria-label={pairedLabel("Order")} className="vote-single">
        <section>
          <div className="docket">
            <span>Make the call</span>
            <i />
            Live room
          </div>
          <h1 className="call-headline" data-call-title tabIndex={-1}>
            {title}
          </h1>
          <p className="call-report" role="status">
            {loading && <LoaderCircle className="spin" />} {body}
          </p>
          <div className="room-actions">
            {action}
            {!loading && (
              <button className="soft" onClick={() => openCall()}>
                Play solo instead <ArrowRight />
              </button>
            )}
          </div>
        </section>
      </main>
    </Stage>
  );
}

export function Setup({
  controls,
  host,
  rehearsal = false,
}: {
  controls: Controls;
  host: boolean;
  rehearsal?: boolean;
}) {
  const [seconds, setPace] = useState<Pace>(30);
  const [input, setInput] = useState("");
  const [mistake, setMistake] = useState(false);
  const network = useOnline();
  const facilitated = seconds === discussion;
  const recent = useLastHost(host && !rehearsal);
  const { creating, error, create } = useCreateRoom();
  const code = formatCode(input);
  return (
    <Stage turn={0} phase="lobby" live controls={controls}>
      <main aria-label={pairedLabel("Order")} className="vote-single">
        <section>
          <div className="docket">
            <span>Make the call</span>
            <i />
            {rehearsal ? "One live seat" : "Up to " + audienceLimit + " voters"}
          </div>
          <h1 className="call-headline" data-call-title tabIndex={-1}>
            {rehearsal
              ? "Try both roles."
              : host
                ? "Host a vote."
                : "Join a vote."}
          </h1>
          <p className="call-report">
            {rehearsal
              ? "Run a vote on one device. You control the host screen and cast one real ballot on the voting screen. Take your time."
              : host
                ? "Put the city on a shared screen. Everyone picks a fix on their phone. Reveal one clue, vote again and test both fixes."
                : "Enter the six characters on the host’s screen. You can vote without a name or account."}
          </p>
          {rehearsal ? (
            <>
              <div className="room-actions">
                <button
                  className="primary"
                  disabled={creating || !network}
                  onClick={() => void create(discussion, true)}
                >
                  <MonitorSmartphone />
                  {creating ? "Opening room…" : "Start rehearsal"}
                  <ArrowRight />
                </button>
                <button
                  className="soft"
                  disabled={creating}
                  onClick={() => openVote("host")}
                >
                  Host a vote
                </button>
              </div>
              {error && (
                <p className="vote-warning" role="alert">
                  {error}
                </p>
              )}
            </>
          ) : host ? (
            <>
              <fieldset className="vote-pace" disabled={creating}>
                <legend>Voting pace</legend>
                {paces.map((s) => (
                  <button
                    type="button"
                    key={s}
                    aria-pressed={s === seconds}
                    onClick={() => setPace(s)}
                  >
                    {s === discussion ? "Discuss" : s + " sec"}
                  </button>
                ))}
              </fieldset>
              <p className="vote-note">
                {facilitated ? <MessagesSquare /> : <Timer />}
                {facilitated
                  ? "No timer. Discuss the clue, then open the final vote. Rooms last two hours."
                  : "You can move on early. The clock runs on the server."}
              </p>
              <div className="room-actions">
                <button
                  className="primary"
                  disabled={creating || !network}
                  onClick={() => void create(seconds)}
                >
                  {creating ? <LoaderCircle className="spin" /> : <Radio />}
                  {creating ? "Opening room…" : "Create vote room"}
                  <ArrowRight />
                </button>
                <button
                  className="soft"
                  disabled={creating}
                  onClick={() => openVote("vote")}
                >
                  Join with a code
                </button>
                <button
                  className="rehearse-shortcut"
                  aria-label="Rehearse both roles"
                  disabled={creating || !network}
                  onClick={() => void create(discussion, true)}
                  title="Try a host screen and a voter on this device without a timer"
                >
                  <MonitorSmartphone />
                  Rehearse both roles
                  <small>One device · No timer</small>
                </button>
              </div>
              {recent && (
                <button
                  className="soft resume-vote"
                  disabled={creating || !network}
                  onClick={() => openVote("host", recent)}
                >
                  <Radio /> Resume room {recent}
                </button>
              )}
              {error && (
                <p role="alert" className="vote-warning">
                  {error}
                </p>
              )}
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (isCode(code)) openVote("vote", code);
                else setMistake(true);
              }}
              className="vote-form"
            >
              <label htmlFor="join-vote">Room code</label>
              <input
                id="join-vote"
                value={input}
                placeholder="ABC DEF"
                maxLength={12}
                autoCorrect="off"
                spellCheck={false}
                autoCapitalize="characters"
                autoComplete="off"
                aria-invalid={mistake}
                onChange={(e) => {
                  setInput(e.target.value.toUpperCase());
                  setMistake(false);
                }}
              />
              {mistake && (
                <p role="alert" className="vote-warning">
                  Check the six characters on the host screen.
                </p>
              )}
              <div className="room-actions">
                <button type="submit" disabled={!network} className="primary">
                  Join vote
                  <ArrowRight />
                </button>
                <button
                  type="button"
                  className="soft"
                  onClick={() => openVote("host")}
                >
                  Host a room
                </button>
              </div>
            </form>
          )}
          {!network && (
            <p className="vote-warning" role="status">
              Reconnect to use a shared room.
            </p>
          )}
        </section>
      </main>
    </Stage>
  );
}

export function VoteCode({ code }: { code: string }) {
  return (
    <span
      className="vote-code"
      role="img"
      aria-label={"Room code " + code.split("").join(" ")}
    >
      {code.slice(0, 3)}
      <span>{code.slice(3)}</span>
    </span>
  );
}
export function JoinDuringPlay({
  code,
  open,
  watching,
}: {
  code: string;
  open: () => void;
  watching: boolean;
}) {
  if (localServer || onLoopback(location.hostname)) return null;
  return (
    <button className="projected-code" aria-haspopup="dialog" onClick={open}>
      <QRCodeSVG
        value={voteLink(code)}
        size={200}
        level="M"
        marginSize={4}
        role="img"
        aria-label="Live voting QR code"
      />
      <span>{watching ? "Scan to watch" : "Scan to vote"}</span>
    </button>
  );
}
export function VotingInvite({
  code,
  watching,
}: {
  code: string;
  watching: boolean;
}) {
  const url = voteLink(code);
  const local = localServer || onLoopback(location.hostname);
  return (
    <section
      className={"voting-invite" + (local ? " local" : "")}
      aria-label="Voting invitation"
    >
      {local ? (
        <div className="invite-glyph">
          <Smartphone />
          <ClipboardCopy />
        </div>
      ) : (
        <QRCodeSVG
          value={url}
          title="Scan to join the vote"
          size={200}
          level="M"
          marginSize={4}
          role="img"
          aria-label="Join vote QR code"
        />
      )}
      <div>
        <h2>
          {local
            ? "Try a second screen"
            : watching
              ? "Scan to watch"
              : "Scan to vote"}
        </h2>
        <p>
          {watching
            ? "New viewers can see the group results. They won’t get a ballot."
            : local
              ? "Open a voting tab on this computer. A phone can’t reach this local address."
              : "Or go to " +
                location.host +
                " and choose Play together, then Join a vote."}
        </p>
        <a
          className="secondary"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink />
          Open voting tab
        </a>
        <CopyButton text={url} label="Copy voting link" secondary />
      </div>
    </section>
  );
}

export function InviteModal({
  code,
  close,
  watching,
}: {
  code: string;
  close: () => void;
  watching: boolean;
}) {
  return (
    <Modal title={"Room " + code} kicker="Join this vote" onClose={close} wide>
      <VotingInvite code={code} watching={watching} />
      <p className="fine">
        This link opens the voting screen. The controls stay in the host tab.
      </p>
    </Modal>
  );
}

export function Lobby({
  host,
  code,
  paired,
  rematch,
  joined,
  seconds,
  readonly,
  ready,
  busy,
  start,
}: {
  host: boolean;
  code: string;
  paired?: boolean;
  rematch: boolean;
  joined: number;
  seconds: Pace;
  readonly: boolean;
  ready: boolean;
  busy: boolean;
  start: () => void;
}) {
  const facilitated = seconds === discussion;
  const paceText = facilitated ? "Host paced" : seconds + "s per vote";
  return host ? (
    <main aria-label={pairedLabel("Order")} className="vote-lobby">
      <section className="vote-lobby-copy">
        <div className="docket">
          <span>{rematch ? "Rematch" : "Host screen"}</span>
          <i />
          {paceText}
        </div>
        <h1 className="call-headline" data-call-title tabIndex={-1}>
          {rematch ? "The flip side." : "Make the call."}
        </h1>
        <div className="big-code">
          <span>Room code</span>
          <VoteCode code={code} />
        </div>
      </section>
      {paired ? (
        <section
          className="voting-invite local rehearsal-steps"
          aria-label="How to rehearse"
        >
          <div>
            <h2>One live seat</h2>
            <p>
              Start on the host screen. Vote as the player. Come back here to
              reveal the clue.
            </p>
            <p>You control both screens. There’s no timer in rehearsal.</p>
          </div>
        </section>
      ) : (
        <VotingInvite code={code} watching={joined >= audienceLimit} />
      )}
      <div className="lobby-start">
        <div role="status">
          <Users />
          <strong>{joined}</strong> {joined === 1 ? "voter" : "voters"} joined
          <span> / {audienceLimit}</span>
        </div>
        <button
          className="primary"
          disabled={!joined || busy || !ready}
          onClick={start}
        >
          {busy ? "Starting…" : "Start voting"}
          <ArrowRight />
        </button>
        <p>
          {paired && !joined
            ? "Connecting your voting screen…"
            : joined
              ? "The projector shows totals only after both votes."
              : "Waiting for a voter. You can join in another tab."}
        </p>
      </div>
    </main>
  ) : (
    <main aria-label={pairedLabel("Order")} className="vote-single">
      <section>
        <div className="docket">
          <span>Room {code}</span>
          <i />
          {paceText}
        </div>
        <h1 className="call-headline" data-call-title tabIndex={-1}>
          {readonly ? "Room full." : rematch ? "The flip side." : "You’re in."}
        </h1>
        <p className="call-report">
          {readonly
            ? "You can still watch both tests and the group results."
            : rematch
              ? "Same order, new clues. Your seat is saved. Wait for the host."
              : "Keep this tab open. You’ll vote here when the host starts."}
        </p>
        {!readonly && (
          <div className="voter-steps">
            <p>
              <Smartphone />
              Choose a fix. Only you see your vote.
            </p>
            <p>
              {facilitated ? <MessagesSquare /> : <Check />}
              {facilitated
                ? "Discuss one clue. Wait for the final vote."
                : "Read one clue. Stay or switch."}
            </p>
            <p>
              <Bot />
              See both outcomes and compare with Echo.
            </p>
          </div>
        )}
        <p className="vote-wait" role="status">
          <Radio />
          {joined} joined · Waiting for the host
        </p>
      </section>
    </main>
  );
}

export function Unavailable({
  controls,
  reason,
  retry,
}: {
  controls: Controls;
  reason: string;
  retry?: () => void;
}) {
  return (
    <WaitingPage
      controls={controls}
      title="Room unavailable."
      body={reason}
      action={
        <>
          {retry && (
            <button className="primary" onClick={retry}>
              <RefreshCw />
              Try again
            </button>
          )}
          <button
            className={retry ? "secondary" : "primary"}
            onClick={() => openVote("vote")}
          >
            Enter another code
          </button>
        </>
      }
    />
  );
}
