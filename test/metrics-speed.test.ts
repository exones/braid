import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// 0141: the Metrics page opens ten times faster. Each rewritten function is compared with the old one on a fixture and must fail on a planted difference.
type Price = { model: string; since: string; input: number; cache_read: number; cache_write_5m: number; cache_write_1h: number; output: number; reasoning: number };
const stats = (await load("../../dist/trace/stats.js")) as {
  priceFor(rows: Price[], model: string | null, at: number): Price | null;
  priceIndex(rows: Price[]): (model: string | null, at: number) => Price | null;
  readUsage(db: DatabaseSync, since: Date, until: Date): { at: number; model: string; effective: number }[];
  loadPrices(db: DatabaseSync): Price[];
  sharingReads<T>(work: () => T): T;
  readEffective(db: DatabaseSync, q: object): { calls: { at: number; model: string; effective: number; priced: boolean; tokens: object }[] };
  effectiveOf(t: object, p: Price): number;
  DEFAULT_PRICE: Price;
};
const items = (await load("../../dist/trace/metrics-items.js")) as { mergedStrandSpend(ctx: object, merged: object[]): { spent: { item: { id: string }; effective: number }[]; without: string[] } };
const { pushTo } = (await load("../../dist/trace/group.js")) as { pushTo<K, V>(m: Map<K, V[]>, k: K, v: V): V[] };
const cal = (await load("../../dist/trace/calibrate.js")) as { weeklyAllowance(db: DatabaseSync): { stretches: object[] } | null; weeklyAllowanceKept(db: DatabaseSync): object | null };
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
const metrics = (await load("../../dist/board/metrics.js")) as { warmMetrics(home: string, now: Date): void; kept<T>(key: string, fresh: boolean, compute: () => T, now?: number): T; metricsView(p: string | null, d: number, home: string, now: Date, o?: object): Record<string, any> };
const git = (await load("../../dist/braids/gitio.js")) as { gitAsync(root: string, args: string[]): Promise<{ status: number | null }>; MAX_GIT_AT_ONCE: number; gitInFlight(): number };

const scratch = mkdtempSync(join(tmpdir(), "braid-metrics-speed-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const DAY = 86_400_000;
const price = (model: string, since: string, input: number): Price => ({ model, since, input, cache_read: input / 10, cache_write_5m: input * 1.25, cache_write_1h: input * 2, output: input * 5, reasoning: 0 });
const ROWS: Price[] = [
  price("claude-sonnet-5-*", "2026-01-01", 1),
  price("claude-sonnet-5-5", "2026-01-01", 1.5),
  price("claude-sonnet-5-5", "2026-12-03", 2),
  price("claude-opus-*", "2026-06-01", 5),
  price("claude-opus-5-*", "2026-06-01", 6),
  price("gpt-5", "2026-02-01", 3),
];

test("priceIndex gives what priceFor gives, for every model shape and day, and a changed price row shows", () => {
  const models = [null, "claude-sonnet-5-5", "claude-sonnet-5-4", "claude-opus-4-8", "claude-opus-5-5", "gpt-5", "gpt-6", "unknown-model", ""];
  const at0 = Date.parse("2026-01-15T10:00:00Z");
  const index = stats.priceIndex(ROWS);
  let compared = 0;
  for (const model of models) {
    for (let d = 0; d < 360; d += 7) {
      for (const hour of [0, 13, 23.99]) {
        const at = at0 + d * DAY + hour * 3_600_000;
        assert.deepEqual(index(model, at), stats.priceFor(ROWS, model, at), `${model} at day ${d} hour ${hour}`);
        compared += 1;
      }
    }
  }
  assert.ok(compared > 1000, `compared ${compared}`);
  // Before a model's first row its first row counts; a model no row names is unpriced.
  assert.equal(index("gpt-5", Date.parse("2025-01-01"))?.since, "2026-02-01");
  assert.equal(index("nothing", Date.parse("2026-05-05")), null);
  // It can fail: an index built over different rows disagrees with priceFor over the original ones.
  const changed = stats.priceIndex(ROWS.map((r) => (r.model === "claude-sonnet-5-5" && r.since === "2026-12-03" ? { ...r, input: 9 } : r)));
  assert.notDeepEqual(changed("claude-sonnet-5-5", Date.parse("2026-12-05")), stats.priceFor(ROWS, "claude-sonnet-5-5", Date.parse("2026-12-05")));
});

test("readEffective prices every call as priceFor would", () => {
  const path = join(scratch, "read", "trace.sqlite");
  mkdirSync(join(scratch, "read"), { recursive: true });
  const db = openTrace(path);
  db.exec("DELETE FROM prices");
  const addPrice = db.prepare("INSERT INTO prices (model, since, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  for (const r of ROWS) {
    addPrice.run(r.model, r.since, r.input, r.cache_read, r.cache_write_5m, r.cache_write_1h, r.output, r.reasoning);
  }
  const insert = db.prepare("INSERT INTO calls (id, source, granularity, session, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning, context) VALUES (?, 'claude', 'call', 's', ?, ?, ?, ?, ?, ?, ?, ?, 0)");
  const models = ["claude-sonnet-5-5", "claude-sonnet-5-4", "claude-opus-4-8", "claude-opus-5-5", "gpt-5", "mystery", null];
  const at0 = Date.parse("2026-11-20T00:00:00Z");
  for (let i = 0; i < 600; i++) {
    insert.run(`c${i}`, models[i % models.length] ?? null, at0 + i * 3_600_000 * 1.7, 100 + i, 1000 + i * 3, 50, 10, 20 + (i % 7), i % 3);
  }
  const prices = stats.loadPrices(db);
  const read = stats.readEffective(db, { since: new Date(at0 - DAY), until: new Date(at0 + 100 * DAY) });
  assert.equal(read.calls.length, 600);
  for (const c of read.calls) {
    const p = stats.priceFor(prices, c.model === "unknown" ? null : c.model, c.at);
    assert.equal(c.priced, p !== null);
    assert.equal(c.effective, stats.effectiveOf(c.tokens, p ?? stats.DEFAULT_PRICE), `call at ${c.at} (${c.model})`);
  }
  assert.ok(read.calls.some((c) => !c.priced) && read.calls.some((c) => c.priced));
  db.close();
});

test("pushTo groups like appending a copy did, in linear time", () => {
  const old = new Map<string, number[]>();
  const now = new Map<string, number[]>();
  for (let i = 0; i < 3000; i++) {
    const key = `k${i % 7}`;
    old.set(key, [...(old.get(key) ?? []), i]);
    pushTo(now, key, i);
  }
  assert.deepEqual([...now], [...old]);
  // The old form is quadratic: 200,000 calls in one group took minutes. This one is a few milliseconds; the limit only tells the two apart.
  const one = new Map<string, number[]>();
  const t0 = performance.now();
  for (let i = 0; i < 200_000; i++) {
    pushTo(one, "all", i);
  }
  assert.equal(one.get("all")?.length, 200_000);
  assert.ok(performance.now() - t0 < 2000, "200,000 appends to one group");
  // It can fail: a different order of insertion shows.
  const wrong = new Map<string, number[]>();
  for (let i = 2999; i >= 0; i--) {
    pushTo(wrong, `k${i % 7}`, i);
  }
  assert.notDeepEqual([...wrong], [...old]);
});

function limitsFixture(name: string): { db: DatabaseSync; path: string } {
  const dir = join(scratch, name);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "trace.sqlite");
  const db = openTrace(path);
  const base = Date.parse("2026-12-01T00:00:00Z");
  const insertCall = db.prepare("INSERT INTO calls (id, source, granularity, session, model, at, input, cache_read, output, context) VALUES (?, 'claude', 'call', 's', 'claude-sonnet-5-5', ?, 100000, 0, 1000, 0)");
  for (let i = 0; i < 200; i++) {
    insertCall.run(`c${i}`, base + i * 30 * 60_000);
  }
  const insertLimit = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'claude', 'seven_day', ?, ?)");
  for (let i = 0; i < 40; i++) {
    insertLimit.run(base + i * 2 * 3_600_000, Math.floor(i / 2), base + 6 * DAY);
  }
  return { db, path };
}

test("weeklyAllowanceKept is weeklyAllowance until the database file changes, and then it is read again", async () => {
  const f = limitsFixture("kept");
  const first = cal.weeklyAllowanceKept(f.db);
  assert.deepEqual(first, cal.weeklyAllowance(f.db));
  assert.ok((cal.weeklyAllowance(f.db)?.stretches.length ?? 0) > 0);
  assert.equal(cal.weeklyAllowanceKept(f.db), first, "the same object while nothing was written");
  // A new snapshot is a write: the next call reads again and gives what weeklyAllowance gives now.
  await new Promise((r) => setTimeout(r, 30));
  f.db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'claude', 'seven_day', 31, ?)").run(Date.parse("2026-12-04T00:00:00Z"), Date.parse("2026-12-07T00:00:00Z"));
  const after = cal.weeklyAllowanceKept(f.db);
  assert.notEqual(after, first);
  assert.deepEqual(after, cal.weeklyAllowance(f.db));
  assert.notDeepEqual(after, first, "it can fail: the old answer is not the new one");
  f.db.close();
});

test("an answer that still waits for the item records is not kept; a finished one is, for 20 s", () => {
  let computed = 0;
  const pending = () => ({ itemsPending: true, n: ++computed });
  assert.equal(metrics.kept("speed-pending", false, pending, 1000).n, 1);
  assert.equal(metrics.kept("speed-pending", false, pending, 1500).n, 2, "asked again: computed again");
  const done = () => ({ itemsPending: false, n: ++computed });
  assert.equal(metrics.kept("speed-done", false, done, 1000).n, 3);
  assert.equal(metrics.kept("speed-done", false, done, 5000).n, 3, "kept");
  assert.equal(metrics.kept("speed-done", false, done, 22_000).n, 4, "expired after 20 s");
});

test("the view says when the item records are still being read", () => {
  const home = join(scratch, "pending");
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  openTrace(path).close();
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const now = new Date("2026-12-05T15:00:00");
  const waiting = metrics.metricsView(null, 7, home, now, { facts: { items: null, itemsNote: "no data: reading", pending: true } });
  assert.equal(waiting.itemsPending, true);
  const settled = metrics.metricsView(null, 7, home, now, { facts: { items: [], itemsNote: "" } });
  assert.equal(settled.itemsPending, false);
});

test("git started by the board runs a few at a time, so the event loop is not held by a hundred process starts", async () => {
  const dir = join(scratch, "git");
  mkdirSync(dir, { recursive: true });
  let most = 0;
  const watch = setInterval(() => {
    most = Math.max(most, git.gitInFlight());
  }, 1);
  const results = await Promise.all(Array.from({ length: 24 }, () => git.gitAsync(dir, ["--version"])));
  clearInterval(watch);
  assert.ok(results.every((r) => r.status === 0), "every one ran");
  assert.ok(most >= 1 && most <= 4, `at most 4 at once, saw ${most}`);
  assert.equal(git.gitInFlight(), 0);
});

test("a range read in one page request is not read again in the next while the database is unchanged, and is when a call was written", async () => {
  const f = limitsFixture("reads");
  const q = { since: new Date("2026-11-30T00:00:00Z"), until: new Date("2026-12-10T00:00:00Z") };
  const read = (db: DatabaseSync) => stats.sharingReads(() => stats.readEffective(db, q));
  const first = read(f.db);
  assert.equal(first.calls.length, 200);
  assert.equal(read(f.db), first, "the second request gets the same read");
  // Outside a page request nothing is kept: a reader sees every row it wrote.
  assert.notEqual(stats.readEffective(f.db, q), first);
  await new Promise((r) => setTimeout(r, 30));
  f.db.prepare("INSERT INTO calls (id, source, granularity, session, model, at, input, cache_read, output, context) VALUES ('new', 'claude', 'call', 's', 'claude-sonnet-5-5', ?, 100000, 0, 1000, 0)").run(Date.parse("2026-12-05T00:00:00Z"));
  const again = read(f.db);
  assert.equal(again.calls.length, 201, "the new call is in the next request's read");
  assert.notEqual(again, first);
  f.db.close();
});

test("the calibration's light read of the calls is the usage readEffective gives, call for call", () => {
  const f = limitsFixture("usage");
  f.db.prepare("INSERT INTO calls (id, source, granularity, session, model, at, input, cache_read, output, context) VALUES ('nomodel', 'claude', 'call', 's', NULL, ?, 5000, 0, 10, 0)").run(Date.parse("2026-12-02T00:00:00Z"));
  const since = new Date("2026-11-30T00:00:00Z");
  const until = new Date("2026-12-10T00:00:00Z");
  const light = stats.readUsage(f.db, since, until);
  const full = stats.readEffective(f.db, { since, until }).calls.map((c) => ({ at: c.at, model: c.model, effective: c.effective }));
  assert.equal(light.length, 201);
  assert.deepEqual(light, full);
  // It can fail: a range that leaves a call out is not the full read.
  assert.notDeepEqual(stats.readUsage(f.db, since, new Date("2026-12-03T00:00:00Z")), full);
  f.db.close();
});

test("the strands merged are priced from the calls of their braids only, to the same figures as from every call", () => {
  const dir = join(scratch, "strands");
  mkdirSync(dir, { recursive: true });
  const db = openTrace(join(dir, "trace.sqlite"));
  const thread = db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES (?, 'braid', ?, ?, ?, ?, 'claude', ?, 'launch', 1, 1)");
  thread.run("w1", "prog-a", "0001", "A", "worker", "w1");
  thread.run("r1", "prog-a", "0001", "A", "reviewer", "r1");
  thread.run("w2", "prog-a", "0001", "B", "worker", "w2");
  thread.run("c2", "prog-b", "0002", null, "coordinator", "c2");
  thread.run("w3", "prog-a", "0003", "A", "worker", "w3");
  thread.run("pm", "prog-a", null, null, "pm", "pm");
  const call = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, model, at, input, cache_read, output, context) VALUES (?, 'claude', 'call', ?, ?, 'claude-sonnet-5-5', ?, ?, 1000, 100, 0)");
  let n = 0;
  for (const t of ["w1", "w1", "r1", "w2", "c2", "c2", "w3", "pm"]) {
    call.run(`c${n}`, `s${t}`, t, Date.parse("2026-12-01T00:00:00Z") + n * 3_600_000, 1000 + n * 17);
    n += 1;
  }
  call.run("loose", "s-x", null, Date.parse("2026-12-02T00:00:00Z"), 777);
  const merged = [
    { id: "0001/A", tier: "S", launched: null, prOpened: null, merged: "2026-12-03T00:00:00" },
    { id: "0002", tier: "M", launched: null, prOpened: null, merged: "2026-12-03T00:00:00" },
    { id: "0009/Z", tier: "S", launched: null, prOpened: null, merged: "2026-12-03T00:00:00" },
  ];
  for (const programme of [undefined, "prog-a", "prog-b"]) {
    const ctx = { db, q: { since: new Date("2026-12-01T00:00:00Z"), until: new Date("2026-12-10T00:00:00Z"), programme }, by: null, items: merged, itemsNote: "", now: new Date("2026-12-05T00:00:00Z") };
    const got = items.mergedStrandSpend(ctx, merged);
    // The old reading: every call of all time, grouped by its strand key.
    const everything = stats.readEffective(db, { ...ctx.q, since: new Date(0), programme: undefined }).calls;
    const cost = new Map<string, number>();
    for (const c of everything as unknown as { braid: string | null; strand: string | null; effective: number }[]) {
      const key = c.braid === null ? "none" : c.strand === null || c.strand === "" ? c.braid : `${c.braid}/${c.strand}`;
      cost.set(key, (cost.get(key) ?? 0) + c.effective);
    }
    if (programme === undefined) {
      assert.deepEqual(got.spent.map((x) => [x.item.id, x.effective]), [["0001/A", cost.get("0001/A")], ["0002", cost.get("0002")]]);
      assert.deepEqual(got.without, ["0009/Z"]);
    } else {
      assert.deepEqual(got.spent.map((x) => x.item.id), programme === "prog-a" ? ["0001/A"] : ["0002"]);
    }
    for (const x of got.spent) {
      assert.equal(x.effective, cost.get(x.item.id));
    }
  }
  assert.ok(stats.readEffective(db, { since: new Date(0), until: new Date(8.64e15), braids: ["0001"] }).calls.length === 4, "only the braid's calls");
  db.close();
});

test("warming the page's reads changes no figure, and does nothing without a database or with tracing off", () => {
  const empty = join(scratch, "warm-none");
  mkdirSync(empty, { recursive: true });
  metrics.warmMetrics(empty, new Date());
  writeFileSync(join(empty, "trace.json"), JSON.stringify({ enabled: false, path: join(empty, "x.sqlite"), keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  metrics.warmMetrics(empty, new Date());
  const f = limitsFixture("warm");
  f.db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES ('t', 'braid', 'prog-w', '0001', 'A', 'worker', 'claude', 't', 'launch', 1, 1)").run();
  f.db.prepare("UPDATE calls SET thread = 't'").run();
  f.db.close();
  const home = join(scratch, "warm");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const now = new Date("2026-12-05T15:00:00");
  const facts = { items: [], itemsNote: "" };
  const cold = metrics.metricsView(null, 7, home, now, { facts });
  metrics.warmMetrics(home, now);
  metrics.warmMetrics(home, now);
  assert.deepEqual(metrics.metricsView(null, 7, home, now, { facts }), cold);
  assert.ok(cold.days.some((d: { total: number }) => d.total > 0), "the fixture has usage in the range");
});

test("warming keeps the answer of the page's first request ready, and it is the same answer", () => {
  const f = limitsFixture("warm-answer");
  f.db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES ('t', 'braid', 'prog-a', '0001', 'A', 'worker', 'claude', 't', 'launch', 1, 1)").run();
  f.db.prepare("UPDATE calls SET thread = 't'").run();
  f.db.close();
  const home = join(scratch, "warm-answer");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const now = new Date("2026-12-07T15:00:00");
  metrics.kept("/api/metrics?days=14", false, () => 1, now.getTime() - 1_000);
  metrics.warmMetrics(home, now);
  const asked = metrics.kept<Record<string, any>>("/api/metrics?days=7", false, () => assert.fail("the request computed instead of finding the warmed answer"), now.getTime() + 1_000);
  assert.deepEqual(asked, metrics.metricsView(null, 7, home, now, { provider: null, compare: false }));
  assert.ok(asked.days.some((d: { total: number }) => d.total > 0), "the answer has the fixture's usage");
});

test("the warming stops when nobody has used the page for 5 minutes, and starts again with the next request", () => {
  const f = limitsFixture("warm-idle");
  f.db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES ('t', 'braid', 'prog-i', '0001', 'A', 'worker', 'claude', 't', 'launch', 1, 1)").run();
  f.db.prepare("UPDATE calls SET thread = 't'").run();
  f.db.close();
  const home = join(scratch, "warm-idle");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const key = "/api/metrics?days=7";
  const used = new Date("2026-12-09T15:00:00");
  metrics.kept("/api/metrics?days=30", false, () => 1, used.getTime());
  // 5 minutes later with no request in between: the warm tick leaves the answer alone
  const later = new Date(used.getTime() + 300_000);
  metrics.warmMetrics(home, later);
  let computed = 0;
  metrics.kept(key, false, () => { computed += 1; return { itemsPending: true }; }, later.getTime());
  assert.equal(computed, 1, "an idle board kept nothing ready");
  // a request, then a tick: the answer is ready for the next one
  metrics.kept("/api/metrics?days=30", false, () => 1, later.getTime() + 1_000);
  metrics.warmMetrics(home, new Date(later.getTime() + 2_000));
  metrics.kept(key, false, () => assert.fail("the answer was not kept ready while the page is in use"), later.getTime() + 3_000);
});

test("the warm tick alone never keeps the page in use: after one request, ticks past 5 minutes stop the warming", () => {
  const f = limitsFixture("warm-alone");
  f.db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES ('t', 'braid', 'prog-n', '0001', 'A', 'worker', 'claude', 't', 'launch', 1, 1)").run();
  f.db.prepare("UPDATE calls SET thread = 't'").run();
  f.db.close();
  const home = join(scratch, "warm-alone");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const t0 = new Date("2026-12-11T15:00:00").getTime();
  metrics.kept("/api/metrics?days=30", false, () => 1, t0);
  // only the timer from here on, every 10 s for 6 minutes
  for (let at = t0 + 10_000; at <= t0 + 360_000; at += 10_000) {
    metrics.warmMetrics(home, new Date(at));
  }
  let computed = 0;
  metrics.kept("/api/metrics?days=7", false, () => { computed += 1; return { itemsPending: true }; }, t0 + 361_000);
  assert.equal(computed, 1, "the timer kept refreshing the answer past 5 minutes after the last request");
});

test("the start-time read happens once, and again only for a database that changed while the page is in use", async () => {
  const fresh = (await import(`${pathToFileURL(fileURLToPath(new URL("../dist/board/metrics.js", import.meta.url))).href}?once`)) as typeof metrics & { warmReads: { count: number } };
  const f = limitsFixture("warm-once");
  f.db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES ('t', 'braid', 'prog-o', '0001', 'A', 'worker', 'claude', 't', 'launch', 1, 1)").run();
  f.db.prepare("UPDATE calls SET thread = 't'").run();
  const home = join(scratch, "warm-once");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const t0 = new Date("2026-12-12T15:00:00").getTime();
  fresh.warmMetrics(home, new Date(t0));
  assert.equal(fresh.warmReads.count, 1, "the first tick reads, as the board starts");
  f.db.prepare("INSERT INTO calls (id, source, granularity, session, model, at, input, cache_read, output, context, thread) VALUES ('new', 'claude', 'call', 's', 'claude-sonnet-5-5', ?, 1, 0, 1, 0, 't')").run(t0 - 1_000);
  for (let k = 1; k <= 5; k++) {
    fresh.warmMetrics(home, new Date(t0 + k * 5_000));
  }
  assert.equal(fresh.warmReads.count, 1, "unused, a changed database is not read again");
  fresh.kept("/api/metrics?days=30", false, () => 1, t0 + 40_000);
  fresh.warmMetrics(home, new Date(t0 + 45_000));
  assert.equal(fresh.warmReads.count, 2, "in use, a changed database is read once");
  fresh.warmMetrics(home, new Date(t0 + 50_000));
  assert.equal(fresh.warmReads.count, 2, "and not again while it is unchanged");
  f.db.close();
});

test("the fingerprint changes with a call added or the oldest pruned, and never counts the calls", async () => {
  const { dataFingerprint } = (await load("../../dist/trace/fingerprint.js")) as { dataFingerprint(db: unknown): string | null };
  const f = limitsFixture("fingerprint");
  // The file's stamp held still: the row ids alone must tell.
  const asked: string[] = [];
  const db = { location: () => join(scratch, "no-such-file"), prepare: (sql: string) => { asked.push(sql); return f.db.prepare(sql); } };
  const first = dataFingerprint(db);
  assert.ok(first !== null);
  assert.equal(dataFingerprint(db), first);
  f.db.prepare("INSERT INTO calls (id, source, granularity, session, at) VALUES ('added', 'claude', 'call', 's', 1)").run();
  const added = dataFingerprint(db);
  assert.notEqual(added, first);
  f.db.exec("DELETE FROM calls WHERE id = 'c0'");
  assert.notEqual(dataFingerprint(db), added);
  assert.ok(asked.length > 0 && !asked.some((sql) => /count\s*\(/i.test(sql)), asked.join("; "));
  f.db.close();
});

test("a view is given again until the database, the day or the item records change; a Refresh makes a new one", async () => {
  const f = limitsFixture("views");
  f.db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES ('t', 'braid', 'prog-v', '0001', 'A', 'worker', 'claude', 't', 'launch', 1, 1)").run();
  f.db.prepare("UPDATE calls SET thread = 't'").run();
  const home = join(scratch, "views");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const now = new Date("2026-12-05T15:00:00");
  const facts = { items: [], itemsNote: "" };
  const view = (at: Date, o: object = {}): Record<string, any> => metrics.metricsView(null, 7, home, at, { facts, reuse: true, ...o });
  const later = (ms: number) => new Date(now.getTime() + ms);
  const first = view(now);
  assert.equal(view(later(120_000)), first, "nothing changed: the same view");
  const refreshed = view(later(121_000), { reuse: false });
  assert.notEqual(refreshed, first);
  assert.deepEqual(refreshed, first);
  assert.notEqual(view(later(122_000), { facts: { items: [], itemsNote: "" } }), refreshed, "new item records");
  assert.notEqual(view(later(122_000), { compare: true }).compare, null, "another question");
  assert.notEqual(view(later(DAY)).since, first.since, "another day");
  await new Promise((r) => setTimeout(r, 30));
  f.db.prepare("INSERT INTO calls (id, source, granularity, session, model, at, input, cache_read, output, context, thread) VALUES ('new', 'claude', 'call', 's', 'claude-sonnet-5-5', ?, 500000, 0, 1, 0, 't')").run(now.getTime() - 1_000);
  assert.ok(view(later(123_000)).total > first.total, "a collect wrote");
  f.db.close();
});
