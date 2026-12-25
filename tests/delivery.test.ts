import assert from "node:assert/strict";
import { test } from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { calls, callCount, turns } from "../game/calls";
import { summarize } from "../game/audience";
import { deliveryFrames, frameName } from "../game/delivery";
import { testBoth } from "../lab/calls";
import {
  buoyRadius,
  departure,
  dispatchShot,
  shippingLane,
} from "../web/city/dispatch";
import { pose } from "../web/city/camera";

test("the film pairs the actual experiments for all eight orders and keeps private picks off the shared wall", async () => {
  for (let seed = 0; seed < callCount; seed++) {
    const tests = await Promise.all(turns.map((t) => testBoth(seed, t)));
    const rows = tests.map((test) => ({
      test,
      first: null,
      final: test.success,
    }));
    const replay = deliveryFrames({ scope: "self", rows });
    const group = deliveryFrames({
      scope: "room",
      rows: tests.map((test) => ({
        test,
        totals: summarize([
          { first: 0, final: 0 },
          { first: 0, final: 1 },
          { first: 1, final: null },
          { first: null, final: 1 },
        ]),
      })),
    });
    assert.equal(replay.length, 7);
    assert.equal(
      replay.reduce((a, b) => a + b.ms, 0),
      30000,
    );
    assert.equal(new Set(replay.map(frameName)).size, 7);
    for (const i of turns) {
      const pair = replay.slice(i * 2, i * 2 + 2);
      const test = tests[i];
      assert.notEqual(pair[0].choice, pair[1].choice);
      assert.equal(pair[1].choice, test.success);
      for (const [n, frame] of pair.entries()) {
        assert.equal(frame.stop, i);
        assert.equal(frame.working, !!n);
        assert.notEqual(frame.choice, null);
        const result = test.results[frame.choice!];
        assert.equal(frame.value, result.value);
        assert.equal(frame.detail, result.detail);
        assert.equal(frame.fix, calls[i].fixes[frame.choice!].name);
        assert.equal(frame.working, !result.issue);
        assert.match(frame.human, /^You Missed → [AB]/);
        const room = group[i * 2 + n];
        assert.equal(
          room.human,
          frame.choice === 0 ? "1 of 3 picked A" : "2 of 3 picked B",
        );
        assert.deepEqual({ ...room, human: frame.human }, frame);
      }
    }
    assert.equal(replay[6].human, "You 3/3");
    assert.equal(replay[6].stop, "ship");
    assert.ok(!JSON.stringify(group).includes("You "));
    assert.throws(() =>
      deliveryFrames({ scope: "self", rows: rows.slice(0, 2) }),
    );
  }
});
test("the freighter clears the quay, both navigation markers and the outbound traffic lane", () => {
  let forward = 0;
  for (let i = 0; i <= 100; i++) {
    const { x, z, yaw } = departure(i / 100);
    assert(z > forward);
    forward = z;
    for (let foot = -7; foot <= 7.4; foot += 0.2) {
      const a = x + Math.sin(yaw) * foot,
        b = z + Math.cos(yaw) * foot;
      if (b < 23.5) assert(a > 45.3 + 2.12);
      for (const j of [0, 1, 2]) {
        const radius = buoyRadius(j);
        assert(
          Math.hypot(
            a - radius * Math.cos((j * Math.PI) / 8),
            b - radius * Math.sin((j * Math.PI) / 8),
          ) >
            2.12 + 0.26,
        );
      }
      assert(Math.hypot(a, b) < shippingLane - 4 - 2.12);
    }
  }
  assert.equal(departure(0).speed, 0);
  assert.deepEqual(departure(-1), departure(0));
  assert.deepEqual(departure(1.1), departure(1));
});
test("the camera keeps the bow and stern in the frame at every point in the departure", () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1440, 900],
    [2560, 1080],
  ]) {
    const portrait = w < 801 && h >= 501;
    const area = portrait
      ? {
          x: w * 0.02,
          y: h * 0.1,
          w: w * 0.96,
          h: h * (h <= 740 ? 0.31 : 0.41),
        }
      : { x: w * 0.38, y: h * 0.122, w: w * 0.57, h: h * 0.7 };
    const camera = new PerspectiveCamera(32, 1, 0.5, 680);
    for (let j = 0; j <= 60; j++) {
      const t = j / 60;
      const shot = dispatchShot(
        {
          stop: "ship",
          fixed: true,
          index: 6,
          animated: true,
          progress: { current: t },
        },
        area,
        w,
        h,
      );
      const ship = departure(t);
      pose(camera, shot.view, w, h, shot.aim);
      for (const forward of [-7, 7.4]) {
        const point = new Vector3(
          ship.x + Math.sin(ship.yaw) * forward,
          1.5,
          ship.z + Math.cos(ship.yaw) * forward,
        ).project(camera);
        const x = ((point.x + 1) * w) / 2,
          y = ((1 - point.y) * h) / 2;
        assert(x > area.x && x < area.x + area.w);
        assert(y > area.y && y < area.y + area.h);
        assert(point.z > -1 && point.z < 1);
      }
    }
  }
});
