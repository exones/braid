// Times the read part of braid's writing commands and checks that two builds write the same thing (0152/F).
//
//   node scripts/measure-braid-writes.mjs run --build A=<cli.js> [--build A2=<cli.js> ...] (--fixture [--scale 1] [--seed 1] | --source <folder with repo/ and origin.git>)
//        [--scenarios note,ask,answer,forward,launch] [--cache warm|cold] [--runs 7] [--warmup 1] [--braid 0150] [--out result.json] [--seed-order 1]
//   node scripts/measure-braid-writes.mjs table <result.json> [--threshold 10] [--bound 5]
//   node scripts/measure-braid-writes.mjs equal --old <cli.js> --new <cli.js> (--fixture ... | --source <folder>) [--scenarios ...] [--braid 0150]
//
// A writing command changes the project, so every run gets its own copy of one prepared project: the fixture of
// scripts/make-braid-fixture.mjs (a clone with a local bare `origin`; the copy's `origin` points at the copy's own bare repository, so a fetch and a push
// are local), after the scenario's set-up commands ran once on it. The command runs in a fresh `node` process with the process trace and its
// times (`BRAID_TRACE_PROCESSES`, `BRAID_TRACE_TIMES`); the READ PART of a run is the time from the start of the program to the start of the first process that
// writes (a commit, a ref, a push, a branch, a worktree). It includes the local fetch before that. Times are the interleaved, randomised, A/A kind of
// scripts/measure-braid.mjs (the same `verdict`).
//
// `equal` runs each scenario with the old and the new build on two copies of the same prepared project, with the clock stopped and the random
// stream seeded (scripts/deterministic-preload.mjs), and compares output, exit code, and every ref of the copy and of its `origin` by commit id (a commit id
// holds the tree, the message and the parents, so equal ids are equal commits). It fails on zero changed refs, and it shows itself catching a planted difference.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeFixture } from "./make-braid-fixture.mjs";
import { cpuBusy, freeDiskGb, median, processCounts, rng, runEnv, seededShuffle, summary, verdict } from "./measure-braid.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PRELOAD = pathToFileURL(path.join(here, "deterministic-preload.mjs")).href;

/** The writing commands, each with the commands that prepare its state (run once, by the first build, on the prepared copy). `{name}` is the first word of the last set-up output. */
export const SCENARIOS = [
  { name: "note", setup: [["note", "--idea", "an earlier idea"]], args: ["note", "--idea", "an idea about timing"] },
  { name: "ask", setup: [["ask", "0149", "an earlier question", "--kind", "question", "--context", "context"]], args: ["ask", "{braid}", "what now", "--kind", "question", "--context", "the context line"] },
  { name: "answer", setup: [["ask", "{braid}", "what now", "--kind", "question", "--context", "the context line"]], args: ["answer", "{name}", "yes", "--from", "user"] },
  { name: "forward", braid: "0100", setup: [{ pmLine: true }, ["ask", "{braid}", "to the PM", "--kind", "question", "--to", "pm", "--context", "the context line"]], args: ["forward", "{braid}"] },
  // On a clone of this repository (`--source <folder> --real-env --gh-repo <owner/name>`): the real `gh` and T3, GitHub read fresh, a merged and accepted strand, so nothing is written.
  { name: "accept", braid: "0152", writes: false, setup: [], args: ["accept", "0152/C"] },
  { name: "launch", braid: "0433", writes: false, setup: [{ models: true }], args: ["launch", "{braid}", "--role", "worker"] },
];

/** A trace line (`git <first three arguments>`) that writes: it changes a ref, the history, a branch or a worktree, or pushes. A fetch, a listing and a read don't. */
export function isWrite(line) {
  const [tool, cmd = "", sub = ""] = line.split("\t")[0].split(" ");
  if (tool === "gh") return !["pr list", "pr view", "auth status", "api"].some((p) => line.startsWith(`gh ${p}`)) && !/^gh (pr|issue) (list|view)/.test(line);
  if (["fast-import", "update-ref", "push", "commit", "commit-tree", "branch", "switch", "checkout", "reset", "tag", "merge", "mktree", "write-tree", "read-tree", "add", "mv", "rm", "gc", "prune"].includes(cmd)) {
    return !(cmd === "branch" && ["--list", "-r", "--show-current", "--contains"].includes(sub));
  }
  return cmd === "worktree" && ["add", "remove", "prune", "move"].includes(sub);
}

const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).stdout.trim();

function parseArgs(argv) {
  const o = { builds: [], flags: new Set(), rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--build") o.builds.push(argv[++i]);
    else if (a === "--fixture" || a === "--real-env") o.flags.add(a);
    else if (a.startsWith("--")) o[a.slice(2)] = argv[++i];
    else o.rest.push(a);
  }
  return o;
}

const fill = (args, vars) => args.map((a) => a.replace("{braid}", vars.braid).replace("{name}", vars.name ?? ""));

/** The environment of a run: an empty home, no T3, the identity Git needs; `det` also stops the clock and seeds the random stream. */
let realEnv = false;
function env(home, extra = {}, det = false) {
  const e = realEnv ? { ...process.env, GH_PROMPT_DISABLED: "1", ...extra } : runEnv(true, home, {
    GIT_AUTHOR_NAME: "measure",
    GIT_AUTHOR_EMAIL: "measure@example.com",
    GIT_COMMITTER_NAME: "measure",
    GIT_COMMITTER_EMAIL: "measure@example.com",
    GIT_AUTHOR_DATE: "2026-12-12T12:00:00Z",
    GIT_COMMITTER_DATE: "2026-12-12T12:00:00Z",
    ...extra,
  });
  if (realEnv) Object.assign(e, { GIT_AUTHOR_NAME: "measure", GIT_AUTHOR_EMAIL: "measure@example.com", GIT_COMMITTER_NAME: "measure", GIT_COMMITTER_EMAIL: "measure@example.com" });
  if (det) e.NODE_OPTIONS = `--import ${PRELOAD}`;
  return e;
}

function runCli(cli, args, cwd, e, timeoutS = 300) {
  const t0 = performance.now();
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: e, encoding: "utf8", windowsHide: true, timeout: timeoutS * 1000, maxBuffer: 64 * 1024 * 1024 });
  return { ms: performance.now() - t0, code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** A copy of a project folder (`repo/` and `origin.git/`) whose `origin` is the copy's own bare repository. */
function copyProject(from, to) {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  git(path.join(to, "repo"), "remote", "set-url", "origin", path.join(to, "origin.git"));
  return path.join(to, "repo");
}

/** Prepares each scenario's project once: the fixture plus the scenario's set-up commands run by `cli`. Returns the prepared folder and the filled arguments. */
function prepare(source, scenarios, cli, tmp, home, braid, warm = true) {
  return scenarios.map((s) => {
    const dir = path.join(tmp, `prepared-${s.name}`);
    const repo = copyProject(source, dir);
    // A project in use has a `.braid` folder: the files the read commands keep between runs (what Git says about an object id) are written only into it.
    mkdirSync(path.join(repo, ".braid"), { recursive: true });
    let name;
    for (const step of s.setup) {
      if (!Array.isArray(step) && step.models === true) {
        // The fixture's BRAID.md names no models: take this repository's, so a launch has a provider and a model to check.
        writeFileSync(path.join(repo, "BRAID.md"), readFileSync(path.join(here, "..", "BRAID.md"), "utf8"), "utf8");
        continue;
      }
      if (!Array.isArray(step)) {
        // The braid is PM-run: a line in its brief names the PM's thread, so a request can be sent to the PM (a braid with no branch of its own: a branch's brief is the one read).
        const file = spawnSync("git", ["ls-files", `braids/${s.braid}-*/brief.md`], { cwd: repo, encoding: "utf8" }).stdout.trim().split("\n").sort((x, y) => x.length - y.length)[0];
        writeFileSync(path.join(repo, file), readFileSync(path.join(repo, file), "utf8").replace(/^## Goal\r?\n/m, "## Goal\n\nPM-run (thread pm-thread-0001)\n"), "utf8");
        continue;
      }
      const r = runCli(cli, fill(step, { braid: s.braid ?? braid, name }), repo, env(home, {}, true));
      if (r.code !== 0) throw new Error(`set-up of ${s.name} failed (${step.join(" ")}): ${r.stderr || r.stdout}`);
      name = r.stdout.trim().split(/\s+/)[0];
    }
    // Warm (the default) or cold: the read commands a coordinator ran before this one, run by the same build, so the kept files hold what they learned.
    if (warm) {
      for (const step of [["list"], ["requests"], ["view", s.braid ?? braid]]) runCli(cli, step, repo, env(home, {}, true));
    }
    return { scenario: s, dir, args: fill(s.args, { braid: s.braid ?? braid, name }) };
  });
}

function sourceOf(o, tmp) {
  if (o.source !== undefined) return path.resolve(o.source);
  if (!o.flags.has("--fixture")) throw new Error("give --fixture or --source <folder>");
  const out = path.join(tmp, "fixture");
  makeFixture(out, { scale: Number(o.scale ?? 1), seed: Number(o.seed ?? 1) });
  return out;
}

function pickScenarios(o) {
  const names = o.scenarios === undefined ? SCENARIOS.filter((s) => s.name !== "accept").map((s) => s.name) : o.scenarios.split(",");
  return SCENARIOS.filter((s) => names.includes(s.name));
}

function run(o) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "braid-writes-"));
  try {
    const builds = o.builds.map((b) => {
      const [label, file] = b.split("=");
      if (!label || !file || !existsSync(file)) throw new Error(`--build <label>=<path to cli.js>: ${b}`);
      return { label, cli: path.resolve(file) };
    });
    if (builds.length === 0) throw new Error("give at least one --build A=<cli.js>");
    const home = path.join(tmp, "home");
    mkdirSync(home);
    realEnv = o.flags.has("--real-env");
    if (realEnv && o["gh-repo"] !== undefined) process.env.GH_REPO = o["gh-repo"];
    const braid = o.braid ?? "0150";
    const source = sourceOf(o, tmp);
    const prepared = prepare(source, pickScenarios(o), builds[0].cli, tmp, home, braid, o.cache !== "cold");
    const runs = Number(o.runs ?? 7);
    const warmup = Number(o.warmup ?? 1);
    const rand = rng(Number(o["seed-order"] ?? 1));
    const result = {
      format: 1,
      startedAt: new Date().toISOString(),
      host: { platform: process.platform, release: os.release(), cpus: os.cpus().length, node: process.version, git: git(tmp, "--version") },
      builds: Object.fromEntries(builds.map((b) => [b.label, b.cli])),
      settings: { runs, warmup, braid, threshold: Number(o.threshold ?? 0.1), bound: Number(o.bound ?? 0.05) },
      readiness: { start: { cpuBusyPct: cpuBusy(), processes: processCounts(), freeDiskGb: freeDiskGb(os.tmpdir()) }, rounds: [] },
      order: [],
      scenarios: Object.fromEntries(prepared.map((p) => [p.scenario.name, { args: p.args, runs: Object.fromEntries(builds.map((b) => [b.label, []])), warmups: Object.fromEntries(builds.map((b) => [b.label, []])) }])),
    };
    for (let round = 0; round < warmup + runs; round++) {
      const counted = round >= warmup;
      result.readiness.rounds.push({ round, counted, cpuBusyPct: cpuBusy(300) });
      for (const p of prepared) {
        const order = seededShuffle(builds, rand);
        result.order.push({ round, scenario: p.scenario.name, variants: order.map((b) => b.label) });
        for (const b of order) {
          const work = path.join(tmp, "work");
          const repo = copyProject(p.dir, work);
          const trace = path.join(tmp, "trace.txt");
          rmSync(trace, { force: true });
          const r = runCli(b.cli, p.args, repo, env(home, { BRAID_TRACE_PROCESSES: trace, BRAID_TRACE_TIMES: "1" }));
          const all = existsSync(trace) ? readFileSync(trace, "utf8").split("\n").filter(Boolean) : [];
          const lines = all.filter((l) => !l.startsWith("end "));
          const at = (l) => Number(l.split("\t")[1] ?? NaN);
          const firstWrite = lines.find(isWrite);
          // The time the processes that wait on a network took before the first write: every fetch, ls-remote and gh (not a push: it is a write) from its start to its end.
          const readMs = firstWrite === undefined ? Math.round(r.ms) : at(firstWrite); // no write: the whole run is the read part
          let network = 0;
          const open = [];
          for (const l of all) {
            if (l === firstWrite) break;
            if (l.startsWith("end ")) {
              const started = open.shift();
              if (started !== undefined) network += at(l) - started;
            } else if (/^git (fetch|ls-remote)\b|^gh /.test(l)) open.push(at(l));
          }
          const one = { ms: Math.round(r.ms), code: r.code, git: lines.filter((l) => l.startsWith("git ")).length, gh: lines.filter((l) => l.startsWith("gh ")).length, readMs, networkMs: network, localMs: readMs - network, before: firstWrite === undefined ? lines.length : lines.indexOf(firstWrite), wrote: firstWrite !== undefined, trace: round === warmup ? all : undefined };
          result.scenarios[p.scenario.name][counted ? "runs" : "warmups"][b.label].push(one);
        }
      }
      process.stderr.write(`round ${round + 1}/${warmup + runs}${counted ? "" : " (warm-up)"} done\n`);
    }
    result.readiness.end = { cpuBusyPct: cpuBusy(), processes: processCounts() };
    result.finishedAt = new Date().toISOString();
    return result;
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

const fmt = (ms) => (ms === null || Number.isNaN(ms) ? "-" : ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`);

export function table(result, { threshold, bound } = {}) {
  const t = threshold ?? result.settings.threshold;
  const b = bound ?? result.settings.bound;
  const labels = Object.keys(result.builds);
  const lines = [];
  for (const [name, data] of Object.entries(result.scenarios)) {
    lines.push(`## ${name}  (${data.args.join(" ")})`);
    lines.push("| Build | Runs | Read part without fetch and gh, median (min-max) | To the first write, fetch and gh included | Whole run, median (min-max) | git before first write | git total | exit |");
    lines.push("|---|---|---|---|---|---|---|---|");
    const sums = {};
    for (const l of labels) {
      const rs = data.runs[l];
      const read = rs.map((r) => r.localMs).filter((x) => x !== null);
      sums[l] = read.length === 0 ? null : summary(read);
      const upTo = summary(rs.map((r) => r.readMs).filter((x) => x !== null).concat(read.length === 0 ? [] : []));
      const whole = summary(rs.map((r) => r.ms));
      lines.push(`| ${l} | ${rs.length} | ${sums[l] === null ? "-" : `${fmt(sums[l].median)} (${fmt(sums[l].min)}-${fmt(sums[l].max)})`} | ${`${fmt(upTo.median)} (${fmt(upTo.min)}-${fmt(upTo.max)})`}${rs.every((r) => r.wrote) ? "" : " (no write: the whole run)"} | ${fmt(whole.median)} (${fmt(whole.min)}-${fmt(whole.max)}) | ${median(rs.map((r) => r.before))} | ${median(rs.map((r) => r.git))} | ${[...new Set(rs.map((r) => r.code))].join(",")} |`);
    }
    const [a, a2, ...others] = labels;
    const noise = a2 !== undefined && sums[a] && sums[a2] ? Math.abs(1 - sums[a2].median / sums[a].median) : undefined;
    if (noise !== undefined) lines.push(`A/A (${a2} against ${a}): ${(noise * 100).toFixed(0)}% on the read part without fetch and gh`);
    for (const l of others) {
      if (sums[a] && sums[l]) {
        const v = verdict(sums[a], sums[l], noise, { threshold: t, bound: b });
        lines.push(`${l} against ${a}: ${v.word}, ratio ${v.ratio.toFixed(2)} (${v.why})`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

/** Every ref of a repository with the commit it names. */
const refs = (dir) => Object.fromEntries(git(dir, "for-each-ref", "--format=%(refname) %(objectname)").split("\n").filter(Boolean).map((l) => l.split(" ")));

function diffRefs(before, after) {
  const changed = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (before[k] !== after[k]) changed[k] = after[k] ?? null;
  return changed;
}

function equal(o) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "braid-writes-eq-"));
  try {
    const home = path.join(tmp, "home");
    mkdirSync(home);
    const braid = o.braid ?? "0150";
    const source = sourceOf(o, tmp);
    const oldCli = path.resolve(o.old);
    const newCli = path.resolve(o.new);
    const prepared = prepare(source, pickScenarios(o), oldCli, tmp, home, braid, o.cache !== "cold");
    const out = [];
    let bad = 0;
    const one = (p, cli, label, args = p.args) => {
      const repo = copyProject(p.dir, path.join(tmp, `eq-${label}`));
      const before = { local: refs(repo), remote: refs(path.join(path.dirname(repo), "origin.git")) };
      const r = runCli(cli, args, repo, env(home, {}, true));
      const after = { local: refs(repo), remote: refs(path.join(path.dirname(repo), "origin.git")) };
      return { r, changed: { local: diffRefs(before.local, after.local), remote: diffRefs(before.remote, after.remote) } };
    };
    for (const p of prepared) {
      const a = one(p, oldCli, "old");
      const a2 = one(p, oldCli, "old2");
      const b = one(p, newCli, "new");
      const same = (x, y) => x.r.stdout === y.r.stdout && x.r.stderr === y.r.stderr && x.r.code === y.r.code && JSON.stringify(x.changed) === JSON.stringify(y.changed);
      const n = Object.keys(a.changed.local).length + Object.keys(a.changed.remote).length;
      let word;
      if (!same(a, a2)) word = "can't decide (the old build differs from itself)";
      else if (n === 0 && p.scenario.writes !== false) word = "can't decide (the command changed no ref: nothing was compared)";
      else if (same(a, b)) word = n === 0 ? "identical (output and exit code; this scenario writes no ref: a launch only prints what the coordinator sends to T3)" : "identical";
      else word = "different";
      if (!word.startsWith("identical")) bad += 1;
      out.push(`${word}: ${p.scenario.name}  (${p.args.join(" ")})  exit ${a.r.code}/${b.r.code}, refs changed ${Object.keys(a.changed.local).length} local + ${Object.keys(a.changed.remote).length} remote (old) against ${Object.keys(b.changed.local).length} + ${Object.keys(b.changed.remote).length} (new)`);
      if (word === "different") {
        if (a.r.stdout !== b.r.stdout) out.push(`  stdout old: ${JSON.stringify(a.r.stdout.slice(0, 300))}\n  stdout new: ${JSON.stringify(b.r.stdout.slice(0, 300))}`);
        if (a.r.stderr !== b.r.stderr) out.push(`  stderr old: ${JSON.stringify(a.r.stderr.slice(0, 300))}\n  stderr new: ${JSON.stringify(b.r.stderr.slice(0, 300))}`);
        out.push(`  refs old: ${JSON.stringify(a.changed)}\n  refs new: ${JSON.stringify(b.changed)}`);
      }
      out.push(`  stdout: ${JSON.stringify(a.r.stdout.slice(0, 160))}`);
    }
    // The check must fail on a known bad case: the same command with another text, as the new build, differs from the old build's.
    const ask = prepared.find((p) => p.scenario.name === "ask");
    if (ask !== undefined) {
      const x = one(ask, oldCli, "plant-old");
      const y = one(ask, newCli, "plant-new", ask.args.map((s) => (s === "what now" ? "what later" : s)));
      const caught = x.r.stdout !== y.r.stdout || JSON.stringify(x.changed) !== JSON.stringify(y.changed);
      out.push(`${caught ? "planted difference caught" : "PLANTED DIFFERENCE NOT CAUGHT: the check compares nothing"} (ask with "what later" against "what now")`);
      if (!caught) bad += 1;
    }
    return { text: out.join("\n"), bad };
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = parseArgs(rest);
  if (cmd === "run") {
    const result = run(o);
    if (o.out !== undefined) writeFileSync(o.out, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    process.stdout.write(`${table(result)}\n`);
  } else if (cmd === "table") {
    process.stdout.write(`${table(JSON.parse(readFileSync(o.rest[0], "utf8")), { threshold: o.threshold === undefined ? undefined : Number(o.threshold) / 100, bound: o.bound === undefined ? undefined : Number(o.bound) / 100 })}\n`);
  } else if (cmd === "equal") {
    const r = equal(o);
    process.stdout.write(`${r.text}\n`);
    process.exitCode = r.bad === 0 ? 0 : 1;
  } else {
    process.stderr.write("usage: measure-braid-writes.mjs run|table|equal (see the head of the file)\n");
    process.exitCode = 2;
  }
}
