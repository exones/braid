// node --import ./spytrace.mjs cli.js ... : logs every synchronous child process with its time since start and duration to $SPY_FILE
import cp from "node:child_process";
import { appendFileSync } from "node:fs"; import { threadId } from "node:worker_threads";
const f = process.env.SPY_FILE;
const t0 = performance.now();
for (const name of ["spawnSync", "execFileSync", "execSync"]) {
  const orig = cp[name];
  cp[name] = function (...a) {
    const t = performance.now();
    try { return orig.apply(this, a); } finally {
      const c = typeof a[1] === "object" && Array.isArray(a[1]) ? `${a[0]} ${a[1].slice(0, 4).join(" ")}` : String(a[0]).slice(0, 80);
      appendFileSync(f, `T${threadId}\t${((t - t0) / 1000).toFixed(2)}\t${((performance.now() - t) * 1).toFixed(0)}ms\t${name}\t${c}\n`);
    }
  };
}
import { syncBuiltinESMExports } from "node:module"; syncBuiltinESMExports();
{
  const orig = cp.execFile;
  cp.execFile = function (...a) {
    const t = performance.now();
    const cb = a.at(-1);
    const args = Array.isArray(a[1]) ? a[1].join(" ").slice(0, 90) : "";
    if (typeof cb === "function") a[a.length - 1] = function (...r) { appendFileSync(f, `T${threadId}\t${((t - t0) / 1000).toFixed(2)}\t${(performance.now() - t).toFixed(0)}ms\texecFile\t${a[0]} ${args}\n`); return cb.apply(this, r); };
    return orig.apply(this, a);
  };
  syncBuiltinESMExports();
}
