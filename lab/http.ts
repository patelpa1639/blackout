import {
  isDistrict,
  isIncident,
  type Incident,
  type District,
} from "../game/catalog";
import { check } from "./check";

// Share a reproducible test, never a room key. A fixed set of operations against
// the throwaway fixture is the entire input. There is no URL or code parameter.
export function trialPath(incident: Incident, actions: readonly District[]) {
  return (
    "/trial/" + incident + (actions.length ? "?fix=" + actions.join(",") : "")
  );
}
export async function serveTrial(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const name = url.pathname.slice("/trial/".length);
  const fixes = url.searchParams.get("fix")?.split(",") ?? [];
  if (
    request.method !== "GET" ||
    !url.pathname.startsWith("/trial/") ||
    !isIncident(name) ||
    fixes.length > 13 ||
    !fixes.every(isDistrict)
  ) {
    return new Response("Unknown drill or action", { status: 400 });
  }
  const report = await check(name, fixes);
  return new Response(JSON.stringify(report, null, 2), {
    // The outer request reproduces the status at which the customer stopped.
    status: report.hops.at(-1)!.status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
