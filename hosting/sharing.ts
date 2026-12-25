import type { HtmlTagDescriptor } from "vite";
import { deployment } from "../web/deployment";

// A link to a crew is a capability. Social previews must always describe the
// public landing page, even when someone shares a room, result or challenge.
export function sharingTags(cloudUrl: unknown): HtmlTagDescriptor[] {
  const { trialBase } = deployment(cloudUrl, undefined, "blackout.invalid");
  const site = trialBase?.match(
    /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.convex\.site$/,
  )?.[0];
  const title = "Blackout | Bring back the lights";
  const description =
    "One test order. Five minutes. Find the fault in a 3D harbor city, fix it with friends and replay the decisions that brought it back.";
  const image = (site ? site + "/" : "./") + "blackout-card.jpg";
  const alt =
    "Blackout, a five-minute incident response game for one to four players. The market glows red in Port Meridian.";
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
    tags.push(meta("og:url", site + "/"), {
      tag: "link",
      attrs: { rel: "canonical", href: site + "/" },
    });
  }
  return tags;
}
