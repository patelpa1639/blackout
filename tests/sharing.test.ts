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

test("the playable clip has a direct public link without room or player data", () => {
  const tags = sharingTags("https://demo.eu-west-1.convex.cloud", "clip");
  const url = "https://demo.eu-west-1.convex.site/echo.html";
  const image = "https://demo.eu-west-1.convex.site/film/card.jpg";
  assert.equal(tags.filter((tag) => tag.attrs?.content === image).length, 2);
  assert.equal(tags.find((t) => t.tag === "link")?.attrs?.href, url);
  assert.equal(
    tags.find((t) => t.attrs?.property === "og:url")?.attrs?.content,
    url,
  );
  assert.equal(
    tags.find((t) => t.attrs?.property === "og:title")?.attrs?.content,
    "Blackout | Beat Echo in three",
  );
  assert.doesNotMatch(JSON.stringify(tags), /#demo|#room|#watch/);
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

test("a shared practice link opens the guide directly and carries no current game", () => {
  const tags = sharingTags("https://demo.convex.cloud", "guide");
  const page = "https://demo.convex.site/guide.html";
  assert.equal(tags.find((t) => t.tag === "link")?.attrs?.href, page);
  assert.equal(
    tags.find((t) => t.attrs?.property === "og:url")?.attrs?.content,
    page,
  );
  assert.match(
    String(tags.find((t) => t.attrs?.property === "og:title")?.attrs?.content),
    /Play with a guide/,
  );
  assert.doesNotMatch(JSON.stringify(tags), /#call|#vote|#room|#watch/);
});
