import assert from "node:assert/strict";
import test from "node:test";
import { sharingTags } from "../hosting/sharing";

test("public link previews point at the static site, including regional deployments", () => {
  const tags = sharingTags("https://demo.eu-west-1.convex.cloud");
  const base = "https://demo.eu-west-1.convex.site/";
  const img = base + "blackout-card.jpg";
  assert.equal(tags.find((t) => t.tag === "link")?.attrs?.href, base);
  assert.equal(tags.filter((t) => t.attrs?.content === img).length, 2);
  assert.equal(
    tags.find((t) => t.attrs?.property === "og:url")?.attrs?.content,
    base,
  );
});

test("private, incomplete and local URLs never enter a social preview", () => {
  for (const url of [
    undefined,
    "http://127.0.0.1:3210",
    "https://demo.convex.cloud/#room/abc",
    "https://demo.convex.cloud/?key=abc",
    "https://abc:abc@demo.convex.cloud",
    "https://abc.invalid",
  ]) {
    const tags = sharingTags(url);
    assert.equal(
      tags.some((tag) => tag.tag === "link"),
      false,
    );
    assert.doesNotMatch(JSON.stringify(tags), /abc|localhost|127\.0\.0\.1/);
    assert.equal(
      tags.find((t) => t.attrs?.property === "og:image")?.attrs?.content,
      "./blackout-card.jpg",
    );
  }
});
