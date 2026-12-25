import { practice } from "./practice";
import { isIncident, type Incident } from "../game/catalog";
import { finished, type Shift } from "../game/engine";

// Storage can be disabled in private embedded browsers. Retain an in-memory
// game even when persistence is unavailable.
const memory = new Map<string, string>();
const unsaved = new Set<string>();
const prefix = "blackout:v2:";
export function read(name: string, session = false): string | null {
  const key = (session ? "tab:" : "device:") + name;
  const cached = memory.get(key) ?? null;
  if (practice || unsaved.has(key)) return cached;
  try {
    return (session ? sessionStorage : localStorage).getItem(prefix + name);
  } catch {
    return cached;
  }
}
export function write(name: string, value: string, session = false) {
  const key = (session ? "tab:" : "device:") + name;
  memory.set(key, value);
  if (practice) return;
  try {
    (session ? sessionStorage : localStorage).setItem(prefix + name, value);
    unsaved.delete(key);
  } catch {
    // Quota can run out even when the old value is still readable.
    unsaved.add(key);
  }
}
export function sessionKey() {
  const known = read("seat", true);
  if (known && /^[a-z0-9-]{36}$/.test(known)) return known;
  const key = crypto.randomUUID();
  write("seat", key, true);
  return key;
}
export function personalBest(id: Incident) {
  const ms = Number(read("best:" + id));
  return ms > 0 && ms < 300000 ? ms : null;
}
export function recordBest(s: Shift) {
  if (
    !finished(s) ||
    !isIncident(s.incident) ||
    s.phase !== "won" ||
    s.mode !== "timed"
  )
    return;
  const prior = personalBest(s.incident);
  if (prior === null || s.spent < prior)
    write("best:" + s.incident, String(s.spent));
}
