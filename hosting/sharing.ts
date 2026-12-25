import type { HtmlTagDescriptor } from "vite";
import { deployment } from "../web/deployment";

// A link to a crew is a capability. Social previews must always describe the
// public landing page, even when someone shares a room, result or challenge.
export function sharingTags(
  cloudUrl: unknown,
  page: "game" | "clip" | "guide" = "game",
): HtmlTagDescriptor[] {
  const clip = page === "clip",
    guide = page === "guide";
  const { trialBase } = deployment(cloudUrl, undefined, "blackout.invalid");
  const site = trialBase?.match(
    /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.convex\.site$/,
  )?.[0];
  const title = guide
    ? "Blackout | Play with a guide"
    : clip
      ? "Blackout | Beat Echo in three"
      : "Blackout | Would you charge twice?";
  const description = guide
    ? "Pick a fix, get one clue and see both receipts. Play a practice order with hints at each decision."
    : clip
      ? "Our AI player lost 30 seconds. Watch the mistake, take over the order and try to deliver it in three repairs."
      : "A $12.99 payment freezes. Do you charge again? Pick a fix, read one clue and see both outcomes. Beat a recorded AI solo or vote with up to 64 people.";
  const image =
    (site ? site + "/" : "./") + (clip ? "film/card.jpg" : "blackout-card.jpg");
  const alt = clip
    ? "Blackout playable clip. Our AI lost 30 seconds. Take over the failed order. The market glows red above the dark city."
    : "Blackout. One order, two charges? Two receipts show $12.99 and $25.98 beside the dark checkout tower.";
  const meta = (key: string, content: string): HtmlTagDescriptor => ({
    tag: "meta",
    attrs: { [key.startsWith("og:") ? "property" : "name"]: key, content },
  });
  const tags = [
    meta("og:type", "website"),
    meta("og:title", title),
    meta("og:description", description),
    meta("og:image", image),
    meta("og:image:type", "image/jpeg"),
    meta("og:image:width", "1200"),
    meta("og:image:height", "630"),
    meta("og:image:alt", alt),
    meta("twitter:card", "summary_large_image"),
    meta("twitter:title", title),
    meta("twitter:description", description),
    meta("twitter:image", image),
    meta("twitter:image:alt", alt),
  ];
  if (site) {
    const page = site + (guide ? "/guide.html" : clip ? "/echo.html" : "/");
    tags.push(meta("og:url", page), {
      tag: "link",
      attrs: { rel: "canonical", href: page },
    });
  }
  return tags;
}
