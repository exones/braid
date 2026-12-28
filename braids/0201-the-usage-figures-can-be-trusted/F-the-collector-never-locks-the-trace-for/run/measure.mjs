// The write-lock times of `braid trace collect`, before and after, on a copy of a real trace (0201/F). Everything it writes
// is under --data; the collector runs with HOME, USERPROFILE and every other folder it reads pointed there.
//
//   node measure.mjs --data <dir> --before <dist> --after <dist> [--runs 5] [--seed 1]
//
// tx-log.cjs keeps the answers to the collector's search of T3's messages in <dir>/t3-search.json: the first collect takes
// minutes, later ones seconds. It holds no lock.
//
// <dir>/copy/trace.sqlite and <dir>/copy/t3.sqlite are the copies (copy.cjs makes them); <dir>/repo is a clone whose refs
// don't move (the requests and plans the collector reads). Variants: before, before again (A/A), after. Scenarios, each
// from a database the same build has just collected: "nothing new", "an hour of new calls" (made-up transcript lines on
// the copy's own sessions, as many as the copy's busiest recent hours hold) and "first collect after the upgrade".
// Then every message row is compared between the builds, and with a full costing.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({ options: { data: { type: "string" }, before: { type: "string" }, after: { type: "string" }, runs: { type: "string" }, seed: { type: "string" } } });
const data = resolve(args.data);
const builds = { before: resolve(args.before), after: resolve(args.after) };
const runs = Number(args.runs ?? 5);
let seed = Number(args.seed ?? Date.now() % 100000);
const firstSeed = seed;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const variants = { A: "before", "A'": "before", B: "after" };
const home = join(data, "home");
const work = join(data, "work");
const git = (dir, ...a) => {
  const r = spawnSync("git", ["-C", dir, ...a], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${a.join(" ")} failed in ${dir}: ${r.stderr}`);
  return r.stdout.trim();
};
/** The checkout a dist was built from: its head, the last commit that changed what is built, and whether that is edited. */
const builtFrom = (dist) => {
  const root = dirname(dist);
  const product = ["src", "package.json", "package-lock.json", "tsconfig.json"];
  return { head: git(root, "rev-parse", "HEAD"), productCommit: git(root, "log", "-1", "--format=%H", "--", ...product), productEdited: git(root, "status", "--porcelain", "--", ...product) !== "" };
};
const out = { seed: firstSeed, node: process.version, builds: Object.fromEntries(Object.entries(builds).map(([k, v]) => [k, builtFrom(v)])), runs: [] };

const fresh = (dir) => {
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  mkdirSync(dir, { recursive: true });
};
const env = () => {
  const e = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "appdata"), LOCALAPPDATA: join(home, "local"), XDG_CONFIG_HOME: join(home, "xdg"), XDG_DATA_HOME: join(home, "xdg"), XDG_STATE_HOME: join(home, "xdg"), XDG_CACHE_HOME: join(home, "xdg"), BRAID_T3_DB: join(data, "copy", "t3.sqlite"), CODEX_HOME: join(home, "codex"), CLAUDE_CONFIG_DIR: join(home, "claude"), T3CODE_HOME: join(home, "t3home") };
  delete e.T3CODE_THREAD_ID;
  return e;
};

/** A fresh scratch home, and the database `from` as the one to collect into. */
function reset(from) {
  fresh(home);
  fresh(work);
  const db = join(work, "trace.sqlite");
  copyFileSync(from, db);
  mkdirSync(join(home, ".braid"), { recursive: true });
  const since = "2026-12-05T00:00:00.000Z";
  writeFileSync(join(home, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since }));
  return db;
}

/** Made-up transcript lines for the copy's most recently used sessions, spread over the hour before its newest call. */
function newHour() {
  const db = new DatabaseSync(join(data, "copy", "trace.sqlite"), { readOnly: true });
  const newest = db.prepare("SELECT MAX(at) AS at FROM calls").get().at;
  const perHour = Math.round(db.prepare("SELECT COUNT(*) AS n FROM calls WHERE at >= ?").get(newest - 24 * 3600_000).n / 24);
  const sessions = db.prepare("SELECT session FROM calls WHERE source = 'claude' AND agent IS NULL AND session IS NOT NULL AND at >= ? GROUP BY session ORDER BY MAX(at) DESC LIMIT 20").all(newest - 6 * 3600_000).map((r) => r.session);
  db.close();
  const lines = sessions.map(() => []);
  for (let i = 0; i < perHour; i++) {
    const at = newest - Math.floor((i / perHour) * 3600_000);
    lines[i % sessions.length].push(JSON.stringify({ type: "assistant", timestamp: new Date(at).toISOString(), message: { id: `msg_measure_${i}`, model: "claude-sonnet-5-6", usage: { input_tokens: 10, cache_read_input_tokens: 50000, cache_creation_input_tokens: 500, output_tokens: 300 } } }));
  }
  return { sessions, lines, calls: perHour };
}
const hour = newHour();
function addHour() {
  const dir = join(home, "claude", "projects", "measure");
  mkdirSync(dir, { recursive: true });
  hour.sessions.forEach((s, i) => writeFileSync(join(dir, `${s}.jsonl`), `${hour.lines[i].join("\n")}\n`));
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

function collect(build, extra = [], txlog) {
  const started = performance.now();
  const r = spawnSync(process.execPath, ["--require", join(here, "tx-log.cjs"), join(builds[build], "cli.js"), "trace", "collect", ...extra], { cwd: join(data, "repo"), env: { ...env(), TXLOG: txlog ?? "", T3CACHE: join(data, "t3-search.json") }, encoding: "utf8" });
  const seconds = (performance.now() - started) / 1000;
  if (r.status !== 0 || !/Collected messages: /.test(r.stdout)) {
    throw new Error(`collect (${build}) failed: ${r.status} ${r.stdout} ${r.stderr}`);
  }
  return { seconds, callsAdded: Number(r.stdout.match(/(\d+) calls added/)?.[1] ?? 0), said: r.stdout.match(/Collected messages: .*/)[0] };
}

async function measured(build, db) {
  const stop = join(work, "stop");
  const probe = spawn(process.execPath, [join(here, "lock-probe.cjs"), db, stop], { stdio: ["ignore", "pipe", "inherit"] });
  let text = "";
  const ready = new Promise((r) => probe.stdout.on("data", (d) => ((text += d), text.includes("ready") && r())));
  const done = new Promise((r) => probe.on("close", r));
  await ready;
  const txlog = join(work, "tx.json");
  const result = collect(build, [], txlog);
  writeFileSync(stop, "");
  await done;
  const lock = JSON.parse(text.trim().split("\n").pop());
  const tx = JSON.parse(readFileSync(txlog, "utf8")).sort((a, b) => b.ms - a.ms);
  return { ...result, probeLongestMs: lock.longestMs, probeHolds: lock.holdsOver100ms, longestPauseWhileFreeMs: lock.longestPauseWhileFreeMs, txLongestMs: Math.round(tx[0]?.ms ?? 0), txTop: tx.slice(0, 5).map((t) => `${t.by} ${Math.round(t.ms)}ms`) };
}

const settled = (build) => join(data, `settled-${build}.sqlite`);
for (const build of Object.keys(builds)) {
  const db = reset(join(data, "copy", "trace.sqlite"));
  collect(build);
  if (existsSync(settled(build))) rmSync(settled(build));
  const d = new DatabaseSync(db);
  d.prepare("VACUUM INTO ?").run(settled(build));
  d.close();
}

const scenarios = {
  "nothing new": (v) => reset(settled(v)),
  "an hour of new calls": (v) => {
    const db = reset(settled(v));
    addHour();
    return db;
  },
  "first after upgrade": () => reset(settled("before")),
};
out.newCallsInHour = hour.calls;
for (let run = 1; run <= runs; run++) {
  const order = Object.keys(scenarios)
    .flatMap((s) => Object.keys(variants).map((v) => [s, v]))
    .map((x) => [random(), x])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
  for (const [scenario, variant] of order) {
    const build = variants[variant];
    const db = scenarios[scenario](build);
    const s = statfsSync(data);
    const ready = { run, scenario, variant, build, cpuBusyPct: await cpuBusy(), otherNodeProcesses: otherNode(), freeGB: Math.round((s.bsize * s.bavail) / 1e9) };
    const result = await measured(build, db);
    if (scenario === "an hour of new calls" && result.callsAdded === 0) throw new Error(`run ${run} ${variant}: the hour of new calls added no calls`);
    out.runs.push({ ...ready, ...result });
    console.log(JSON.stringify(out.runs.at(-1)));
    writeFileSync(join(data, "result.json"), JSON.stringify(out, null, 1));
  }
}

const summary = {};
for (const r of out.runs) (summary[`${r.scenario} | ${r.variant}`] ??= []).push(r);
for (const [key, list] of Object.entries(summary)) {
  const stat = (k) => {
    const v = list.map((r) => r[k]).sort((a, b) => a - b);
    return `${Math.round(v[(v.length - 1) >> 1] * 10) / 10} (${Math.round(v[0] * 10) / 10}–${Math.round(v.at(-1) * 10) / 10})`;
  };
  console.log(`${key} | n=${list.length} | longest lock ms (probe) ${stat("probeLongestMs")} | longest transaction ms ${stat("txLongestMs")} | collect s ${stat("seconds")}`);
}

/** Every row of `messages`, compared by id; the number of rows and of differences. */
function compare(a, b) {
  const rows = (f) => {
    const d = new DatabaseSync(f, { readOnly: true });
    const all = d.prepare("SELECT * FROM messages ORDER BY id").all();
    d.close();
    return new Map(all.map((r) => [r.id, r]));
  };
  const x = rows(a);
  const y = rows(b);
  const ids = new Set([...x.keys(), ...y.keys()]);
  const cost = (r) => JSON.stringify(Object.entries(r ?? {}).filter(([k]) => k.startsWith("woken_")));
  const different = [...ids].filter((id) => JSON.stringify(x.get(id)) !== JSON.stringify(y.get(id)));
  if (x.size === 0 || ![...x.values()].some((r) => r.woken_calls > 0)) throw new Error("nothing to compare");
  return { rowsA: x.size, rowsB: y.size, rowsDifferent: different.length, rowsWithDifferentCost: different.filter((id) => cost(x.get(id)) !== cost(y.get(id))).length };
}
const keep = (name) => {
  const f = join(data, `${name}.sqlite`);
  if (existsSync(f)) rmSync(f);
  const d = new DatabaseSync(join(work, "trace.sqlite"));
  d.prepare("VACUUM INTO ?").run(f);
  d.close();
  return f;
};
reset(settled("before"));
addHour();
if (collect("before").callsAdded === 0) throw new Error("the hour of new calls added no calls");
const a = keep("eq-before");
reset(settled("before"));
addHour();
collect("after");
const b = keep("eq-after");
reset(settled("before"));
addHour();
collect("before", ["--since", "2026-01-01T00:00:00Z"]);
const full = keep("eq-full-before");
reset(settled("before"));
addHour();
collect("after", ["--since", "2026-01-01T00:00:00Z"]);
const fullAfter = keep("eq-full-after");
const bad = join(data, "eq-bad.sqlite");
copyFileSync(a, bad);
const d = new DatabaseSync(bad);
d.exec("UPDATE messages SET woken_input = woken_input + 1 WHERE id = (SELECT id FROM messages WHERE woken_input IS NOT NULL LIMIT 1)");
d.close();
out.equality = { "before vs after": compare(a, b), "full costing before vs after": compare(full, fullAfter), "after vs full costing (old code)": compare(b, full), "before vs full costing (old code)": compare(a, full), "known bad (one value changed)": compare(a, bad) };
console.log(JSON.stringify(out.equality, null, 1));
writeFileSync(join(data, "result.json"), JSON.stringify(out, null, 1));
