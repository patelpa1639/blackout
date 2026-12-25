import {
  parsePlan,
  bundle,
  runLocal,
  runSandbox,
  sandboxOptions,
} from "./sandbox/runner";

const [target, ...args] = process.argv.slice(2);
if (target !== "local" && target !== "daytona")
  throw new Error("Choose local or daytona.");
if (target === "daytona" && !process.env.DAYTONA_API_KEY)
  throw new Error(
    "Daytona needs DAYTONA_API_KEY. Run npm run reproduce for a local test.",
  );
const source = await bundle(parsePlan(args));
if (target === "local") {
  console.log(await runLocal(source));
} else {
  const { Daytona } = await import("@daytona/sdk");
  const box = await new Daytona().create(sandboxOptions, { timeout: 90 });
  console.log(await runSandbox(box, source));
}
