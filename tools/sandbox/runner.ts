import { build } from "esbuild";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isDistrict,
  isScenario,
  maxActions,
  type District,
  type Scenario,
} from "../../game/catalog";
import { parseSailing } from "../../game/shipment";

export type Plan =
  | { incident: Scenario | null; moves: District[] | null }
  | { order: number | null };
export function parsePlan(args: string[]): Plan {
  if (!args.length) return { incident: null, moves: null };
  const [incident, ...moves] = args;
  if (incident === "order") {
    if (!moves.length) return { order: null };
    const seed = parseSailing(moves[0]);
    if (moves.length !== 1 || seed === null)
      throw Error("Pass one known sailing name, or omit it to test all eight.");
    return { order: seed };
  }
  if (isScenario(incident) && moves.length === 1 && moves[0] === "--initial")
    return { incident, moves: [] };
  if (
    !isScenario(incident) ||
    !moves.every(isDistrict) ||
    moves.length > maxActions
  )
    throw new Error(
      "Pass a known incident and up to " + maxActions + " service names.",
    );
  return { incident, moves: moves.length ? moves : null };
}
export async function bundle(plan: Plan) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL("./probe.ts", import.meta.url))],
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    minify: true,
    target: "node20",
    sourcemap: false,
    define: {
      __BLACKOUT_PLAN__: JSON.stringify(plan),
      "process.env.NODE_ENV": '"production"',
    },
  });
  return Buffer.from(result.outputFiles[0].contents);
}

const filename = "blackout-probe.cjs";
export async function runLocal(source: Buffer) {
  const dir = await mkdtemp(join(tmpdir(), "blackout-orders-"));
  try {
    const path = join(dir, filename);
    await writeFile(path, source, { mode: 0o600 });
    const { stdout } = await promisify(execFile)(process.execPath, [path], {
      cwd: dir,
      env: {},
      timeout: 60000,
    });
    return stdout.trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
type Disposable = {
  fs: {
    uploadFile: (file: Buffer, path: string, timeout: number) => Promise<void>;
  };
  process: {
    executeCommand: (
      command: string,
      cwd: undefined,
      env: Record<string, string>,
      timeout: number,
    ) => Promise<{ result: string; exitCode: number }>;
  };
  delete: (timeout: number, wait: boolean) => Promise<void>;
};
export const sandboxOptions = {
  language: "typescript",
  public: false,
  networkBlockAll: true,
  autoStopInterval: 2,
  ttlMinutes: 10,
  ephemeral: true,
} as const;
export async function runSandbox(box: Disposable, source: Buffer) {
  try {
    await box.fs.uploadFile(source, filename, 30);
    const reply = await box.process.executeCommand(
      "node " + filename,
      undefined,
      {},
      60,
    );
    if (reply.exitCode !== 0)
      throw new Error(
        "Sandbox reproduction failed with exit code " + reply.exitCode,
      );
    return reply.result.trim();
  } finally {
    await box.delete(60, true);
  }
}
