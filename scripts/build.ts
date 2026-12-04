import { spawnSync } from "node:child_process";
import { acquireRuntimeLock } from "../src/server/runtime-lock";

try {
  acquireRuntimeLock("building");
  const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : "Build could not start.");
  process.exitCode = 1;
}
