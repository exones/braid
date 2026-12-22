// Preload (node --import spy.mjs dist/cli.js ...): logs each child process the CLI starts with its duration, and the total.
// Synchronous starts block the event loop, so their time is wall time; asynchronous ones overlap (reported as "async").
// BRAID_SPY_OUT names the output file (one JSON line per process, then a summary line).
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { appendFileSync } from "node:fs";
const out = process.env.BRAID_SPY_OUT;
const t0 = performance.now();
const rows = [];
const label = (cmd, args) => `${String(cmd).split(/[\\/]/).pop()} ${(Array.isArray(args) ? args : []).slice(0, 4).join(" ").replace(/\s+/g, " ").slice(0, 70)}`;
for (const name of ["spawnSync", "execFileSync", "execSync"]) {
  const orig = cp[name];
  cp[name] = function (...a) {
    const s = performance.now();
    try { return orig.apply(this, a); } finally { rows.push({ kind: "sync", what: label(a[0], a[1]), ms: Math.round(performance.now() - s) }); }
  };
}
for (const name of ["execFile", "spawn"]) {
  const orig = cp[name];
  cp[name] = function (...a) {
    const s = performance.now();
    const child = orig.apply(this, a);
    child.on?.("close", () => rows.push({ kind: "async", what: label(a[0], a[1]), ms: Math.round(performance.now() - s) }));
    return child;
  };
}
syncBuiltinESMExports();
process.on("exit", () => {
  const sync = rows.filter((r) => r.kind === "sync");
  const total = Math.round(performance.now() - t0);
  const lines = rows.map((r) => JSON.stringify(r));
  lines.push(JSON.stringify({ summary: true, totalMs: total, syncProcesses: sync.length, syncMs: sync.reduce((t, r) => t + r.ms, 0), asyncProcesses: rows.length - sync.length }));
  if (out) appendFileSync(out, lines.join("\n") + "\n");
});
