import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// Points of the weekly allowance (0132/D, 0201/D): what the provider's percentage gained between two changes is shared out by
// usage. A synthetic world with a known percentage must give it back; what no usage explains is said, never shared out.
type Point = { at: number; usedPct: number; resetsAt: number | null };
type Usage = { at: number; effective: number };
type Stretch = { from: number; to: number; window: number; points: number; used: number };
type Allowance = { provider: string; window: string; snapshots: number; stretches: Stretch[] };
type Share = { points: number; counted: number; unshared: number; windows: number; unseen: number };
const cal = (await load("../../dist/trace/calibrate.js")) as {
  stretchesOf(points: Point[], usage: Usage[]): Stretch[];
  shareOf(a: Allowance, calls: object[], range: { since: Date; until: Date }): Share;
  weeklyAllowance(db: DatabaseSync): Allowance | null;
  countsFor(provider: string, window: string, model: string): boolean;
};
const { countsFor, stretchesOf } = cal;
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand(args: string[], deps?: object): { stdout: string; code: number } };
const { metricsView } = (await load("../../dist/board/metrics.js")) as { metricsView(programme: string | null, days: number, home: string, now: Date, options?: object): Record<string, any> };

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-cal-"));
const open: DatabaseSync[] = [];
after(() => {
  for (const d of open) {
    d.close();
  }
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 86_400_000;
const START = Date.parse("2026-12-03T06:00:00.000Z");
const RESET = START + 7 * DAY;
const MODEL = "claude-sonnet-5-5";

const allowance = (points: Point[], usage: Usage[]): Allowance => ({ provider: "Claude_X", window: "seven_day", snapshots: points.length, stretches: stretchesOf(points, usage) });
const share = (points: Point[], usage: Usage[], since = START - 30 * DAY, until = START + 60 * DAY, mine: Usage[] = usage): Share =>
  cal.shareOf(allowance(points, usage), mine.filter((u) => u.at >= since && u.at < until).map((u) => ({ ...u, model: MODEL })), { since: new Date(since), until: new Date(until) });
/** Snapshots an hour apart from START, all with one reset time unless given. */
const readings = (pcts: number[], resetsAt: number | null = RESET, from = START): Point[] => pcts.map((usedPct, i) => ({ at: from + i * HOUR, usedPct, resetsAt }));
/** One unit of usage in the middle of every hour. */
const hourly = (hours: number, from = START, effective = 1): Usage[] => Array.from({ length: hours }, (_, i) => ({ at: from + i * HOUR + 30 * MIN, effective }));
const near = (got: number, want: number, what?: string) => assert.ok(Math.abs(got - want) < 1e-6, `${what ?? "points"}: ${got}, not ${want}`);

/** A seeded generator, so the world is the same every run. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Usage in bursts (some quiet hours), and snapshots every 5 minutes of the true percentage rounded down to a whole point. */
function world(factor: number, days: number, seed: number, resets: number, seen = 1, hidden: (t: number) => boolean = () => false) {
  const r = rng(seed);
  const usage: { at: number; effective: number }[] = [];
  const points: { at: number; usedPct: number; resetsAt: number }[] = [];
  let cum = 0;
  for (let t = START; t < START + days * DAY; t += MIN) {
    const hour = Math.floor((t - START) / (60 * MIN)) % 24;
    const busy = hour >= 8 && hour < 20 && r() < 0.7;
    if (busy) {
      const e = 2e5 + r() * 2e6;
      cum += e;
      if (!hidden(t)) {
        usage.push({ at: t, effective: e * seen });
      }
    }
    if ((t - START) % (5 * MIN) === 0) {
      points.push({ at: t, usedPct: Math.floor(factor * cum), resetsAt: resets });
    }
  }
  return { usage, points };
}

test("a world with a known percentage gives its points back, for the whole and for each part of the usage", () => {
  const w = world(4e-8, 3, 7, RESET);
  const last = (w.points.at(-1) as Point).usedPct;
  const all = share(w.points, w.usage);
  near(all.points, last);
  assert.deepEqual([all.windows, all.unseen], [1, 0]);
  const odd = share(w.points, w.usage, undefined, undefined, w.usage.filter((_, i) => i % 2 === 1));
  const even = share(w.points, w.usage, undefined, undefined, w.usage.filter((_, i) => i % 2 === 0));
  near(odd.points + even.points, last, "two programmes add up");
  // Day by day too, though the days cut stretches.
  near([0, 1, 2].reduce((n, d) => n + share(w.points, w.usage, START + d * DAY, START + (d + 1) * DAY).points, 0), last, "the days add up");
});

test("points gained while no usage was seen are said, and nobody gets them", () => {
  const hidden = (t: number) => t >= START + DAY && t < START + 2 * DAY; // day 2 ran on another computer of the account
  const w = world(4e-8, 3, 11, RESET, 1, hidden);
  const got = share(w.points, w.usage);
  assert.ok(got.unseen > 5, `unseen ${got.unseen}`);
  near(got.points + got.unseen, (w.points.at(-1) as Point).usedPct, "shared and unseen add up");
  const day2 = share(w.points, w.usage, START + DAY, START + 2 * DAY);
  assert.equal(day2.points, 0);
  assert.ok(day2.unseen > 5);
  // The percentage never moved: nothing to share, and the usage says so.
  assert.deepEqual(share(readings([5, 5, 5]), hourly(3)), { points: 0, counted: 3, unshared: 3, windows: 0, unseen: 0 });
});

test("a window with another price per point keeps its own: no factor of one stretch reaches another", () => {
  // 10 points for 1 unit, then 10 points for 9 units.
  const got = (from: number, to: number) => share(readings([0, 10, 20]), [{ at: START + 30 * MIN, effective: 1 }, { at: START + 90 * MIN, effective: 9 }], from, to).points;
  near(got(START, START + HOUR), 10);
  near(got(START + HOUR, START + 2 * HOUR), 10);
});

test("a fall of 1 point is rounding: no new window, and climbing back gains nothing", () => {
  // The falls the real snapshots hold: 81, 80, 82, 81, 83, 82, 84, 83, 84.
  const got = share(readings([81, 80, 82, 81, 83, 82, 84, 83, 84]), hourly(9));
  near(got.points, 3);
  assert.equal(got.windows, 1);
  assert.deepEqual(stretchesOf(readings([81, 80, 82]), hourly(3)).map((s) => [s.from, s.to, s.points, s.used]), [[START, START + 2 * HOUR, 1, 2]], "one stretch from 81 to 82");
  near(share(readings([84, 83, 82, 81, 84]), hourly(5)).points, 0, "a slow drift down is rounding too");
});

test("a fall of more than 1 with the same reset time is an extra reset: a new window from 0", () => {
  const zero = stretchesOf(readings([70, 71, 0, 1]), hourly(4));
  assert.deepEqual(zero.map((s) => [s.window, s.from, s.to, s.points]), [[0, START, START + HOUR, 1], [1, START + 2 * HOUR, START + 3 * HOUR, 1]]);
  // Points already gained at the first reading after it belong to the time since the reading before.
  const three = stretchesOf(readings([71, 3]), hourly(2));
  assert.deepEqual(three.map((s) => [s.window, s.from, s.to, s.points]), [[1, START, START + HOUR, 3]]);
  assert.equal(stretchesOf(readings([10, 8]), hourly(2)).at(-1)?.window, 1, "a fall of 2 counts");
});

test("a later reset time starts a window a week before it; the end of the old one can't be shared out", () => {
  const points = [...readings([95, 96], RESET, RESET - 3 * HOUR), ...readings([1, 2], RESET + 7 * DAY, RESET + HOUR)];
  const usage = [{ at: RESET - 2.5 * HOUR, effective: 1 }, { at: RESET - HOUR, effective: 5 }, { at: RESET + 30 * MIN, effective: 2 }, { at: RESET + 90 * MIN, effective: 2 }, { at: RESET + 3 * HOUR, effective: 7 }];
  const got = share(points, usage);
  assert.deepEqual(got, { points: 3, counted: 17, unshared: 12, windows: 2, unseen: 0 }, "5 before the reset, 7 after the newest change");
  assert.equal(allowance(points, usage).stretches[1]?.from, RESET);
  // Not even a fall is needed (2 % at the end of a quiet week, 3 % in the next), and a second of jitter is no later reset.
  assert.deepEqual(stretchesOf([...readings([1, 2]), ...readings([3], RESET + 7 * DAY, RESET + HOUR)], []).map((s) => [s.window, s.points]), [[0, 1], [1, 3]]);
  assert.deepEqual(stretchesOf(readings([1, 2, 3]).map((p, i) => ({ ...p, resetsAt: RESET + (i % 2) * 1400 })), []).map((s) => s.window), [0, 0]);
});

test("a snapshot with no reset time stays in its window; a fall there is one new window, not two", () => {
  const points = [...readings([95, 96]), { at: START + 2 * HOUR, usedPct: 97, resetsAt: null }, { at: START + 3 * HOUR, usedPct: 2, resetsAt: null }, { at: START + 4 * HOUR, usedPct: 3, resetsAt: RESET + 7 * DAY }];
  assert.deepEqual(stretchesOf(points, []).map((s) => [s.window, s.points]), [[0, 1], [0, 1], [1, 2], [1, 1]]);
  near(share(readings([4, 5, 6], null), hourly(3)).points, 2, "never a reset time");
});

test("a range that starts or ends inside a stretch gets its share of the stretch by usage", () => {
  // One stretch of 8 points over 4 hours of even usage.
  const points = [readings([10])[0] as Point, { at: START + 4 * HOUR, usedPct: 18, resetsAt: RESET }];
  near(share(points, hourly(4), START + HOUR).points, 6, "starts inside");
  near(share(points, hourly(4), START, START + HOUR).points, 2, "ends inside");
  near(share(points, hourly(4), START + HOUR, START + 2 * HOUR).points, 2, "both");
  // Usage before the first snapshot has no points, whatever the percentage was by then.
  assert.deepEqual(share(points, [...hourly(4), { at: START - HOUR, effective: 9 }]), { points: 8, counted: 13, unshared: 9, windows: 1, unseen: 0 });
});

test("the study's week: 52, then 74 after an extra reset, then 21 make 147 over three windows", () => {
  const at = (text: string) => Date.parse(`2026-12-${text}:00Z`);
  const [w1, w2] = [at("24T06:00"), at("31T06:00")];
  const points: Point[] = ([["17T23:42", 18, w1], ["18T01:47", 19, w1], ["19T09:07", 39, w1], ["20T22:19", 52, w1], ["22T00:12", 71, w1], ["22T01:07", 71, w1], ["22T01:27", 0, w1], ["22T09:07", 6, w1], ["23T23:57", 64, w1], ["24T05:26", 74, w1], ["24T06:04", 0, w2], ["24T14:15", 10, w2], ["25T12:37", 21, w2]] as [string, number, number][]).map(([t, usedPct, resetsAt]) => ({ at: at(t), usedPct, resetsAt }));
  const from = at("18T01:47");
  const usage = hourly(24 * 8, at("18T00:00"));
  const got = (since: number, until: number) => share(points, usage, since, until);
  near(got(from, at("22T01:07")).points, 52);
  near(got(at("22T01:27"), at("24T05:27")).points, 74);
  near(got(at("24T06:00"), at("25T13:30")).points, 21);
  const week = got(from, at("25T13:30"));
  near(week.points, 147);
  assert.equal(week.windows, 3);
});

test("only the provider's own models count, and a scoped window's own; the week's window is the one read", () => {
  assert.equal(countsFor("Claude_X", "seven_day", "claude-opus-5-5"), true);
  assert.equal(countsFor("Claude_X", "seven_day", "gpt-6.2-sol"), false);
  assert.equal(countsFor("Claude_X", "seven_day_fable", "claude-opus-5-5"), false);
  assert.equal(countsFor("Claude_X", "seven_day_fable", "claude-fable-5-2"), true);
  assert.equal(countsFor("cursor", "autoPercentUsed", "grok-4.6"), false, "a provider with no known family is not guessed");
  const db = openTrace(join(scratch, "cal.sqlite"));
  open.push(db);
  assert.equal(cal.weeklyAllowance(db), null);
  const lim = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, ?, ?, ?, ?)");
  for (const p of readings([1, 3])) {
    lim.run(p.at, "codex", "primary", 50, p.resetsAt);
    lim.run(p.at, "Claude_X", "seven_day_fable", 9, p.resetsAt);
    lim.run(p.at, "Claude_X", "seven_day", p.usedPct, p.resetsAt);
  }
  const call = db.prepare("INSERT INTO calls (id, source, granularity, model, at, input) VALUES (?, 'claude', 'call', ?, ?, ?)");
  call.run("mine", MODEL, START + MIN, 100);
  call.run("other", "gpt-6.2-sol", START + MIN, 9e9);
  assert.deepEqual(cal.weeklyAllowance(db), { provider: "Claude_X", window: "seven_day", snapshots: 2, stretches: [{ from: START, to: START + HOUR, window: 0, points: 2, used: 100 }] });
});

test("the page, braid stats --window and the comparison give the same points", () => {
  const home = join(scratch, "agree");
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  const db = openTrace(path);
  const local = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const now = new Date(2026, 11, 14, 12);
  const thread = db.prepare("INSERT INTO threads (thread, project, programme, role, tied, first_seen, last_seen) VALUES (?, 'web', ?, 'worker', 'launch', 1, 1)");
  thread.run("a", "prog-a");
  thread.run("b", "prog-b");
  const call = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input) VALUES (?, 'claude', 'call', 's', ?, 'web', ?, ?, ?)");
  const lim = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'Claude_X', 'seven_day', ?, ?)");
  // From the 1st to the 13th, a snapshot at 01:00 and 23:00: 20 points a day, an extra reset every third night. One day's usage is three to one.
  for (let d = 1, pct = 0; d <= 13; d++, pct = d % 3 === 1 ? 0 : pct) {
    lim.run(local(d, 1), pct, local(30, 1));
    pct += 20;
    lim.run(local(d, 23), pct, local(30, 1));
    call.run(`a${d}`, "a", MODEL, local(d, 10), 300 * d);
    call.run(`b${d}`, "b", d === 9 ? "gpt-6.2-sol" : MODEL, local(d, 11), 100 * d);
  }
  db.close();
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const stats = (args: string[]) => statsCommand(args, { home, now, items: { facts: [] } });
  const facts = { items: [], itemsNote: "" };
  stats(["baseline", "save", "week", "--since", "2026-12-01", "--until", "2026-12-06"]);
  for (const [programme, points] of [["prog-a", 15 * 5 + 20], ["prog-b", 5 * 5], ["all", 120]] as const) {
    const scope = programme === "all" ? [] : ["--programme", programme];
    // The page's 7 days are the 8th to the 14th; the 14th has no usage yet.
    const tile = metricsView(programme, 7, home, now, { facts })["tiles"].find((t: { id: string }) => t.id === "usage") as { value: string; detail: string };
    assert.equal(tile.value, points.toFixed(1));
    assert.match(tile.detail, /^points of the weekly allowance, over 3 windows · /);
    const range = ["--since", "2026-12-08", "--until", "2026-12-14"];
    const text = stats(["--window", ...range, ...scope]).stdout;
    assert.match(text, new RegExp(`^${points.toFixed(1)} points of the weekly allowance, over 3 windows: `, "m"));
    assert.doesNotMatch(text, /one factor/);
    const json = JSON.parse(stats(["--window", ...range, ...scope, "--by", "day", "--json"]).stdout) as { points: number; rows: { key: string; points: number }[]; window: object };
    near(json.points, points);
    assert.deepEqual(json.window, { provider: "Claude_X", window: "seven_day", snapshots: 26, windows: 3, unseen: 0 });
    const c = JSON.parse(stats(["compare", "week", "--since", "2026-12-08", "--until", "2026-12-13", ...scope, "--json"]).stdout) as { usageUnit: string; metrics: { id: string; unit: string; after: { daily: { day: string; value: number }[] } }[] };
    assert.equal(c.usageUnit, "points of the weekly allowance");
    const usage = c.metrics.find((m) => m.id === "usage");
    assert.equal(usage?.unit, "points");
    usage?.after.daily.forEach((d) => near(d.value, json.rows.find((r) => r.key === d.day)?.points ?? 0, `${programme} ${d.day}`));
    assert.equal(c.metrics.find((m) => m.id === "strand")?.unit, "usage", "a strand spans stretches: effective units");
  }
  // A range before the first snapshot has no points: units, never 0 points, and the comparison takes units for both sides.
  assert.match(stats(["--window", "--since", "2026-11-01", "--until", "2026-11-02"]).stdout, /No points of the weekly allowance: /);
  stats(["baseline", "save", "early", "--since", "2026-11-01", "--until", "2026-11-06"]);
  assert.equal((JSON.parse(stats(["compare", "early", "--since", "2026-12-08", "--until", "2026-12-13", "--json"]).stdout) as { usageUnit: string }).usageUnit, "effective usage");
});

/** A home with one worker's calls and Claude snapshots, by local day of December 2026 and hour. */
function homeWith(name: string, calls: [day: number, input: number][], limits: [day: number, hour: number, pct: number][]): (args: string[]) => string {
  const home = join(scratch, name);
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  const db = openTrace(path);
  db.prepare("INSERT INTO threads (thread, project, programme, role, tied, first_seen, last_seen) VALUES ('a', 'web', 'prog-a', 'worker', 'launch', 1, 1)").run();
  const call = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input) VALUES (?, 'claude', 'call', 's', 'a', 'web', ?, ?, ?)");
  calls.forEach(([d, input], i) => call.run(`c${i}`, MODEL, new Date(2026, 11, d, 10).getTime(), input));
  const lim = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, 'Claude_X', 'seven_day', ?, ?)");
  limits.forEach(([d, h, pct]) => lim.run(new Date(2026, 11, d, h).getTime(), pct, new Date(2026, 11, 30).getTime()));
  db.close();
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return (args) => statsCommand(args, { home, now: new Date(2026, 11, 20, 12), items: { facts: [] } }).stdout;
}

test("braid stats --window says what could not be shared out, and nothing when all was", () => {
  const range = ["--window", "--since", "2026-12-01", "--until", "2026-12-07"];
  // The 1st is before the first snapshot; the 3rd gained 2 points with no usage.
  const some = homeWith("said", [[1, 5000], [2, 95_000]], [[2, 9, 10], [2, 11, 14], [3, 11, 16]])(range);
  assert.match(some, /^4\.00 points of the weekly allowance: /m);
  assert.match(some, /^Not shared out: 2\.00 points gained while no usage was seen on this computer; 5\.0k of the usage above, from before the first snapshot or after a window's newest change\.$/m);
  assert.doesNotMatch(homeWith("whole", [[2, 95_000]], [[2, 9, 10], [2, 11, 14]])(range), /Not shared out/);
});

test("the comparison is in points only when both periods are covered, and its caveat says what they leave out or why not", () => {
  type Result = { usageUnit: string; caveats: string[]; metrics: { id: string; verdict: string; before: { n: number } }[] };
  const compared = (name: string, first: number, uncovered = 100): Result => {
    // Usage halves from the 8th on. Snapshots cover every day from `first`; the 1st used `uncovered`.
    const days = Array.from({ length: 14 }, (_, i) => i + 1);
    const run = homeWith(name, days.map((d) => [d, d === 1 ? uncovered : d < 8 ? 1000 : 500]), days.filter((d) => d >= first).flatMap((d): [number, number, number][] => [[d, 9, 2 * d], [d, 11, 2 * d + (d < 8 ? 2 : 1)]]));
    run(["baseline", "save", "b", "--since", "2026-12-01", "--until", "2026-12-07"]);
    return JSON.parse(run(["compare", "b", "--since", "2026-12-08", "--until", "2026-12-14", "--json"])) as Result;
  };
  const usage = (r: Result) => r.metrics.find((m) => m.id === "usage") as Result["metrics"][number];
  // One small day of the baseline is before the first snapshot: points, and the caveat says how much they leave out.
  const small = compared("small", 2);
  assert.equal(small.usageUnit, "points of the weekly allowance");
  assert.ok(small.caveats.some((c) => c.startsWith("the baseline's points leave out 1.6% of its usage, which could not be shared out")), small.caveats.join(" | "));
  assert.equal(usage(small).before.n, 6);
  // Most of the baseline is before it: in points 2 days would have a figure ("can't decide"); effective usage has all 7 and decides.
  const most = compared("most", 6, 1000);
  assert.equal(most.usageUnit, "effective usage");
  assert.ok(most.caveats.includes("usage per day is in effective usage, not in points of the weekly allowance: 28% of the baseline's usage has points, and both periods need 90%"), most.caveats.join(" | "));
  assert.equal(usage(most).before.n, 7);
  assert.equal(usage(most).verdict, "better");
});

test("a Claude instance that was renamed or taken over: its snapshots count until the next one's, and no point comes from the change", () => {
  const db = openTrace(join(scratch, "rename.sqlite"));
  open.push(db);
  const lim = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, ?, 'seven_day', ?, ?)");
  const put = (provider: string, points: Point[]) => points.forEach((p) => lim.run(p.at, provider, p.usedPct, p.resetsAt));
  const call = db.prepare("INSERT INTO calls (id, source, granularity, model, at, input) VALUES (?, 'claude', 'call', ?, ?, 100)");
  for (let h = 0; h < 80; h++) {
    call.run(`h${h}`, MODEL, START + h * HOUR + 30 * MIN);
  }
  const cuts = () => { const a = cal.weeklyAllowance(db) as Allowance; return [a.provider, a.snapshots, a.stretches.map((s) => [(s.from - START) / HOUR, (s.to - START) / HOUR, s.window, s.points, s.used])]; };
  put("Claude_Old", readings([10, 12]));
  // Renamed: the same reset time, so the same window; 12 to 40 across the gap is no gain.
  put("Claude_New", readings([40, 41], RESET, START + 50 * HOUR));
  assert.deepEqual(cuts(), ["Claude_New", 4, [[0, 1, 0, 2, 100], [50, 51, 0, 1, 100]]]);
  // A third one with another reset time (another account) is another window.
  put("Claude_Third", readings([70, 73], RESET + 3 * DAY, START + 78 * HOUR));
  assert.deepEqual(cuts(), ["Claude_Third", 6, [[0, 1, 0, 2, 100], [50, 51, 0, 1, 100], [78, 79, 1, 3, 100]]]);
  // Two in use at once: the one in use longest counts, whichever was read last, and the other adds nothing.
  put("Claude_Old", readings([20, 25], RESET, START + 78.5 * HOUR));
  assert.deepEqual(cuts(), ["Claude_Old", 4, [[0, 1, 0, 2, 100], [1, 78.5, 0, 8, 7800], [78.5, 79.5, 0, 5, 100]].map((x) => x)]);
});
