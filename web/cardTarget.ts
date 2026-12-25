import { isBlackout } from "../game/blackouts";
import { isScenario, type Scenario } from "../game/catalog";
import { recording } from "../game/echo";
import { onLoopback } from "./deployment";
import { isCase } from "../game/calls";
import { orderInvite } from "../game/shipment";

// A picture may outlive the room. Only encode a public scenario or a point
// in a fixed recording. Never carry over the current hash, path or query.
function publicSite(origin: string) {
  let site: URL;
  try {
    site = new URL(origin);
  } catch {
    return null;
  }
  if (
    site.protocol !== "https:" ||
    site.username ||
    site.password ||
    onLoopback(site.hostname)
  )
    return null;
  return site.origin;
}
export function orderTarget(origin: string, seed: number) {
  const site = publicSite(origin);
  return site && isCase(seed) ? site + "/" + orderInvite(seed) : null;
}
export function cardTarget(origin: string, incident: Scenario, step?: number) {
  if (!isScenario(incident)) return null;
  const site = publicSite(origin);
  if (!site) return null;
  if (
    step !== undefined &&
    Number.isSafeInteger(step) &&
    step >= 0 &&
    step < recording(incident).moves.length
  ) {
    return {
      url: site + "/#demo/" + incident + "?step=" + step,
      guide: true,
    };
  }
  return {
    url: site + (isBlackout(incident) ? "/#puzzle/" : "/#play/") + incident,
    guide: false,
  };
}
