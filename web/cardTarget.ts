import { isBlackout } from "../game/blackouts";
import { isScenario, type Scenario } from "../game/catalog";
import { recording } from "../game/echo";
import { onLoopback } from "./deployment";

// A picture may outlive the room. Only encode a public scenario or a point
// in a fixed recording. Never carry over the current hash, path or query.
export function cardTarget(origin: string, incident: Scenario, step?: number) {
  if (!isScenario(incident)) return null;
  let site: URL;
  try {
    site = new URL(origin);
  } catch {
    return null;
  }
  if (site.protocol !== "https:" || onLoopback(site.hostname)) return null;
  if (
    step !== undefined &&
    Number.isSafeInteger(step) &&
    step >= 0 &&
    step < recording(incident).moves.length
  ) {
    return {
      url: site.origin + "/#demo/" + incident + "?step=" + step,
      guide: true,
    };
  }
  return {
    url:
      site.origin + (isBlackout(incident) ? "/#puzzle/" : "/#play/") + incident,
    guide: false,
  };
}
