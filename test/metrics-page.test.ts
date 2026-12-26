import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// The Metrics page's three views (0132/F) on a fixture database: tiles equal to `braid stats --metric`, the By braid rows and their
// drill, the Thread trace with an idle gap past the cache lifetime and a hand-off, the user's markers, the provider filter.
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand(args: string[], deps?: object): { stdout: string; stderr: string; code: number } };
const { traceCommand } = (await load("../../dist/commands/trace.js")) as { traceCommand(args: string[], deps?: object): Promise<{ stdout: string; stderr: string; code: number }> };
const page = (await load("../../dist/board/metrics.js")) as {
  metricsView(programme: string | null, days: number, home: string, now: Date, options?: object): Record<string, any>;
  metricsDrill(programme: string | null, days: number, group: string | null, provider: string | null, home: string, now: Date): Record<string, any>;
  metricsTrace(thread: string, day: string | null, home: string): Record<string, any>;
};
const route = (await load("../../dist/board/route.js")) as {
  metricsRoute(h: string): Record<string, unknown> | null;
  metricsHash(p: string | null, d: number, more?: object): string;
};
const board = (await load("../../dist/commands/board.js")) as {
  demoSources(): unknown;
  startBoardWith(served: unknown, web: string, refreshMs?: number): Promise<{ url: string; close(): Promise<void> }>;
};

const { markerRows } = (await load("../../web/src/markerRows.ts")) as { markerRows(m: readonly { x: number; end: boolean; label: string }[]): number[] };

const scratch = mkdtempSync(join(tmpdir(), "braid-metrics-page-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const NOW = new Date("2026-12-05T15:00:00");
const MIN = 60_000;
const T0 = Date.parse("2026-12-04T09:00:00");
const FACTS = { items: [{ id: "0001/A", tier: "S", launched: null, prOpened: null, merged: "2026-12-04T18:00:00" }], itemsNote: "" };

/** A home with tracing on: a coordinator thread of braid 0001 with a 80-minute idle gap before its call 6 (which re-wrote 120k), a worker, a PM, a Cursor reviewer. */
function fixture(name: string): { home: string; path: string } {
  const home = join(scratch, name);
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  const db = openTrace(path);
  const thread = db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES (?, 'braid', 'prog-a', ?, ?, ?, ?, ?, 'launch', 1, ?)");
  thread.run("t-c", "0001", null, "coordinator", "claude", "braid 0001 coordinator", T0);
  thread.run("t-w", "0001", "A", "worker", "claude", "worker 0001/A", T0);
  thread.run("t-pm", null, null, "pm", "claude", "pm prog-a", T0);
  thread.run("t-r", "0001", "A", "reviewer", "cursor", "review 0001/A", T0);
  const insert = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input, cache_read, cache_write_5m, output, context, gap_ms) VALUES (?, 'claude', 'call', ?, ?, 'braid', ?, ?, ?, ?, ?, ?, ?, ?)");
  let at = T0;
  for (let i = 0; i < 10; i++) {
    const gap = i === 5 ? 80 * MIN : i === 0 ? null : MIN;
    at += gap ?? 0;
    const cold = i === 5;
    insert.run(`c${i}`, "s-c", "t-c", "claude-sonnet-5-5", at, 10, cold ? 0 : 50_000, cold ? 120_000 : 500, 200, 60_000 + i * 1000, gap);
  }
  insert.run("w1", "s-w", "t-w", "claude-sonnet-5-5", T0 + 5 * MIN, 1000, 20_000, 500, 400, 30_000, null);
  insert.run("p1", "s-p", "t-pm", "claude-sonnet-5-5", T0 + 6 * MIN, 500, 40_000, 500, 100, 90_000, null);
  insert.run("r1", "s-r", "t-r", "gpt-5", T0 + 7 * MIN, 700, 0, 0, 100, 10_000, null);
  const event = db.prepare("INSERT INTO events (at, programme, braid, strand, kind, actor_thread, exit_code) VALUES (?, ?, ?, ?, ?, ?, 0)");
  event.run(T0 + 2 * MIN, "prog-a", "0001", null, "handover", "t-c");
  event.run(T0 + 3 * MIN, "prog-a", "0001", null, "launch", "t-c");
  const message = db.prepare("INSERT INTO messages (at, braid, receiver_thread, receiver_role, sender_role, kind, length) VALUES (?, '0001', ?, ?, ?, 'handoff', 10)");
  message.run(T0 + 87 * MIN, "t-c", "coordinator", "coordinator");
  db.close();
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return { home, path };
}

test("the Thread trace shows an idle gap past the cache lifetime as a band, the re-written context, and the hand-off where it happened", () => {
  const f = fixture("trace");
  const t = page.metricsTrace("t-c", null, f.home);
  assert.equal(t.day, "2026-12-04");
  assert.equal(t.calls.length, 10);
  const idle = t.calls.filter((c: { idle: boolean }) => c.idle);
  assert.equal(idle.length, 1);
  assert.equal(idle[0].at, T0 + 84 * MIN, "the call after the gap");
  assert.equal(idle[0].gapMs, 80 * MIN);
  assert.equal(idle[0].cold, true, "it re-wrote 120k");
  assert.ok(idle[0].parts[2] > 0 && idle[0].parts[0] === 0, "cache write, no cache read");
  assert.equal(t.calls.filter((c: { cold: boolean }) => c.cold).length, 1);
  // The parts add up to the call's effective usage in `braid stats --by thread`.
  const parts = t.calls.reduce((s: number, c: { parts: number[] }) => s + c.parts.reduce((a, b) => a + b, 0), 0);
  const cli = JSON.parse(statsCommand(["--by", "thread", "--since", "2026-12-04", "--until", "2026-12-05", "--json"], { home: f.home, now: NOW }).stdout) as { rows: { key: string; effective: number }[] };
  assert.ok(Math.abs(parts - (cli.rows.find((r) => r.key === "t-c")?.effective ?? -1)) < 1e-6);
  // The hand-off event (actor t-c) and the received hand-off message are markers at their times; the launch event is not one.
  assert.deepEqual(t.markers.map((m: { label: string; at: number }) => [m.label, m.at]), [["hand-off", T0 + 2 * MIN], ["hand-off received", T0 + 87 * MIN]]);
  assert.deepEqual(t.days, [{ day: "2026-12-04", calls: 10 }]);
  assert.match(page.metricsTrace("t-c", null, join(scratch, "nowhere")).note, /braid trace on/);
});

test("the tiles are the figures braid stats --metric prints", () => {
  const f = fixture("tiles");
  const v = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS });
  const tile = (id: string) => v.tiles.find((t: { id: string }) => t.id === id) as { value: string; note: string | null };
  const metric = (name: string) => JSON.parse(statsCommand(["--metric", name, "--programme", "prog-a", "--since", "2026-11-29", "--until", "2026-12-06", "--json"], { home: f.home, now: NOW, items: FACTS.items === null ? undefined : { facts: FACTS.items } }).stdout) as { rows: { key: string; values: Record<string, number> }[] };
  assert.equal(tile("cold").value, `${(metric("cold").rows[0]?.values["share"] as number * 100).toFixed(1)}%`);
  assert.equal(tile("cache").value, `${(metric("cache").rows[0]?.values["rate"] as number * 100).toFixed(1)}%`);
  assert.equal(tile("coordination").value, `${(metric("coordination").rows[0]?.values["ratio"] as number).toFixed(2)}x`);
  assert.ok(Number(tile("cold").value.replace("%", "")) > 0, "the fixture has a cold re-read");
  // No limit snapshots: the first tile says effective usage, not a share of the window.
  assert.match(tile("usage").value, /^\d/);
  assert.doesNotMatch(tile("usage").value, /%/);
  // One strand merged: its per-strand figure is that strand's usage; with no merge the tile says why instead of showing 0.
  const merged = tile("strand");
  assert.equal(merged.note, null);
  const none = page.metricsView("prog-a", 7, f.home, NOW, { facts: { items: [], itemsNote: "" } }).tiles.find((t: { id: string }) => t.id === "strand");
  assert.equal(none.value, "-");
  assert.match(none.note, /no strand merged/);
  const unreadable = page.metricsView("prog-a", 7, f.home, NOW, { facts: { items: null, itemsNote: "no data: nope" } }).tiles.find((t: { id: string }) => t.id === "strand");
  assert.equal(unreadable.value, "-");
  // Compare: each tile carries the figure of the range before.
  const compared = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS, compare: true });
  assert.ok(compared.tiles.every((t: { was: string | null }) => t.was !== null));
  assert.equal(page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS }).tiles[0].was, null);
});

test("By braid: rows split by role, a PM is its programme's row, and a row opens to its strands and threads", () => {
  const f = fixture("braids");
  const v = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS });
  const keys = v.braids.map((b: { key: string }) => b.key).sort();
  assert.deepEqual(keys, ["0001", "PM: prog-a"]);
  const b = v.braids.find((x: { key: string }) => x.key === "0001");
  assert.deepEqual(Object.keys(b.roles).sort(), ["coordinator", "reviewer", "worker"]);
  assert.equal(b.merged, 1);
  assert.ok(Math.abs(b.perStrand - b.effective) < 1e-9, "one strand merged: the braid's usage over one");
  assert.ok(b.cold > 0 && b.cold < 1);
  // A T3 per-turn total adds usage but no cold share's denominator, as in `braid stats --metric cold`.
  const db = openTrace(f.path);
  db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input, cache_read, cache_write_5m, output, context, gap_ms) VALUES ('turn1', 't3', 'turn', 's-t', 't-w', 'braid', 'claude-sonnet-5-5', ?, 100000, 0, 0, 1000, 0, NULL)").run(T0 + 8 * MIN);
  db.close();
  const withTurn = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS }).braids.find((x: { key: string }) => x.key === "0001");
  assert.ok(withTurn.effective > b.effective);
  assert.ok(Math.abs(withTurn.cold - b.cold) < 1e-9, "the turn total is not in the denominator");
  assert.equal(v.braids.find((x: { key: string }) => x.key === "PM: prog-a").merged, null);
  const open = page.metricsDrill("prog-a", 7, "0001", null, f.home, NOW);
  assert.deepEqual(open.strands.map((s: { key: string }) => s.key).sort(), ["0001 (braid level)", "0001/A"]);
  assert.deepEqual(open.threads.map((t: { thread: string }) => t.thread).sort(), ["t-c", "t-r", "t-w"]);
  assert.equal(open.threads.find((t: { thread: string }) => t.thread === "t-c").calls, 10);
  // With no group: the heaviest threads of the range, no strands.
  assert.equal(page.metricsDrill("prog-a", 7, null, null, f.home, NOW).strands.length, 0);
  // The provider filter narrows every figure: the Cursor reviewer alone.
  const cursor = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS, provider: "cursor" });
  assert.deepEqual(cursor.roles, ["reviewer"]);
  assert.deepEqual(cursor.providers, ["claude", "cursor"]);
  assert.equal(page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS, provider: "unknown" }).provider, null);
});

test("braid trace mark writes a marker the chart shows on its day; a long label, a missing label or tracing off writes nothing", async () => {
  const f = fixture("mark");
  const out = await traceCommand(["mark", "size valve on", "--at", "2026-12-03T10:00:00"], { home: f.home, now: NOW });
  assert.equal(out.code, 0);
  assert.match(out.stdout, /size valve on/);
  const v = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS });
  assert.deepEqual(v.markers.map((m: { day: string; label: string; kind: string }) => [m.day, m.label, m.kind]), [["2026-12-03", "size valve on", "mark"]]);
  const rows = (): number => {
    const db = new DatabaseSync(f.path, { readOnly: true });
    try {
      return (db.prepare("SELECT count(*) AS n FROM events WHERE kind LIKE 'mark:%'").get() as { n: number }).n;
    } finally {
      db.close();
    }
  };
  assert.equal(rows(), 1);
  await assert.rejects(traceCommand(["mark", "x".repeat(61)], { home: f.home, now: NOW }), /at most 60/);
  await assert.rejects(traceCommand(["mark"], { home: f.home, now: NOW }), /usage: braid trace/);
  await assert.rejects(traceCommand(["mark", "a\nb"], { home: f.home, now: NOW }), /usage: braid trace/);
  await assert.rejects(traceCommand(["mark", "a", "--at", "never"], { home: f.home, now: NOW }), /--at needs/);
  assert.equal(rows(), 1);
  const off = join(scratch, "mark-off");
  mkdirSync(off, { recursive: true });
  const refused = await traceCommand(["mark", "x"], { home: off, now: NOW });
  assert.equal(refused.code, 1);
  assert.match(refused.stderr, /Tracing is off/);
});

test("the Metrics address carries the view and its filters and reads back whole", () => {
  assert.deepEqual(route.metricsRoute("#/metrics"), { programme: null, days: 7, tab: "overview", compare: false, provider: null, group: null, thread: null, day: null, baseline: null });
  const more = { tab: "control", compare: true, provider: "cursor", group: "0001", thread: "claude:abc", day: "2026-12-04", baseline: "7 days before the valve" };
  const hash = route.metricsHash("a b", 30, more);
  assert.deepEqual(route.metricsRoute(hash), { programme: "a b", days: 30, ...more });
  assert.equal(route.metricsHash(null, 7, { tab: "overview", compare: false }), "#/metrics");
  assert.equal(route.metricsRoute("#/metrics?tab=bogus")?.["tab"], "overview");
});

test("GET /api/metrics/trace and /drill read the trace database of the braid home", async () => {
  const f = fixture("api");
  const had = { HOME: process.env["HOME"], USERPROFILE: process.env["USERPROFILE"] };
  const fake = join(scratch, "api-home");
  mkdirSync(join(fake, ".braid"), { recursive: true });
  writeFileSync(join(fake, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: f.path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  process.env["HOME"] = fake;
  process.env["USERPROFILE"] = fake;
  const started = await board.startBoardWith({ ...(board.demoSources() as object), sample: false }, join(scratch, "no-web"), 60_000);
  try {
    const t = (await (await fetch(`${started.url}api/metrics/trace?thread=t-c&day=2026-12-04`)).json()) as { calls: unknown[]; markers: unknown[] };
    assert.equal(t.calls.length, 10);
    assert.equal(t.markers.length, 2);
    const d = (await (await fetch(`${started.url}api/metrics/drill?programme=prog-a&days=90&group=0001`)).json()) as { threads: unknown[] };
    assert.ok(d.threads.length >= 0);
  } finally {
    await started.close();
  }
  // A demo board reads none of it: no trace call, thread title or programme of this machine reaches its page.
  const demo = await board.startBoardWith(board.demoSources(), join(scratch, "no-web"), 60_000);
  try {
    const view = (await (await fetch(`${demo.url}api/metrics?days=90`)).json()) as { note: string; programmes: unknown[]; total: number };
    assert.match(view.note, /demo board reads no trace data/);
    assert.deepEqual([view.programmes, view.total], [[], 0]);
    const t = (await (await fetch(`${demo.url}api/metrics/trace?thread=t-c&day=2026-12-04`)).json()) as { calls?: unknown[] };
    assert.equal(t.calls, undefined);
    const d = (await (await fetch(`${demo.url}api/metrics/drill?programme=prog-a&days=90&group=0001`)).json()) as { threads: unknown[] };
    assert.deepEqual(d.threads, []);
  } finally {
    await demo.close();
    for (const [k, v] of Object.entries(had)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("the page-answer cache: a refresh replaces the entry the live ticks read, and an entry expires after 20 s", () => {
  const { kept, answerKey } = page as unknown as { kept<T>(key: string, fresh: boolean, compute: () => T, now?: number): T; answerKey(path: string, p: URLSearchParams): string };
  const key = answerKey("/api/metrics", new URLSearchParams("days=7&fresh=1&programme=a"));
  assert.equal(key, answerKey("/api/metrics", new URLSearchParams("programme=a&days=7")), "fresh is not part of the key");
  assert.notEqual(key, answerKey("/api/metrics", new URLSearchParams("programme=b&days=7")));
  let n = 0;
  const compute = () => ++n;
  const t = 1_000_000;
  assert.equal(kept(key, false, compute, t), 1);
  assert.equal(kept(key, false, compute, t + 5_000), 1, "a live tick within 20 s reads the entry");
  assert.equal(kept(key, true, compute, t + 6_000), 2, "a refresh computes again");
  assert.equal(kept(key, false, compute, t + 7_000), 2, "the next live tick reads the refreshed answer, not the old one");
  assert.equal(kept(key, false, compute, t + 6_000 + 19_999), 2, "still fresh at 19.999 s");
  assert.equal(kept(key, false, compute, t + 6_000 + 20_000), 3, "expired after 20 s");
});

test("close trace markers put their labels in rows of their own", () => {
  const at = (x: number, label: string, end = false) => ({ x, end, label });
  assert.deepEqual(markerRows([at(100, "handover"), at(105, "launch"), at(110, "compaction"), at(400, "handover")]), [0, 1, 2, 0]);
  assert.deepEqual(markerRows([at(900, "handover"), at(960, "launch", true)]), [0, 1], "a label near the right edge runs leftwards");
});

test("the usage tile gives points of the Claude window only for calls that count toward it: another provider's reads as its total", () => {
  const f = fixture("tile-provider");
  const db = openTrace(f.path);
  db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'claude', 'seven_day', ?, ?), (?, 'claude', 'seven_day', ?, ?)").run(T0 - MIN, 10, T0 + 5 * 86_400_000, T0 + 2 * 3_600_000, 14, T0 + 5 * 86_400_000);
  db.close();
  const usage = (provider?: string) => page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS, ...(provider === undefined ? {} : { provider }) }).tiles.find((t: { id: string }) => t.id === "usage") as { value: string; detail: string };
  assert.equal(usage().value, "4.00", "the Claude calls took what the window gained");
  assert.match(usage().detail, /^points of the weekly allowance · /);
  const cursor = usage("cursor");
  assert.doesNotMatch(cursor.detail, /^points/);
  assert.notEqual(cursor.value, "-");
  assert.match(cursor.detail, /no call counts toward the Claude weekly window/);
});

test("the usage tile's figure before has its unit and says what it leaves out; two units are never set side by side", () => {
  const f = fixture("tile-before");
  const db = openTrace(f.path);
  // Now: 2026-11-29 to 12-05; before: 11-22 to 11-28. The Claude calls of the fixture are all in the first.
  const reset = Date.parse("2026-12-20T00:00:00");
  const limit = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'claude', 'seven_day', ?, ?)");
  const call = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input) VALUES (?, 'claude', 'call', 's', 't-w', 'braid', 'claude-sonnet-5-5', ?, ?)");
  const at = (text: string) => Date.parse(`2026-11-${text}:00`);
  type Usage = { value: string; detail: string; was: string; wasNote: string | null };
  const usage = (): Usage => page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS, compare: true }).tiles.find((t: { id: string }) => t.id === "usage");
  limit.run(at("24T09:00"), 10, reset);
  limit.run(at("24T11:00"), 13, reset);
  limit.run(at("25T11:00"), 15, reset); // 2 points with no usage seen
  limit.run(T0 - MIN, 15, reset);
  limit.run(T0 + 2 * 3_600_000, 19, reset);
  assert.deepEqual([usage().value, usage().was, usage().wasNote], ["4.00", "-", null], "no usage before: nothing to compare, and nothing left out of it");

  // Mostly covered: 95 of 100 units lie between two changes.
  call.run("in", at("24T10:00"), 95_000);
  call.run("early", at("23T10:00"), 5_000);
  const most = usage();
  assert.equal(most.value, "4.00");
  assert.match(most.detail, /^points of the weekly allowance · /);
  assert.equal(most.was, "3.00 points");
  assert.equal(most.wasNote, "leaves out 5.0% of its usage, which could not be shared out and 2.00 points gained with no usage seen");

  // Partly covered (95 of 215): effective usage on both sides, and the detail says why and keeps the points.
  call.run("earlier", at("22T10:00"), 115_000);
  const part = usage();
  assert.equal(part.was, "215k effective");
  assert.equal(part.wasNote, null);
  assert.notEqual(part.value, "4.00");
  assert.match(part.detail, /^in effective usage to compare: only 44% of the usage of the range before has points · 4\.00 points of the weekly allowance · /);
  assert.equal(page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS }).tiles[0].value, "4.00", "with nothing to compare the points stay");

  // Only this range has points, then only the range before.
  db.prepare("DELETE FROM limits WHERE at < ?").run(T0 - MIN);
  assert.equal(usage().was, "215k effective");
  assert.match(usage().detail, /only 0% of the usage of the range before has points/);
  db.prepare("DELETE FROM limits").run();
  limit.run(at("22T09:00"), 1, reset);
  limit.run(at("24T11:00"), 9, reset);
  assert.equal(usage().was, "215k effective");
  assert.match(usage().detail, /no points of the weekly allowance to share out · .* of it not shared out/);
  // The range on show says what its own points leave out.
  db.prepare("DELETE FROM limits").run();
  limit.run(T0 + 85 * MIN, 1, reset);
  limit.run(T0 + 2 * 3_600_000, 2, reset);
  limit.run(T0 + 3 * 3_600_000, 3, reset);
  db.close();
  const alone = page.metricsView("prog-a", 7, f.home, NOW, { facts: FACTS }).tiles[0] as Usage;
  assert.match(alone.detail, /^points of the weekly allowance · .* effective · .* of it not shared out · 1\.00 points gained with no usage seen on this computer/);
});
