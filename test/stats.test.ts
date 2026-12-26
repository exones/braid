import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// Effective usage and `braid stats` (0132/B) on a fixture database with known totals. Every test uses its own braid home under a
// temporary folder; the real ~/.braid is never read.
interface Price { model: string; since: string; input: number; cache_read: number; cache_write_5m: number; cache_write_1h: number; output: number; reasoning: number }
const { openTrace, SEED_PRICES } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync; SEED_PRICES: Price[] };
const stats = (await load("../../dist/trace/stats.js")) as {
  priceFor(rows: Price[], model: string | null, at: number): Price | null;
  effectiveOf(t: object, p: Price): number;
  computeStats(db: DatabaseSync, by: string, q: object): { effective: number; calls: number; rows: { key: string; calls: number; effective: number; share: number }[]; unpriced: { model: string; calls: number }[] };
};
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand(args: string[], deps?: object): { stdout: string; stderr: string; code: number } };
const { metricsView } = (await load("../../dist/board/metrics.js")) as { metricsView(programme: string | null, days: number, home: string, now: Date): Record<string, any> };
const route = (await load("../../dist/board/route.js")) as { parseHash(h: string): { id: string | null }; metricsRoute(h: string): { programme: string | null; days: number } | null; metricsHash(p: string | null, d: number): string };
const tie = (await load("../../dist/trace/tie.js")) as { tieProgrammes(db: DatabaseSync, root: string): number };
const board = (await load("../../dist/commands/board.js")) as {
  demoSources(): unknown;
  startBoardWith(served: unknown, web: string, refreshMs?: number): Promise<{ url: string; close(): Promise<void> }>;
};

const scratch = mkdtempSync(join(tmpdir(), "braid-stats-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const NOON = (date: string) => Date.parse(`${date}T12:00:00`);
const NOW = new Date("2026-12-05T15:00:00");

interface CallSpec { id: string; at: string; model?: string | null; thread?: string | null; input?: number; cache_read?: number; output?: number; cache_write_5m?: number }

/** A home with tracing on and a database holding the given threads, calls and extra price rows. */
function fixture(name: string, calls: CallSpec[], extraPrices: Price[] = []): { home: string; path: string; db: DatabaseSync } {
  const home = join(scratch, name);
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  const db = openTrace(path);
  const thread = db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, tied, first_seen, last_seen) VALUES (?, 'braid', ?, ?, ?, ?, 'launch', 1, ?)");
  thread.run("t-pm", "prog-a", null, null, "pm", NOW.getTime());
  thread.run("t-w1", "prog-a", "0001", "A", "worker", NOW.getTime());
  thread.run("t-w2", "prog-b", "0002", null, "worker", NOW.getTime());
  const price = db.prepare("INSERT INTO prices (model, since, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  for (const p of extraPrices) {
    price.run(p.model, p.since, p.input, p.cache_read, p.cache_write_5m, p.cache_write_1h, p.output, p.reasoning);
  }
  const insert = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input, cache_read, cache_write_5m, output) VALUES (?, 'claude', 'call', 's1', ?, 'braid', ?, ?, ?, ?, ?, ?)");
  for (const c of calls) {
    insert.run(c.id, c.thread ?? null, c.model === undefined ? "claude-sonnet-5-5" : c.model, NOON(c.at), c.input ?? 0, c.cache_read ?? 0, c.cache_write_5m ?? 0, c.output ?? 0);
  }
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return { home, path, db };
}

const q = { since: new Date("2026-11-29T00:00:00"), until: new Date("2026-12-06T00:00:00") };

test("the price in force at the call's time is used, for each token kind", () => {
  // Two rows for one model: from 2026-09-01 the output weighs 10 instead of 5, and the input 2 instead of 1.
  const rows: Price[] = [
    { model: "claude-x-*", since: "2026-06-01", input: 1, cache_read: 0.1, cache_write_5m: 1.25, cache_write_1h: 2, output: 5, reasoning: 0 },
    { model: "claude-x-*", since: "2026-09-01", input: 2, cache_read: 0.2, cache_write_5m: 2.5, cache_write_1h: 4, output: 10, reasoning: 0 },
  ];
  const tokens = { input: 100, cache_read: 1000, cache_write_5m: 10, cache_write_1h: 5, output: 20, reasoning: 7 };
  const before = stats.priceFor(rows, "claude-x-1", NOON("2026-08-31"));
  const after_ = stats.priceFor(rows, "claude-x-1", NOON("2026-09-01"));
  assert.equal(before?.since, "2026-06-01");
  assert.equal(after_?.since, "2026-09-01");
  // 100 + 100 + 12.5 + 10 + 100 = 322.5 before; double after.
  assert.equal(stats.effectiveOf(tokens, before as Price), 322.5);
  assert.equal(stats.effectiveOf(tokens, after_ as Price), 645);
  // A call before the first row uses the first row; a model no row names is unpriced; a longer name beats a prefix.
  assert.equal(stats.priceFor(rows, "claude-x-1", NOON("2026-01-01"))?.since, "2026-06-01");
  assert.equal(stats.priceFor(rows, "gpt-9", NOON("2026-09-01")), null);
  assert.equal(stats.priceFor(rows, null, NOON("2026-09-01")), null);
  const exact = [...rows, { ...(rows[0] as Price), model: "claude-x-1", input: 9 }];
  assert.equal(stats.priceFor(exact, "claude-x-1", NOON("2026-09-01"))?.input, 9);
});

test("a database with two price rows sums calls on both sides of the date, and an unpriced model is listed", () => {
  const f = fixture("prices", [
    { id: "1", at: "2026-12-01", model: "claude-opus-5-5", thread: "t-w1", input: 300, output: 30 },
    { id: "2", at: "2026-12-04", model: "claude-opus-5-5", thread: "t-w1", input: 300, output: 30 },
    { id: "3", at: "2026-12-04", model: "mystery-1", thread: "t-w1", input: 100 },
    { id: "4", at: "2026-12-04", model: "claude-opus-5-5", thread: "t-w1" }, // no tokens: counts as a call, not as unpriced
  ], [{ model: "claude-opus-*", since: "2026-12-03", input: 3, cache_read: 0.3, cache_write_5m: 3.75, cache_write_1h: 6, output: 15, reasoning: 0 }]);
  try {
    const s = stats.computeStats(f.db, "model", q);
    const opus = s.rows.find((r) => r.key === "claude-opus-5-5");
    // Seed (opus 5/3 input, output 5x): 300*5/3 + 30*25/3 = 500 + 250 = 750 on 12-01. From 12-03 the new row: 300*3 + 30*15 = 1350.
    assert.ok(Math.abs((opus?.effective ?? 0) - 2100) < 1e-6, String(opus?.effective));
    assert.equal(opus?.calls, 3);
    assert.deepEqual(s.unpriced, [{ model: "mystery-1", calls: 1 }]);
    // The unpriced call is counted at the default (input 1): 100.
    assert.ok(Math.abs(s.effective - 2200) < 1e-6);
    assert.ok(SEED_PRICES.length >= 4);
  } finally {
    f.db.close();
  }
});

const MIXED: CallSpec[] = [
  { id: "a", at: "2026-12-02", thread: "t-pm", input: 100 },
  { id: "b", at: "2026-12-02", thread: "t-w1", input: 300 },
  { id: "c", at: "2026-12-03", thread: "t-w1", input: 100, output: 20 },
  { id: "d", at: "2026-12-03", thread: "t-w2", input: 200 },
  { id: "e", at: "2026-12-03", thread: null, input: 100 },
  { id: "old", at: "2026-11-01", thread: "t-w1", input: 999 },
];

test("braid stats groups by role, braid, strand, thread, model and day with shares, and --json gives the same data", () => {
  const f = fixture("by", MIXED);
  f.db.close();
  const run = (...args: string[]) => statsCommand([...args, "--since", "2026-11-29", "--until", "2026-12-06"], { home: f.home, now: NOW });
  const role = run("--by", "role");
  assert.equal(role.code, 0, role.stderr);
  // worker 300+200+100+20*5=700, pm 100, unknown 100: total 900 (Sonnet input 1, output 5).
  const data = JSON.parse(run("--by", "role", "--json").stdout) as { effective: number; calls: number; rows: { key: string; effective: number; share: number; calls: number }[] };
  assert.equal(data.effective, 900);
  assert.equal(data.calls, 5);
  assert.deepEqual(data.rows.map((r) => [r.key, r.effective, r.calls]), [["worker", 700, 3], ["pm", 100, 1], ["unknown", 100, 1]]);
  assert.ok(Math.abs((data.rows[0]?.share ?? 0) - 700 / 900) < 1e-9);
  assert.match(role.stdout, /^Effective usage by role, 2026-11-29 to 2026-12-06/);
  assert.match(role.stdout, /worker +3 +700 +77\.8%/);
  assert.match(role.stdout, /total +5 +900 +100%/);
  const keys = (by: string) => (JSON.parse(run("--by", by, "--json").stdout) as { rows: { key: string }[] }).rows.map((r) => r.key);
  assert.deepEqual([...keys("braid")].sort(), ["0001", "0002", "none"]);
  assert.deepEqual([...keys("strand")].sort(), ["0001/A", "0002", "none"]);
  assert.deepEqual([...keys("thread")].sort(), ["session s1", "t-pm", "t-w1", "t-w2"]);
  assert.deepEqual(keys("model"), ["claude-sonnet-5-5"]);
  assert.deepEqual(keys("day"), ["2026-12-02", "2026-12-03"]);
  // Narrowing: a programme and a project.
  const prog = JSON.parse(run("--by", "day", "--programme", "prog-a", "--json").stdout) as { effective: number };
  assert.equal(prog.effective, 100 + 300 + 100 + 100);
  const proj = JSON.parse(run("--by", "role", "--project", "nope", "--json").stdout) as { calls: number };
  assert.equal(proj.calls, 0);
});

test("braid stats sql answers a SELECT and refuses a write, leaving the rows as they were", () => {
  const f = fixture("sql", MIXED);
  f.db.close();
  const count = () => {
    const db = new DatabaseSync(f.path, { readOnly: true });
    const n = (db.prepare("SELECT COUNT(*) AS n FROM calls").get() as { n: number }).n;
    db.close();
    return n;
  };
  assert.equal(count(), 6);
  const sel = statsCommand(["sql", "SELECT thread, SUM(input) AS input FROM calls WHERE thread IS NOT NULL GROUP BY thread ORDER BY thread"], { home: f.home, now: NOW });
  assert.equal(sel.code, 0, sel.stderr);
  assert.match(sel.stdout, /t-w1 +1399/);
  const json = JSON.parse(statsCommand(["sql", "SELECT COUNT(*) AS n FROM calls", "--json"], { home: f.home }).stdout) as { n: number }[];
  assert.equal(json[0]?.n, 6);
  for (const bad of ["DELETE FROM calls", "UPDATE calls SET input = 0", "DROP TABLE calls", "WITH x AS (SELECT 1) DELETE FROM calls", "SELECT 1; DELETE FROM calls", "ATTACH DATABASE 'x' AS y", "PRAGMA writable_schema = 1"]) {
    const out = statsCommand(["sql", bad], { home: f.home });
    assert.notEqual(out.code, 0, bad);
    assert.match(out.stderr, /refused/, bad);
  }
  assert.equal(count(), 6, "no row was removed");
});

test("with tracing off or no database, braid stats says so and creates nothing; the board page says how to turn tracing on", () => {
  const home = join(scratch, "off");
  mkdirSync(home, { recursive: true });
  const out = statsCommand(["--by", "day"], { home, now: NOW });
  assert.equal(out.code, 1);
  assert.match(out.stderr, /braid trace on/);
  assert.equal(statsCommand(["sql", "SELECT 1"], { home }).code, 1);
  for (const flag of [["--metric", "cache"], ["--metrics"]]) {
    const m = statsCommand(flag, { home, now: NOW });
    assert.equal(m.code, 1);
    assert.match(m.stderr, /braid trace on/);
  }
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: join(home, "missing.sqlite"), keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  assert.match(statsCommand([], { home }).stderr, /no trace database/);
  assert.match(statsCommand(["--metric", "cache"], { home }).stderr, /no trace database/);
  const view = metricsView(null, 7, join(scratch, "off-too"), NOW);
  assert.equal(view.on, false);
  assert.match(view.note, /braid trace on/);
  assert.throws(() => statsCommand(["--by", "colour"], { home }), /usage: braid stats/);
});

test("after braid trace off (enabled: false, database present), braid stats and stats sql refuse and never open the database", () => {
  const f = fixture("after-off", MIXED);
  f.db.close();
  writeFileSync(join(f.home, "trace.json"), JSON.stringify({ enabled: false, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const before = statSync(f.path);
  const files = readdirSync(f.home).sort();
  for (const args of [["--by", "day"], [], ["sql", "SELECT 1"]]) {
    const out = statsCommand(args, { home: f.home, now: NOW });
    assert.equal(out.code, 1, args.join(" "));
    assert.match(out.stderr, /Tracing is off/);
    assert.equal(out.stdout, "");
  }
  const after = statSync(f.path);
  assert.equal(after.size, before.size);
  assert.equal(after.mtimeMs, before.mtimeMs);
  assert.deepEqual(readdirSync(f.home).sort(), files, "no -wal or -shm file appeared");
});

test("the Metrics view gives effective usage per day by role for the chosen programme, every day present", () => {
  const f = fixture("view", MIXED);
  f.db.close();
  const v = metricsView("prog-a", 7, f.home, NOW);
  assert.equal(v.on, true);
  assert.deepEqual(v.days.map((d: { day: string }) => d.day), ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  const byDay = Object.fromEntries(v.days.map((d: { day: string; total: number }) => [d.day, d.total]));
  assert.equal(byDay["2026-12-02"], 400);
  assert.equal(byDay["2026-12-03"], 200);
  assert.equal(byDay["2026-12-04"], 0);
  assert.deepEqual(v.days.find((d: { day: string }) => d.day === "2026-12-02").roles, { pm: 100, worker: 300 });
  assert.deepEqual(v.roles, ["worker", "pm"]);
  assert.equal(v.total, 600);
  assert.deepEqual([...v.programmes].sort(), ["prog-a", "prog-b"]);
  // Left out: the most recently active programme; "all": every call.
  assert.equal(metricsView(null, 7, f.home, NOW).programme, v.programmes[0]);
  assert.equal(metricsView("all", 7, f.home, NOW).total, 900);
  // The daily totals equal braid stats --by day for the same programme and days.
  const cli = JSON.parse(statsCommand(["--by", "day", "--programme", "prog-a", "--since", "2026-11-29", "--until", "2026-12-06", "--json"], { home: f.home, now: NOW }).stdout) as { rows: { key: string; effective: number }[] };
  for (const r of cli.rows) {
    assert.equal(byDay[r.key], r.effective);
  }
});

test("GET /api/metrics reads the trace database of the braid home", async () => {
  const f = fixture("api", MIXED);
  f.db.close();
  const had = { HOME: process.env["HOME"], USERPROFILE: process.env["USERPROFILE"] };
  // braidHome() is <home dir>/.braid: make the fixture's folder that.
  const fake = join(scratch, "api-home");
  mkdirSync(fake, { recursive: true });
  writeFileSync(join(fake, "placeholder"), "");
  mkdirSync(join(fake, ".braid"), { recursive: true });
  writeFileSync(join(fake, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  process.env["HOME"] = fake;
  process.env["USERPROFILE"] = fake;
  // Not the demo's own sources: a demo board reads no trace database (77go).
  const started = await board.startBoardWith({ ...(board.demoSources() as object), sample: false }, join(scratch, "no-web"), 60_000);
  try {
    const body = (await (await fetch(`${started.url}api/metrics?programme=all&days=90`)).json()) as { on: boolean; roles: string[]; days: unknown[] };
    assert.equal(body.on, true);
    assert.ok(body.roles.includes("worker"));
    assert.equal(body.days.length, 90);
    process.env["HOME"] = join(scratch, "nowhere");
    process.env["USERPROFILE"] = join(scratch, "nowhere");
    const off = (await (await fetch(`${started.url}api/metrics`)).json()) as { on: boolean; note: string };
    assert.equal(off.on, false);
    assert.match(off.note, /braid trace on/);
  } finally {
    await started.close();
    for (const [k, v] of Object.entries(had)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("the metrics hash is its own page, not an item", () => {
  assert.equal(route.parseHash("#/metrics").id, null);
  assert.deepEqual({ ...route.metricsRoute("#/metrics") }, { programme: null, days: 7, tab: "overview", compare: false, provider: null, group: null, thread: null, day: null, baseline: null });
  assert.equal(route.metricsRoute("#/metrics?programme=all&days=30")?.days, 30);
  assert.equal(route.metricsRoute("#/0003"), null);
  assert.equal(route.metricsHash("a b", 30), "#/metrics?programme=a+b&days=30");
  assert.equal(route.metricsRoute(route.metricsHash("a b", 30))?.programme, "a b");
  assert.equal(route.metricsHash(null, 7), "#/metrics");
});

test("trace collect ties an inferred thread to the programme whose plan lists its braid", () => {

  const root = mkdtempSync(join(tmpdir(), "braid-stats-repo-"));
  try {
    const git = (...args: string[]) => assert.equal(spawnSync("git", args, { cwd: root, encoding: "utf8" }).status, 0, args.join(" "));
    git("init", "-q", "-b", "main");
    git("config", "user.name", "braid test");
    git("config", "user.email", "test@example.invalid");
    git("config", "commit.gpgsign", "false");
    git("commit", "-q", "--allow-empty", "-m", "init");
    git("switch", "-q", "-c", "pm/prog-z");
    mkdirSync(join(root, "pm"), { recursive: true });
    writeFileSync(join(root, "pm", "prog-z.md"), ["---", "programme: prog-z", "title: Z", "goal: G", "thread: abc", "state: running", "rows:", "  - P1 | 0007 | Seven | running", "  - P2 | - | Later | planned", "---", ""].join("\n"));
    git("add", "-A");
    git("commit", "-q", "-m", "plan");
    git("switch", "-q", "main");
    const f = fixture("tie", []);
    f.db.prepare("INSERT INTO threads (thread, braid, strand, role, tied, title) VALUES ('claude:1', '0007', 'A', 'worker', 'inferred', 'x'), ('claude:2', '0008', NULL, 'worker', 'inferred', 'y'), ('claude:3', NULL, NULL, 'pm', 'inferred', 'PM prog-z')").run();
    // A programme comes only from the thread's own project (0201/A).
    f.db.prepare("UPDATE threads SET project = ? WHERE thread LIKE 'claude:%'").run(basename(root));
    assert.equal(tie.tieProgrammes(f.db, root), 2);
    const rows = f.db.prepare("SELECT thread, programme FROM threads WHERE thread LIKE 'claude:%' ORDER BY thread").all();
    assert.deepEqual(rows.map((r) => ({ ...r })), [{ thread: "claude:1", programme: "prog-z" }, { thread: "claude:2", programme: null }, { thread: "claude:3", programme: "prog-z" }]);
    assert.equal(tie.tieProgrammes(f.db, join(scratch, "not-a-repo")), 0, "outside a repository nothing changes");
    f.db.close();
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test("trace collect ties PM threads to their programme by thread id, hand-off, session and spaced title (0132/J)", () => {
  const root = mkdtempSync(join(tmpdir(), "braid-stats-pm-"));
  try {
    const git = (...args: string[]) => assert.equal(spawnSync("git", args, { cwd: root, encoding: "utf8" }).status, 0, args.join(" "));
    git("init", "-q", "-b", "main");
    git("config", "user.name", "braid test");
    git("config", "user.email", "test@example.invalid");
    git("config", "commit.gpgsign", "false");
    git("commit", "-q", "--allow-empty", "-m", "init");
    git("switch", "-q", "-c", "pm/prog-pm");
    mkdirSync(join(root, "pm", "prog-pm", "handoffs"), { recursive: true });
    const id = (n: number): string => `${String(n).repeat(8)}-aaaa-bbbb-cccc-${String(n).repeat(12)}`;
    writeFileSync(join(root, "pm", "prog-pm.md"), ["---", "programme: prog-pm", "title: P", "goal: G", `thread: ${id(1)}`, "state: running", "rows:", "  - P1 | 0007 | Seven | running", "---", "", "## Change log", "", `- 2026-12-01, the earlier PM thread ${id(3)} planned P1.`, ""].join("\n"));
    writeFileSync(join(root, "pm", "prog-pm", "handoffs", "2026-12-02T0000Z-x.md"), `# PM hand-off\n\n- Thread: ${id(2)}\n`);
    git("add", "-A");
    git("commit", "-q", "-m", "plan");
    git("switch", "-q", "main");
    const f = fixture("tie-pm", []);
    const ins = f.db.prepare("INSERT INTO threads (thread, sessions, braid, role, tied, title) VALUES (?, ?, NULL, ?, 'inferred', ?)");
    ins.run(`t3:${id(1)}`, "sess-a", "pm", "x");
    ins.run(`t3:${id(2)}`, "", "pm", null);
    ins.run(`t3:${id(3)}`, "", "pm", null);
    ins.run("claude:sess-a", "", "pm", null); // a resumed session of the first thread
    ins.run("claude:s2", "", "pm", "🧭 agento pm: prog pm"); // title only, spaces for the hyphen
    ins.run("claude:s3", "", "pm", "🧭 other pm: acme delivery"); // another programme's PM thread
    ins.run("claude:s4", "", "worker", "prog-pm worker"); // not a PM thread: title never ties it
    f.db.prepare("UPDATE threads SET project = ? WHERE project IS NULL").run(basename(root));
    assert.equal(tie.tieProgrammes(f.db, root), 5);
    const rows = f.db.prepare("SELECT thread, programme FROM threads WHERE thread LIKE 't3:%-aaaa-%' OR thread LIKE 'claude:s%' ORDER BY rowid").all();
    assert.deepEqual(rows.map((r) => r.programme), ["prog-pm", "prog-pm", "prog-pm", "prog-pm", "prog-pm", null, null]);
    assert.equal(tie.tieProgrammes(f.db, root), 0, "a second collect changes nothing");
    f.db.close();
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
