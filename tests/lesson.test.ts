import test from "node:test";
import assert from "node:assert/strict";
import { incidentIds } from "../game/catalog";
import { blackouts } from "../game/blackouts";
import { recording } from "../game/echo";
import { pendingActions, rewind } from "../game/engine";
import { lessonFrame, loadLesson } from "../game/lesson";
import { check } from "../lab/check";

test("every recorded decision hands off exactly the displayed evidence to an unranked exercise", async () => {
  let count = 0;
  for (const id of [...incidentIds, ...blackouts]) {
    const lesson = await loadLesson(id, null);
    assert.equal(lesson.paused, false);
    const moves = recording(id).moves;
    const original = JSON.stringify(lesson.state);
    for (let step = 0; step <= moves.length; step++) {
      const frame = lessonFrame(lesson.state, step);
      assert.equal(
        frame.at,
        step ? moves[step - 1].at + moves[step - 1].penalty : 0,
      );
      const retry = rewind(lesson.state, frame.test, 190000);
      if (step === moves.length) {
        assert(frame.report.passed);
        assert.equal(retry, null);
        continue;
      }
      assert(retry);
      assert.equal(retry.mode, "practice");
      assert.equal(retry.spent, 0);
      assert.equal(retry.contest, undefined);
      assert.equal(retry.rewind?.test, frame.test + 1);
      const evidence = await check(id, pendingActions(retry));
      assert.deepEqual(evidence.hops, frame.report.hops, id + " step " + step);
      assert.deepEqual(evidence.readings, frame.report.readings);
      assert.equal(
        evidence.issue?.fingerprint,
        frame.report.issue?.fingerprint,
      );
      count++;
    }
    assert.equal(JSON.stringify(lesson.state), original);
  }
  assert.equal(count, 148);
});

test("a tutorial URL resumes a valid step and handles malformed or out-of-range values", async () => {
  for (const value of ["-1", "2.5", "NaN", "9e12", "undefined", "5", "7"]) {
    const example = await loadLesson("replica", value);
    assert.equal(example.step, 0);
    assert(example.paused);
  }
  const { state, step } = await loadLesson("replica", "3");
  assert.equal(step, 3);
  assert.equal(lessonFrame(state, step).test, 1);
  assert.equal(
    lessonFrame(state, step).report.readings.database.metric,
    "12,402 items",
  );
  assert.equal(lessonFrame(state, step).report.hops.at(-1)?.status, 200);
  assert.equal(lessonFrame(state, step + 1).report.hops.at(-1)?.status, 201);
});
