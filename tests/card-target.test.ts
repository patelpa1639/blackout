import assert from "node:assert/strict";
import test from "node:test";
import { blackouts } from "../game/blackouts";
import { incidentIds } from "../game/catalog";
import { recording } from "../game/echo";
import { cardTarget } from "../web/cardTarget";

const site = "https://example.convex.site";
const source = site + "/private?seat=2#room/abcdef";
test("a scorecard opens a public case without reusing a room or live board", () => {
  for (const incident of incidentIds) {
    assert.deepEqual(cardTarget(source, incident), {
      url: site + "/#play/" + incident,
      guide: false,
    });
  }
  for (const incident of blackouts) {
    assert.deepEqual(cardTarget(source, incident), {
      url: site + "/#puzzle/" + incident,
      guide: false,
    });
  }
});
test("only recorded handoff positions can appear in a public code", () => {
  for (const incident of [...incidentIds, ...blackouts]) {
    const stop = recording(incident).moves.length;
    for (let step = 0; step < stop; step++) {
      assert.deepEqual(cardTarget(source, incident, step), {
        url: site + "/#demo/" + incident + "?step=" + step,
        guide: true,
      });
    }
    for (const invalid of [NaN, 0.5, stop, -1, stop + 33]) {
      assert.deepEqual(
        cardTarget(source, incident, invalid),
        cardTarget(source, incident),
      );
    }
  }
});
test("local files and development addresses never offer a scorecard code", () => {
  for (const root of [
    "null",
    "file:///tmp/demo",
    "http://example.test",
    "https://localhost",
    "https://127.0.0.1:3211",
    "https://[::1]",
    "http://127.0.0.1:5173",
  ]) {
    assert.equal(cardTarget(root, "north", 2), null);
  }
});
