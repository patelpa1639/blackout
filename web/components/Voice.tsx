import { useEffect, useRef, useState } from "react";
import { Mic, Square, ArrowRight } from "lucide-react";
import { parseCommand, type SpokenCommand } from "../../game/commands";
import { districtIds, districts } from "../../game/catalog";
import { Modal } from "./Common";
import { portable } from "../assets";

type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  abort: () => void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognizer;
  webkitSpeechRecognition?: new () => Recognizer;
};
const speech = window as SpeechWindow;
const Recognition = portable
  ? undefined
  : (speech.SpeechRecognition ?? speech.webkitSpeechRecognition);
export const voiceSupported = !!Recognition;
export function Voice({
  close,
  confirm,
}: {
  close: () => void;
  confirm: (cmd: SpokenCommand) => void;
}) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<Recognizer | null>(null);
  function stop() {
    const instance = active.current;
    active.current = null;
    instance?.abort();
    setListening(false);
  }
  function listen() {
    if (!Recognition) return;
    if (listening) {
      stop();
      return;
    }
    setMessage("");
    setText("");
    try {
      const instance = new Recognition();
      active.current = instance;
      instance.lang = "en-US";
      instance.continuous = false;
      instance.interimResults = false;
      instance.onresult = (e) => {
        if (active.current === instance) setText(e.results[0][0].transcript);
      };
      instance.onerror = (e) => {
        if (active.current === instance)
          setMessage(
            e.error === "not-allowed"
              ? "Microphone access is off. Type a command below."
              : "No speech result. Try typing a command.",
          );
      };
      instance.onend = () => {
        if (active.current === instance) {
          active.current = null;
          setListening(false);
        }
      };
      instance.start();
      setListening(true);
    } catch {
      stop();
      setMessage("Speech recognition is unavailable. You can type instead.");
    }
  }
  useEffect(
    () => () => {
      const r = active.current;
      active.current = null;
      r?.abort();
    },
    [],
  );
  const cmd = parseCommand(text);
  return (
    <Modal
      title="Command channel"
      kicker={Recognition ? "Push to talk" : "Type a command"}
      onClose={close}
    >
      {Recognition ? (
        <>
          <p className="fine">
            Your browser may send audio to its speech service. Blackout keeps no
            audio. Every command needs your confirmation.
          </p>
          <button className="secondary full" onClick={listen}>
            {listening ? (
              <>
                <Square />
                Stop listening
              </>
            ) : (
              <>
                <Mic />
                Use microphone
              </>
            )}
          </button>
        </>
      ) : (
        <p>This browser supports typed commands. Enter a command below.</p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cmd && !listening) confirm(cmd);
        }}
      >
        <label className="field">
          Your command
          <input
            placeholder="Inspect payments"
            autoComplete="off"
            maxLength={80}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <p className="fine" role="status">
          {message ||
            (listening
              ? "Listening…"
              : text && !cmd
                ? "Use one of the commands below."
                : "Example: “Roll back payments”")}
        </p>
        <button
          className="primary full"
          disabled={!cmd || listening}
          type="submit"
        >
          {cmd
            ? cmd.kind === "act"
              ? districts[cmd.node].action
              : "Inspect " + districts[cmd.node].name
            : "Confirm command"}
          <ArrowRight />
        </button>
      </form>
      <details>
        <summary>All commands</summary>
        <div className="command-list">
          {districtIds.map((d) => (
            <div key={d}>
              <button onClick={() => setText("Inspect " + d)}>
                Inspect {d}
              </button>
              <button onClick={() => setText(districts[d].action)}>
                {districts[d].action}
              </button>
            </div>
          ))}
        </div>
      </details>
    </Modal>
  );
}
