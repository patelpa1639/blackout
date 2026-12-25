import test from "node:test";
import assert from "node:assert/strict";
import { begin, rewind, settle, submit } from "../game/engine";
import { check } from "../lab/check";
import { loadSolo, parentHash, restoreParent, saveParent } from "../web/solo";
import { read, write } from "../web/storage";

test("long practice histories keep the first Echo result and the most recent runs", async () => {
  const failure = await check("checkout", []);
  const receipt = await check("checkout", ["payments"]);
  const play = (s: ReturnType<typeof begin>) => {
    const live = settle(s, 0, failure, "local", s.changedAt + 5);
    const next = submit(live, "payments", 0, 1, s.changedAt + 1200);
    return settle(next, 1, receipt, "local", s.changedAt + 1205);
  };
  const original = play(begin("checkout", "timed", 1000));
  let current = original;
  for (let i = 0; i < 40; i++) {
    saveParent(current, current === original);
    current = play(rewind(current, 0, current.changedAt + 1000)!);
  }
  for (let i = 0; i < 11; i++) {
    assert.equal(parentHash(), "#solo");
    assert(restoreParent());
    assert.equal(loadSolo()?.mode, "practice");
  }
  assert.equal(parentHash(), "#solo?echo");
  assert(restoreParent());
  assert.deepEqual(loadSolo(), original);
  assert.equal(parentHash(), null);
  assert(!restoreParent());
  write("solo", "{", true);
  assert.equal(loadSolo(), null);
});

test("a quota failure keeps the most recent value for this tab", () => {
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => "old",
      setItem: () => {
        throw Error("Storage full");
      },
    },
  });
  try {
    assert.equal(read("test", true), "old");
    write("test", "new", true);
    assert.equal(read("test", true), "new");
    assert.notEqual(read("test"), "new");
  } finally {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
