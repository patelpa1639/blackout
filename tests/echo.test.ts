import assert from "node:assert/strict";
import test from "node:test";
import { incidentIds, isDistrict, type District } from "../game/catalog";
import { echo, headStart } from "../game/recording";
import { check } from "../lab/check";
for (const id of incidentIds)
  test("Echo can replay " + id, async () => {
    const recording = echo(id);
    const opened = new Set<District>();
    const actions: District[] = [];
    let elapsed = headStart;
    for (const m of recording.moves) {
      assert.ok(isDistrict(m.node));
      assert.equal(m.at, elapsed + m.duration);
      assert.ok(m.duration > 0);
      elapsed = m.at + m.penalty;
      assert.doesNotMatch(m.radio, /https?:|@|password|token|bearer|<|>/i);
      if (m.kind === "inspect") opened.add(m.node);
      else {
        assert.ok(opened.has(m.node));
        assert.equal((await check(id, actions)).passed, false);
        actions.push(m.node);
      }
    }
    assert.equal((await check(id, actions)).passed, true);
    assert.equal(elapsed, recording.spent);
  });
