// Runs `node <cli.js> clean` (dry run: never --yes) with the given working directory and records wall time, the longest gap between
// stderr progress lines (and between the start, the lines and the end) and the stdout. Usage: node timed.mjs <cli.js> <cwd> <outPrefix>
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [cli, cwd, prefix] = process.argv.slice(2);
const t0 = performance.now();
const stamps = [];
let out = "";
let err = "";
const child = spawn(process.execPath, [cli, "clean"], { cwd, stdio: ["ignore", "pipe", "pipe"] });
child.stdout.on("data", (d) => (out += d));
child.stderr.on("data", (d) => {
  const t = performance.now() - t0;
  err += d;
  for (const l of String(d).split("\n").filter((x) => x !== "")) stamps.push([t, l]);
});
child.on("close", (code) => {
  const wall = performance.now() - t0;
  const times = [0, ...stamps.map((s) => s[0]), wall];
  let gap = 0;
  for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]);
  writeFileSync(`${prefix}.out`, out);
  writeFileSync(`${prefix}.err`, stamps.map((s) => `${(s[0] / 1000).toFixed(2)} ${s[1]}`).join("\n") + "\n");
  console.log(JSON.stringify({ prefix, code, wallS: +(wall / 1000).toFixed(2), longestGapS: +(gap / 1000).toFixed(2), progressLines: stamps.length }));
});
