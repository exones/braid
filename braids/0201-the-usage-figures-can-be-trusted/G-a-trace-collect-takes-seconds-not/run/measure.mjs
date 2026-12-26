// A whole `braid trace collect` before and after, on a copy of a real trace, with no cache of anything (0201/G): duration,
// processor time, peak working set and the longest write lock of the first collect and of the one right after it, then every
// row of `messages` compared between the builds. Everything it writes is under --data; the collector runs with HOME,
// USERPROFILE and every folder it writes pointed there.
//
//   node measure.mjs --data <dir> --real-home <home> [--runs 3] [--seed <n>] [--no-aa] [--profile] [--budget <minutes>]
//
// <dir>/copy/trace.sqlite and <dir>/copy/t3.sqlite are the copies (copy.cjs makes them, just before the measurement, so the
// trace's read positions are near the transcripts' ends); <dir>/repo is a clone whose refs don't move (the requests the
// collector reads); <dir>/before and <dir>/after hold the two builds (`dist/`, with `node_modules`) and `commit`, the commit
// each was built from.
//
// Two kinds of run, each a fresh scratch home and a fresh copy of the trace database, then two collects, each in a process
// of its own:
//   whole  the timed runs, with every input a collect of the board has: <real-home>'s Claude Code transcripts and Codex
//          sessions, read in place (the collector opens them for reading only, and only under `projects` and `sessions`),
//          braid's project list (its checkouts are only read, by files and Git commands that change nothing) and a copy of
//          T3's provider caches. Before, before again (A/A; --no-aa leaves it out), after, --runs times in random order.
//   fixed  before and after once each, with no transcripts, sessions, project list or caches, so that both builds see
//          exactly the same: the rows of `messages` are compared between these.
// --profile samples each collect and says how long each of its steps took (a trial, not a measurement).
// --budget: start no further run after that many minutes and end with code 3; the same command goes on from <dir>/result.json
// (delete it and <dir>/eq-*.sqlite to start over). The seed is kept there. The summary and the comparison come with the last run.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({ options: { data: { type: "string" }, "real-home": { type: "string" }, runs: { type: "string" }, seed: { type: "string" }, "no-aa": { type: "boolean" }, profile: { type: "boolean" }, budget: { type: "string" } } });
const data = resolve(args.data);
const real = resolve(args["real-home"]);
const runs = Number(args.runs ?? 3);
const resultFile = join(data, "result.json");
const earlier = existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, "utf8")) : null;
const firstSeed = Number(args.seed ?? earlier?.seed ?? 1) || 1;
let seed = firstSeed;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const variants = args["no-aa"] ? { A: "before", B: "after" } : { A: "before", "A'": "before", B: "after" };
const home = join(data, "home");
const work = join(data, "work");
const out = { seed: firstSeed, node: process.version, cpus: cpus().length, builds: Object.fromEntries(["before", "after"].map((b) => [b, readFileSync(join(data, b, "commit"), "utf8").trim()])), runs: [] };
if (earlier !== null) {
  if (earlier.seed !== out.seed || JSON.stringify(earlier.builds) !== JSON.stringify(out.builds)) throw new Error("result.json is of another seed or build: delete it and eq-*.sqlite");
  out.runs = earlier.runs;
}
const began = performance.now();

const fresh = (dir) => {
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  mkdirSync(dir, { recursive: true });
};
const env = (inputs) => {
  const from = inputs === "whole" ? real : home;
  const e = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "appdata"), LOCALAPPDATA: join(home, "local"), XDG_CONFIG_HOME: join(home, "xdg"), XDG_DATA_HOME: join(home, "xdg"), XDG_STATE_HOME: join(home, "xdg"), XDG_CACHE_HOME: join(home, "xdg"), BRAID_T3_DB: join(data, "copy", "t3.sqlite"), CODEX_HOME: join(from, ".codex"), CLAUDE_CONFIG_DIR: join(from, ".claude"), T3CODE_HOME: join(home, ".t3") };
  delete e.T3CODE_THREAD_ID;
  return e;
};

/** A fresh scratch home and a fresh copy of the trace database to collect into. */
function reset(inputs) {
  fresh(home);
  fresh(work);
  const db = join(work, "trace.sqlite");
  copyFileSync(join(data, "copy", "trace.sqlite"), db);
  mkdirSync(join(home, ".braid"), { recursive: true });
  writeFileSync(join(home, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since: "2026-12-05T00:00:00.000Z" }));
  if (inputs === "whole") {
    copyFileSync(join(real, ".braid", "projects.json"), join(home, ".braid", "projects.json"));
    const caches = join(home, ".t3", "caches");
    mkdirSync(caches, { recursive: true });
    for (const f of readdirSync(join(real, ".t3", "caches")).filter((f) => f.endsWith(".json"))) copyFileSync(join(real, ".t3", "caches", f), join(caches, f));
  }
  return db;
}

const times = () => cpus().reduce((a, c) => ({ idle: a.idle + c.times.idle, all: a.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 });
const busyPct = (a, b) => Math.round(100 * (1 - (b.idle - a.idle) / (b.all - a.all)));
async function cpuBusy() {
  const a = times();
  await new Promise((r) => setTimeout(r, 2000));
  return busyPct(a, times());
}
function otherNode() {
  if (process.platform !== "win32") return null;
  const r = spawnSync("tasklist", ["/FI", "IMAGENAME eq node.exe", "/NH", "/FO", "CSV"], { encoding: "utf8" });
  return r.stdout.split("\n").filter((l) => l.startsWith('"node.exe"')).length - 1;
}

const STEPS = ["writeKept", "collectClaude", "collectCodex", "collectT3", "snapshotLimits", "collectMessages", "tieProgrammes", "collectRemote"];
/** Seconds of a CPU profile's samples per step of the collect, by the outermost step function on the sample's stack. */
function stepsOf(dir) {
  const p = JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith(".cpuprofile"))), "utf8"));
  const parent = new Map(p.nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const stepOf = (id) => {
    let step = "other";
    for (let at = id; at !== undefined; at = parent.get(at)) if (STEPS.includes(byId.get(at).callFrame.functionName)) step = byId.get(at).callFrame.functionName;
    return step;
  };
  const sums = {};
  p.samples.forEach((id, i) => (sums[stepOf(id)] = (sums[stepOf(id)] ?? 0) + (p.timeDeltas[i] ?? 0) / 1e6));
  return Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Math.round(v * 10) / 10]));
}

async function collect(build, db, inputs) {
  const stop = join(work, "stop");
  rmSync(stop, { force: true });
  const probe = spawn(process.execPath, [join(here, "lock-probe.cjs"), db, stop], { stdio: ["ignore", "pipe", "inherit"] });
  let text = "";
  const ready = new Promise((r) => probe.stdout.on("data", (d) => ((text += d), text.includes("ready") && r())));
  const done = new Promise((r) => probe.on("close", r));
  await ready;
  const usage = join(work, "usage.json");
  const prof = join(work, "prof");
  fresh(prof);
  const flags = args.profile ? ["--cpu-prof", "--cpu-prof-interval", "10000", "--cpu-prof-dir", prof] : [];
  const before = times();
  const started = performance.now();
  const r = spawnSync(process.execPath, [...flags, "--require", join(here, "usage.cjs"), join(data, build, "dist", "cli.js"), "trace", "collect"], { cwd: join(data, "repo"), env: { ...env(inputs), USAGEOUT: usage }, encoding: "utf8", maxBuffer: 1 << 26 });
  const seconds = (performance.now() - started) / 1000;
  const busyDuringPct = busyPct(before, times());
  writeFileSync(stop, "");
  await done;
  if (r.status !== 0 || !/Collected messages: /.test(r.stdout)) throw new Error(`collect (${build}) failed: ${r.status} ${r.stdout} ${r.stderr}`);
  const lock = JSON.parse(text.trim().split("\n").pop());
  const claude = /Collected Claude Code: (\d+) files read, (\d+) calls added/.exec(r.stdout);
  return { seconds, ...JSON.parse(readFileSync(usage, "utf8")), busyDuringPct, probeLongestMs: lock.longestMs, longestPauseWhileFreeMs: lock.longestPauseWhileFreeMs, claudeFiles: Number(claude?.[1]), claudeCalls: Number(claude?.[2]), said: r.stdout.trim().split("\n"), ...(args.profile ? { steps: stepsOf(prof) } : {}) };
}

const eqFile = (name) => join(data, `${name}.sqlite`);
const keep = (name) => {
  const f = eqFile(name);
  rmSync(f, { force: true });
  const d = new DatabaseSync(join(work, "trace.sqlite"));
  d.prepare("VACUUM INTO ?").run(f);
  d.close();
};

const plan = ["before", "after"].map((build) => ({ run: 0, variant: build, build, inputs: "fixed" }));
for (let run = 1; run <= runs; run++) {
  const order = Object.keys(variants).map((v) => [random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  plan.push(...order.map((variant) => ({ run, variant, build: variants[variant], inputs: "whole" })));
}
for (const next of plan) {
  if (out.runs.some((r) => r.run === next.run && r.variant === next.variant)) continue;
  if (args.budget !== undefined && performance.now() - began > Number(args.budget) * 60_000) {
    console.log("more runs to do: run the same command again");
    process.exit(3);
  }
  const db = reset(next.inputs);
  const s = statfsSync(data);
  const ready = { ...next, at: new Date().toISOString(), cpuBusyPct: await cpuBusy(), otherNodeProcesses: otherNode(), freeGB: Math.round((s.bsize * s.bavail) / 1e9) };
  const first = await collect(next.build, db, next.inputs);
  if (next.inputs === "fixed") keep(`eq-${next.build}-first`);
  const second = await collect(next.build, db, next.inputs);
  if (next.inputs === "fixed") keep(`eq-${next.build}-second`);
  out.runs.push({ ...ready, first, second });
  console.log(JSON.stringify(out.runs.at(-1)));
  writeFileSync(resultFile, JSON.stringify(out, null, 1));
}
fresh(home);

const spread = (v) => {
  const s = [...v].sort((a, b) => a - b);
  const r = (x) => Math.round(x * 10) / 10;
  return `${r(s[(s.length - 1) >> 1])} (${r(s[0])} to ${r(s.at(-1))})`;
};
for (const [inputs, names] of [["whole", Object.keys(variants)], ["fixed", ["before", "after"]]]) {
  for (const v of names) {
    for (const which of ["first", "second"]) {
      const list = out.runs.filter((r) => r.inputs === inputs && r.variant === v).map((r) => r[which]);
      console.log(`${inputs} ${v} ${which} | n=${list.length} | s ${spread(list.map((r) => r.seconds))} | cpu s ${spread(list.map((r) => r.cpuSeconds))} | peak MB ${spread(list.map((r) => r.peakMB))} | lock ms ${spread(list.map((r) => r.probeLongestMs))} | machine busy % ${spread(list.map((r) => r.busyDuringPct))}`);
    }
  }
}

/** Every row of `messages`, compared by id; the number of rows and of differences. Fails when there is nothing to compare. */
function compare(a, b) {
  const rows = (f) => {
    const d = new DatabaseSync(f, { readOnly: true });
    const all = d.prepare("SELECT * FROM messages ORDER BY id").all();
    const meta = Object.fromEntries(d.prepare("SELECT key, value FROM meta WHERE key IN ('receiver_sessions', 'messages_watermark', 'messages_status')").all().map((r) => [r.key, r.value]));
    d.close();
    return { rows: new Map(all.map((r) => [r.id, r])), meta };
  };
  const x = rows(a);
  const y = rows(b);
  if (x.rows.size === 0 || y.rows.size === 0 || ![...x.rows.values()].some((r) => r.woken_calls > 0)) throw new Error("nothing to compare");
  const ids = new Set([...x.rows.keys(), ...y.rows.keys()]);
  const different = [...ids].filter((id) => JSON.stringify(x.rows.get(id)) !== JSON.stringify(y.rows.get(id)));
  return { rowsA: x.rows.size, rowsB: y.rows.size, requestRows: [...y.rows.values()].filter((r) => r.channel === "request").length, rowsDifferent: different.length, metaDifferent: Object.keys({ ...x.meta, ...y.meta }).filter((k) => x.meta[k] !== y.meta[k]) };
}
const bad = eqFile("eq-bad");
copyFileSync(eqFile("eq-after-first"), bad);
const d = new DatabaseSync(bad);
d.exec("UPDATE messages SET woken_input = woken_input + 1 WHERE id = (SELECT id FROM messages WHERE woken_input IS NOT NULL ORDER BY id LIMIT 1)");
d.close();
out.equality = { "first collect, before vs after": compare(eqFile("eq-before-first"), eqFile("eq-after-first")), "second collect, before vs after": compare(eqFile("eq-before-second"), eqFile("eq-after-second")), "known bad (one value changed)": compare(eqFile("eq-before-first"), bad) };
console.log(JSON.stringify(out.equality, null, 1));
writeFileSync(resultFile, JSON.stringify(out, null, 1));
