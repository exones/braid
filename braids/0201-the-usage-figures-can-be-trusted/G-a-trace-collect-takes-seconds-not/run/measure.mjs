// A whole `braid trace collect` before and after, on a copy of a real trace, with no cache of anything (0201/G): duration,
// processor time, peak working set and the longest write lock of the first collect and of the one right after it, then every
// row of `messages` compared between the builds. Everything it writes is under --data; the collector runs with HOME,
// USERPROFILE and every other folder it reads pointed there.
//
//   node measure.mjs --data <dir> [--runs 3] [--seed 1] [--no-aa] [--profile] [--budget <minutes>]
//
// --budget: start no further run after that many minutes and end with code 3; the same command goes on from <dir>/result.json
// (delete it and <dir>/eq-*.sqlite to start over). The summary and the comparison come with the last run.
//
// <dir>/copy/trace.sqlite and <dir>/copy/t3.sqlite are the copies (copy.cjs makes them); <dir>/repo is a clone whose refs
// don't move (the requests and plans the collector reads); <dir>/before and <dir>/after hold the two builds (`dist/`, with
// `node_modules`) and `commit`, the commit each was built from. Variants: before, before again (A/A; --no-aa leaves it
// out), after. A run is a fresh scratch home and a fresh copy of the trace database, then two collects, each in a process of
// its own. --profile samples each collect and says how long each of its steps took (a trial, not a measurement).
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({ options: { data: { type: "string" }, runs: { type: "string" }, seed: { type: "string" }, "no-aa": { type: "boolean" }, profile: { type: "boolean" }, budget: { type: "string" } } });
const data = resolve(args.data);
const runs = Number(args.runs ?? 3);
let seed = Number(args.seed ?? Date.now() % 100000) || 1;
const firstSeed = seed;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const variants = args["no-aa"] ? { A: "before", B: "after" } : { A: "before", "A'": "before", B: "after" };
const home = join(data, "home");
const work = join(data, "work");
const out = { seed: firstSeed, node: process.version, builds: Object.fromEntries(["before", "after"].map((b) => [b, readFileSync(join(data, b, "commit"), "utf8").trim()])), runs: [] };
const resultFile = join(data, "result.json");
if (existsSync(resultFile)) {
  const before = JSON.parse(readFileSync(resultFile, "utf8"));
  if (before.seed !== out.seed || JSON.stringify(before.builds) !== JSON.stringify(out.builds)) throw new Error("result.json is of another seed or build: delete it and eq-*.sqlite");
  out.runs = before.runs;
}
const began = performance.now();

const fresh = (dir) => {
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  mkdirSync(dir, { recursive: true });
};
const env = () => {
  const e = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "appdata"), LOCALAPPDATA: join(home, "local"), XDG_CONFIG_HOME: join(home, "xdg"), XDG_DATA_HOME: join(home, "xdg"), XDG_STATE_HOME: join(home, "xdg"), XDG_CACHE_HOME: join(home, "xdg"), BRAID_T3_DB: join(data, "copy", "t3.sqlite"), CODEX_HOME: join(home, "codex"), CLAUDE_CONFIG_DIR: join(home, "claude"), T3CODE_HOME: join(home, "t3home") };
  delete e.T3CODE_THREAD_ID;
  return e;
};

/** A fresh scratch home and a fresh copy of the trace database to collect into. */
function reset() {
  fresh(home);
  fresh(work);
  const db = join(work, "trace.sqlite");
  copyFileSync(join(data, "copy", "trace.sqlite"), db);
  mkdirSync(join(home, ".braid"), { recursive: true });
  writeFileSync(join(home, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since: "2026-12-05T00:00:00.000Z" }));
  return db;
}

async function cpuBusy() {
  const sum = () => cpus().reduce((a, c) => ({ idle: a.idle + c.times.idle, all: a.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 });
  const a = sum();
  await new Promise((r) => setTimeout(r, 2000));
  const b = sum();
  return Math.round(100 * (1 - (b.idle - a.idle) / (b.all - a.all)));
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

async function collect(build, db) {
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
  const started = performance.now();
  const r = spawnSync(process.execPath, [...flags, "--require", join(here, "usage.cjs"), join(data, build, "dist", "cli.js"), "trace", "collect"], { cwd: join(data, "repo"), env: { ...env(), USAGEOUT: usage }, encoding: "utf8" });
  const seconds = (performance.now() - started) / 1000;
  writeFileSync(stop, "");
  await done;
  if (r.status !== 0 || !/Collected messages: /.test(r.stdout)) throw new Error(`collect (${build}) failed: ${r.status} ${r.stdout} ${r.stderr}`);
  const lock = JSON.parse(text.trim().split("\n").pop());
  return { seconds, ...JSON.parse(readFileSync(usage, "utf8")), probeLongestMs: lock.longestMs, longestPauseWhileFreeMs: lock.longestPauseWhileFreeMs, said: r.stdout.match(/Collected messages: .*/)[0], ...(args.profile ? { steps: stepsOf(prof) } : {}) };
}

const eqFile = (name) => join(data, `${name}.sqlite`);
const keep = (name) => {
  const f = eqFile(name);
  rmSync(f, { force: true });
  const d = new DatabaseSync(join(work, "trace.sqlite"));
  d.prepare("VACUUM INTO ?").run(f);
  d.close();
};
for (let run = 1; run <= runs; run++) {
  const order = Object.keys(variants).map((v) => [random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  for (const variant of order) {
    const build = variants[variant];
    if (out.runs.some((r) => r.run === run && r.variant === variant)) continue;
    if (args.budget !== undefined && performance.now() - began > Number(args.budget) * 60_000) {
      console.log("more runs to do: run the same command again");
      process.exit(3);
    }
    const db = reset();
    const s = statfsSync(data);
    const ready = { run, variant, build, at: new Date().toISOString(), cpuBusyPct: await cpuBusy(), otherNodeProcesses: otherNode(), freeGB: Math.round((s.bsize * s.bavail) / 1e9) };
    const first = await collect(build, db);
    const keeping = !existsSync(eqFile(`eq-${build}-second`));
    if (keeping) keep(`eq-${build}-first`);
    const second = await collect(build, db);
    if (keeping) keep(`eq-${build}-second`);
    out.runs.push({ ...ready, first, second });
    console.log(JSON.stringify(out.runs.at(-1)));
    writeFileSync(resultFile, JSON.stringify(out, null, 1));
  }
}
const kept = Object.fromEntries(["before", "after"].map((b) => [b, { first: eqFile(`eq-${b}-first`), second: eqFile(`eq-${b}-second`) }]));

const spread = (v) => {
  const s = [...v].sort((a, b) => a - b);
  const r = (x) => Math.round(x * 10) / 10;
  return `${r(s[(s.length - 1) >> 1])} (${r(s[0])} to ${r(s.at(-1))})`;
};
for (const v of Object.keys(variants)) {
  for (const which of ["first", "second"]) {
    const list = out.runs.filter((r) => r.variant === v).map((r) => r[which]);
    console.log(`${v} ${which} | n=${list.length} | s ${spread(list.map((r) => r.seconds))} | cpu s ${spread(list.map((r) => r.cpuSeconds))} | peak MB ${spread(list.map((r) => r.peakMB))} | lock ms ${spread(list.map((r) => r.probeLongestMs))}`);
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
const bad = join(data, "eq-bad.sqlite");
copyFileSync(kept.after.first, bad);
const d = new DatabaseSync(bad);
d.exec("UPDATE messages SET woken_input = woken_input + 1 WHERE id = (SELECT id FROM messages WHERE woken_input IS NOT NULL ORDER BY id LIMIT 1)");
d.close();
out.equality = { "first collect, before vs after": compare(kept.before.first, kept.after.first), "second collect, before vs after": compare(kept.before.second, kept.after.second), "known bad (one value changed)": compare(kept.before.first, bad) };
console.log(JSON.stringify(out.equality, null, 1));
writeFileSync(resultFile, JSON.stringify(out, null, 1));
