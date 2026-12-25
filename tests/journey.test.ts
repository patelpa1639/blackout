import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector2, Vector3, PerspectiveCamera } from "three";
import { check } from "../lab/check";
import { calls, turns } from "../game/calls";
import { itinerary, journey } from "../web/city/journey";
import { callRoute, reportRoute } from "../web/city/route";
import { followStop, framing } from "../web/city/layout";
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

test("the parcel only reaches visited roofs and switches the last leg after the test", async () => {
  const scene = journey(new Vector2(720, 480));
  for (const i of turns) {
    const pending = callRoute(i, false);
    const passed = callRoute(i, true);
    assert.notEqual(pending.id, passed.id);
    assert.deepEqual(
      itinerary(pending).map((leg) => leg.to),
      turns.slice(0, i + 1).map((t) => anchors[calls[t].district]),
    );
    assert.deepEqual(
      itinerary(pending).map((leg) => leg.failed),
      turns.slice(0, i + 1).map((t) => t === i),
    );
    assert.ok(itinerary(passed).every((leg) => !leg.failed));
    scene.follow(pending);
    const held = scene.mesh.geometry;
    scene.tick(0.25, 1);
    assert.equal(scene.material.uniforms.cursor.value, i + 0.2);
    scene.follow(callRoute(i, false));
    assert.equal(scene.mesh.geometry, held);
    scene.follow(passed);
    assert.notEqual(scene.mesh.geometry, held);
    scene.tick(0, 1);
    assert.equal(scene.material.uniforms.motion.value, 0);
  }
  scene.follow(reportRoute(await check("replica", [])));
  assert.equal(scene.material.uniforms.cargo.value, 0);
  scene.follow();
  assert.equal(scene.mesh.visible, false);
  scene.mesh.geometry.dispose();
  scene.material.dispose();
});

test("the approaching parcel and current roof stay in the city area during each camera orbit", () => {
  for (const [w, h, aw, ah] of [
    [320, 568, 312, 106],
    [390, 844, 382, 299],
    [768, 1024, 752, 370],
    [1024, 768, 563, 622],
    [1440, 900, 821, 738],
    [2560, 1080, 1460, 886],
  ]) {
    const area = { x: w - aw, y: (h - ah) / 2, w: aw, h: ah };
    const camera = new PerspectiveCamera(32, 1, 0.5, 680);
    for (const turn of turns)
      for (const rotation of [-0.052, 0, 0.052]) {
        const view = followStop(
          framing(w, h, area, true, rotation, 1),
          turn,
          area,
          w,
          h,
        );
        pose(camera, view, w, h);
        for (const p of itinerary(callRoute(turn, false)).map(
          (leg) => leg.to,
        )) {
          const pt = new Vector3(...p).project(camera);
          const x = ((pt.x + 1) * w) / 2,
            y = ((1 - pt.y) * h) / 2;
          assert(
            x >= area.x && x <= area.x + aw && y >= area.y && y <= area.y + ah,
            [w, h, turn, rotation, x, y].join("/"),
          );
        }
      }
  }
});
