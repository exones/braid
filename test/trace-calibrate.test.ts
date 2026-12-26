import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// The calibration (0132/D): effective usage into "% of the window". A synthetic world with a known factor must give it back
// within 5%; a stretch where the percentage rose with no usage seen is excluded (and counted as the unseen share), never fitted.
type Cal = { factor: number | null; low: number | null; high: number | null; stretches: number; unseenShare: number | null; excluded: { noUsage: number; fell: number }; note: string | null };
const { calibrate, calibrateAll, claudeWeekly, countsFor } = (await load("../../dist/trace/calibrate.js")) as {
  calibrate: (provider: string, window: string, points: object[], usage: object[]) => Cal;
  calibrateAll: (db: DatabaseSync) => (Cal & { provider: string; window: string })[];
  claudeWeekly: (list: object[]) => (Cal & { window: string }) | null;
  countsFor: (provider: string, window: string, model: string) => boolean;
};
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
const { renderWindow } = (await load("../../dist/commands/stats.js")) as { renderWindow: (s: object, cal: object | null) => string };

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-cal-"));
const open: DatabaseSync[] = [];
after(() => {
  for (const d of open) {
    d.close();
  }
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

const MIN = 60_000;
const DAY = 86_400_000;
const START = Date.parse("2026-12-03T06:00:00.000Z");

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

test("a world with a known factor gives the factor back within 5%, in a weekly window and in one with no known start", () => {
  const factor = 4e-8; // percent points per effective unit
  const w = world(factor, 3, 7, START + 7 * DAY);
  const weekly = calibrate("Claude_X", "seven_day", w.points, w.usage);
  assert.ok(weekly.factor !== null && Math.abs(weekly.factor / factor - 1) < 0.05, `weekly factor ${weekly.factor} vs ${factor}`);
  assert.ok((weekly.low as number) <= (weekly.factor as number) && (weekly.factor as number) <= (weekly.high as number) * 1.0001, "the factor lies inside its quartiles");
  assert.ok(weekly.stretches > 20, "it rests on many stretches");
  assert.equal(weekly.excluded.fell, 0);
  // A window that doesn't start at 0 for us (no anchor): the same recovery from change points alone.
  const other = calibrate("Claude_X", "five_hour", w.points, w.usage);
  assert.ok(other.factor !== null && Math.abs(other.factor / factor - 1) < 0.05, `plain-window factor ${other.factor}`);
});

test("a rise with no usage seen is excluded, not fitted: the percentage it gained is the unseen share", () => {
  const factor = 4e-8;
  // Day 2's usage happened (the percentage rose) but the log has none of it: another machine on the account.
  const hidden = (t: number) => t >= START + DAY && t < START + 2 * DAY;
  const clean = calibrate("Claude_X", "five_hour", world(factor, 3, 11, START + 7 * DAY).points, world(factor, 3, 11, START + 7 * DAY).usage);
  const w = world(factor, 3, 11, START + 7 * DAY, 1, hidden);
  const bad = calibrate("Claude_X", "five_hour", w.points, w.usage);
  assert.ok(bad.excluded.noUsage >= 5, `the unseen rises are excluded (${bad.excluded.noUsage})`);
  assert.ok(bad.factor !== null && Math.abs(bad.factor / factor - 1) < 0.05, `the factor is not dragged by them: ${bad.factor} vs ${factor}`);
  assert.ok(bad.unseenShare !== null && bad.unseenShare > 0.2 && bad.unseenShare < 0.5, `unseen share ${bad.unseenShare}`);
  assert.equal(clean.unseenShare, 0);
  // Fitting every rise (the known bad case) would count day 2's points against no usage and overshoot.
  const gained = (w.points[w.points.length - 1] as { usedPct: number }).usedPct;
  const naive = gained / w.usage.reduce((sum, u) => sum + u.effective, 0);
  assert.ok(naive / factor > 1.2, `a fit that counts them is off by ${naive / factor}`);
  // Only idle snapshots: no stretch at all, so no factor and a note, never a made-up number.
  const idle = calibrate("Claude_X", "five_hour", [
    { at: START, usedPct: 5, resetsAt: START + DAY },
    { at: START + 5 * MIN, usedPct: 5, resetsAt: START + DAY },
    { at: START + 10 * MIN, usedPct: 5, resetsAt: START + DAY },
  ], []);
  assert.equal(idle.factor, null);
  assert.ok(idle.note !== null);
});

test("one stretch has no spread: no interval is computed and none is printed", () => {
  // One snapshot of a weekly window gives exactly one stretch (the window start to it).
  const one = calibrate("Claude_X", "seven_day", [{ at: START + DAY, usedPct: 10, resetsAt: START + 7 * DAY }], [{ at: START + 2 * MIN, effective: 1e8 }]);
  assert.equal(one.stretches, 1);
  assert.ok(one.factor !== null);
  assert.equal(one.low, null, "a quartile of one value is not a spread");
  assert.equal(one.high, null);
  const stats = { by: "role", since: new Date(START).toISOString(), until: new Date(START + DAY).toISOString(), calls: 1, effective: 1e8, counted: 1e8, rows: [{ key: "worker", calls: 1, effective: 1e8, share: 1, counted: 1e8 }], unpriced: [], untagged: { effective: 0, of: 0 } };
  const text = renderWindow(stats, one);
  assert.match(text, /no spread \(1 stretch\)/);
  assert.doesNotMatch(text, /quartiles/);
  assert.doesNotMatch(text, /\d \(\d[\d.]* to /, "no bracket of equal numbers");
  // Two stretches do have one.
  const two = calibrate("Claude_X", "seven_day", [{ at: START + DAY, usedPct: 10, resetsAt: START + 7 * DAY }, { at: START + 2 * DAY, usedPct: 25, resetsAt: START + 7 * DAY }], [{ at: START + 2 * MIN, effective: 1e8 }, { at: START + DAY + 2 * MIN, effective: 1e8 }]);
  assert.equal(two.stretches, 2);
  assert.ok(two.low !== null && two.high !== null);
});

test("a reset (the percentage falls) starts a new period and is never fitted", () => {
  const factor = 4e-8;
  const a = world(factor, 2, 3, START + 2 * DAY);
  const next = world(factor, 2, 4, START + 9 * DAY).points.map((p) => ({ ...p, at: p.at + 2 * DAY }));
  const nextUsage = world(factor, 2, 4, START + 9 * DAY).usage.map((u) => ({ ...u, at: u.at + 2 * DAY }));
  const both = calibrate("Claude_X", "five_hour", [...a.points, ...next], [...a.usage, ...nextUsage]);
  assert.ok(both.factor !== null && Math.abs(both.factor / factor - 1) < 0.05);
  assert.ok(both.excluded.fell <= 1);
});

test("the two halves of the data give factors that agree within their spread (the A/A check)", () => {
  const factor = 4e-8;
  const w = world(factor, 3, 21, START + 7 * DAY);
  const mid = START + 1.5 * DAY;
  const first = calibrate("Claude_X", "five_hour", w.points.filter((p) => p.at < mid), w.usage.filter((u) => u.at < mid));
  const second = calibrate("Claude_X", "five_hour", w.points.filter((p) => p.at >= mid), w.usage.filter((u) => u.at >= mid));
  assert.ok(first.factor !== null && second.factor !== null);
  assert.ok(Math.abs((first.factor as number) / (second.factor as number) - 1) < 0.1, `halves ${first.factor} and ${second.factor}`);
  assert.ok((first.factor as number) >= (first.low as number) * 0.8 && (second.factor as number) <= (second.high as number) * 1.2);
});

test("from the database: usage of the provider's own models only, a scoped window's models, and the weekly window picked for braid stats", () => {
  assert.equal(countsFor("Claude_X", "seven_day", "claude-opus-5-5"), true);
  assert.equal(countsFor("Claude_X", "seven_day", "gpt-6.2-sol"), false);
  assert.equal(countsFor("Claude_X", "seven_day_fable", "claude-opus-5-5"), false);
  assert.equal(countsFor("Claude_X", "seven_day_fable", "claude-fable-5-2"), true);
  assert.equal(countsFor("cursor", "autoPercentUsed", "grok-4.6"), false, "a provider calibration has no family for is not guessed");
  const db = openTrace(join(scratch, "cal.sqlite"));
  open.push(db);
  const w = world(4e-8, 3, 5, START + 7 * DAY);
  const call = db.prepare("INSERT INTO calls (id, source, granularity, model, at, input) VALUES (?, 'claude', 'call', ?, ?, ?)");
  w.usage.forEach((u, i) => call.run(`c${i}`, "claude-sonnet-5-5", u.at, u.effective)); // Sonnet input weighs 1: effective = tokens
  call.run("other", "gpt-6.2-sol", START + DAY, 9e9); // another provider's usage never counts toward Claude's window
  const lim = db.prepare("INSERT INTO limits (at, provider, window, used_pct, resets_at) VALUES (?, ?, ?, ?, ?)");
  for (const p of w.points) {
    lim.run(p.at, "Claude_X", "seven_day", p.usedPct, p.resetsAt);
    lim.run(p.at, "codex", "primary", 1, p.resetsAt);
  }
  const list = calibrateAll(db);
  const claude = claudeWeekly(list);
  assert.ok(claude !== null && claude.window === "seven_day");
  assert.ok(claude.factor !== null && Math.abs(claude.factor / 4e-8 - 1) < 0.05, `factor ${claude.factor}`);
  // braid stats --window prints the share with its spread and the number of stretches; with no factor it says why.
  const text = renderWindow({ by: "role", since: new Date(START).toISOString(), until: new Date(START + DAY).toISOString(), calls: 1, effective: 1e8, counted: 1e8, rows: [{ key: "worker", calls: 1, effective: 1e8, share: 1, counted: 1e8 }], unpriced: [], untagged: { effective: 0, of: 0 } }, claude);
  assert.match(text, /% of weekly window/);
  assert.match(text, /stretches between/);
  assert.match(renderWindow({ by: "role", since: new Date(START).toISOString(), until: new Date(START + DAY).toISOString(), calls: 0, effective: 0, rows: [], unpriced: [], untagged: { effective: 0, of: 0 } }, null), /No share of the weekly window yet/);
});

test("the printed factor lies inside its spread even when the pooled ratio does not", () => {
  const DAYS = 86_400_000;
  const reset = 100 * DAYS;
  // Five stretches [percent gained, effective usage seen]: a short, steep one drags the pooled ratio (0.00344) above its own weighted upper quartile (0.00141).
  const stretches = [[6, 123], [3, 5726], [5, 3340], [14, 26], [4, 100]] as const;
  const points = [{ at: reset - 7 * DAYS + 1000, usedPct: 0, resetsAt: reset }];
  const usage: { at: number; effective: number }[] = [];
  let used = 0;
  stretches.forEach(([gained, effective], i) => {
    used += gained;
    points.push({ at: reset - (6 - i) * DAYS, usedPct: used, resetsAt: reset });
    usage.push({ at: reset - (6.5 - i) * DAYS, effective });
  });
  const c = calibrate("Claude_X", "seven_day", points, usage) as Cal;
  assert.ok(c.factor !== null && c.low !== null && c.high !== null);
  assert.ok(c.low <= c.factor && c.factor <= c.high, `${c.low} <= ${c.factor} <= ${c.high}`);
});
