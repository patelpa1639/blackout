// Convex can pick an existing target even in anonymous mode. Check both sets
// of env files before starting the CLI. Never include secret values in errors.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "dotenv";
import { deployment } from "../web/deployment";

function check(env: NodeJS.ProcessEnv, source: string) {
  function reject(name: string): never {
    throw Error(
      `Local play stopped. Check ${name} in ${source}. Use a fresh checkout and a shell without cloud settings for the local demo.`,
    );
  }
  for (const key of [
    "CONVEX_DEPLOY_KEY",
    "CONVEX_DEPLOYMENT_TOKEN",
    "CONVEX_SELF_HOSTED_URL",
    "CONVEX_SELF_HOSTED_ADMIN_KEY",
  ]) {
    if (env[key]) reject(key);
  }
  if (env.CONVEX_ALLOW_ANONYMOUS === "false") reject("CONVEX_ALLOW_ANONYMOUS");
  if (
    env.CONVEX_DEPLOYMENT &&
    !/^anonymous:anonymous-[\w-]+$/.test(env.CONVEX_DEPLOYMENT)
  )
    reject("CONVEX_DEPLOYMENT");
  for (const key of ["VITE_CONVEX_URL", "VITE_CONVEX_SITE_URL"]) {
    if (env[key] && !deployment(env[key], undefined, "127.0.0.1").localServer)
      reject(key);
  }
}

export function checkLocal(
  mode: "development" | "production",
  env: NodeJS.ProcessEnv = process.env,
  root = process.cwd(),
) {
  check(env, "the shell");
  for (const file of [
    ".env",
    ".env.local",
    ".env." + mode,
    ".env." + mode + ".local",
  ]) {
    const path = join(root, file);
    if (existsSync(path)) check(parse(readFileSync(path)), file);
  }
}
