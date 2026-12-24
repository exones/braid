// Replay of the planned controller (run/controller.mjs) over the recorded limit snapshots, per provider, open loop: the
// readings and the agents in use are what happened; the replay says what the slots would have been and which launches
// would have queued. Read-only on the trace database. Throwaway spike code.
//   node run/replay.mjs            -> run/replay-summary.json, run/slots-<provider>-<variant>.csv (slot moves only)
//   node run/replay.mjs --check    -> runs the hand-made series with known answers and exits 1 on a mismatch
import { writeFileSync } from "node:fs";
import { openRO, iso, q } from "./db.mjs";
import { providerGap, band, step, STALE_MS } from "./controller.mjs";

const MIN = 60000;
const FROM = Date.parse("2026-12-05T23:00:00Z");

// Windows per provider that apply to the slotted roles' models (SCOPED_WINDOWS): Claude workers and reviewers (opus,
// sonnet: seven_day; seven_day_fable is fable-only), cursor reviewers (grok-4.6: autoPercentUsed and totalPercentUsed;
// apiPercentUsed is for other models), codex (both). Lengths from T3's caches (windowDurationMins, read 2026-12-22).
// kind: limits.ts reads every non-weekly kind (cursor's "monthly") as a session window, so it takes the session threshold.
export const PROVIDERS = {
  Claude_Everix: [{ id: "seven_day", mins: 10080, kind: "weekly" }],
  codex: [{ id: "primary", mins: 300, kind: "session" }, { id: "secondary", mins: 10080, kind: "weekly" }],
  cursor: [{ id: "autoPercentUsed", mins: 44640, kind: "session" }, { id: "totalPercentUsed", mins: 44640, kind: "session" }],
};

/** A seeded random number generator (mulberry32), so drop variants repeat. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The replay engine. snaps: { windowId: [{at, used, resetsAt}] sorted }. inUse(t, machine): agents in use. starts: [{at,
 * machine}] slotted launches. opts: thresholds, delayMs, dropShare, staleMs, resetFix, decay, machines, tickMs, from, to.
 */
export function replay(windows, snaps, inUse, starts, opts) {
  const { thresholds = { weekly: 90, session: 90 }, delayMs = 0, dropShare = 0, staleMs = STALE_MS, resetFix = false, decay = false, machines = 1, tickMs = MIN, from, to, seed = 7 } = opts;
  const r = rng(seed);
  const kept = Object.fromEntries(Object.entries(snaps).map(([id, xs]) => [id, xs.filter(() => r() >= dropShare)]));
  // Snapshots of one provider share the cache's checkedAt, so drop by time: a dropped time drops every window's row.
  if (dropShare > 0) {
    const times = new Set(kept[windows[0].id].map((s) => s.at));
    for (const w of windows) kept[w.id] = snaps[w.id].filter((s) => times.has(s.at));
  }
  const idx = Object.fromEntries(windows.map((w) => [w.id, -1]));
  const states = Array.from({ length: machines }, () => ({ slots: null, lastMove: -Infinity }));
  const trace = [];
  const bands = {};
  let ticks = 0, moves = 0, absMove = 0, overMin = 0, unknownTicks = 0;
  const slotsSeen = [];
  let si = 0;
  const queued = [];
  for (let t = from; t <= to; t += tickMs) {
    ticks++;
    const seen = t - delayMs;
    const ws = [];
    let newest = -Infinity;
    for (const w of windows) {
      const xs = kept[w.id];
      while (idx[w.id] + 1 < xs.length && xs[idx[w.id] + 1].at <= seen) idx[w.id]++;
      const s = xs[idx[w.id]];
      if (s) {
        newest = Math.max(newest, s.at);
        ws.push({ used: s.used, resetsAt: s.resetsAt, mins: w.mins, threshold: thresholds[w.kind] });
      }
    }
    // The cache's age decides staleness (limits.ts: older than `stale` minutes reads unknown, so no pace).
    const stale = !(t - newest <= staleMs);
    const gap = stale ? null : providerGap(ws, t, { resetFix });
    if (gap == null) unknownTicks++;
    const b = band(gap);
    bands[b] = (bands[b] ?? 0) + 1;
    // Launches in this tick: queued when the machine's agents in use (before this one) already fill its slots.
    while (si < starts.length && starts[si].at < t + tickMs) {
      const s = starts[si++];
      if (s.at < t) continue;
      const st = states[s.machine];
      const slotsNow = st.slots ?? Math.max(1, inUse(t, s.machine));
      if (inUse(t - tickMs, s.machine) >= slotsNow) queued.push(s);
    }
    for (let m = 0; m < machines; m++) {
      const use = inUse(t, m);
      const before = states[m].slots;
      states[m] = step(states[m], gap, use, t, { decay });
      if (states[m].slots !== before) {
        if (before != null) {
          moves++;
          absMove += Math.abs(states[m].slots - before);
        }
        trace.push([iso(t), m, gap == null ? "" : gap.toFixed(1), b, before ?? "", states[m].slots, use]);
      }
      if (use > states[m].slots) overMin += tickMs / MIN;
    }
    slotsSeen.push(states.reduce((s, x) => s + x.slots, 0));
  }
  const days = (to - from) / 86400000;
  return {
    days: +days.toFixed(1),
    unknownShare: +(unknownTicks / ticks).toFixed(3),
    bandShare: Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, +(v / ticks).toFixed(3)])),
    moves,
    movesPerDay: +(moves / days).toFixed(1),
    meanAbsMove: moves ? +(absMove / moves).toFixed(2) : 0,
    slotsTotal: { p50: q(slotsSeen, 0.5), p90: q(slotsSeen, 0.9), max: Math.max(...slotsSeen) },
    minutesInUseAboveSlots: Math.round(overMin),
    launches: starts.length,
    wouldQueue: queued.length,
    wouldQueueShare: starts.length ? +(queued.length / starts.length).toFixed(3) : 0,
    trace,
  };
}

function loadSnaps(db, provider, windows) {
  const st = db.prepare("SELECT at, used_pct used, resets_at resetsAt FROM limits WHERE provider = ? AND window = ? AND at >= ? ORDER BY at");
  return Object.fromEntries(windows.map((w) => [w.id, st.all(provider, w.id, FROM)]));
}

/** Slotted agents in use per minute and their launches, per provider, from the trace database. */
function loadAgents(db, provider) {
  let threads;
  if (provider === "Claude_Everix") {
    // Workers and reviewers on Claude models: a thread is in use in each 10-minute bucket that has one of its calls.
    threads = db.prepare(`SELECT c.thread, MIN(c.at) first, GROUP_CONCAT(DISTINCT CAST((c.at - ?) / 600000 AS INTEGER)) bs FROM calls c JOIN threads t ON t.thread = c.thread
      WHERE c.at >= ? AND c.model LIKE 'claude-%' AND t.role IN ('worker','reviewer') GROUP BY c.thread`).all(FROM, FROM)
      .map((x) => ({ thread: x.thread, first: x.first, buckets: x.bs.split(",").map(Number) }));
  } else if (provider === "cursor") {
    // Cursor's calls stop on 2026-12-11 (the t3 collector), so a reviewer is in use from its first to its last sight.
    threads = db.prepare("SELECT thread, first_seen first, last_seen last FROM threads WHERE provider = 'cursor' AND role = 'reviewer' AND first_seen >= ?").all(FROM)
      .map((x) => ({ thread: x.thread, first: x.first, buckets: range(Math.floor((x.first - FROM) / 600000), Math.floor((Math.max(x.last, x.first + 600000) - FROM) / 600000)) }));
  } else {
    threads = [];
  }
  return threads;
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function agentsFn(threads, machines) {
  const per = Array.from({ length: machines }, () => new Map());
  threads.forEach((th, i) => {
    const m = i % machines;
    th.machine = m;
    for (const b of th.buckets) per[m].set(b, (per[m].get(b) ?? 0) + 1);
  });
  const inUse = (t, m) => per[m].get(Math.floor((t - FROM) / 600000)) ?? 0;
  const starts = threads.map((th) => ({ at: th.first, machine: th.machine })).sort((a, b) => a.at - b.at);
  return { inUse, starts };
}

function csv(rows) {
  return ["time,machine,gap,band,slots_before,slots_after,in_use", ...rows.map((r) => r.join(","))].join("\n") + "\n";
}

/** The hand-made series: known answers for a reset mid-way, a stale gap and the bands. Returns failures. */
export function check() {
  const H = 3600000, start = Date.parse("2027-01-01T00:00:00Z");
  const win = [{ id: "w", mins: 600, kind: "session" }]; // a 10-hour window
  // The window resets at start+10h. Before: used rises linearly to 90% at 9h (over pace: gap -10 throughout); after the
  // reset T3 refreshes only at 10h30 (used 0, the next reset at 20h). A stale hole from 3h to 4h (no snapshot).
  const snaps = { w: [] };
  for (let m = 0; m <= 9.9 * 60; m += 5) {
    if (m >= 180 && m < 240) continue;
    snaps.w.push({ at: start + m * MIN, used: (m / 60) * 10, resetsAt: start + 10 * H });
  }
  for (let m = 630; m <= 1000; m += 5) snaps.w.push({ at: start + m * MIN, used: 0, resetsAt: start + 20 * H });
  const always = () => 3;
  const fails = [];
  const expect = (name, got, want) => { if (got !== want) fails.push(`${name}: got ${got}, want ${want}`); };
  // 1. Before the reset the gap is elapsed - used/0.9 = e - (e*100)/90*... : used = 10%/h, elapsed = 10%/h, budget = used/0.9.
  const g = providerGap([{ used: 50, resetsAt: start + 10 * H, mins: 600, threshold: 90 }], start + 5 * H);
  expect("gap at 5h", g.toFixed(2), (50 - 5000 / 90).toFixed(2));
  expect("band at 5h", band(g), "over");
  // 2. The stale hole: from 3h10 (10 min after the last reading) to 4h, the reading is unknown.
  const asWritten = replay(win, snaps, always, [], { from: start, to: start + 16 * H, thresholds: { session: 90, weekly: 90 } });
  const fixed = replay(win, snaps, always, [], { from: start, to: start + 16 * H, thresholds: { session: 90, weekly: 90 }, resetFix: true });
  const unknownMin = Math.round(asWritten.unknownShare * (16 * 60 + 1));
  // Unknown (stale = older than 10 min): the hole's last reading is 2h55, so 3h06 to 3h59 = 54 min; the last reading before
  // the reset is 9h50 (the series stops at 9.9 h), so 10h01 to 10h29 = 29 min. Total 83.
  expect("unknown minutes", unknownMin, 83);
  // 3. As written, between the reset (10h) and the stale edge (10h05) the gap reads +100 (wildly under): slots jump up.
  const jump = asWritten.trace.find((r) => r[3] === "wildly-under");
  expect("as written: a wildly-under move at the reset", jump !== undefined, true);
  expect("reset fix: no wildly-under move", fixed.trace.find((r) => r[3] === "wildly-under") === undefined, true);
  // 4. Gap = e - e/0.9 = -e/9: on pace until 4h30 (gap -5.0), then over: slots start at in use (3), step down once per
  // 15 minutes to the floor (4h30: 2, 4h45: 1), and at the reset (10h00, gap +100) jump to min(1 + 2, in use + 1) = 3.
  const firstMoves = asWritten.trace.slice(0, 4).map((r) => `${r[0].slice(11, 16)}:${r[5]}`).join(" ");
  expect("slot moves", firstMoves, "00:00:3 04:30:2 04:45:1 10:00:3");
  return { fails, asWritten: { ...asWritten, trace: asWritten.trace.slice(0, 12) }, fixed: { ...fixed, trace: fixed.trace.slice(0, 12) } };
}

if (process.argv.includes("--check")) {
  const c = check();
  console.log(JSON.stringify(c, null, 1));
  process.exit(c.fails.length ? 1 : 0);
}

if (import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop())) {
  const db = openRO();
  const to = db.prepare("SELECT MAX(at) m FROM limits").get().m;
  const variants = {
    asWritten: {},
    threshold97: { thresholds: { weekly: 97, session: 90 } },
    resetFix: { resetFix: true },
    decay: { decay: true },
    stale30: { staleMs: 30 * MIN },
    stale60: { staleMs: 60 * MIN },
    delay10: { delayMs: 10 * MIN },
    delay30: { delayMs: 30 * MIN },
    drop30: { dropShare: 0.3 },
    drop60: { dropShare: 0.6 },
    twoMachines: { machines: 2 },
    twoMachinesDecay: { machines: 2, decay: true },
  };
  const summary = { from: iso(FROM), to: iso(to), providers: {} };
  for (const [provider, windows] of Object.entries(PROVIDERS)) {
    const snaps = loadSnaps(db, provider, windows);
    const threads = loadAgents(db, provider);
    summary.providers[provider] = { snapshots: Object.fromEntries(Object.entries(snaps).map(([k, v]) => [k, v.length])), slottedThreads: threads.length, variants: {} };
    for (const [name, v] of Object.entries(variants)) {
      const machines = v.machines ?? 1;
      const { inUse, starts } = agentsFn(threads, machines);
      const res = replay(windows, snaps, inUse, starts, { ...v, from: FROM, to });
      if (["asWritten", "twoMachines", "stale60"].includes(name)) writeFileSync(new URL(`./slots-${provider}-${name}.csv`, import.meta.url), csv(res.trace));
      delete res.trace;
      summary.providers[provider].variants[name] = res;
    }
  }
  writeFileSync(new URL("./replay-summary.json", import.meta.url), JSON.stringify(summary, null, 1) + "\n");
  console.log("written");
}
