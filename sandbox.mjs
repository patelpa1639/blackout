import { Daytona } from "@daytona/sdk";
import { readFile } from "node:fs/promises";
if (!process.env.DAYTONA_API_KEY)
  throw Error("Set DAYTONA_API_KEY in the shell before starting the sandbox.");
const source = await readFile(new URL("./probe.cjs", import.meta.url));
const box = await new Daytona().create({
  language: "typescript",
  autoStopInterval: 5,
  ephemeral: true,
});
try {
  await box.fs.uploadFile(source, "probe.cjs");
  const result = await box.process.executeCommand("node probe.cjs");
  console.log(result.result);
  if (result.exitCode !== 0) throw Error("Checkout check failed");
} finally {
  await box.delete(60, true);
}
