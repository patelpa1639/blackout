import { incidentIds, isIncident, type Scenario } from "../game/catalog";
export function clock(ms: number, countdown = false) {
  const seconds = Math.max(
    0,
    countdown ? Math.ceil(ms / 1000) : Math.floor(ms / 1000),
  );
  return (
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0")
  );
}
export function short(ms: number) {
  return ms >= 60000 ? clock(ms) : Math.max(0.1, ms / 1000).toFixed(1) + "s";
}
export function raceTime(ms: number) {
  return clock(ms) + "." + String(Math.floor(ms % 1000)).padStart(3, "0");
}
export const boardDate = (day: string) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export const money = (n: number) => dollars.format(n);
export const number = (id: Scenario) =>
  isIncident(id) ? String(incidentIds.indexOf(id) + 1).padStart(2, "0") : "??";
