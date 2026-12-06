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
for (const [n, x] of list.entries()) {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, "measure.mjs"), "--dist", x.dist, "--home", arg("home"), "--port", arg("port", "7911"), "--label", x.label, "--run", String(x.run), "--repo", arg("repo"), "--wait-warm", arg("wait-warm", "21")], { encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
  const line = r.stdout.trim().split("\n").pop() ?? "";
  appendFileSync(out, (line.startsWith("{") ? line : JSON.stringify({ failed: `${x.label}#${x.run}`, stderr: r.stderr.slice(-500) })) + "\n");
  console.error(`${n + 1}/${list.length} ${x.label}#${x.run} ${line.slice(0, 0)}done`);
}
