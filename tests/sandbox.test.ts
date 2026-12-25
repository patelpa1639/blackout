import test from "node:test";
import assert from "node:assert/strict";
import {
  bundle,
  runLocal,
  parsePlan,
  runSandbox,
  sandboxOptions,
} from "../tools/sandbox/runner";

test("the portable artifact runs the actual storefront with no dependencies in its working directory", async () => {
  const source = await bundle(
    parsePlan(["replica", "cache", "database", "cache"]),
  );
  assert(!source.includes("DAYTONA_API_KEY"));
  assert(!source.includes(process.cwd()));
  const log = await runLocal(source);
  assert.equal(log.match(/200 GET \/catalog · 0 available/g)?.length, 3);
  assert.match(log, /Sentry · cache\/StockMismatch/);
  assert.match(log, /201 POST \/orders · B-417 queued/);
  assert.match(log, /4 HTTP checks · 1\/1 order delivered/);
});
test("an individual diagnostic can reproduce the original failure without applying a fix", async () => {
  const log = await runLocal(
    await bundle(parsePlan(["checkout", "--initial"])),
  );
  assert.match(log, /500 POST \/payments/);
  assert.match(log, /1 HTTP check · 0\/1 order delivered/);
});
test("the operator can only select known cases and bounded service actions", () => {
  assert.throws(() => parsePlan(["no-such-drill"]));
  assert.throws(() => parsePlan(["checkout", "invalid"]));
  assert.throws(() => parsePlan(["checkout", ...Array(15).fill("gateway")]));
  assert.deepEqual(parsePlan(["queue"]), { incident: "queue", moves: null });
  assert.deepEqual(parsePlan([]), { incident: null, moves: null });
});
for (const failure of ["upload", "process", "exit", "none"]) {
  test(
    "a simulated disposable runner always requests cleanup, failure at " +
      failure,
    async () => {
      let cleaned = 0;
      const instance: Parameters<typeof runSandbox>[0] = {
        fs: {
          uploadFile: async (file, path) => {
            assert.equal(file.toString(), "fixture");
            assert.equal(path, "blackout-probe.cjs");
            if (failure === "upload") throw new Error("upload failed");
          },
        },
        process: {
          executeCommand: async (cmd, _cwd, env) => {
            assert.equal(cmd, "node blackout-probe.cjs");
            assert.deepEqual(env, {});
            if (failure === "process") throw new Error("process failed");
            return { result: "ok", exitCode: failure === "exit" ? 1 : 0 };
          },
        },
        delete: async (timeout, wait) => {
          assert.equal(timeout, 60);
          assert.equal(wait, true);
          cleaned++;
        },
      };
      assert.equal(sandboxOptions.ephemeral, true);
      assert.equal(sandboxOptions.public, false);
      assert.equal(sandboxOptions.networkBlockAll, true);
      const run = runSandbox(instance, Buffer.from("fixture"));
      if (failure === "none") assert.equal(await run, "ok");
      else await assert.rejects(run, /failed/);
      assert.equal(cleaned, 1);
    },
  );
}
