import { isIncident, type Incident } from "../game/catalog";
import { finished, type Shift } from "../game/engine";

// Storage can be disabled in private embedded browsers. Retain an in-memory
// game even when persistence is unavailable.
const memory = new Map<string, string>();
const prefix = "blackout:v2:";
export function read(name: string, session = false): string | null {
  try {
    return (
      (session ? sessionStorage : localStorage).getItem(prefix + name) ??
      memory.get(name) ??
      null
    );
  } catch {
    return memory.get(name) ?? null;
  }
}
export function write(name: string, value: string, session = false) {
  memory.set(name, value);
  try {
    (session ? sessionStorage : localStorage).setItem(prefix + name, value);
  } catch {
    /* Storage disabled. */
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
