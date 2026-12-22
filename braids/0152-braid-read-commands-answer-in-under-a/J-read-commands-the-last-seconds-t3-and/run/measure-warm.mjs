// Copied from 0152/I (same script, same treatment per variant); 0152/J runs it with A, A2 = 0152/I accepted (36431675) and B = this strand.
// 0152/E: before (base build), the A/A run (the base build again), after with --fresh, after with a warm cache.
// Usage: node measure-warm.mjs <base cli.js> <new cli.js> <repo> <runs> <out.json> <warm|fresh> <command name>...
// 0152/I changes: both builds have the GitHub cache (the base includes 0152/E), so every variant gets the same treatment:
// "warm": each timed run is preceded by an untimed run of the same command (primes the 30 s cache for GitHub-reading commands);
// "fresh": every GitHub-reading command runs with --fresh. A, A2 are the base build, B the new one, interleaved per round.
// Variants run interleaved in a seeded random order per round; the warm variant is primed by an untimed run of
// the same command just before its timed one. Process counts come from one extra traced run per variant.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [baseCli, newCli, repo, runsArg, out, mode, ...names] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1"));
const scripts = path.resolve(here, "../../../../scripts");
const { runOnce, summary, verdict, runEnv } = await import(pathToFileURL(path.join(scripts, "measure-braid.mjs")).href);
const { commandsFor } = await import(pathToFileURL(path.join(scripts, "braid-commands.mjs")).href);
const runs = Number(runsArg);
const tmp = mkdtempSync(path.join(os.tmpdir(), "measure-e-"));
const env = runEnv(false, tmp);
const commands = commandsFor({ braid: "0150", pr: "546", only: names });
const FRESH_OK = new Set(["view", "list", "requests", "status"]);

let seed = 7;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const shuffle = (xs) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
function cpu() {
  const read = () => os.cpus().reduce((t, c) => ({ idle: t.idle + c.times.idle, all: t.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 });
  const a = read();
  spawnSync(process.execPath, ["-e", "setTimeout(()=>{},400)"]);
  const b = read();
  return Math.round(100 * (1 - (b.idle - a.idle) / Math.max(1, b.all - a.all)));
}
function traced(cli, args) {
  const file = path.join(tmp, "trace.txt");
  rmSync(file, { force: true });
  runOnce(cli, args, repo, { ...env, BRAID_TRACE_PROCESSES: file }, 300);
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  return { git: lines.filter((l) => l.startsWith("git ")).length, gh: lines.filter((l) => l.startsWith("gh ")).length };
}

const result = { runs, order: [], readiness: [], commands: {} };
for (const c of commands) {
  const gh = FRESH_OK.has(c.name);
  const args = gh && mode === "fresh" ? [...c.args, "--fresh"] : c.args;
  const prime = gh && mode === "warm";
  const variants = [
    { id: "A", cli: baseCli, args, prime },
    { id: "A2", cli: baseCli, args, prime },
    { id: "B", cli: newCli, args, prime },
  ];
  const times = Object.fromEntries(variants.map((v) => [v.id, []]));
  const codes = Object.fromEntries(variants.map((v) => [v.id, new Set()]));
  const counts = {};
  for (const v of variants) {
    if (v.prime) {
      runOnce(v.cli, v.args, repo, env, 300); // primes the cache; the traced run below is the warm count
    }
    counts[v.id] = traced(v.cli, v.args);
  }
  for (let round = 0; round < runs; round++) {
    const load = cpu();
    const order = shuffle(variants);
    result.order.push({ command: c.name, round, order: order.map((v) => v.id) });
    result.readiness.push({ command: c.name, round, cpuPercent: load });
    for (const v of order) {
      if (v.prime) runOnce(v.cli, v.args, repo, env, 300);
      const r = runOnce(v.cli, v.args, repo, env, 300);
      times[v.id].push(Math.round(r.ms));
      codes[v.id].add(r.code);
    }
  }
  result.commands[c.name] = { counts, times, codes: Object.fromEntries(Object.entries(codes).map(([k, v]) => [k, [...v]])) };
  const s = Object.fromEntries(Object.entries(times).map(([k, v]) => [k, summary(v)]));
  const noise = Math.abs(1 - s.A2.median / s.A.median);
  const fmt = (x) => `${(x.median / 1000).toFixed(2)} s (${(x.min / 1000).toFixed(2)}–${(x.max / 1000).toFixed(2)}, n=${x.n})`;
  console.log(`\n## ${c.name}  A/A noise ${(noise * 100).toFixed(0)}%`);
  for (const v of variants) {
    const cnt = counts[v.id];
    const vd = v.id === "A" ? "" : `  ${JSON.stringify(verdict(s.A, s[v.id], noise))}`;
    console.log(`${v.id.padEnd(8)} ${fmt(s[v.id])}  git ${cnt.git} gh ${cnt.gh}  exit ${[...codes[v.id]]}${vd}`);
  }
  writeFileSync(out, JSON.stringify(result, null, 1) + "\n");
}
rmSync(tmp, { recursive: true, force: true });
