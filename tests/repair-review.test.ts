import test from "node:test";
import assert from "node:assert/strict";
import { blackouts } from "../game/blackouts";
import { districtIds, incidentIds, type District } from "../game/catalog";
import { recording } from "../game/echo";
import { repairDecisions } from "../game/recording";
import { appliedPenalty, repairNotes } from "../game/repairReview";
import { guideCheckpoint, loadLesson } from "../game/lesson";
import { configuration, faults, repair } from "../lab/store";

test("a retry starts before the chosen repair and explains every remaining mistake in that recording", async () => {
  let handoffs = 0;
  for (const id of [...incidentIds, ...blackouts]) {
    const { state } = await loadLesson(id, "0");
    const { moves } = recording(id);
    for (let after = 0; after < moves.length; after++) {
      const saved = guideCheckpoint(state, after)!;
      const links = repairDecisions(id, after);
      const path = links.map((l) => l.node);
      assert.deepEqual(
        path,
        saved.original.map((s) => s.node),
      );
      const notes = repairNotes(id, path, saved.setup);
      for (const [i, link] of links.entries()) {
        assert(link.step > after);
        const move = moves[link.step - 1];
        assert.equal(move.kind, "repair");
        assert.equal(move.node, link.node);
        assert.equal(!!notes[i], !!move.penalty);
        assert.equal(!!notes[i], !saved.original[i].progress);
        if (i) assert(link.step > links[i - 1].step);
      }
      handoffs++;
    }
  }
  assert.equal(handoffs, 148);
});

test("a failed repair is explained from the configuration before it, including earlier changes in a rewind", () => {
  const history: District[] = [
    "cache",
    "database",
    "gateway",
    "cache",
    "payments",
    "workers",
  ];
  const snapshot = history.slice();
  const notes = repairNotes("north", history);
  assert.match(notes[0]!, /showed zero/);
  assert.equal(notes[1], null);
  assert.match(notes[2]!, /entrance was already open/);
  assert.equal(notes[3], null);
  assert.match(notes[4]!, /2\.7/);
  assert.equal(notes[5], null);
  for (let i = 1; i < history.length; i++)
    assert.deepEqual(
      repairNotes("north", history.slice(i), history.slice(0, i)),
      notes.slice(i),
    );
  assert.deepEqual(history, snapshot);
  assert.match(repairNotes("replica", ["workers"])[0]!, /no connections/);
  assert.match(repairNotes("queue", ["database"])[0]!, /did not free/);
  assert.match(
    repairNotes("replica", ["database"], ["database"])[0]!,
    /12,402/,
  );
  assert.match(repairNotes("queue", ["cache"])[0]!, /12,402/);
});

test("the replay only calls a move a mistake when it removed no fault", () => {
  for (const id of [...incidentIds, ...blackouts]) {
    for (const prior of [[], ...districtIds.map((n) => [n])]) {
      const city = configuration(id, prior);
      const before = faults(city);
      if (!before.length) continue;
      for (const node of districtIds) {
        const [note] = repairNotes(id, [node], prior);
        const after = faults(repair(city, node));
        assert.equal(note === null, after.length < before.length);
        if (note) {
          assert.equal(
            note.includes("zero"),
            node === "cache" && before.includes("database"),
          );
          assert(note.length <= 74);
        }
      }
    }
  }
});
test("the report and replay charge only the time remaining on the clock", () => {
  assert.equal(appliedPenalty({ at: 2000, penalty: 30000 }), 30000);
  assert.equal(appliedPenalty({ at: 299750, penalty: 30000 }), 250);
  assert.equal(appliedPenalty({ at: 299750, penalty: 0 }), 0);
});
