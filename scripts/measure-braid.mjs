// Times braid's read commands, counts the git and gh processes each starts, and compares two measurements (0152/A).
//
//   node scripts/measure-braid.mjs run (--repo <path> | --fixture [--scale 1] [--seed 1]) --build A=<cli.js> [--build A2=<cli.js> ...]
//        [--runs 10] [--warmup 1] [--commands list,view] [--braid 0150] [--pr 456] [--out result.json]
//        [--slow-after 20] [--slow-runs 5] [--prime A,B] [--timeout 900] [--max-cpu 100] [--wait-quiet <cpu%>,<minutes>] [--isolate-home] [--seed-order 1]
//   node scripts/measure-braid.mjs table <result.json> [--threshold 10] [--bound 5]
//   node scripts/measure-braid.mjs compare <before.json> <after.json> [--threshold 10] [--bound 5]
//
// How it measures (the braid-experimenter rules, see docs/development.md "Measuring braid"):
//  - every run is a fresh `node <cli.js> <args>` process on the same repository state;
//  - the variants run interleaved, in a random order per round (seeded, recorded), never all of one in a row;
//  - give the same build twice (A and A2) for the A/A run: the spread between whole runs of one build is the noise;
//  - the first `--warmup` rounds are recorded but not counted; a command whose median passes `--slow-after` seconds
//    stops after `--slow-runs` counted runs, and the table says so;
//  - the processes are counted in one extra traced run per command and variant (BRAID_TRACE_PROCESSES), never in a timed run;
//  - `--max-cpu` refuses to start on a busier machine; `--wait-quiet 25,10` waits before each round, up to 10 minutes, for the CPU to fall under 25% (it then runs anyway, and the round's CPU is in the record);
//  - the machine's CPU use, and the node, git, gh and claude processes running, are recorded at the start and per round.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { commandsFor } from "./braid-commands.mjs";
import { makeFixture } from "./make-braid-fixture.mjs";

// ---- statistics
export const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length === 0 ? NaN : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const summary = (xs) => ({ n: xs.length, median: median(xs), min: Math.min(...xs), max: Math.max(...xs) });

/**
 * One comparison of a variant B against a base A, by the experimenter's rules. `noise` is the relative difference of
 * the medians of two runs of the same build (A against A'), when there are two. Verdicts: faster, slower, same, can't decide;
 * with 3 or 4 runs per side the word is marked indicative, with fewer it is can't decide.
 */
export function verdict(a, b, noise, { threshold = 0.1, bound = 0.05 } = {}) {
  if (a.n < 3 || b.n < 3) return { word: "can't decide", why: "fewer than 3 runs", ratio: b.median / a.median };
  const ratio = b.median / a.median;
  const rel = Math.abs(1 - ratio);
  const apart = a.max < b.min || b.max < a.min;
  const beyondNoise = noise === undefined || rel > noise;
  const mark = a.n >= 5 && b.n >= 5 ? "" : " (indicative: under 5 runs)";
  if (apart && beyondNoise && rel > threshold) return { word: (ratio < 1 ? "faster" : "slower") + mark, ratio, why: `ranges apart, ${(rel * 100).toFixed(0)}% > threshold ${threshold * 100}%${noise === undefined ? ", no A/A run" : ` and A/A ${(noise * 100).toFixed(0)}%`}` };
  // Same: the medians differ by no more than the bound, so does the A/A noise (a build that differs from itself by more
  // can't show a smaller difference), and the ranges overlap.
  if (!apart && rel <= bound && (noise === undefined || noise <= bound)) return { word: "same" + mark, ratio, why: `medians within ${bound * 100}%, A/A ${noise === undefined ? "not run" : (noise * 100).toFixed(0) + "%"}, ranges overlap` };
  return { word: "can't decide", ratio, why: apart ? (beyondNoise ? `difference ${(rel * 100).toFixed(0)}% under threshold ${threshold * 100}%` : `inside the A/A noise ${(noise * 100).toFixed(0)}%`) : "ranges touch" };
}

// ---- readiness
/** A build made from an export of a commit (no `.git` of its own) names itself in a `BUILD_COMMIT` file next to `dist/`; "" when there is none. */
function buildCommit(folder) {
  try {
    return readFileSync(path.join(folder, "BUILD_COMMIT"), "utf8").trim().split(" ")[0];
  } catch {
    return "";
  }
}

export function cpuBusy(ms = 500) {
  const read = () => os.cpus().reduce((t, c) => ({ idle: t.idle + c.times.idle, all: t.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 });
  const a = read();
  spawnSync(process.execPath, ["-e", `setTimeout(()=>{}, ${ms})`]);
  const b = read();
  return Math.round(100 * (1 - (b.idle - a.idle) / Math.max(1, b.all - a.all)));
}
export function processCounts() {
  const r = process.platform === "win32" ? spawnSync("tasklist", ["/fo", "csv", "/nh"], { encoding: "utf8", windowsHide: true }) : spawnSync("ps", ["-A", "-o", "comm="], { encoding: "utf8" });
  const counts = {};
  for (const line of (r.stdout ?? "").split(/\r?\n/)) {
    const name = (process.platform === "win32" ? (/^"([^"]+)"/.exec(line)?.[1] ?? "") : path.basename(line.trim())).toLowerCase().replace(/\.exe$/, "");
    if (["node", "git", "gh", "claude", "codex", "pwsh", "code"].includes(name)) counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}
export function freeDiskGb(dir) {
  try {
    const s = spawnSync(process.execPath, ["-e", `const s=require('fs').statfsSync(${JSON.stringify(dir)});console.log(s.bavail*s.bsize/2**30)`], { encoding: "utf8" });
    return Math.round(Number(s.stdout));
  } catch {
    return null;
  }
}
const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).stdout.trim();

// ---- running
export function seededShuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `env` without the PATH folders that hold a `t3` command: with one reachable, `braid status` asks the running T3 (one more process, a slower read), so the same fixture counted differently on a machine with T3 and one without. */
export function withoutT3(env) {
  const key = Object.keys(env).find((k) => k.toLowerCase() === "path");
  if (key === undefined) return env;
  const has = (dir) => ["t3", "t3.cmd", "t3.exe", "t3.bat"].some((f) => existsSync(path.join(dir, f)));
  return { ...env, [key]: env[key].split(path.delimiter).filter((dir) => dir === "" || !has(dir)).join(path.delimiter) };
}

/** The environment of a run: `isolate` points the home folders at an empty temp folder and takes T3 off the PATH (a generated fixture has no GitHub login and no T3 to keep). */
export function runEnv(isolate, home, extra = {}) {
  let env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", ...extra };
  if (isolate) {
    for (const k of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME"]) env[k] = home;
    delete env.GH_TOKEN;
    delete env.GITHUB_TOKEN;
    env = withoutT3(env);
  }
  return env;
}

/** One run of a command: wall time in ms, exit code, the output. */
export function runOnce(cli, args, cwd, env, timeoutS) {
  const t0 = performance.now();
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env, encoding: "utf8", windowsHide: true, timeout: timeoutS * 1000, maxBuffer: 256 * 1024 * 1024 });
  const ms = performance.now() - t0;
  return { ms, code: r.error?.code === "ETIMEDOUT" ? "timeout" : r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function countProcesses(cli, args, cwd, env, timeoutS, tmp) {
  const file = path.join(tmp, "trace.txt");
  rmSync(file, { force: true });
  runOnce(cli, args, cwd, { ...env, BRAID_TRACE_PROCESSES: file }, timeoutS);
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  const byKind = {};
  for (const l of lines) byKind[l.split(" ").slice(0, 3).join(" ")] = (byKind[l.split(" ").slice(0, 3).join(" ")] ?? 0) + 1;
  return { git: lines.filter((l) => l.startsWith("git ")).length, gh: lines.filter((l) => l.startsWith("gh ")).length, byKind };
}

function parseArgs(argv) {
  const o = { builds: [], flags: new Set(), rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--build") o.builds.push(argv[++i]);
    else if (a === "--isolate-home" || a === "--fixture") o.flags.add(a);
    else if (a.startsWith("--")) o[a.slice(2)] = argv[++i];
    else o.rest.push(a);
  }
  return o;
}

function run(o) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "braid-measure-"));
  try {
    const builds = o.builds.map((b) => {
      const [label, file] = b.split("=");
      if (!label || !file || !existsSync(file)) throw new Error(`--build <label>=<path to cli.js>: ${b}`);
      return { label, cli: path.resolve(file) };
    });
    if (builds.length === 0) throw new Error("give at least one --build A=<cli.js>");
    let repo = o.repo === undefined ? undefined : path.resolve(o.repo);
    let fixtureDir;
    if (o.flags.has("--fixture")) {
      fixtureDir = path.join(tmp, "fixture");
      repo = makeFixture(fixtureDir, { scale: Number(o.scale ?? 1), seed: Number(o.seed ?? 1) });
    }
    if (repo === undefined) throw new Error("give --repo <path> or --fixture");
    const isolate = o.flags.has("--fixture") || o.flags.has("--isolate-home");
    const home = path.join(tmp, "home");
    const env = runEnv(isolate, home);
    if (isolate) spawnSync(process.execPath, ["-e", `require('fs').mkdirSync(${JSON.stringify(home)},{recursive:true})`]);
    const runs = Number(o.runs ?? 10);
    const warmup = Number(o.warmup ?? 1);
    const slowAfter = Number(o["slow-after"] ?? 20) * 1000;
    const slowRuns = Number(o["slow-runs"] ?? 5);
    const timeoutS = Number(o.timeout ?? 900);
    const maxCpu = Number(o["max-cpu"] ?? 100);
    const commands = commandsFor({ braid: o.braid ?? "0150", pr: o.pr ?? "456", only: o.commands === undefined ? undefined : o.commands.split(",") });
    const rand = rng(Number(o["seed-order"] ?? 1));
    const primeSet = new Set((o.prime ?? "").split(",").filter(Boolean));

    const start = { cpuBusyPct: cpuBusy(), processes: processCounts(), freeDiskGb: freeDiskGb(os.tmpdir()), loadavg: os.loadavg() };
    if (start.cpuBusyPct > maxCpu) throw new Error(`machine not quiet: CPU ${start.cpuBusyPct}% > --max-cpu ${maxCpu}`);
    const result = {
      format: 1,
      startedAt: new Date().toISOString(),
      host: { platform: process.platform, release: os.release(), cpus: os.cpus().length, node: process.version, git: git(repo, "--version") },
      repo: { path: o.flags.has("--fixture") ? `<generated fixture, scale ${o.scale ?? 1}, seed ${o.seed ?? 1}>` : repo, head: git(repo, "rev-parse", "HEAD"), branches: Object.fromEntries(git(repo, "for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads", "refs/remotes/origin/main", "refs/remotes/origin/braid-inbox", "refs/remotes/origin/braid-requests").split("\n").filter(Boolean).map((l) => l.split(" "))) },
      settings: { runs, warmup, slowAfterS: slowAfter / 1000, slowRuns, timeoutS, isolatedHome: isolate, threshold: Number(o.threshold ?? 0.1), bound: Number(o.bound ?? 0.05), braid: o.braid ?? "0150", pr: o.pr ?? "456" },
      builds: Object.fromEntries(builds.map((b) => [b.label, { cli: b.cli, version: runOnce(b.cli, ["--version"], repo, env, 60).stdout.trim(), commit: `${buildCommit(path.dirname(path.dirname(b.cli))) || git(path.dirname(path.dirname(b.cli)), "rev-parse", "--short", "HEAD")}${git(path.dirname(path.dirname(b.cli)), "status", "--porcelain", "--", "src") === "" ? "" : "+uncommitted src"}` }])),
      readiness: { start, rounds: [] },
      order: [],
      commands: {},
    };
    for (const c of commands) {
      result.commands[c.name] = { args: c.args, processes: {}, runs: Object.fromEntries(builds.map((b) => [b.label, []])), warmups: Object.fromEntries(builds.map((b) => [b.label, []])), exits: {}, stoppedEarly: false };
      for (const b of builds) result.commands[c.name].processes[b.label] = countProcesses(b.cli, c.args, repo, env, timeoutS, tmp);
    }
    const active = new Set(commands.map((c) => c.name));
    const [quietPct, quietMin] = (o["wait-quiet"] ?? "").split(",").map(Number);
    for (let round = 0; round < warmup + runs && active.size > 0; round++) {
      const counted = round >= warmup;
      let cpu = cpuBusy(300);
      let waited = 0;
      for (const deadline = Date.now() + (quietMin || 0) * 60000; quietPct && cpu > quietPct && Date.now() < deadline; ) {
        cpu = cpuBusy(2000);
        waited += 1;
      }
      result.readiness.rounds.push({ round, cpuBusyPct: cpu, counted, quietChecks: waited });
      for (const c of commands.filter((x) => active.has(x.name))) {
        const order = seededShuffle(builds, rand);
        result.order.push({ round, command: c.name, variants: order.map((b) => b.label) });
        for (const b of order) {
          // `--prime A,B`: an untimed run of the same command right before each timed run, so the short caches (GitHub, T3, fetch) hold an answer under 30 s old, the same for the builds named.
          if (primeSet.has(b.label)) runOnce(b.cli, c.args, repo, env, timeoutS);
          const r = runOnce(b.cli, c.args, repo, env, timeoutS);
          const data = result.commands[c.name];
          (data.exits[b.label] ??= []).push(r.code);
          if (r.code === "timeout") {
            active.delete(c.name);
            data.stoppedEarly = `timeout after ${timeoutS} s`;
            continue;
          }
          (counted ? data.runs : data.warmups)[b.label].push(Math.round(r.ms));
        }
        const data = result.commands[c.name];
        const med = median(Object.values(data.runs).flat());
        if (counted && med > slowAfter && data.runs[builds[0].label].length >= slowRuns && active.has(c.name)) {
          active.delete(c.name);
          data.stoppedEarly = `slow command: stopped at ${data.runs[builds[0].label].length} counted runs`;
        }
      }
      process.stderr.write(`round ${round + 1}/${warmup + runs}${counted ? "" : " (warm-up)"} done, ${active.size} commands still running\n`);
    }
    result.readiness.end = { cpuBusyPct: cpuBusy(), processes: processCounts() };
    result.finishedAt = new Date().toISOString();
    return result;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- tables
const fmt = (ms) => (ms >= 10000 ? `${(ms / 1000).toFixed(1)} s` : ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`);
const pct = (x) => `${(x * 100).toFixed(0)}%`;

export function table(result, opts = {}) {
  const th = opts.threshold ?? result.settings.threshold;
  const bd = opts.bound ?? result.settings.bound;
  const labels = Object.keys(result.builds);
  const lines = [];
  lines.push(`repo: ${result.repo.path} at ${result.repo.head.slice(0, 8)}; host: ${result.host.platform} ${result.host.release}, ${result.host.cpus} cpus, node ${result.host.node}; ${result.host.git}`);
  lines.push(`builds: ${labels.map((l) => `${l}=${result.builds[l].commit}`).join(", ")}; counted runs per variant: ${result.settings.runs} (+${result.settings.warmup} warm-up round); threshold ${pct(th)}, same-bound ±${pct(bd)}`);
  lines.push(`machine at start: CPU ${result.readiness.start.cpuBusyPct}% busy, processes ${JSON.stringify(result.readiness.start.processes)}, free disk ${result.readiness.start.freeDiskGb} GB; CPU per round: ${result.readiness.rounds.map((r) => r.cpuBusyPct).join(" ")}`);
  lines.push("");
  lines.push(["command", ...labels.map((l) => `${l} median (min–max) n`), "git", "gh", "A/A noise", ...labels.slice(1).map((l) => `${l} vs ${labels[0]}`)].join(" | "));
  for (const [name, d] of Object.entries(result.commands)) {
    const s = Object.fromEntries(labels.map((l) => [l, d.runs[l].length ? summary(d.runs[l]) : undefined]));
    const cells = labels.map((l) => (s[l] ? `${fmt(s[l].median)} (${fmt(s[l].min)}–${fmt(s[l].max)}) n=${s[l].n}` : "no runs"));
    const base = s[labels[0]];
    const noise = labels.length > 1 && base && s[labels[1]] && result.builds[labels[1]].cli === result.builds[labels[0]].cli ? Math.abs(1 - s[labels[1]].median / base.median) : undefined;
    const vs = labels.slice(1).map((l, i) => (i === 0 && noise !== undefined ? "(A/A)" : base && s[l] ? (({ word, ratio, why }) => `${word} ${ratio.toFixed(2)}x: ${why}`)(verdict(base, s[l], noise, { threshold: th, bound: bd })) : "n/a"));
    const p = d.processes[labels[0]];
    lines.push([name + (d.stoppedEarly ? ` [${d.stoppedEarly}]` : ""), ...cells, p.git, p.gh, noise === undefined ? "n/a" : pct(noise), ...vs].join(" | "));
  }
  return lines.join("\n");
}

/** Before against after: variant `A` of each file, with the before file's A/A run (its second variant of the same build) as the noise. */
export function compare(before, after, opts = {}) {
  const th = opts.threshold ?? before.settings.threshold;
  const bd = opts.bound ?? before.settings.bound;
  const lb = Object.keys(before.builds);
  const la = Object.keys(after.builds);
  const lines = [`before: ${before.repo.path} at ${before.repo.head.slice(0, 8)}, build ${before.builds[lb[0]].commit}; after: ${after.repo.path} at ${after.repo.head.slice(0, 8)}, build ${after.builds[la[0]].commit}; threshold ${pct(th)}, same-bound ±${pct(bd)}`];
  if (before.repo.head !== after.repo.head) lines.push("WARNING: the two files read different repository heads; the comparison is not like for like");
  lines.push(["command", "before median (min–max) n", "after median (min–max) n", "ratio", "A/A noise (before)", "git before→after", "gh before→after", "verdict"].join(" | "));
  for (const [name, b] of Object.entries(before.commands)) {
    const a = after.commands[name];
    if (!a) continue;
    const sb = b.runs[lb[0]].length ? summary(b.runs[lb[0]]) : undefined;
    const sa = a.runs[la[0]].length ? summary(a.runs[la[0]]) : undefined;
    const sn = lb.length > 1 && b.runs[lb[1]].length ? summary(b.runs[lb[1]]) : undefined;
    const noise = sb && sn ? Math.abs(1 - sn.median / sb.median) : undefined;
    const v = sb && sa ? verdict(sb, sa, noise, { threshold: th, bound: bd }) : { word: "can't decide", ratio: NaN, why: "no runs" };
    const pb = b.processes[lb[0]];
    const pa = a.processes[la[0]];
    lines.push([name, sb ? `${fmt(sb.median)} (${fmt(sb.min)}–${fmt(sb.max)}) n=${sb.n}` : "none", sa ? `${fmt(sa.median)} (${fmt(sa.min)}–${fmt(sa.max)}) n=${sa.n}` : "none", v.ratio.toFixed(2), noise === undefined ? "no A/A" : pct(noise), `${pb.git}→${pa.git}`, `${pb.gh}→${pa.gh}`, `${v.word}: ${v.why}`].join(" | "));
  }
  return lines.join("\n");
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...rest] = process.argv.slice(2);
  const o = parseArgs(rest);
  const opts = { ...(o.threshold === undefined ? {} : { threshold: Number(o.threshold) / 100 }), ...(o.bound === undefined ? {} : { bound: Number(o.bound) / 100 }) };
  try {
    if (mode === "run") {
      const result = run(o);
      const out = o.out ?? "braid-measure.json";
      writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
      process.stdout.write(`${table(result)}\n\nwritten: ${out}\n`);
    } else if (mode === "table") {
      process.stdout.write(`${table(JSON.parse(readFileSync(o.rest[0], "utf8")), opts)}\n`);
    } else if (mode === "compare") {
      process.stdout.write(`${compare(JSON.parse(readFileSync(o.rest[0], "utf8")), JSON.parse(readFileSync(o.rest[1], "utf8")), opts)}\n`);
    } else {
      process.stderr.write("usage: node scripts/measure-braid.mjs run|table|compare ... (see the header of this file)\n");
      process.exit(2);
    }
  } catch (e) {
    process.stderr.write(`measure-braid: ${e.message}\n`);
    process.exit(1);
  }
}
