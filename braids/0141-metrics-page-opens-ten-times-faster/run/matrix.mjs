// Runs measure.mjs for every (variant, run) in a random order (one shuffled matrix, the order recorded), appending one JSON line per run to <out>.
// Usage: node matrix.mjs --variants A=<dist>,A2=<dist>,B=<dist> --runs 5 --home <temp-home> --repo <cwd> --out <file.jsonl> [--seed n] [--port 7911]
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const variants = arg("variants").split(",").map((v) => v.split("="));
const runs = Number(arg("runs", "5")); const out = arg("out");
let seed = Number(arg("seed", String(Date.now() % 100000)));
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
// a variant may end in "#<n>" for its run count and "@<k>" for the first run number (to add runs to an earlier matrix)
const list = variants.flatMap(([label, spec]) => { const m = /^(.*?)(?:#(\d+))?(?:@(\d+))?$/.exec(spec); const dist = m[1]; const n = m[2] ? Number(m[2]) : runs; const first = m[3] ? Number(m[3]) : 1; return Array.from({ length: n }, (_, i) => ({ label, dist, run: first + i })); });
for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
appendFileSync(out, JSON.stringify({ matrix: list.map((x) => `${x.label}#${x.run}`), seed: arg("seed", "time"), at: new Date().toISOString() }) + "\n");
// --quiet <pct> [--quiet-max <s>]: before each run wait until the machine's CPU load (3 samples, 2 s apart, all below pct) or the limit; the wait and the last load are recorded in the run's line
const quiet = Number(arg("quiet", "0")); const quietMax = Number(arg("quiet-max", "900"));
const load = () => Number(spawnSync("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average"], { encoding: "utf8" }).stdout.trim());
const waitQuiet = () => { const t0 = Date.now(); let last = load(); for (;;) { if (quiet === 0) return { waitedS: 0, load: last }; let ok = last < quiet; for (let i = 0; ok && i < 2; i++) { spawnSync(process.execPath, ["-e", "setTimeout(()=>{},2000)"]); last = load(); ok = last < quiet; } if (ok || Date.now() - t0 > quietMax * 1000) { return { waitedS: Math.round((Date.now() - t0) / 1000), load: last, reached: ok }; } spawnSync(process.execPath, ["-e", "setTimeout(()=>{},5000)"]); last = load(); } };
for (const [n, x] of list.entries()) {
  const q = waitQuiet();
  const r = spawnSync(process.execPath, [join(import.meta.dirname, "measure.mjs"), "--dist", x.dist, "--home", arg("home"), "--port", arg("port", "7911"), "--label", x.label, "--run", String(x.run), "--repo", arg("repo"), "--wait-warm", arg("wait-warm", "21")], { encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
  const line = r.stdout.trim().split("\n").pop() ?? "";
  appendFileSync(out, (line.startsWith("{") ? line.replace(/\}$/, `,"quiet":${JSON.stringify(q)}}`) : JSON.stringify({ failed: `${x.label}#${x.run}`, stderr: r.stderr.slice(-500) })) + "\n");
  console.error(`${n + 1}/${list.length} ${x.label}#${x.run} ${line.slice(0, 0)}done`);
}
