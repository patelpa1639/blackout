import test from "node:test";
import assert from "node:assert/strict";
import { initial, step, elapsed, missions } from "./engine.js";
for (const [i, m] of missions.entries())
  test(m.title, () => {
    const s = initial(i, 1000);
    const miss = step(s, (m.solution + 1) % 3, 2000);
    assert.equal(elapsed(miss, 3000), 32);
    const win = step(miss, m.solution, 4000);
    assert.equal(elapsed(win, 50000), 33);
    assert.equal(step(win, 1, 60000), win);
    assert.equal(step(miss, m.solution, 271000), miss);
    assert.equal(step(s, -1, 3000), s);
  });
