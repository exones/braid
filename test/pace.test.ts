// 0135/A: the pace of a window and a provider, the slot controller, pace.json, the decision log, the board's tick and the
// shadow verdict at `braid launch`. Every file goes to a temporary home: never the real ~/.braid.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const W = await load("../dist/pace/window.js");
const C = await load("../dist/pace/controller.js");
const S = await load("../dist/pace/state.js");
const L = await load("../dist/pace/launch.js");
const T = await load("../dist/pace/tick.js");
const Log = await load("../dist/pace/log.js");
const { paceCommand } = await load("../dist/commands/pace.js");
const { openTrace, ALLOWED_COLUMNS } = await load("../dist/trace/db.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-pace-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};

const MIN = 60_000;
const H = 60 * MIN;

/** A window reading as src/braids/limits.ts gives it. */
function win(o: { id?: string; kind?: "session" | "weekly"; used: number; resetsAt: string | null; mins: number | null; threshold?: number; reset?: boolean }) {
  const threshold = o.threshold ?? 90;
  return { id: o.id ?? "seven_day", kind: o.kind ?? "weekly", label: "Weekly", usedPercent: o.used, threshold, leftPercent: 100 - o.used, thresholdLeft: 100 - threshold, resetsAt: o.resetsAt, reset: o.reset ?? false, windowMins: o.mins, over: 100 - o.used <= 100 - threshold };
}
const reading = (windows: unknown[], checkedAt = "2026-12-05T10:20:00.000Z") => ({ instanceId: "Claude_Everix", roles: ["worker"], models: ["claude-opus-5-5"], verdict: "ok", reason: null, checkedAt, windows, pauseWindow: null, resumeAt: null, blindSince: null });

test("the pace of a window: the measured Claude week (33% used, reset 2026-12-10 06:00Z, at 2026-12-05 10:23Z)", () => {
  const w = win({ used: 33, resetsAt: "2026-12-10T06:00:00.000Z", mins: 10080 });
  const at = new Date("2026-12-05T10:23:00.000Z");
  // Against the threshold itself (aim 0 points below): about −5, as the brief measured at planning.
  const onThreshold = W.windowPace(w, at, 0);
  assert.equal(onThreshold.elapsed.toFixed(1), "31.2");
  assert.equal(onThreshold.gap.toFixed(1), "-5.5");
  assert.equal(onThreshold.band, "over");
  // With the aim 5 points below (S1): 33 of 85.
  const aimed = W.windowPace(w, at, 5);
  assert.equal(aimed.aim, 85);
  assert.equal(aimed.budgetUsed.toFixed(1), "38.8");
  assert.equal(aimed.gap.toFixed(1), "-7.6");
  // The threshold scales the budget: a 97 threshold (3% left) puts the same week under pace.
  assert.equal(W.windowPace(win({ used: 33, resetsAt: "2026-12-10T06:00:00.000Z", mins: 10080, threshold: 97 }), at, 5).gap.toFixed(1), "-4.7");
});

test("a window with no reset or no length has no pace; clock skew clamps elapsed to 0..100; a passed reset reads as a new window", () => {
  const at = new Date("2026-12-05T10:00:00.000Z");
  assert.equal(W.windowPace(win({ used: 10, resetsAt: null, mins: 10080 }), at, 5), null);
  assert.equal(W.windowPace(win({ used: 10, resetsAt: "2026-12-06T00:00:00.000Z", mins: null }), at, 5), null);
  // resetsAt further away than the window's length (skew): elapsed 0, not negative.
  assert.equal(W.windowPace(win({ used: 0, resetsAt: "2026-12-20T00:00:00.000Z", mins: 10080 }), at, 5).elapsed, 0);
  // A reset already passed: used 0 and elapsed 0, so gap 0 (on pace), never +100 (S4, case 2).
  const past = W.windowPace(win({ used: 0, resetsAt: "2026-12-05T09:00:00.000Z", mins: 10080, reset: true }), at, 5);
  assert.deepEqual([past.elapsed, past.gap, past.band], [0, 0, "on"]);
});

test("the tighter window wins; a short window only slows; a provider with no window paced has no pace", () => {
  const at = new Date("2026-12-05T12:00:00.000Z");
  const weekly = win({ id: "seven_day", used: 20, resetsAt: "2026-12-08T12:00:00.000Z", mins: 10080 }); // elapsed 57%, budget 23.5%: +33.6
  const sessionOver = win({ id: "five_hour", kind: "session", used: 80, resetsAt: "2026-12-05T14:00:00.000Z", mins: 300 }); // elapsed 60%, budget 94%: −34
  const sessionUnder = win({ id: "five_hour", kind: "session", used: 5, resetsAt: "2026-12-05T14:00:00.000Z", mins: 300 }); // +54
  const over = W.providerPace(reading([weekly, sessionOver]), at, 5);
  assert.deepEqual([over.window, over.band], ["five_hour", "considerably-over"]);
  // Under pace, the short window doesn't set the pace even when it is the lower gap: the week decides (S5).
  const sessionLess = win({ id: "five_hour", kind: "session", used: 38, resetsAt: "2026-12-05T14:00:00.000Z", mins: 300 }); // +15.3, under
  const under = W.providerPace(reading([weekly, sessionLess]), at, 5);
  assert.deepEqual([under.window, under.band], ["seven_day", "wildly-under"]);
  // Without the rule the short window (+54) would not win anyway; check the rule matters: a long window under +20, short +54.
  const both = W.providerPace(reading([weekly, sessionUnder]), at, 5);
  assert.equal(both.window, "seven_day");
  assert.equal(W.providerPace(reading([win({ used: 1, resetsAt: null, mins: 10080 })]), at, 5).gap, null);
  assert.equal(W.providerPace({ ...reading([]), verdict: "unknown", reason: "stale" }, at, 5).why, "stale");
});

test("a scoped window (seven_day_fable) counts only for Fable: the readings drop it for other models", async () => {
  const { readProvider } = await load("../dist/braids/limits.js");
  const caches = fresh("caches");
  const at = new Date("2026-12-05T12:00:00.000Z");
  writeFileSync(join(caches, "c.json"), JSON.stringify({ usageLimits: { checkedAt: at.toISOString(), windows: [
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 20, resetsAt: "2026-12-08T12:00:00.000Z", windowDurationMins: 10080 },
    { id: "seven_day_fable", kind: "weekly", label: "Fable", usedPercent: 80, resetsAt: "2026-12-08T12:00:00.000Z", windowDurationMins: 10080 },
  ] } }));
  const limits = (await load("../dist/braids/limits.js")).DEFAULT_LIMITS;
  const sonnet = readProvider(caches, "c", [{ role: "worker", instanceId: "c", model: "claude-sonnet-5-5", options: {} }], limits, at);
  assert.deepEqual(sonnet.windows.map((w: { id: string }) => w.id), ["seven_day"]);
  assert.equal(sonnet.windows[0].windowMins, 10080, "the window's length is kept on the reading");
  assert.equal(W.providerPace(sonnet, at, 5).band, "wildly-under");
  const fable = readProvider(caches, "c", [{ role: "worker", instanceId: "c", model: "claude-fable-5-2", options: {} }], limits, at);
  assert.equal(W.providerPace(fable, at, 5).window, "seven_day_fable");
});

// The controller on a fake clock: one rule per test.
const SET = C.DEFAULT_CONTROLLER;
const state = (slots: number | null, lastMove: number | null = null, lastReading: number | null = null, paused = false) => ({ slots, lastMove, lastReading, paused });
const go = (s: object, gap: number | null, inUse: number | null, now: number, readingAt: number | null = now, paused = false, settings = SET) => C.step(s, { gap, inUse, readingAt, paused, now }, settings);

test("the controller's steps: +1 under, +2 wildly under, none on pace, −1 over, to 1 considerably over, floor 1", () => {
  const t = 100 * H;
  assert.equal(go(state(2, 0, 0), 10, 5, t).after, 3, "+1 under");
  assert.equal(go(state(2, 0, 0), 30, 5, t).after, 4, "+2 wildly under");
  assert.equal(go(state(2, 0, 0), 0, 5, t).after, 2, "none on pace");
  assert.equal(go(state(4, 0, 0), -10, 5, t).after, 3, "−1 over");
  assert.equal(go(state(6, 0, 0), -20, 5, t).after, 1, "to 1 considerably over");
  assert.equal(go(state(1, 0, 0), -10, 5, t).after, 1, "floor 1");
  assert.equal(go(state(1, 0, 0), -20, 0, t).after, 1, "floor 1 considerably over");
});

test("never more than one above use: a rise stops at in use + 1, and slots above it come down (decay, S3)", () => {
  const t = 100 * H;
  assert.equal(go(state(2, 0, 0), 30, 1, t).after, 2, "wildly under with 1 in use: at most 2");
  assert.equal(go(state(9, 0, 0), 10, 1, t).after, 2, "under with 1 in use: 9 come down to 2");
  assert.equal(go(state(9, 0, 0), 0, 0, t).after, 1, "on pace overnight, nothing in use: 1");
});

test("at most one move per period, and one per new reading: one stale reading held for an hour moves once, not four times", () => {
  let s = state(5, 0, 0);
  const reading = 10 * H;
  const moves: number[] = [];
  for (let t = 10 * H; t <= 11 * H; t += 30_000) {
    const r = go(s, -10, 5, t, reading);
    if (r.why === "move") {
      moves.push(r.after);
    }
    s = r.state;
  }
  assert.deepEqual(moves, [4], "one move on the one reading");
  // New readings every 30 s: one move per 15-minute period.
  s = state(8, 0, 0);
  const periodMoves: number[] = [];
  for (let t = 10 * H; t <= 11 * H; t += 30_000) {
    const r = go(s, -10, 8, t, t);
    if (r.why === "move") {
      periodMoves.push(t);
    }
    s = r.state;
  }
  assert.deepEqual(periodMoves.map((t) => (t - 10 * H) / MIN), [0, 15, 30, 45, 60]);
});

test("a reading that drops 70 points with the same reset is logged and moves the slots once at most", () => {
  const before = { seven_day: { used: 71, resetsAt: "2026-12-24T06:00:00.000Z" } };
  assert.deepEqual(C.readingDrops(before, { seven_day: { used: 0, resetsAt: "2026-12-24T06:00:00.000Z" } }), ["seven_day"]);
  assert.deepEqual(C.readingDrops(before, { seven_day: { used: 0, resetsAt: "2026-12-31T06:00:00.000Z" } }), [], "a new reset is a new window, not a drop");
  assert.deepEqual(C.readingDrops(before, { seven_day: { used: 60, resetsAt: "2026-12-24T06:00:00.000Z" } }), [], "11 points is no drop");
  // The drop makes the gap wildly under: one +2 at most per period, capped at in use + 1.
  const r = go(state(1, 0, 0), 60, 3, 10 * H);
  assert.equal(r.after, 3);
  assert.equal(go(r.state, 60, 3, 10 * H + MIN, 10 * H + MIN).why, "period");
});

test("a paused provider's slots don't move, and restart from in use after the resume; a missing count or gap moves nothing", () => {
  const p = go(state(4, 0, 0), -20, 2, 10 * H, 10 * H, true);
  assert.deepEqual([p.why, p.after, p.state.paused], ["paused", 4, true]);
  const back = go(p.state, -20, 2, 11 * H, 11 * H);
  assert.deepEqual([back.why, back.after], ["resume", 2]);
  assert.equal(go(state(4, 0, 0), -20, null, 10 * H).why, "in-use-unknown", "a T3 snapshot that failed: no move");
  assert.equal(go(state(4, 0, 0), null, 3, 10 * H).why, "no-pace");
  assert.deepEqual([go(state(null), 0, 3, H).why, go(state(null), 0, 3, H).after, go(state(null), 0, 0, H).after], ["start", 3, 1]);
});

test("floor 0 lets a machine's slots reach 0 considerably over (Q1)", () => {
  const zero = { ...SET, floor: 0 };
  assert.equal(go(state(3, 0, 0), -20, 2, 10 * H, 10 * H, false, zero).after, 0);
  assert.equal(go(state(1, 0, 0), -10, 2, 10 * H, 10 * H, false, zero).after, 0);
  assert.equal(go(state(null), 0, 0, H, H, false, zero).after, 0);
  assert.equal(go(state(0, 0, 0), 10, 0, 10 * H, 10 * H, false, zero).after, 1, "and grows again under pace");
});

test("a 24-hour run (a reading every 30 s, usage over pace then under) keeps floor, one-spare and period, and settles in the dead band", () => {
  // A weekly window from t0; agents spend while slots allow; each agent burns 0.1 points an hour, the unslotted roles 0.1.
  const t0 = Date.parse("2026-12-07T00:00:00.000Z");
  const resetsAt = new Date(t0 + 7 * 24 * H).toISOString();
  let used = 20; // 20% used one day in: budget 23.5% against 14.3% elapsed, over pace
  let s = state(null);
  let lastMove = -Infinity;
  const trace: { t: number; slots: number; inUse: number; gap: number }[] = [];
  for (let t = t0 + 24 * H; t <= t0 + 48 * H; t += 30_000) {
    const slots = s.slots ?? 1;
    const inUse = slots; // demand never ends: every slot is filled
    used += ((inUse * 0.1 + 0.1) / H) * 30_000;
    const w = win({ used, resetsAt, mins: 10080 });
    const p = W.providerPace(reading([w], new Date(t).toISOString()), new Date(t), 5);
    const r = C.step(s, { gap: p.gap, inUse, readingAt: t, paused: false, now: t }, SET);
    if (r.why === "move") {
      assert.ok(t - lastMove >= 15 * MIN, "at most one move per period");
      lastMove = t;
    }
    assert.ok(r.after >= 1, "floor 1");
    assert.ok(r.after <= inUse + 1, "never more than one above use");
    s = r.state;
    trace.push({ t, slots: r.after, inUse, gap: p.gap });
  }
  const first = trace[0];
  const last = trace.at(-1);
  assert.ok(first !== undefined && last !== undefined);
  assert.ok(first.gap < -5, `starts over pace (${first.gap.toFixed(1)})`);
  assert.ok(last.gap >= -5 && last.gap <= 5, `settles in the dead band (${last.gap.toFixed(1)})`);
});

// pace.json, the tick and the launch, in temporary homes.
function lease(home: string, provider: string, at: Date, pid = process.pid): void {
  mkdirSync(join(home, "acting"), { recursive: true });
  writeFileSync(join(home, "acting", `provider-${provider}.json`), JSON.stringify({ key: `provider-${provider}`, label: provider, board: "b", pid, port: 1, started: at.toISOString(), heartbeat: at.toISOString() }));
}
function paceAt(home: string, providers: Record<string, object>, mode = "shadow"): void {
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode, settings: {}, providers }));
}
const ask = (home: string, now: Date, item = "0135/A") => L.askPace({ provider: "Claude_Everix", role: "worker", item, thread: "coord-1", project: "braid", now, home, alive: () => true });

test("braid launch in shadow: a grant reserves a slot, a full provider says it would queue, both go ahead", () => {
  const home = fresh("home");
  const now = new Date("2026-12-22T12:00:00.000Z");
  lease(home, "Claude_Everix", now);
  paceAt(home, { Claude_Everix: { slots: 2, inUse: 1, inUseAt: now.toISOString(), reservations: [] } });
  assert.equal(ask(home, now), "pace: would grant: 2 of 2 slots in use on Claude_Everix\n");
  assert.equal(S.readPace(home).providers.Claude_Everix.reservations.length, 1);
  assert.equal(ask(home, now, "0135/B"), "pace: would queue: 2 of 2 slots in use on Claude_Everix (shadow: the launch goes ahead)\n");
  // --child ties the reservation; the tick ends it once the child is seen working.
  L.recordPaceChild("0135/A", "worker", "child-1", now, home);
  assert.equal(S.readPace(home).providers.Claude_Everix.reservations[0].child, "child-1");
});

test("two launches at once never both take the last slot", async () => {
  const home = fresh("home");
  const now = new Date("2026-12-22T12:00:00.000Z");
  lease(home, "Claude_Everix", now);
  paceAt(home, { Claude_Everix: { slots: 3, inUse: 2, inUseAt: now.toISOString(), reservations: [] } });
  // Two processes ask at once for the last slot.
  const script = `const L = await import(${JSON.stringify(pathToFileURL(fileURLToPath(new URL("../dist/pace/launch.js", import.meta.url))).href)});
process.stdout.write(L.askPace({ provider: "Claude_Everix", role: "worker", item: process.argv[2], thread: "t", project: "p", now: new Date(${JSON.stringify(now.toISOString())}), home: ${JSON.stringify(home)}, alive: () => true }));`;
  // A script file, not `-e` with --input-type=module: the lock's refresher worker would inherit that flag and fail.
  const file = join(home, "ask.mjs");
  writeFileSync(file, script);
  const run = (item: string) => new Promise<string>((done) => {
    const p = spawn(process.execPath, [file, item], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d) => (out += String(d)));
    p.on("close", () => done(out));
  });
  const outs = await Promise.all([run("0001/A"), run("0001/B")]);
  assert.deepEqual(outs.map((o) => (o.startsWith("pace: would grant") ? "grant" : o.startsWith("pace: would queue") ? "queue" : o)).sort(), ["grant", "queue"]);
  assert.equal(S.readPace(home).providers.Claude_Everix.reservations.length, 1);
});

test("no acting board, a stale lease, an unreadable or newer pace.json, an old in-use count: the launch grants and says so; the file is never rewritten", () => {
  const now = new Date("2026-12-22T12:00:00.000Z");
  const none = fresh("home");
  assert.match(ask(none, now), /^pace: grants: no board acts for Claude_Everix/);
  const stale = fresh("home");
  lease(stale, "Claude_Everix", new Date(now.getTime() - 10 * MIN));
  assert.match(ask(stale, now), /^pace: grants: no board acts/);
  const corrupt = fresh("home");
  lease(corrupt, "Claude_Everix", now);
  writeFileSync(join(corrupt, "pace.json"), "{not json");
  assert.match(ask(corrupt, now), /^pace: grants: .*pace\.json is not valid JSON.*the launch goes ahead/);
  assert.equal(readFileSync(join(corrupt, "pace.json"), "utf8"), "{not json");
  const newer = fresh("home");
  lease(newer, "Claude_Everix", now);
  writeFileSync(join(newer, "pace.json"), JSON.stringify({ version: 9, mode: "on" }));
  assert.match(ask(newer, now), /version 9; this braid reads version 1/);
  assert.equal(JSON.parse(readFileSync(join(newer, "pace.json"), "utf8")).version, 9);
  assert.throws(() => paceCommand(newer, ["on"], { home: newer }), /version 9.*nothing was written/);
  const old = fresh("home");
  lease(old, "Claude_Everix", now);
  paceAt(old, { Claude_Everix: { slots: 1, inUse: 1, inUseAt: new Date(now.getTime() - 5 * MIN).toISOString(), reservations: [] } });
  assert.match(ask(old, now), /^pace: would grant: in use unknown/);
  const off = fresh("home");
  lease(off, "Claude_Everix", now);
  paceAt(off, {}, "off");
  assert.equal(ask(off, now), "");
});

/** A T3 snapshot with these working threads. */
const t3 = (threads: { id: string; role: string; provider: string }[], states: [string, string][] = [], ok = true) => ({
  status: ok ? { state: "ok" } : { state: "unavailable", reason: "down" },
  threads: new Map(threads.map((t) => [t.id, [{ ...t, pending: 0, link: null }]])),
  states: new Map(states),
});

function project(name: string, front: string): string {
  const root = fresh(name);
  writeFileSync(join(root, "BRAID.md"), `---\n${front}\n---\n`);
  return root;
}
const MODELS = "models:\n  coordinator: Claude_Everix / claude-opus-5-5 / effort=medium\n  worker: Claude_Everix / claude-sonnet-5-5 / effort=medium\n  reviewer: Claude_Everix / claude-sonnet-5-5 / effort=medium";
function cacheAt(caches: string, at: Date, used: number, resetsAt: string, checkedAt = at): void {
  writeFileSync(join(caches, "Claude_Everix.json"), JSON.stringify({ usageLimits: { checkedAt: checkedAt.toISOString(), windows: [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: used, resetsAt, windowDurationMins: 10080 }] } }));
}

test("the board's tick counts working workers and reviewers, steps the slots, ends reservations and writes the seed; with T3 down it doesn't move", () => {
  const home = fresh("home");
  const caches = fresh("caches");
  const root = project("proj", MODELS);
  const at = new Date("2026-12-22T12:00:00.000Z");
  cacheAt(caches, at, 10, "2026-12-25T12:00:00.000Z"); // elapsed 57%, budget 11.8%: wildly under
  paceAt(home, { Claude_Everix: { slots: 1, lastMove: 0, lastReading: 0, inUse: 1, inUseAt: at.toISOString(), reservations: [
    { item: "0001/A", role: "worker", thread: "coord", at: new Date(at.getTime() - 30 * MIN).toISOString(), child: null, childAt: null },
    { item: "0001/B", role: "worker", thread: "coord", at: new Date(at.getTime() - 5 * MIN).toISOString(), child: "w-b", childAt: at.toISOString() },
    { item: "0001/C", role: "reviewer", thread: "coord-idle", at: new Date(at.getTime() - 5 * MIN).toISOString(), child: null, childAt: null },
    { item: "0001/D", role: "worker", thread: "coord-busy", at: new Date(at.getTime() - 5 * MIN).toISOString(), child: null, childAt: null },
  ] } });
  const snapshot = t3([{ id: "w-b", role: "worker", provider: "Claude_Everix" }, { id: "r-1", role: "reviewer", provider: "Claude_Everix" }, { id: "x", role: "researcher", provider: "Claude_Everix" }], [["coord-idle", "completed"], ["coord-busy", "running"]]);
  T.paceTick([{ root, good: { t3: snapshot, board: { limits: null } } }], at, () => true, { home, caches });
  const p = S.readPace(home).providers.Claude_Everix;
  assert.equal(p.inUse, 2, "the worker and the reviewer; not the researcher");
  assert.equal(p.slots, 3, "+2 wildly under, at most in use + 1");
  assert.deepEqual(p.reservations.map((r: { item: string }) => r.item), ["0001/D"], "expired, seen working and idle-asker reservations end");
  assert.ok(existsSync(join(home, "limits.json")), "the seed is written by the acting board");
  // T3 down: the count is unknown and the slots stay.
  T.paceTick([{ root, good: { t3: t3([], [], false), board: { limits: null } } }], new Date(at.getTime() + 20 * MIN), () => true, { home, caches });
  assert.equal(S.readPace(home).providers.Claude_Everix.slots, 3);
  assert.equal(S.readPace(home).providers.Claude_Everix.inUseAt, at.toISOString(), "the count's time stays the last good one");
  // A board that doesn't hold the provider's lease leaves it alone.
  const other = fresh("home");
  T.paceTick([{ root, good: { t3: snapshot, board: { limits: null } } }], at, () => false, { home: other, caches });
  assert.equal(existsSync(join(other, "pace.json")), false);
});

test("only a board that holds a provider's lease, and serves a project, writes the machine thresholds' seed", () => {
  const caches = fresh("caches");
  const root = project("proj", `${MODELS}\nlimits:\n  weekly: 3% left`);
  const at = new Date("2026-12-22T12:00:00.000Z");
  const served = [{ root, good: { t3: t3([]), board: { limits: null } } }];
  const noLease = fresh("home");
  T.paceTick(served, at, () => false, { home: noLease, caches });
  assert.equal(existsSync(join(noLease, "limits.json")), false, "no lease");
  const noProjects = fresh("home");
  T.paceTick([], at, () => true, { home: noProjects, caches });
  assert.equal(existsSync(join(noProjects, "limits.json")), false, "no projects");
  const acting = fresh("home");
  T.paceTick(served, at, (id: string | null) => id === "Claude_Everix", { home: acting, caches });
  const seeded = readFileSync(join(acting, "limits.json"), "utf8");
  assert.equal(JSON.parse(seeded).weeklyLeft, 3);
  T.paceTick(served, new Date(at.getTime() + MIN), () => true, { home: acting, caches });
  assert.equal(readFileSync(join(acting, "limits.json"), "utf8"), seeded, "seeded once");
});

test("braid pace shows the windows, the slots and the reading's age; off|shadow|on and set write pace.json", () => {
  const home = fresh("home");
  const caches = fresh("caches");
  const root = project("proj", MODELS);
  const at = new Date("2026-12-22T12:00:00.000Z");
  cacheAt(caches, at, 50, "2026-12-25T12:00:00.000Z", new Date(at.getTime() - 90 * MIN));
  lease(home, "Claude_Everix", at);
  paceAt(home, { Claude_Everix: { slots: 2, inUse: 1, inUseAt: at.toISOString(), reservations: [] } });
  const out = paceCommand(root, [], { home, caches, now: at, alive: () => true }).stdout;
  assert.match(out, /^pace shadow: /);
  assert.match(out, /Claude_Everix {2}no pace: .*; reading 90 min old, frozen/, "past pace-stale the reading is frozen");
  assert.match(out, /slots 2, in use 1, reserved 0, free 1/);
  assert.match(out, /thresholds \(this machine\): session holds at 10% left/);
  assert.match(out, /the aim is the machine's threshold minus 5 points: session 85% used/, "the aim line shows the aim, not the threshold");
  cacheAt(caches, at, 50, "2026-12-25T12:00:00.000Z", new Date(at.getTime() - 3 * MIN));
  const live = paceCommand(root, [], { home, caches, now: at, alive: () => true }).stdout;
  assert.match(live, /gap −1\.7 \(on; set by seven_day\); reading 3 min old/);
  assert.match(live, /seven_day +59% of the aim \(85% used\) at 57% of the window: gap −1\.7, on/);
  // The tick has no count and the last good one is old: the count's time says it too.
  paceAt(home, { Claude_Everix: { slots: 2, inUse: null, inUseAt: new Date(at.getTime() - 5 * MIN).toISOString(), reservations: [] } });
  assert.match(paceCommand(root, [], { home, caches, now: at, alive: () => true }).stdout, /in use unknown, reserved 0, free unknown \(counted 5 min ago: in use unknown\)/);
  assert.equal(paceCommand(root, ["off"], { home }).stdout.startsWith("pace off"), true);
  assert.equal(S.readPace(home).mode, "off");
  assert.match(paceCommand(root, ["set", "floor", "0"], { home }).stdout, /floor 0/);
  assert.equal(S.readPace(home).settings.floor, 0);
  assert.throws(() => paceCommand(root, ["set", "floor", "2"], { home }), /floor 0\|1/);
  assert.equal(paceCommand(root, ["log"], { home }).code, 1, "tracing off: the log says so");
});

test("the decision log: a row per verdict and per move, numbers, ids, roles and labels only (migrations 2 and 3)", () => {
  const home = fresh("home");
  const db = join(home, "trace.sqlite");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const now = new Date("2026-12-22T12:00:00.000Z");
  lease(home, "Claude_Everix", now);
  paceAt(home, { Claude_Everix: { slots: 1, inUse: 0, inUseAt: now.toISOString(), gap: -2, band: "on", window: "seven_day", reservations: [] } });
  ask(home, now, "0135/A");
  ask(home, now, "0135/B");
  L.recordPaceChild("0135/A", "worker", "child-a", now, home);
  const rows = Log.readPaceLog(0, home);
  assert.deepEqual(rows.map((r: { kind: string; braid: string; strand: string }) => `${r.kind} ${r.braid}/${r.strand}`), ["granted 0135/A", "would-queue 0135/B", "child-recorded 0135/A"]);
  assert.match(paceCommand(home, ["log", "--since", "1d"], { home, now }).stdout, /Claude_Everix {2}would-queue 0135\/B worker slots 1→1 in use 0 gap −2\.0 on \(seven_day\)/);
  // Every column of the new table is allowed and holds a number or a label; a free-text column fails the check.
  const d = new DatabaseSync(db);
  const cols = (d.prepare("PRAGMA table_info(pace_decisions)").all() as { name: string; type: string }[]);
  assert.deepEqual(cols.map((c) => c.name), ALLOWED_COLUMNS.pace_decisions);
  assert.equal((d.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value, "3");
  assert.throws(() => d.prepare("INSERT INTO pace_decisions (at, provider, kind) VALUES (1, 'x', 'because the coordinator said so')").run(), /CHECK constraint/);
  d.close();
});

test("a version 1 trace database is migrated to the current schema by adding the table; v1's tables are unchanged", () => {
  const dir = fresh("db");
  const path = join(dir, "t.sqlite");
  const db = new DatabaseSync(path);
  // Version 1 as 0132 created it: open with this braid, then take the new table away to stand for an old file.
  db.close();
  openTrace(path).close();
  const raw = new DatabaseSync(path);
  const v1 = raw.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'pace_%' ORDER BY name").all();
  raw.exec("DROP TABLE pace_decisions; UPDATE meta SET value = '1' WHERE key = 'schema_version'");
  raw.close();
  const again = openTrace(path);
  assert.equal((again.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value, "3");
  assert.deepEqual(again.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'pace_%' ORDER BY name").all(), v1);
  assert.equal(again.prepare("SELECT COUNT(*) AS n FROM pace_decisions").get().n, 0);
  again.close();
});

test("a version 2 trace database gains the four printed columns and keeps its rows", () => {
  const path = join(fresh("db"), "t.sqlite");
  openTrace(path).close();
  const raw = new DatabaseSync(path);
  raw.exec("INSERT INTO pace_decisions (at, provider, kind) VALUES (1, 'p', 'granted')");
  for (const column of ["budget_used", "elapsed", "used_before", "used_after"]) raw.exec(`ALTER TABLE pace_decisions DROP COLUMN ${column}`);
  raw.exec("UPDATE meta SET value = '2' WHERE key = 'schema_version'");
  raw.close();
  const again = openTrace(path);
  assert.deepEqual((again.prepare("PRAGMA table_info(pace_decisions)").all() as { name: string }[]).map((c) => c.name), ALLOWED_COLUMNS.pace_decisions);
  assert.equal(again.prepare("SELECT COUNT(*) AS n FROM pace_decisions").get().n, 1);
  again.close();
});
