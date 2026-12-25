import test from "node:test";
import assert from "node:assert/strict";
import { districtIds, districts } from "../game/catalog";
import { parseCommand } from "../game/commands";
test("every command label has an exact, bounded voice equivalent", () => {
  for (const node of districtIds) {
    assert.deepEqual(parseCommand("Please inspect " + node + "."), {
      kind: "look",
      node,
    });
    assert.deepEqual(parseCommand(districts[node].action), {
      kind: "act",
      node,
    });
  }
  for (const text of [
    "do not restart workers",
    "I think we should not roll back",
    "",
    "inspect gateway and restart workers",
    "release 2.7",
  ])
    assert.equal(parseCommand(text), null);
});
