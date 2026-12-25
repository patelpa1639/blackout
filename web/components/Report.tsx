import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  Activity,
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  Image,
  Lightbulb,
  LoaderCircle,
} from "lucide-react";
import type { Shift } from "../../game/engine";
import type { Race } from "../../game/recording";
import {
  incidentReport,
  markdown,
  type IncidentReport,
} from "../../game/report";
import { short, money } from "../format";
import { icons } from "../icons";
import { scorecard } from "../scorecard";
import { cardTarget } from "../cardTarget";
import { portable } from "../assets";
import { Modal } from "./Common";
import "./report.css";

function scoreDescription(r: IncidentReport) {
  const status = r.won
    ? "Power restored."
    : r.practice
      ? "No tries left."
      : "Time expired.";
  const result = r.practice
    ? "Practice."
    : short(r.score) +
      ". " +
      money(r.won ? r.saved : r.lost) +
      " in simulated sales " +
      (r.won ? "saved." : "lost.");
  return (
    r.title +
    ". " +
    status +
    " " +
    result +
    " Repairs " +
    r.fixes +
    ". Misses " +
    r.misses +
    "."
  );
}

export default function Report({
  state,
  race,
  close,
  proof,
  onPractice,
  busy,
}: {
  state: Shift;
  race: Race | null;
  close: () => void;
  proof: () => void;
  onPractice: (index: number) => void;
  busy: boolean;
}) {
  const r = useMemo(() => incidentReport(state), [state]);
  const firstMiss = r.steps.find((step) => step.penalty > 0);
  function retry(step: IncidentReport["steps"][number]) {
    // A report row numbers the test after the repair, starting at one.
    // The branch API takes the zero-based index of the previous test.
    return (
      <button
        className="retry-miss"
        disabled={busy}
        title={
          "Practice before “" +
          step.action +
          "”. The original result stays the same."
        }
        onClick={() => onPractice(step.number - 2)}
      >
        <GitBranch />
        Retry from test {step.number - 1}
      </button>
    );
  }
  const [view, setView] = useState<"findings" | "card">("findings");
  const [documentUrl, setDocument] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [includeCode, setIncludeCode] = useState(false);
  const code = useRef<HTMLCanvasElement>(null);
  const target = portable
    ? null
    : cardTarget(location.origin, state.incident, state.rewind?.lesson);
  const guide = target?.guide ?? false;
  const file = "blackout-" + r.incident;
  useEffect(() => {
    const url = URL.createObjectURL(
      new Blob([markdown(r)], { type: "text/markdown;charset=utf-8" }),
    );
    setDocument(url);
    return () => URL.revokeObjectURL(url);
  }, [r]);
  useEffect(() => {
    if (view !== "card") return;
    let live = true,
      url = "";
    setImage(null);
    scorecard(
      r,
      race,
      includeCode && code.current ? { canvas: code.current, guide } : undefined,
    )
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setImage(url);
      })
      .catch(() => {
        if (live) setImage("");
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [view, r, race, includeCode, guide]);
  return (
    <Modal
      title="Incident report"
      kicker={r.title + " · B-417"}
      onClose={close}
      wide
    >
      <div className="switches" role="group" aria-label="Report view">
        <button
          aria-pressed={view === "findings"}
          onClick={() => setView("findings")}
        >
          <FileText />
          Findings
        </button>
        <button aria-pressed={view === "card"} onClick={() => setView("card")}>
          <Image />
          Scorecard
        </button>
      </div>
      {view === "findings" ? (
        <div className="findings">
          <div className="breakdown">
            {r.practice ? (
              <>
                <div>
                  Repairs<b>{r.fixes}</b>
                </div>
                <div>
                  Misses<b>{r.misses}</b>
                </div>
                <div>
                  Tests<b>{r.steps.length}</b>
                </div>
              </>
            ) : (
              <>
                <div>
                  Decisions<b>{short(r.decisionTime)}</b>
                </div>
                <div>
                  Penalties<b>{r.penalty ? "+" + short(r.penalty) : "0s"}</b>
                </div>
                <div>
                  Scored time<b>{short(r.score)}</b>
                </div>
              </>
            )}
          </div>
          <section className="lesson">
            <Lightbulb />
            <div>
              <h3>Next time</h3>
              <p>{r.lesson}</p>
              {firstMiss && (
                <div className="retry-row">
                  {retry(firstMiss)}
                  <small>Practice only</small>
                </div>
              )}
            </div>
          </section>
          <h3>What happened</h3>
          <ul className="causes">
            {r.causes.map((cause) => {
              const Icon = icons[cause.node];
              return (
                <li key={cause.node}>
                  <Icon />
                  <div>
                    <h4>
                      {cause.title}{" "}
                      {cause.resolvedAt > 0 ? (
                        <span className="ok">
                          <CheckCircle2 />
                          Fixed on test {cause.resolvedAt + 1}
                        </span>
                      ) : (
                        <span className="down">Still open</span>
                      )}
                    </h4>
                    <p>{cause.reason}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <details className="test-log">
            <summary>
              Decision log · {r.steps.length}{" "}
              {r.steps.length === 1 ? "test" : "tests"}
            </summary>
            {r.steps.map((t) => (
              <div key={t.number} className="test-line">
                <span
                  className={t.passed ? "ok" : t.progress ? "warning" : "down"}
                >
                  {t.status}
                </span>
                <div>
                  <h4>
                    {t.actor} · {t.action}
                  </h4>
                  <p>{t.detail}</p>
                  <small>
                    {!r.practice && <>{(t.at / 1000).toFixed(1)}s · </>}Test{" "}
                    {t.number}
                    {t.issue ? " · " + t.issue : ""}
                    {t.penalty > 0
                      ? r.practice
                        ? " · Miss"
                        : " · +" + short(t.penalty)
                      : ""}
                  </small>
                  {t.penalty > 0 && t !== firstMiss && retry(t)}
                </div>
              </div>
            ))}
          </details>
          <div className="export-row">
            {documentUrl && (
              <a className="primary" href={documentUrl} download={file + ".md"}>
                <Download />
                Save report
              </a>
            )}
            <button className="secondary" onClick={proof}>
              <Activity />
              Order trace
            </button>
          </div>
          <p className="fine">
            The text report includes the repair sequence and a command to repeat
            the test. It omits the room link.
          </p>
        </div>
      ) : (
        <div className="scorecard">
          {target && (
            <div className="card-link">
              <label>
                <input
                  type="checkbox"
                  checked={includeCode}
                  onChange={(e) => setIncludeCode(e.target.checked)}
                />
                Add a playable QR code
              </label>
              <a href={target.url} target="_blank" rel="noopener noreferrer">
                {guide ? "Preview this step" : "Preview a fresh start"}
              </a>
              {includeCode && (
                <div hidden>
                  <QRCodeCanvas
                    ref={code}
                    value={target.url}
                    size={404}
                    level="M"
                    marginSize={4}
                  />
                </div>
              )}
            </div>
          )}
          {image ? (
            <>
              <img
                width={1600}
                height={900}
                src={image}
                alt={
                  scoreDescription(r) +
                  (includeCode
                    ? guide
                      ? " Scan to try this step."
                      : " Scan to play the incident."
                    : "")
                }
              />
              <a className="primary full" href={image} download={file + ".png"}>
                <Download />
                Save scorecard
              </a>
              <p className="fine">
                Share the result without the solution. Your room link stays
                private.
              </p>
            </>
          ) : (
            <p role="status">
              {image === null ? (
                <>
                  <LoaderCircle className="spin" />
                  Drawing the scorecard…
                </>
              ) : (
                "This browser couldn’t draw the card. The text report is still available."
              )}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
