// node timed.mjs <cli.js> <cwd> <outPrefix> [clean args...]  : dry run, wall time, longest gap between stderr lines (and start/end), stdout kept.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [cli, cwd, prefix, ...args] = process.argv.slice(2);
const t0 = performance.now();
const stamps = []; let out = "";
const child = spawn(process.execPath, [cli, "clean", ...args], { cwd, stdio: ["ignore", "pipe", "pipe"] });
child.stdout.on("data", (d) => (out += d));
child.stderr.on("data", (d) => { const t = performance.now() - t0; for (const l of String(d).split("\n").filter((x) => x !== "")) stamps.push([t, l]); });
child.on("close", (code) => {
  const wall = performance.now() - t0;
  const times = [0, ...stamps.map((s) => s[0]), wall];
  let gap = 0, at = 0; for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > gap) { gap = times[i] - times[i - 1]; at = i; }
  writeFileSync(`${prefix}.out`, out);
  writeFileSync(`${prefix}.err`, stamps.map((s) => `${(s[0] / 1000).toFixed(2)} ${s[1]}`).join("\n") + "\n");
  console.log(JSON.stringify({ prefix, code, wallS: +(wall / 1000).toFixed(2), longestGapS: +(gap / 1000).toFixed(2), gapBefore: stamps[at - 1]?.[1] ?? "start", progressLines: stamps.length }));
});
