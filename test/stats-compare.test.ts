import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// Baselines and the like-for-like comparison of 0132/G on a fixture database with hand-built daily usage. Everything is a
// temporary directory; the real ~/.braid is never read or written.
const { openTrace, SCHEMA_VERSION } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync; SCHEMA_VERSION: number };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand(args: string[], deps?: object): { stdout: string; stderr: string; code: number } };
const { calibrate } = (await load("../../dist/trace/calibrate.js")) as { calibrate(p: string, w: string, points: object[], usage: object[]): { low: number | null; high: number | null; factor: number | null } };

const scratch = mkdtempSync(join(tmpdir(), "braid-compare-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const NOW = new Date(2026, 11, 4, 20, 0, 0); // 2026-12-04 20:00 local: the default later period is the 7 whole days to 12-03
const at = (i: number, h = 12): number => new Date(2026, 10, 20 + i, h).getTime(); // day 0 = 2026-11-20

interface Day { pm: number; worker: number; cold?: number }
/** Days 0..6 are the baseline week (2026-11-20 to 11-26), days 7..13 the later one. */
function fixture(day: (i: number) => Day): { home: string; dbPath: string } {
  const home = join(scratch, `h${scratch.length}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(home, { recursive: true });
  const dbPath = join(home, "trace.sqlite");
  const db = openTrace(dbPath);
  const th = db.prepare("INSERT INTO threads (thread, project, programme, role, model, tied, first_seen, last_seen) VALUES (?, 'braid', 'prog', ?, 'claude-sonnet-5-5', 'launch', 1, 1)");
  th.run("pm", "pm");
  th.run("w", "worker");
  const ins = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, gap_ms, context) VALUES (?, 'claude', 'call', 's', ?, 'braid', 'claude-sonnet-5-5', ?, ?, 0, ?, 0, 0, ?, 0)");
  for (let i = 0; i < 14; i++) {
    const d = day(i);
    ins.run(`pm${i}`, "pm", at(i), d.pm, 0, 1000);
    ins.run(`w${i}`, "w", at(i, 13), d.worker, 0, 1000);
    if (d.cold !== undefined) {
      ins.run(`cold${i}`, "w", at(i, 14), 0, d.cold, 3_600_000); // a re-write over the threshold after an hour
    }
  }
  db.close();
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: dbPath, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return { home, dbPath };
}

const stats = (home: string, args: string[]) => statsCommand(args, { home, now: NOW, items: { unavailable: "no data: no item records in this test" } });
type Verdicts = { unlike: string[]; caveats: string[]; metrics: { id: string; verdict: string; why: string; before: { n: number; median: number }; after: { median: number } }[] };
const json = (home: string, args: string[]): Verdicts => {
  const out = stats(home, [...args, "--json"]);
  assert.equal(out.code, 0, out.stderr);
  return JSON.parse(out.stdout) as Verdicts;
};
const verdict = (v: Verdicts, id: string): string => (v.metrics.find((m) => m.id === id) as { verdict: string }).verdict;

const CHANGE = (i: number): Day => (i < 7 ? { pm: 40_000 + (i % 3) * 5000, worker: 100_000 + (i % 2) * 10_000 } : { pm: 10_000, worker: 60_000 + (i % 2) * 10_000 });

test("a clear change reads better; the same period against itself can't decide on every metric", () => {
  const { home } = fixture(CHANGE);
  assert.equal(stats(home, ["baseline", "save", "before", "--since", "2026-11-20", "--until", "2026-11-26"]).code, 0);
  const later = json(home, ["compare", "before"]); // default: the last 7 whole days, 2026-11-27 to 12-03
  assert.equal(later.unlike.length, 0);
  assert.equal(verdict(later, "usage"), "better");
  assert.equal(verdict(later, "coordination"), "better");
  // The cache metric did not change at all (no cache reads on either side): not "better".
  assert.equal(verdict(later, "cache"), "can't decide");
  // No item records here: the per-strand metric says why instead of a figure.
  assert.match((later.metrics.find((m) => m.id === "strand") as { why: string }).why, /no item records/);

  // The known bad case: the baseline against itself.
  const self = json(home, ["compare", "before", "--since", "2026-11-20", "--until", "2026-11-26"]);
  for (const m of self.metrics) {
    assert.equal(m.verdict, "can't decide", m.id);
  }
  assert.ok(self.caveats.some((c) => c.includes("overlaps the baseline")));
  for (const id of ["usage", "coordination", "cache"]) {
    assert.equal((self.metrics.find((m) => m.id === id) as { before: { n: number } }).before.n, 7, `${id}: every day of the baseline has a figure, so the check ran on data`);
  }
});

test("a worse change reads worse, and a rise inside the daily spread can't decide", () => {
  const worse = fixture((i) => (i < 7 ? { pm: 10_000, worker: 60_000 + (i % 2) * 10_000 } : { pm: 40_000 + (i % 3) * 5000, worker: 100_000 + (i % 2) * 10_000 }));
  stats(worse.home, ["baseline", "save", "b", "--since", "2026-11-20", "--until", "2026-11-26"]);
  assert.equal(verdict(json(worse.home, ["compare", "b"]), "usage"), "worse");
  // Medians move by a little, ranges overlap: noise.
  const noisy = fixture((i) => ({ pm: 10_000, worker: i < 7 ? 90_000 + ((i * 7) % 5) * 10_000 : 95_000 + ((i * 7) % 5) * 10_000 }));
  stats(noisy.home, ["baseline", "save", "b", "--since", "2026-11-20", "--until", "2026-11-26"]);
  assert.equal(verdict(json(noisy.home, ["compare", "b"]), "usage"), "can't decide");
});

test("unequal periods are named and give no verdict: 7 days against 3, and another programme", () => {
  const { home } = fixture(CHANGE);
  stats(home, ["baseline", "save", "before", "--since", "2026-11-20", "--until", "2026-11-26"]);
  const short = json(home, ["compare", "before", "--since", "2026-12-01", "--until", "2026-12-03"]);
  assert.deepEqual(short.unlike, ["7 days against 3"]);
  assert.ok(short.metrics.every((m) => m.verdict === "can't decide" && m.why.includes("not like for like")));
  const text = stats(home, ["compare", "before", "--since", "2026-12-01", "--until", "2026-12-03"]).stdout;
  assert.match(text, /The periods differ \(7 days against 3\)/);
  const other = json(home, ["compare", "before", "--programme", "elsewhere"]);
  assert.deepEqual(other.unlike, ["programme all against elsewhere"]);
});

test("a baseline is stored without touching the trace database: the same schema version and bytes", () => {
  const { home, dbPath } = fixture(CHANGE);
  const before = readFileSync(dbPath);
  const stamp = statSync(dbPath).mtimeMs;
  assert.equal(stats(home, ["baseline", "save", "before", "--since", "2026-11-20", "--until", "2026-11-26", "--programme", "prog"]).code, 0);
  json(home, ["compare", "before"]);
  assert.equal(statSync(dbPath).mtimeMs, stamp);
  assert.ok(readFileSync(dbPath).equals(before));
  const db = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal((db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value, String(SCHEMA_VERSION));
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%baseline%'").all().length, 0);
  db.close();
  assert.ok(existsSync(join(home, "baselines.json")));
  // list, a duplicate name, delete
  assert.match(stats(home, ["baseline", "list"]).stdout, /before\s+2026-11-20\s+2026-11-26\s+7\s+programme prog/);
  assert.equal(stats(home, ["baseline", "save", "before", "--since", "2026-11-20", "--until", "2026-11-26"]).code, 1);
  assert.equal(stats(home, ["baseline", "delete", "before"]).code, 0);
  assert.equal(stats(home, ["compare", "before"]).code, 1);
});

test("a baseline whose days have no calls says so and decides nothing", () => {
  const { home } = fixture(CHANGE);
  stats(home, ["baseline", "save", "old", "--since", "2026-10-01", "--until", "2026-10-07"]);
  const v = json(home, ["compare", "old"]);
  assert.ok(v.caveats.some((c) => c.includes("no calls")));
  assert.ok(v.metrics.every((m) => m.verdict === "can't decide"));
});

test("the calibration spread weighs each stretch by its usage: a tiny stretch doesn't set the quartiles", () => {
  // Stretch 1: 1 unit seen gains 50% (an outlier factor of 50); stretches 2 to 4: 1,000,000 units gain 1% each (factor 1e-5).
  const points = [0, 1, 2, 3, 4].map((i) => ({ at: i * 1000, usedPct: [0, 50, 51, 52, 53][i], resetsAt: 1e12 }));
  const usage = [{ at: 500, effective: 1 }, { at: 1500, effective: 1_000_000 }, { at: 2500, effective: 1_000_000 }, { at: 3500, effective: 1_000_000 }];
  const cal = calibrate("claude", "five_hour", points, usage);
  assert.ok(cal.high !== null && cal.high < 1e-3, `the upper quartile follows the heavy stretches, got ${cal.high}`);
});

test("--window says when its range starts before the current window began", async () => {
  const { renderWindow } = (await load("../../dist/commands/stats.js")) as { renderWindow: (s: object, cal: object | null, start: Date | null) => string };
  const cal = { provider: "claude", window: "seven_day", factor: 1e-6, low: null, high: null, stretches: 1, snapshots: 2, excluded: { noUsage: 0, fell: 0 }, unseenShare: null, note: null };
  const s = { by: "role", since: new Date(2026, 11, 1).toISOString(), until: new Date(2026, 11, 8).toISOString(), calls: 1, effective: 1e6, counted: 1e6, rows: [{ key: "worker", calls: 1, effective: 1e6, share: 1, counted: 1e6 }], unpriced: [], untagged: { effective: 0, of: 0 } };
  assert.match(renderWindow(s, cal, new Date(2026, 11, 4)), /starts before the current window began/);
  assert.doesNotMatch(renderWindow(s, cal, new Date(2026, 11, 1)), /starts before the current window began/);
  assert.doesNotMatch(renderWindow(s, cal, null), /starts before the current window began/);
});

test("the Control view's verdicts are `braid stats compare`'s", async () => {
  const { metricsControl } = (await load("../../dist/board/metrics.js")) as { metricsControl(b: string | null, home: string, now: Date, facts: object): { on: boolean; note: string | null; selected: string | null; comparison: Verdicts | null } };
  const { home } = fixture(CHANGE);
  const facts = { items: null, itemsNote: "no data: no item records in this test" };
  const none = metricsControl(null, home, NOW, facts);
  assert.equal(none.comparison, null);
  assert.match(none.note ?? "", /braid stats baseline save/);
  stats(home, ["baseline", "save", "before", "--since", "2026-11-20", "--until", "2026-11-26"]);
  const view = metricsControl("before", home, NOW, facts);
  const cli = json(home, ["compare", "before"]);
  assert.deepEqual(view.comparison?.metrics.map((m) => [m.id, m.verdict]), cli.metrics.map((m) => [m.id, m.verdict]));
  assert.equal(view.selected, "before");
  assert.equal(view.comparison?.metrics.find((m) => m.id === "usage")?.verdict, "better");
});

test("--until names the last day, included: a Monday-to-Sunday baseline is 7 days and list agrees", () => {
  const { home } = fixture(CHANGE);
  const saved = stats(home, ["baseline", "save", "week", "--since", "2026-11-23", "--until", "2026-11-29"]);
  assert.match(saved.stdout, /2026-11-23 to 2026-11-29 \(7 days/);
  const list = stats(home, ["baseline", "list"]).stdout;
  assert.match(list, /2026-11-23\s+2026-11-29\s+7\s/);
  // `braid stats` reads the same day as included: the 29th's calls are in a range ending on it.
  const day = JSON.parse(stats(home, ["--by", "day", "--since", "2026-11-29", "--until", "2026-11-29", "--json"]).stdout) as { calls: number };
  assert.ok(day.calls > 0, "the named day has calls");
});

test("the default period ends with yesterday: today's partial day is not a whole day", () => {
  const { home } = fixture(CHANGE);
  stats(home, ["baseline", "save", "before", "--since", "2026-11-20", "--until", "2026-11-26"]);
  const later = JSON.parse(stats(home, ["compare", "before", "--json"]).stdout) as { after: { since: string; until: string; days: number } };
  assert.equal(new Date(later.after.until).getTime(), new Date(2026, 11, 4).getTime(), "ends at today's midnight");
  assert.equal(later.after.days, 7);
});

test("a baseline from today is refused for want of a whole past day, and one day is said in the singular", () => {
  const { home } = fixture(CHANGE);
  assert.throws(() => stats(home, ["baseline", "save", "now", "--since", "2026-12-04"]), /at least one whole past day/);
  assert.match(stats(home, ["baseline", "save", "one", "--since", "2026-12-03"]).stdout, /\(1 day, /);
});
