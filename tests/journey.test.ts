import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3, PerspectiveCamera } from "three";
import { check } from "../lab/check";
import { itinerary } from "../web/city/journey";
import { anchors, positions } from "../web/city/atlas";
import { pose } from "../web/city/camera";
import { roofs } from "../web/city/poster.json";

test("the map follows attempted hops and marks a false HTTP 200 as failed", async () => {
  const empty = await check("stock", []);
  const failed = itinerary(empty);
  assert.equal(failed.length, 2);
  assert.equal(empty.hops[1].status, 200);
  assert.equal(failed[0].failed, false);
  assert.equal(failed[1].failed, true);
  assert.deepEqual(failed[1].from, anchors.gateway);
  assert.deepEqual(failed[1].to, anchors.cache);
  const recovered = itinerary(await check("stock", ["cache"]));
  assert.equal(recovered.length, 4);
  assert.equal(
    recovered.some((step) => step.failed),
    false,
  );
  assert.deepEqual(recovered.at(-1)!.to, anchors.workers);
});
test("the five still-image targets agree with the real camera", () => {
  const camera = new PerspectiveCamera(32, 1, 0.5, 680);
  pose(
    camera,
    { cx: 0.5, cy: 0.445, width: 104, tilt: 0.5, yaw: 0.68 },
    1800,
    1125,
  );
  positions.forEach((xyz, i) => {
    const p = new Vector3(...xyz).project(camera);
    assert.ok(Math.abs(roofs[i][0] - (p.x + 1) / 2) < 0.00001);
    assert.ok(Math.abs(roofs[i][1] - (1 - p.y) / 2) < 0.00001);
  });
});
