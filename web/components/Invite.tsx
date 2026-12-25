import { useState } from "react";
import { ExternalLink, QrCode, Share2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { onLoopback } from "../deployment";

// Keep links on-device. A localhost QR would send a phone to itself.
export function InviteOptions({
  url,
  demo = false,
  watching = false,
}: {
  url: string;
  demo?: boolean;
  watching?: boolean;
}) {
  const local = onLoopback(location.hostname);
  const [show, setShow] = useState(false);
  const [issue, setIssue] = useState(false);
  if (local)
    return demo ? (
      <div className="send-link">
        <a href={url} target="_blank" rel="noopener noreferrer">
          <ExternalLink />
          {watching ? "Watch in a new tab" : "Open a second seat in a new tab"}
        </a>
      </div>
    ) : null;
  async function share() {
    setIssue(false);
    try {
      await navigator.share({ title: "Blackout · Port Meridian", url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setIssue(true);
    }
  }
  return (
    <>
      <div className="send-link">
        {typeof navigator.share === "function" && (
          <button onClick={share}>
            <Share2 />
            Share link
          </button>
        )}
        <button onClick={() => setShow(!show)} aria-expanded={show}>
          <QrCode />
          {show ? "Hide QR code" : "Show QR code"}
        </button>
      </div>
      {issue && (
        <p className="fine" role="status">
          Sharing is unavailable. Copy the link instead.
        </p>
      )}
      {show && (
        <figure className="invite-qr">
          <QRCodeSVG
            value={url}
            title="Scan to open this Blackout link"
            size={174}
            level="M"
            marginSize={4}
            role="img"
            aria-label="Blackout invitation QR code"
          />
          <figcaption>Scan with your phone camera.</figcaption>
        </figure>
      )}
    </>
  );
}
