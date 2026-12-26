// What searching every request changes (0201/H), on a copy: two builds each collect twice into their own copy of the trace
// database, with fixed inputs (no transcripts, sessions, project list or caches), then every row of `messages`, the meta
// values and every figure of `braid stats --metrics` are compared. Everything written is under --data; the collector runs
// with HOME, USERPROFILE and every folder it writes pointed there.
//
//   node measure.mjs --data <dir>
//
// <dir>/copy/trace.sqlite and <dir>/copy/t3.sqlite are the copies (0201/G's copy.cjs), <dir>/repo a clone holding the
// `braid-records` branch, <dir>/before and <dir>/after the two builds (`dist/`, `node_modules`, `package.json`).
// Rows of one name are compared by the id the collector gives a message. The builds are patched, in <dir> only, to write
// which T3 messages a request row used; nothing else of them changes.
import { spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({ options: { data: { type: "string" } } });
const data = resolve(args.data);
const repo = join(data, "repo");
const builds = ["before", "after"];

for (const b of builds) {
  const file = join(data, b, "dist", "trace", "messages.js");
  const text = readFileSync(file, "utf8");
  if (!text.includes("USEDOUT")) {
    const patched = text
      .replace(/import \{ existsSync \} from "node:fs";/, 'import { existsSync, writeFileSync as writeUsed } from "node:fs";')
      .replace(/(\n\s*for \(const m of messages\) \{\r?\n\s*if \(used\.has\(m\.id\)\))/, "\nif (process.env.USEDOUT) writeUsed(process.env.USEDOUT, JSON.stringify([...used]));$1");
    if (!patched.includes("writeUsed(process")) throw new Error("patch did not apply");
    writeFileSync(file, patched);
  }
}

const envOf = (home) => {
  const e = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "appdata"), LOCALAPPDATA: join(home, "local"), XDG_CONFIG_HOME: join(home, "xdg"), XDG_DATA_HOME: join(home, "xdg"), XDG_STATE_HOME: join(home, "xdg"), XDG_CACHE_HOME: join(home, "xdg"), BRAID_T3_DB: join(data, "copy", "t3.sqlite"), CODEX_HOME: join(home, ".codex"), CLAUDE_CONFIG_DIR: join(home, ".claude"), T3CODE_HOME: join(home, ".t3") };
  delete e.T3CODE_THREAD_ID;
  return e;
};
const home = (b) => join(data, `home-${b}`);
const dbOf = (b) => join(data, `work-${b}.sqlite`);
const cli = (b, argv, env = {}) => {
  const r = spawnSync(process.execPath, [join(data, b, "dist", "cli.js"), ...argv], { cwd: repo, env: { ...envOf(home(b)), ...env }, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${b} ${argv.join(" ")}: ${r.status}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
};

for (const b of builds) {
  rmSync(home(b), { recursive: true, force: true });
  mkdirSync(join(home(b), ".braid"), { recursive: true });
  copyFileSync(join(data, "copy", "trace.sqlite"), dbOf(b));
  writeFileSync(join(home(b), ".braid", "trace.json"), JSON.stringify({ enabled: true, path: dbOf(b), keepDays: 180, since: "2026-12-05T00:00:00.000Z" }));
}

const rowsOf = (file) => {
  const d = new DatabaseSync(file, { readOnly: true });
  const all = d.prepare("SELECT * FROM messages ORDER BY id").all();
  const meta = Object.fromEntries(d.prepare("SELECT key, value FROM meta WHERE key IN ('receiver_sessions', 'messages_watermark', 'messages_status')").all().map((r) => [r.key, r.value]));
  d.close();
  return { rows: new Map(all.map((r) => [r.id, r])), meta };
};

const stored = rowsOf(join(data, "copy", "trace.sqlite"));
const state = {};
for (const b of builds) {
  state[b] = [];
  for (const pass of ["first", "second"]) {
    const used = join(data, `used-${b}-${pass}.json`);
    const said = cli(b, ["trace", "collect"], { USEDOUT: used });
    state[b].push({ ...rowsOf(dbOf(b)), used: JSON.parse(readFileSync(used, "utf8")), said: said.split("\n").find((l) => l.startsWith("Collected messages")) });
    console.log(b, pass, state[b].at(-1).said);
  }
}

// --- The requests of the window, as the collector reads them.
const { loadRecord, handleOf } = await import(pathToFileURL(join(data, "after", "dist", "braids", "requests.js")));
const { idOf } = await import(pathToFileURL(join(data, "after", "dist", "trace", "events.js")));
const d0 = new DatabaseSync(join(data, "copy", "trace.sqlite"), { readOnly: true });
const watermark = Number(d0.prepare("SELECT value FROM meta WHERE key = 'messages_watermark'").get()?.value ?? 0);
const pending = d0.prepare("SELECT MIN(at) AS at FROM messages WHERE channel = 't3' AND run_end IS NULL").get().at;
d0.close();
const fromMs = Math.max(Date.now() - 180 * 86_400_000, Math.min(watermark > 0 ? watermark - 2 * 86_400_000 : 0, pending ?? Infinity));
const requests = loadRecord(repo).requests.filter((r) => r.events.some((e) => Date.parse(e.at) >= fromMs) || Date.parse(r.at) >= fromMs);
const keysOf = (q) => [`request:${q.code}:opened`, ...q.events.filter((e) => ["answered", "forwarded", "withdrawn"].includes(e.event)).map((e) => `request:${q.code}:${e.event}:${e.at}`)];
const rank = new Map(requests.flatMap((q, i) => keysOf(q).map((k) => [idOf(k), i])));
const withMessage = (rows) => {
  const found = new Set();
  for (const [id, i] of rank) {
    const r = rows.get(id);
    if (r !== undefined && r.run_end !== null) found.add(i);
  }
  return { all: found.size, past400: [...found].filter((i) => i >= 400).length };
};

// --- Rows.
const COLUMNS = ["at", "project", "braid", "strand", "sender_thread", "sender_role", "receiver_thread", "receiver_role", "channel", "kind", "length", "woken_calls", "woken_input", "woken_cache_read", "woken_cache_write_5m", "woken_cache_write_1h", "woken_output", "woken_reasoning", "run_end"];
const bucket = (id) => (rank.has(id) ? (rank.get(id) < 400 ? "request, first 400" : "request, past 400") : "other");
const diff = (x, y) => {
  if (x.size === 0 || y.size === 0 || ![...x.values()].some((r) => r.woken_calls > 0)) throw new Error("nothing to compare");
  const out = { rowsA: x.size, rowsB: y.size, new: {}, gone: {}, changed: {}, changedColumns: {} };
  const count = (o, k) => (o[k] = (o[k] ?? 0) + 1);
  for (const id of new Set([...x.keys(), ...y.keys()])) {
    const a = x.get(id);
    const b = y.get(id);
    const kind = `${(b ?? a).channel} ${(b ?? a).kind} (${bucket(id)})`;
    if (a === undefined) count(out.new, kind);
    else if (b === undefined) count(out.gone, kind);
    else {
      const cols = COLUMNS.filter((c) => a[c] !== b[c]);
      if (cols.length > 0) {
        count(out.changed, kind);
        count(out.changedColumns, `${kind}: ${cols.join(" ")}`);
      }
    }
  }
  return out;
};

// --- A message stored as a row of its own and used by a request row: it stands in the table twice.
const t3msg = (id) => idOf(`t3msg:${id}`);
const twice = (b, i) => {
  const { rows, used } = state[b][i];
  const dup = used.filter((m) => rows.has(t3msg(m)));
  return { used: used.length, alsoOwnRow: dup.length, ownRowAlreadyInCopy: dup.filter((m) => stored.rows.has(t3msg(m))).length, ownRowsAtRun: dup.filter((m) => rows.get(t3msg(m)).run_end !== null).length };
};

const bad = new Map(state.after[0].rows);
const victim = [...bad.values()].find((r) => r.woken_input !== null);
bad.set(victim.id, { ...victim, woken_input: victim.woken_input + 1 });

const result = {
  builds: Object.fromEntries(builds.map((b) => [b, readFileSync(join(data, b, "commit"), "utf8").trim()])),
  window: { from: new Date(fromMs).toISOString(), requests: requests.length, pastFirst400: Math.max(0, requests.length - 400), withMessage: Object.fromEntries(builds.map((b) => [b, withMessage(state[b][0].rows)])), inCopy: withMessage(stored.rows) },
  rows: {
    "copy vs before, first": diff(stored.rows, state.before[0].rows),
    "before vs after, first": diff(state.before[0].rows, state.after[0].rows),
    "before vs after, second": diff(state.before[1].rows, state.after[1].rows),
    "after first vs after second": diff(state.after[0].rows, state.after[1].rows),
    "known bad (one value changed)": diff(state.after[0].rows, bad),
  },
  metaDifferent: Object.keys({ ...state.before[0].meta, ...state.after[0].meta }).filter((k) => state.before[0].meta[k] !== state.after[0].meta[k]),
  twice: Object.fromEntries(builds.flatMap((b) => [[`${b} first`, twice(b, 0)], [`${b} second`, twice(b, 1)]])),
};

// --- Every figure of `braid stats --metrics` (the Metrics page's tiles come from the same functions).
const day = (n) => `2026-12-${String(n).padStart(2, "0")}`;
const ranges = [["7d", day(20), day(26)], ["all", "2026-11-01", day(26)], ...[20, 21, 22, 23, 24, 25, 26].map((n) => [day(n), day(n), day(n)])];
const figures = {};
const reacting = [];
// Only the message metrics (and `claims`) read what a collect writes, so every metric runs once per programme (they load
// the items, which takes long) and those three for every range and grouping. `usage` is `braid stats` without a metric.
const MESSAGE_METRICS = ["communication", "reacting", "answers"];
for (const programme of [null, "autonomous-dev-machine"]) {
  const scope = programme === null ? [] : ["--programme", programme];
  const runs = [["every metric, 7d", ["--metrics"], day(20), day(26), null], ["usage, 7d", [], day(20), day(26), null]];
  for (const [name, since, until] of ranges) {
    for (const by of name === "7d" || name === "all" ? [null, "day", "braid", "strand", "thread"] : [null]) {
      for (const metric of MESSAGE_METRICS) runs.push([name, ["--metric", metric], since, until, by]);
    }
  }
  for (const [name, what, since, until, by] of runs) {
    const argv = ["stats", ...what, "--json", "--since", since, "--until", until, ...scope, ...(by === null ? [] : ["--by", by])];
    const [a, b] = builds.map((v) => JSON.parse(cli(v, argv)));
    const list = (o) => (what.length === 0 ? [{ name: "usage", rows: o.rows, rest: { ...o, rows: undefined } }] : Array.isArray(o) ? o : (o.metrics ?? [o]));
    const label = `${programme ?? "all programmes"} ${name}${by === null ? "" : ` by ${by}`}`;
    if (list(a).length === 0) throw new Error("no metrics");
    for (const m of list(a)) {
      const other = list(b).find((x) => x.name === m.name);
      figures[m.name] ??= { compared: 0, moved: [] };
      figures[m.name].compared += 1;
      if (JSON.stringify(m) !== JSON.stringify(other)) {
        const key = (r) => r.label ?? r.key;
        const moved = m.rows.map((r) => [r, other.rows.find((x) => key(x) === key(r))]).filter(([r, o]) => JSON.stringify(r) !== JSON.stringify(o));
        figures[m.name].moved.push({ label, rowsMoved: moved.length, rows: m.rows.length, rowsAfter: other.rows.length, sample: moved.slice(0, 4).map(([r, o]) => ({ key: key(r), before: r.values ?? r, after: o?.values ?? o })) });
      }
      if (m.name === "reacting" && by === null && what[0] === "--metric") reacting.push({ label, before: m.rows.map((r) => ({ key: r.key, ...r.values })), after: other.rows.map((r) => ({ key: r.key, ...r.values })) });
    }
  }
  console.log("compared", programme ?? "all programmes");
}
result.figures = figures;
result.reacting = reacting;
writeFileSync(join(data, "result.json"), JSON.stringify(result, null, 1));
appendFileSync(join(data, "result.json"), "\n");
console.log(JSON.stringify({ window: result.window, rows: result.rows, metaDifferent: result.metaDifferent, twice: result.twice }, null, 1));
for (const [n, f] of Object.entries(figures)) console.log(n, "compared", f.compared, "moved", f.moved.length);
