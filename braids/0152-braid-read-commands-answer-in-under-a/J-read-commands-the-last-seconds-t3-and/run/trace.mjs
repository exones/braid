// Usage: node trace.mjs <cli.js> <repo> <spy.mjs> <command...>   Prints the processes one run starts, with their times (two runs, the second shown).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os"; import path from "node:path";
const [cli, repo, spy, ...cmd] = process.argv.slice(2);
const tmp = mkdtempSync(path.join(os.tmpdir(), "trace-"));
const home = process.env.TRACE_HOME ?? undefined;
for (const i of [1, 2]) {
  const out = path.join(tmp, `o${i}.jsonl`);
  const env = { ...process.env, BRAID_SPY_OUT: out, ...(home ? { HOME: home, USERPROFILE: home } : {}) };
  spawnSync(process.execPath, ["--import", new URL(`file:///${spy.replace(/\\/g, "/")}`).href, cli, ...cmd], { cwd: repo, env, encoding: "utf8" });
  if (i === 2) console.log(readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => { const j = JSON.parse(l); return j.summary ? `TOTAL ${j.totalMs} ms; sync ${j.syncProcesses} (${j.syncMs} ms), async ${j.asyncProcesses}` : `${j.kind.padEnd(5)} ${String(j.ms).padStart(5)} ${j.what.slice(0, 110)}`; }).join("\n"));
}
rmSync(tmp, { recursive: true, force: true });
