import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// The metrics of 0132/E on fixture databases with hand-computed values. Every fixture is a temporary database; the real
// ~/.braid is never read. Prices: the seeded Sonnet weights (input 1, cache read 0.1, 5 min write 1.25, 1 h write 2, output 5).
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
type Cell = number | string | null;
interface Row { key: string; values: Record<string, Cell>; note?: string }
interface Metric { name: string; rows: Row[]; note: string | null }
const metrics = (await load("../../dist/trace/metric-list.js")) as { METRICS: { name: string; run(ctx: object): Metric }[]; METRIC_NAMES: string[] };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand(args: string[], deps?: object): { stdout: string; stderr: string; code: number } };

const scratch = mkdtempSync(join(tmpdir(), "braid-metrics-"));
const opened: DatabaseSync[] = [];
after(() => opened.forEach((d) => { try { d.close(); } catch { /* already closed */ } }));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const MIN = 60_000;
const T0 = new Date("2026-12-05T10:00:00").getTime();
const q = { since: new Date("2026-12-05T00:00:00"), until: new Date("2026-12-06T00:00:00") };
const NOW = new Date("2026-12-05T20:00:00");

interface ThreadSpec { thread: string; role: string; braid?: string; strand?: string; programme?: string; title?: string; model?: string }
interface CallSpec { thread: string; at?: number; input?: number; cr?: number; cw5?: number; cw1?: number; out?: number; gap?: number | null; ctx?: number; gran?: string }

let counter = 0;
function fixture(threads: ThreadSpec[], calls: CallSpec[]): { db: DatabaseSync; home: string } {
  const home = join(scratch, `f${++counter}`);
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  const db = openTrace(path);
  opened.push(db);
  const th = db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, model, title, tied, first_seen, last_seen) VALUES (?, 'braid', ?, ?, ?, ?, ?, ?, 'launch', 1, ?)");
  for (const t of threads) {
    th.run(t.thread, t.programme ?? "prog", t.braid ?? null, t.strand ?? null, t.role, t.model ?? null, t.title ?? null, T0);
  }
  const ins = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, gap_ms, context) VALUES (?, 'claude', ?, 's', ?, 'braid', 'claude-sonnet-5-5', ?, ?, ?, ?, ?, ?, ?, ?)");
  calls.forEach((c, i) => ins.run(`c${i}`, c.gran ?? "call", c.thread, c.at ?? T0 + i * 1000, c.input ?? 0, c.cr ?? 0, c.cw5 ?? 0, c.cw1 ?? 0, c.out ?? 0, c.gap === undefined ? 1000 : c.gap, c.ctx ?? 0));
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return { db, home };
}

const ctxOf = (db: DatabaseSync, extra: object = {}) => ({ db, q, by: null, items: null, itemsNote: "no data: items not given", now: NOW, ...extra });
const run = (name: string, ctx: object): Metric => (metrics.METRICS.find((m) => m.name === name) as { run(c: object): Metric }).run(ctx);
const row = (m: Metric, key: string): Row => m.rows.find((r) => r.key === key) as Row;

const ROLES: ThreadSpec[] = [
  { thread: "pm", role: "pm" },
  { thread: "co", role: "coordinator", braid: "0001" },
  { thread: "w", role: "worker", braid: "0001", strand: "A" },
  { thread: "w2", role: "worker", braid: "0001", strand: "B" },
];

test("coordination ratio and cache hit rate on hand-computed usage; a T3 turn row is not a call", () => {
  const { db } = fixture(ROLES, [
    { thread: "pm", input: 2000 },
    { thread: "co", input: 3000 },
    { thread: "w", input: 1000 },
    { thread: "w2", input: 1000 },
    { thread: "w", cr: 8000 }, // effective 400
    { thread: "w", input: 777_000, gran: "turn" }, // a per-turn total: in the ratio, not in the cache rate
  ]);
  // Workers: 1000 + 1000 + 400 + 777000 (the turn row counts as usage); PM + coordinators: 5000.
  assert.equal(row(run("coordination", ctxOf(db)), "all").values["ratio"], 5000 / 779_400);
  const cache = run("cache", ctxOf(db));
  // 8000 read over 2000 + 3000 + 1000 + 1000 + 8000 uncached and cached input of the five per-call rows.
  assert.equal(row(cache, "all").values["rate"], 8000 / 15_000);
  assert.equal(row(cache, "all").values["calls"], 5);
  // --by braid: a group with no worker usage has no ratio, not an infinite or zero one.
  const byBraid = run("coordination", ctxOf(db, { by: "braid" }));
  assert.equal(row(byBraid, "0001").values["ratio"], 3000 / 779_400);
  assert.equal(row(byBraid, "none").values["ratio"], null);
  assert.ok(row(byBraid, "none").note?.includes("no work usage"));
});

test("cold re-reads: a gap just under the TTL, a small write and a 1 h cache within its hour are not cold", () => {
  const { db } = fixture(ROLES, [
    { thread: "co", gap: 400 * 1000, cw5: 60_000 }, // cold: 400 s > 5 min, writes over 50k; effective 75000
    { thread: "co", gap: 299 * 1000, cw5: 60_000 }, // known bad case: 299 s is under the TTL; 75000
    { thread: "co", gap: 400 * 1000, cw5: 10_000 }, // idle but wrote under the threshold; 12500
    { thread: "pm", gap: 1_000_000, cw1: 60_000 }, // wrote the 1 h tier: TTL 1 h, 1000 s is under it; 120000
    { thread: "pm", gap: 4_000_000, cw1: 60_000 }, // 4000 s > 1 h: cold; 120000
    { thread: "pm", gap: null, cw5: 100_000 }, // the first call of a session has no gap; 125000
  ]);
  const cold = row(run("cold", ctxOf(db)), "all").values;
  assert.equal(cold["calls"], 6);
  assert.equal(cold["cold"], 2);
  assert.equal(cold["effective"], 195_000);
  assert.equal(cold["share"], 195_000 / 527_500);
  // The same calls as idle wakes (no write threshold): the 5 min calls after 400 s and the 1 h call after 4000 s.
  const idle = run("idle-wake", ctxOf(db));
  assert.deepEqual([row(idle, "coordinator").values["idle"], row(idle, "coordinator").values["effective"]], [2, 87_500]);
  assert.deepEqual([row(idle, "pm").values["idle"], row(idle, "pm").values["effective"]], [1, 120_000]);
});

test("context tax puts each call in its size bucket and leaves out calls with no context size", () => {
  const { db } = fixture(ROLES, [40_000, 60_000, 70_000, 150_000, 500_000, 0].map((ctx) => ({ thread: "w", input: 1000, ctx })));
  const m = run("context", ctxOf(db));
  assert.deepEqual(m.rows.map((r) => [r.key, r.values["calls"], r.values["perCall"]]), [["under 50k", 1, 1000], ["50k to 100k", 2, 1000], ["100k to 200k", 1, 1000], ["400k and over", 1, 1000]]);
});

const FACTS = (merged: Record<string, string | null>) => Object.entries(merged).map(([id, m]) => ({ id, tier: id === "0001/C" || id === "0002/A" ? "S" : "M", launched: "2026-12-05T08:00:00Z", prOpened: "2026-12-05T08:30:00Z", merged: m }));

test("cost per merged strand by tier counts only merged strands, from their own calls", () => {
  const threads: ThreadSpec[] = [
    ...ROLES,
    { thread: "rv", role: "reviewer", braid: "0001", strand: "A" },
    { thread: "wc", role: "worker", braid: "0001", strand: "C" },
    { thread: "w3", role: "worker", braid: "0002", strand: "A" },
  ];
  const { db } = fixture(threads, [
    { thread: "w", input: 4000 },
    { thread: "rv", input: 1000 }, // 0001/A cost 5000
    { thread: "w2", input: 3000 }, // 0001/B 3000
    { thread: "wc", input: 9999 }, // 0001/C: PR not merged, so it is not counted
    { thread: "w3", input: 800 },
    { thread: "co", input: 100_000 }, // the coordinator is tied to the braid, not to a strand
  ]);
  const items = FACTS({ "0001/A": "2026-12-05T12:00:00", "0001/B": "2026-12-05T13:00:00", "0001/C": null, "0002/A": "2026-12-05T14:00:00" });
  const m = run("cost-per-strand", ctxOf(db, { items }));
  assert.deepEqual(m.rows.map((r) => [r.key, r.values["strands"], r.values["effective"], r.values["mean"], r.values["median"]]), [["M", 2, 8000, 4000, 4000], ["S", 1, 800, 800, 800]]);
  // A merge outside the range is not counted; without item facts the metric says why instead of printing zero.
  const outside = run("cost-per-strand", ctxOf(db, { items: FACTS({ "0001/A": "2026-11-01T12:00:00" }) }));
  assert.ok(outside.note?.includes("no strand merged"));
  assert.equal(run("cost-per-strand", ctxOf(db)).note, "no data: items not given");
});

test("usage per merged strand leaves out coordinators and PMs, also of a story without strands; unknown roles stay", () => {
  const story = (thread: string, role: string, braid = "0003"): ThreadSpec => ({ thread, role, braid });
  const { db } = fixture(
    [story("sw", "worker"), story("sr", "reviewer"), story("su", "unknown"), story("sc", "coordinator"), story("sp", "pm"), story("only", "coordinator", "0004"), { thread: "a", role: "worker", braid: "0001", strand: "A" }],
    [
      { thread: "sw", input: 4000 },
      { thread: "sr", input: 1000 },
      { thread: "su", input: 500 },
      { thread: "sc", input: 100_000 },
      { thread: "sp", input: 200_000 },
      { thread: "only", input: 700 },
      { thread: "a", input: 3000 },
    ],
  );
  const items = FACTS({ "0001/A": "2026-12-05T12:00:00", "0003": "2026-12-05T13:00:00", "0004": "2026-12-05T14:00:00" });
  const m = run("cost-per-strand", ctxOf(db, { items }));
  assert.deepEqual(m.rows.map((r) => [r.key, r.values["strands"], r.values["effective"]]), [["M", 2, 8500], ["no calls", 1, null]]);
  assert.ok(row(m, "no calls").note?.includes("0004"));
});

test("reviews: cost per review, every yield unknown; fix rounds are reviews after the first of an item", () => {
  const { db } = fixture(
    [{ thread: "rv1", role: "reviewer", braid: "0001", strand: "A" }, { thread: "rv2", role: "reviewer", braid: "0001", strand: "A" }, { thread: "rv3", role: "reviewer", braid: "0001", strand: "B" }, { thread: "rv4", role: "reviewer" }],
    [{ thread: "rv1", input: 1000 }, { thread: "rv2", input: 2000 }, { thread: "rv3", input: 3000 }, { thread: "rv4", input: 500 }],
  );
  const r = row(run("reviews", ctxOf(db)), "all").values;
  assert.deepEqual([r["reviews"], r["effective"], r["perReview"], r["yield"]], [4, 6500, 1625, "unknown (4)"]);
  // The reviewer tied to no item is no fix round: 2 items, 3 reviews, 1 round.
  const f = row(run("fix-rounds", ctxOf(db)), "all").values;
  assert.deepEqual([f["items"], f["reviews"], f["rounds"], f["perItem"]], [2, 3, 1, 0.5]);
  assert.ok(run("live-checks", ctxOf(db)).note?.includes("nothing in the trace tables"));
});

/** Messages sent at T0 + `at` ms whose run ends at T0 + `end` ms (null: no run was read). */
function messages(db: DatabaseSync, rows: { from: string; to: string; thread: string; at: number; end: number | null }[]): void {
  const ins = db.prepare("INSERT INTO messages (id, at, project, braid, sender_role, receiver_thread, receiver_role, channel, kind, length, woken_calls, run_end) VALUES (?, ?, 'braid', '0001', ?, ?, ?, 't3', 'other', 10, ?, ?)");
  rows.forEach((m, i) => ins.run(i + 1, T0 + m.at, m.from, m.thread, m.to, m.end === null ? null : 0, m.end === null ? null : T0 + m.end));
}

test("communication: wake cost per role pair, an unknown wake is not a zero", () => {
  // The calls: co at 1000 (1000) and at 60000 (3000), pm at 2000 (2000), w at 3000 (1000) and 4000 (500).
  const { db } = fixture(ROLES, [
    { thread: "co", input: 1000, at: T0 + 1000 },
    { thread: "co", input: 3000, at: T0 + 60_000 },
    { thread: "pm", input: 2000, at: T0 + 2000 },
    { thread: "w", input: 1000, at: T0 + 3000 },
    { thread: "w", out: 100, at: T0 + 4000 },
  ]);
  messages(db, [
    { from: "coordinator", to: "worker", thread: "w", at: 0, end: 20_000 },
    { from: "pm", to: "coordinator", thread: "co", at: 0, end: 10_000 },
    { from: "pm", to: "coordinator", thread: "gone", at: 0, end: null }, // the run is unknown
    { from: "coordinator", to: "worker", thread: "w", at: 3500, end: 20_000 },
    { from: "worker", to: "unknown", thread: "gone", at: 0, end: null },
  ]);
  const c = run("communication", ctxOf(db));
  assert.deepEqual([row(c, "coordinator -> worker").values["messages"], row(c, "coordinator -> worker").values["calls"], row(c, "coordinator -> worker").values["effective"], row(c, "coordinator -> worker").values["perMessage"]], [2, 2, 1500, 750]);
  const pc = row(c, "pm -> coordinator");
  assert.deepEqual([pc.values["messages"], pc.values["effective"], pc.values["perMessage"]], [2, 1000, 1000]);
  assert.ok(pc.note?.includes("known for 1 of 2"));
  assert.equal(row(c, "worker -> unknown").values["effective"], null);
  assert.ok(row(c, "worker -> unknown").note?.startsWith("no data"));
});

function events(db: DatabaseSync, rows: { kind: string; at: number; braid?: string; strand?: string; dur?: number; thread?: string }[]): void {
  const ins = db.prepare("INSERT INTO events (id, at, project, braid, strand, kind, actor_thread, duration_ms, exit_code) VALUES (?, ?, 'braid', ?, ?, ?, ?, ?, 0)");
  rows.forEach((e, i) => ins.run(i + 1, e.at, e.braid ?? "0001", e.strand ?? "A", e.kind, e.thread ?? null, e.dur ?? null));
}

test("answers against forwards, and the flow times from items and events, with no-data notes", () => {
  const { db } = fixture(ROLES, [{ thread: "pm", input: 1 }]);
  assert.ok(run("answers", ctxOf(db)).note?.startsWith("no PM answer or forward"));
  events(db, [
    { kind: "answer", at: T0 }, { kind: "answer", at: T0 + 1 }, { kind: "answer", at: T0 + 2 }, { kind: "forward", at: T0 + 3 },
    { kind: "ask", at: T0 + 10 * MIN }, { kind: "answer", at: T0 + 20 * MIN },
    { kind: "ask", at: T0 + 60 * MIN, strand: "B" },
    { kind: "ci-wait", at: T0 + 5 * MIN, dur: 60_000 }, { kind: "ci-wait", at: T0 + 6 * MIN, dur: 180_000 },
    { kind: "hold", at: T0 + 40 * MIN }, { kind: "resume", at: T0 + 70 * MIN },
  ]);
  const a = row(run("answers", ctxOf(db)), "all").values;
  assert.deepEqual([a["answers"], a["forwards"], a["share"]], [4, 1, 0.2]);
  // The request rows of messages are the first source (they cover the days before the events existed): 3 PM answers, 2 forwards to the user; a coordinator's ask to the PM and a user's answer are neither.
  const req = db.prepare("INSERT INTO messages (id, at, project, braid, sender_role, receiver_role, channel, kind, length) VALUES (?, ?, 'braid', '0001', ?, ?, 'request', ?, 5)");
  ([["pm", "coordinator", "answer"], ["pm", "coordinator", "answer"], ["pm", "coordinator", "answer"], ["pm", "user", "ask"], ["pm", "user", "ask"], ["coordinator", "pm", "ask"], ["user", "pm", "answer"]] as [string, string, string][]).forEach(([s, r, k], i) => req.run(100 + i, T0 + i, s, r, k));
  const fromMessages = row(run("answers", ctxOf(db)), "all").values;
  assert.deepEqual([fromMessages["answers"], fromMessages["forwards"], fromMessages["share"]], [3, 2, 0.4]);
  const items = [{ id: "0001/A", tier: "M", launched: "2026-12-05T10:00:00Z", prOpened: "2026-12-05T10:30:00Z", merged: "2026-12-05T12:00:00Z" }];
  const flow = run("flow", ctxOf(db, { items }));
  assert.equal(row(flow, "launch to PR").values["median"], 30 * MIN);
  assert.equal(row(flow, "PR to merge").values["total"], 90 * MIN);
  // The first answer of 0001/A closes the ask at +10 min... no: asks pair with the next answer after them: +10 -> +20 = 10 min; the ask of strand B is open.
  assert.equal(row(flow, "waiting on the user").values["n"], 1);
  assert.equal(row(flow, "waiting on the user").values["median"], 10 * MIN);
  assert.ok(row(flow, "waiting on the user").note?.includes("1 ask not answered"));
  assert.deepEqual([row(flow, "CI wait").values["n"], row(flow, "CI wait").values["total"], row(flow, "CI wait").values["median"]], [2, 240_000, 120_000]);
  assert.equal(row(flow, "held").values["median"], 30 * MIN);
  // Without item facts the item flows say why; an events-free database has no data, and its total is not 0.
  const bare = run("flow", ctxOf(fixture(ROLES, [{ thread: "pm", input: 1 }]).db));
  assert.ok(row(bare, "launch to PR").note?.startsWith("no data"));
  assert.equal(row(bare, "CI wait").values["total"], null);
  assert.equal(row(bare, "CI wait").values["n"], null);
  assert.equal(row(bare, "held").values["n"], null);
  assert.ok(row(bare, "CI wait").note?.startsWith("no data"));
});

test("hand-off effect compares the 20 calls either side of a fresh session; burn rate compares use with the week gone", () => {
  const { db } = fixture([{ thread: "tw", role: "coordinator" }], [
    ...[0, 1, 2].map((i) => ({ thread: "tw", at: T0 + i * MIN, input: 1000, ctx: 100_000 })),
    ...[10, 11, 12].map((i) => ({ thread: "tw", at: T0 + i * MIN, input: 400, ctx: 20_000 })),
  ]);
  events(db, [{ kind: "fresh-session", at: T0 + 5 * MIN, thread: "tw" }, { kind: "compaction", at: T0 + 6 * MIN, thread: "nobody" }]);
  const h = run("handoff", ctxOf(db));
  const f = row(h, "fresh-session").values;
  assert.deepEqual([f["events"], f["compared"], f["ctxBefore"], f["ctxAfter"], f["costBefore"], f["costAfter"]], [1, 1, 100_000, 20_000, 1000, 400]);
  // A compaction whose thread has no calls is counted and compares nothing.
  assert.equal(row(h, "compaction").values["compared"], 0);
  assert.equal(row(h, "compaction").values["ctxBefore"], null);
  // Burn: 40% used when half the week had passed = 0.8x, 80% projected; a later snapshot is not read.
  const reset = new Date("2026-12-09T00:00:00").getTime();
  const lim = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'Claude', 'seven_day', ?, ?)");
  lim.run(reset - 3.5 * 86_400_000, 40, reset);
  lim.run(q.until.getTime() + 1000, 99, reset);
  const b = row(run("burn", ctxOf(db)), "Claude seven_day").values;
  assert.deepEqual([b["used"], b["elapsed"], b["burn"], b["projected"]], [40, 50, 0.8, 80]);
  assert.ok(run("burn", ctxOf(fixture(ROLES, []).db)).note?.includes("no weekly-window"));
});

test("braid stats --metric and --metrics: tables, --json, an unknown name, and --by thread in a short form", () => {
  const long = "9f3a42b6a0dead8bbc1d7e28235d281055ffcec2f23426c0dca231a3940e933a";
  const id = `mcp:launch:${long}`;
  const { home } = fixture([{ thread: id, role: "worker", title: "0132/E worker" }, { thread: `mcp:launch:${long.split("").reverse().join("")}`, role: "worker" }], [{ thread: id, input: 100 }, { thread: `mcp:launch:${long.split("").reverse().join("")}`, input: 50 }]);
  const deps = { home, now: NOW, items: { unavailable: "no data: no records here" } };
  const args = ["--since", "2026-12-05", "--until", "2026-12-06"];
  const one = statsCommand(["--metric", "coordination", ...args, "--json"], deps);
  assert.equal(one.code, 0, one.stderr);
  assert.equal((JSON.parse(one.stdout) as Metric).name, "coordination");
  const all = statsCommand(["--metrics", ...args], deps);
  assert.equal(all.code, 0, all.stderr);
  for (const name of metrics.METRIC_NAMES) {
    assert.ok(metrics.METRICS.some((m) => m.name === name));
  }
  assert.match(all.stdout, /Cost per merged strand, by tier\n.*\n {2}no data: no records here/);
  assert.match(all.stdout, /Coordination ratio/);
  assert.throws(() => statsCommand(["--metric", "nope", ...args], deps), /unknown metric: nope; the metrics are coordination, cache/);
  const thread = statsCommand(["--by", "thread", ...args], deps);
  assert.ok(thread.stdout.split("\n").slice(1).every((l) => l.length < 100), thread.stdout);
  assert.match(thread.stdout, /0132\/E worker +\d/);
  assert.doesNotMatch(thread.stdout, /0132\/E worker \(/, "a title carries no id tail");
  assert.match(thread.stdout, /mcp:launch:[0-9a-f]{5}…[0-9a-f]{4}/);
  // --metric --by thread: the same short form in the table, the whole id in --json.
  for (const name of ["cache", "idle-wake"]) {
    const t = statsCommand(["--metric", name, "--by", "thread", ...args], deps);
    assert.equal(t.code, 0, t.stderr);
    assert.ok(t.stdout.split("\n").slice(2).every((l) => l.length < 100), t.stdout);
    assert.ok(!t.stdout.includes(long), t.stdout);
    assert.match(t.stdout, /0132\/E worker +\d/);
    const j = JSON.parse(statsCommand(["--metric", name, "--by", "thread", ...args, "--json"], deps).stdout) as Metric;
    assert.ok(j.rows.some((r) => r.key === id), name);
  }
  const json = JSON.parse(statsCommand(["--by", "thread", ...args, "--json"], deps).stdout) as { rows: { key: string; label: string }[] };
  assert.ok(json.rows.some((r) => r.key === id));
});
