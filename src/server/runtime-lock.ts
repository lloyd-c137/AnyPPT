import { closeSync, openSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// One production process per checkout keeps Next's asset manifest consistent.
export function acquireRuntimeLock(activity: string) {
  const path = resolve(".anyppt-process.json");
  try {
    const owner = JSON.parse(readFileSync(path, "utf8")) as { pid: number; activity: string };
    let alive = false;
    try { process.kill(owner.pid, 0); alive = true; } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
    if (alive) throw new Error(`AnyPPT is ${owner.activity} (PID ${owner.pid}). Stop that process before ${activity}. Sessions are kept in memory.`);
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const descriptor = openSync(path, "wx");
  writeFileSync(descriptor, JSON.stringify({ pid: process.pid, activity }));
  closeSync(descriptor);
  process.once("exit", () => {
    try {
      if (JSON.parse(readFileSync(path, "utf8")).pid === process.pid) unlinkSync(path);
    } catch { /* A removed checkout or replaced lock needs no cleanup. */ }
  });
}
