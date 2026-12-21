// Preload for the board under measurement (NODE_OPTIONS=--import <this>): logs every blocking child-process call (spawnSync, execFileSync,
// execSync) with its duration and command, and every second the longest event-loop stall. Output: $LAGPROBE_OUT (default stderr), one line each.
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { appendFileSync } from "node:fs";
const out = process.env.LAGPROBE_OUT;
const log = (s) => { const line = `${new Date().toISOString()} pid=${process.pid} ${s}\n`; if (out) { appendFileSync(out, line); } else { process.stderr.write(line); } };
for (const name of ["spawnSync", "execFileSync", "execSync"]) {
  const orig = cp[name];
  cp[name] = function (...args) {
    const a = performance.now();
    try { return orig.apply(this, args); } finally {
      const ms = Math.round(performance.now() - a);
      if (ms >= 50) { log(`${name} ${ms}ms ${String(args[0]).slice(0, 60)} ${Array.isArray(args[1]) ? args[1].join(" ").slice(0, 80) : ""}`); }
    }
  };
}
// The synchronous part of starting a child (CreateProcess on Windows) blocks the loop too: log spawn/execFile calls whose call itself took 30 ms or more.
for (const name of ["spawn", "execFile"]) {
  const orig = cp[name];
  cp[name] = function (...args) {
    const a = performance.now();
    try { return orig.apply(this, args); } finally {
      const ms = Math.round(performance.now() - a);
      if (ms >= 30) { log(`${name}-call ${ms}ms ${String(args[0]).slice(-40)} ${Array.isArray(args[1]) ? args[1].join(" ").slice(0, 70) : ""}`); }
    }
  };
}
syncBuiltinESMExports();
const h = monitorEventLoopDelay({ resolution: 10 }); h.enable();
setInterval(() => { const max = Math.round(h.max / 1e6); if (max >= 200) { log(`loop-stall max=${max}ms p99=${Math.round(h.percentile(99) / 1e6)}ms`); } h.reset(); }, 1000).unref();
log(`start ${process.argv.slice(1).join(" ").slice(-60)}`);
process.on("exit", () => log(`exit after ${Math.round(performance.now())}ms ${process.argv.slice(2).join(" ")}`));
// With LAGPROBE_PROFILE=<file>[,<ms>]: a CPU profile of the main thread from start for <ms> (default 60000), written to <file>, then profiling stops.
if (process.env.LAGPROBE_PROFILE && process.argv.slice(1).some((a) => /cli\.js$/.test(a)) && process.argv.includes("board")) {
  const { Session } = await import("node:inspector");
  const { writeFileSync } = await import("node:fs");
  const [file, ms = "60000"] = process.env.LAGPROBE_PROFILE.split(",");
  const session = new Session(); session.connect();
  session.post("Profiler.enable", () => session.post("Profiler.start"));
  setTimeout(() => session.post("Profiler.stop", (err, { profile }) => { if (!err) { writeFileSync(file, JSON.stringify(profile)); log(`profile written ${file}`); } }), Number(ms)).unref();
}
