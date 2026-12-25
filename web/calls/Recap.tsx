import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Download,
  FlaskConical,
  LoaderCircle,
  ReceiptText,
  Share2,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import type { Comparison } from "../../game/comparison";
import { calls, letter, mirror, turns } from "../../game/calls";
import { distribution } from "../../game/audience";
import {
  completedCase,
  debrief,
  lesson,
  matchSlip,
  prompts,
  slip,
  slipAlt,
  type Recap,
} from "../../game/recap";
import { CopyButton, Modal } from "../components/Common";
import { callLink, localServer } from "../session";
import { portable } from "../assets";
import { onLoopback } from "../deployment";
import { orderTarget } from "../cardTarget";
import { printSlip, slipCodeSize } from "./slip";
import { Verify } from "./Verify";
import "./recap.css";

type ExportData = { data: Recap; pair?: Comparison };
function ResultCard({ data, pair }: ExportData) {
  const currentOrder = completedCase(data.rows);
  const seed = pair ? mirror(currentOrder) : currentOrder;
  const link = callLink(seed);
  const publicLink = portable ? null : orderTarget(location.origin, seed);
  const [include, setCode] = useState(false);
  const code = useRef<HTMLCanvasElement>(null);
  const [picture, setPicture] = useState<{
    url: string;
    withCode: boolean;
  } | null>(null);
  useEffect(() => {
    let alive = true,
      url = "";
    setPicture(null);
    async function prepare() {
      if (include && !code.current) throw Error("QR unavailable");
      const blob = await printSlip(
        pair ? matchSlip(pair) : slip(data),
        include ? code.current! : undefined,
      );
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setPicture({ url, withCode: include });
    }
    prepare().catch(() => {
      if (alive) setPicture({ url: "", withCode: include });
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, include, pair]);
  const current = picture?.withCode === include ? picture : null;
  return (
    <div className="save-slip">
      <div className="slip-art">
        {current?.url ? (
          <img
            src={current.url}
            width={1080}
            height={1350}
            alt={
              slipAlt(pair ? matchSlip(pair) : slip(data)) +
              (include
                ? pair
                  ? " Scan to start the first order."
                  : " Scan to try the order."
                : "")
            }
          />
        ) : (
          <p role="status">
            {current ? (
              "Your browser couldn’t create the picture."
            ) : (
              <>
                <LoaderCircle className="spin" /> Printing…
              </>
            )}
          </p>
        )}
      </div>
      <section>
        <h3>{portable ? "Save your result" : "Challenge a friend"}</h3>
        <p>
          {portable ? (
            pair ? (
              "Both scores fit on one card. The answers stay hidden."
            ) : (
              "The picture keeps the answers off the scorecard."
            )
          ) : pair ? (
            <>
              The link starts your first order. Choose{" "}
              <strong>Play the flip side</strong> to try the second. No scores
              or room code travel with the link.
            </>
          ) : (
            "Give someone the same three decisions. The link leaves out the votes, results and room code."
          )}
        </p>
        {publicLink && (
          <>
            <label className="slip-opt">
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => setCode(e.target.checked)}
              />{" "}
              Add a playable QR code
            </label>
            {include && (
              <div hidden>
                <QRCodeCanvas
                  ref={code}
                  value={publicLink}
                  size={slipCodeSize * 2}
                  level="M"
                  marginSize={4}
                />
              </div>
            )}
          </>
        )}
        {current?.url && (
          <a
            className="primary full"
            download={
              "blackout-b417-" + data.scope + (pair ? "-both" : "") + ".png"
            }
            href={current.url}
          >
            <Download />
            Save scorecard
          </a>
        )}
        {!portable && <CopyButton text={link} label="Copy link" secondary />}
        {!portable && (localServer || onLoopback(location.hostname)) && (
          <p className="fine">This local link works only on this computer.</p>
        )}
      </section>
    </div>
  );
}

function Debrief({ data }: { data: Recap }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const href = URL.createObjectURL(
      new Blob([debrief(data)], { type: "text/markdown;charset=utf-8" }),
    );
    setUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [data]);
  return (
    <section className="order-debrief">
      <div className="export-review">
        <p>
          {data.scope === "room"
            ? "Includes answers and anonymous vote totals."
            : "Includes answers and your own calls."}{" "}
          Saved as a Markdown text file.
        </p>
        {url && (
          <a
            className="secondary"
            download={"blackout-b417-" + data.scope + "-debrief.md"}
            href={url}
          >
            <Download />
            Save debrief
          </a>
        )}
      </div>
      {turns.map((n) => {
        const { test } = data.rows[n];
        const d =
          data.scope === "room"
            ? distribution(data.rows[n].totals, test.success)
            : null;
        return (
          <section key={n}>
            <div className="review-label">
              {calls[n].place}
              {d && (
                <span>
                  {d.finalCount
                    ? d.correct +
                      " of " +
                      d.finalCount +
                      " right · " +
                      d.improved +
                      " corrected"
                    : "No final votes"}
                </span>
              )}
            </div>
            <h3>{prompts[n]}</h3>
            <p>{lesson(n, test.success)}</p>
            <strong>
              <span>{letter[test.success]}</span>
              {calls[n].fixes[test.success].name}
            </strong>
          </section>
        );
      })}
    </section>
  );
}

function ResultDialog({
  data,
  pair,
  close,
}: ExportData & { close: () => void }) {
  const [both, selectBoth] = useState(!!pair);
  const [view, select] = useState<"score" | "debrief" | "verify">("score");
  return (
    <Modal
      title={data.scope === "room" ? "Room results" : "Your results"}
      kicker={
        pair
          ? view === "score" && both
            ? "Two orders · B-417"
            : "This order · B-417"
          : "Test order B-417"
      }
      onClose={close}
      wide
    >
      <div
        className="switches recap-tabs"
        role="group"
        aria-label="Order results"
      >
        <button aria-pressed={view === "score"} onClick={() => select("score")}>
          <Share2 /> Scorecard
        </button>
        <button
          aria-pressed={view === "debrief"}
          onClick={() => select("debrief")}
        >
          <ReceiptText /> Debrief
        </button>
        <button
          aria-pressed={view === "verify"}
          onClick={() => select("verify")}
        >
          <FlaskConical /> Verify
        </button>
      </div>
      {view === "score" ? (
        <>
          {pair && (
            <div
              className="slip-range"
              role="group"
              aria-label="Which scores to share"
            >
              <button aria-pressed={both} onClick={() => selectBoth(true)}>
                Both orders
              </button>
              <button aria-pressed={!both} onClick={() => selectBoth(false)}>
                This order
              </button>
            </div>
          )}
          <ResultCard
            data={data}
            pair={both ? pair : undefined}
            key={String(both)}
          />
        </>
      ) : view === "debrief" ? (
        <Debrief data={data} />
      ) : (
        <Verify data={data} />
      )}
    </Modal>
  );
}

export function SaveResult({
  data,
  children,
  pair,
}: ExportData & {
  children: ReactNode;
}) {
  const [selected, open] = useState<ExportData | null>(null);
  return (
    <>
      <button aria-haspopup="dialog" onClick={() => open({ data, pair })}>
        {children}
      </button>
      {selected &&
        createPortal(
          <ResultDialog {...selected} close={() => open(null)} />,
          document.body,
        )}
    </>
  );
}
