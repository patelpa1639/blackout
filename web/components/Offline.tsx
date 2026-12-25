import { useEffect, useState } from "react";
import { Download, Check, LoaderCircle, Trash2 } from "lucide-react";
import { useOnline } from "../connectivity";
import { portable } from "../assets";

// An embedded offline game can have an about:srcdoc URL. It never
// installs a worker and has no relative web address to resolve here.
const scope = portable ? "" : new URL("./", location.href).href;
const script = portable ? "" : new URL("blackout-worker.js", scope).href;
const prefix = "blackout:solo:" + scope + ":";
const supported =
  !portable &&
  import.meta.env.PROD &&
  window.isSecureContext &&
  "serviceWorker" in navigator &&
  "caches" in window;
async function registration() {
  const r = await navigator.serviceWorker.getRegistration(scope);
  if (!r || r.scope !== scope) return;
  for (const controller of [r.active, r.waiting, r.installing]) {
    if (controller && controller.scriptURL !== script)
      throw Error("This scope is occupied.");
  }
  return r;
}
async function keys() {
  return (await caches.keys()).filter((k) => k.startsWith(prefix));
}
async function hasCopy() {
  const registered = await registration();
  if (!registered?.active) return false;
  for (const key of await keys()) {
    const page = await caches.match(new URL("index.html", scope).href, {
      cacheName: key,
    });
    if (page?.ok) return true;
  }
  return false;
}
async function save() {
  await registration();
  const r = await navigator.serviceWorker.register(script, {
    scope,
    updateViaCache: "none",
  });
  const current = r.active ?? r.installing ?? r.waiting;
  if (!current) throw Error("No worker.");
  await new Promise<void>((resolve, reject) => {
    const changed = () => {
      if (current.state === "activated" || current.state === "redundant") {
        current.removeEventListener("statechange", changed);
        if (current.state === "activated") resolve();
        else reject(Error("Offline install failed."));
      }
    };
    current.addEventListener("statechange", changed);
    changed();
  });
  if (!(await hasCopy())) throw Error("The browser did not retain the game.");
}
async function remove() {
  const r = await registration();
  if (r) await r.unregister();
  await Promise.all((await keys()).map((key) => caches.delete(key)));
}
// Closing the dialog does not interrupt a download or start a second one.
let pending: Promise<void> | undefined;
type Status =
  "reading" | "ready" | "empty" | "saving" | "deleting" | "unsupported";

export function Offline() {
  const connected = useOnline();
  const [status, setStatus] = useState<Status>("reading");
  const [issue, setIssue] = useState("");
  useEffect(() => {
    if (!supported) return;
    let live = true;
    async function init() {
      try {
        if (pending) await pending.catch(() => undefined);
        const available = await hasCopy();
        if (live) setStatus(available ? "ready" : "empty");
      } catch {
        if (live) setStatus("unsupported");
      }
    }
    void init();
    return () => {
      live = false;
    };
  }, []);
  if (!supported || status === "unsupported") return null;
  const busy =
    status === "saving" || status === "deleting" || status === "reading";
  const ready = status === "ready" || status === "deleting";
  async function change() {
    if (busy || pending) return;
    setStatus(ready ? "deleting" : "saving");
    setIssue("");
    try {
      pending = ready ? remove() : save();
      await pending;
      setStatus(ready ? "empty" : "ready");
    } catch {
      setIssue(
        ready
          ? "Couldn’t remove the copy. Try again."
          : "Couldn’t save the game. Check your connection and browser storage.",
      );
      setStatus(ready ? "ready" : "empty");
    } finally {
      pending = undefined;
    }
  }
  return (
    <div className="offline">
      <div>
        <b>
          {ready && <Check size={16} />}{" "}
          {ready ? "Solo copy saved" : "Play offline"}
        </b>
        <p className="fine">
          {ready
            ? "Play solo here without a connection. Live rooms and the full demo need the network."
            : "Save solo play, sounds and the six-second intro on this device."}
        </p>
      </div>
      <button
        className="secondary"
        onClick={change}
        disabled={busy || (!ready && !connected)}
      >
        {busy ? (
          <LoaderCircle className="spin" size={16} />
        ) : ready ? (
          <Trash2 size={16} />
        ) : (
          <Download size={16} />
        )}
        {busy
          ? status === "reading"
            ? "Check"
            : ready
              ? "Removing"
              : "Saving"
          : ready
            ? "Remove"
            : "Save"}
      </button>
      <span role="status">
        {issue || (!ready && !connected ? "Connect to save the game." : "")}
      </span>
    </div>
  );
}
