import type { HtmlTagDescriptor } from "vite";
import { deployment } from "../web/deployment";

// A link to a crew is a capability. Social previews must always describe the
// public landing page, even when someone shares a room, result or challenge.
export function sharingTags(
  cloudUrl: unknown,
  clip = false,
): HtmlTagDescriptor[] {
  const { trialBase } = deployment(cloudUrl, undefined, "blackout.invalid");
  const site = trialBase?.match(
    /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.convex\.site$/,
  )?.[0];
  const title = clip
    ? "Blackout | Beat Echo in three"
    : "Blackout | Bring back the lights";
  const description = clip
    ? "Our AI player lost 30 seconds. Watch the mistake, take over the order and try to deliver it in three repairs."
    : "One test order. Five minutes. Find the fault in a 3D harbor city, fix it with friends and replay the decisions that brought it back.";
  const image =
    (site ? site + "/" : "./") + (clip ? "film/card.jpg" : "blackout-card.jpg");
  const alt = clip
    ? "Blackout playable clip. Our AI lost 30 seconds. Take over the failed order. The market glows red above the dark city."
    : "Blackout, a five-minute incident response game for one to four players. The market glows red in Port Meridian.";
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
    const page = site + (clip ? "/echo.html" : "/");
    tags.push(meta("og:url", page), {
      tag: "link",
      attrs: { rel: "canonical", href: page },
    });
  }
  return tags;
}
