// 0135/A: the spike's replay (0135/F run/replay.mjs) rerun against the built pace (dist/pace/window.js, dist/pace/controller.js)
// on the same recorded history: the limit snapshots and the slotted agents in use from the trace database, read-only, open loop.
// Same range, providers, windows, agents and tick as the spike's `asWritten`; the built rules (aim 5 below the threshold,
// pace-stale 60 min, a move per new reading, decay, a passed reset as a new window, short windows only slow) replace its controller.
//   npm run build; node braids/0135-work-at-the-pace-of-the-usage/A-pace-and-slots-in-shadow/run/replay-built.mjs
//   -> run/replay-built.json (summary per provider and threshold), run/slots-<provider>-built-<threshold>.csv (slot moves only)
import { writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const W = await import(pathToFileURL(join(root, "dist/pace/window.js")).href);
const C = await import(pathToFileURL(join(root, "dist/pace/controller.js")).href);
const { DEFAULT_SETTINGS } = await import(pathToFileURL(join(root, "dist/pace/state.js")).href);

const MIN = 60000;
const FROM = Date.parse("2026-12-05T23:00:00Z");
const TO = Date.parse("2026-12-22T13:20:00Z"); // the spike's end, for a like-for-like trace
const PROVIDERS = {
  Claude_Everix: [{ id: "seven_day", mins: 10080, kind: "weekly" }],
  cursor: [{ id: "autoPercentUsed", mins: 44640, kind: "session" }, { id: "totalPercentUsed", mins: 44640, kind: "session" }],
};
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };

const db = new DatabaseSync(process.env.BRAID_TRACE ?? join(homedir(), ".braid", "trace.sqlite"), { readOnly: true });
const snaps = (provider, w) => db.prepare("SELECT at, used_pct used, resets_at resetsAt FROM limits WHERE provider = ? AND window = ? AND at >= ? AND at <= ? ORDER BY at").all(provider, w, FROM, TO);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
function agents(provider) {
  // As the spike: Claude workers and reviewers in use per 10-minute bucket with a call; cursor reviewers first to last sight.
  const threads = provider === "Claude_Everix"
    ? db.prepare(`SELECT c.thread, MIN(c.at) first, GROUP_CONCAT(DISTINCT CAST((c.at - ?) / 600000 AS INTEGER)) bs FROM calls c JOIN threads t ON t.thread = c.thread
        WHERE c.at >= ? AND c.at <= ? AND c.model LIKE 'claude-%' AND t.role IN ('worker','reviewer') GROUP BY c.thread`).all(FROM, FROM, TO).map((x) => ({ first: x.first, buckets: x.bs.split(",").map(Number) }))
    : db.prepare("SELECT first_seen first, last_seen last FROM threads WHERE provider = 'cursor' AND role = 'reviewer' AND first_seen >= ? AND first_seen <= ?").all(FROM, TO)
        .map((x) => ({ first: x.first, buckets: range(Math.floor((x.first - FROM) / 600000), Math.floor((Math.max(x.last, x.first + 600000) - FROM) / 600000)) }));
  const per = new Map();
  for (const th of threads) for (const b of th.buckets) per.set(b, (per.get(b) ?? 0) + 1);
  return { inUse: (t) => per.get(Math.floor((t - FROM) / 600000)) ?? 0, starts: threads.map((t) => t.first).sort((a, b) => a - b) };
}

function replay(provider, threshold) {
  const windows = PROVIDERS[provider];
  const data = Object.fromEntries(windows.map((w) => [w.id, snaps(provider, w.id)]));
  const idx = Object.fromEntries(windows.map((w) => [w.id, -1]));
  const { inUse, starts } = agents(provider);
  let state = C.NEW_SLOTS;
  const trace = [];
  const bands = {};
  let ticks = 0, moves = 0, unknown = 0, si = 0, queued = 0;
  const seen = [];
  for (let t = FROM; t <= TO; t += MIN) {
    ticks++;
    const ws = [];
    let checked = -Infinity;
    for (const w of windows) {
      const xs = data[w.id];
      while (idx[w.id] + 1 < xs.length && xs[idx[w.id] + 1].at <= t) idx[w.id]++;
      const s = xs[idx[w.id]];
      if (s) {
        checked = Math.max(checked, s.at);
        const past = s.resetsAt !== null && s.resetsAt <= t;
        ws.push({ id: w.id, kind: w.kind, label: w.id, usedPercent: past ? 0 : s.used, threshold, leftPercent: 100 - s.used, thresholdLeft: 100 - threshold, resetsAt: s.resetsAt === null ? null : new Date(s.resetsAt).toISOString(), reset: past, windowMins: w.mins, over: false });
      }
    }
    // pace-stale: a reading older than 60 minutes reads unknown (no pace), as src/pace/read.ts does through readProvider.
    const fresh = t - checked <= DEFAULT_SETTINGS.staleMs;
    const reading = { instanceId: provider, roles: [], models: [], verdict: fresh ? "ok" : "unknown", reason: fresh ? null : "stale", checkedAt: Number.isFinite(checked) ? new Date(checked).toISOString() : null, windows: fresh ? ws : [], pauseWindow: null, resumeAt: null, blindSince: null };
    const p = W.providerPace(reading, new Date(t), DEFAULT_SETTINGS.aim, DEFAULT_SETTINGS.bands);
    if (p.gap === null) unknown++;
    bands[p.band ?? "unknown"] = (bands[p.band ?? "unknown"] ?? 0) + 1;
    const use = inUse(t);
    while (si < starts.length && starts[si] < t + MIN) {
      const s = starts[si++];
      if (s >= t && inUse(t - MIN) >= (state.slots ?? Math.max(1, use))) queued++;
    }
    const r = C.step(state, { gap: p.gap, inUse: use, readingAt: p.checkedAt === null ? null : Date.parse(p.checkedAt), paused: false, now: t }, DEFAULT_SETTINGS);
    if (r.after !== state.slots) {
      if (state.slots !== null) moves++;
      trace.push([iso(t), p.gap === null ? "" : p.gap.toFixed(1), p.band ?? "unknown", state.slots ?? "", r.after, use, r.why]);
    }
    state = r.state;
    seen.push(r.after);
  }
  const days = (TO - FROM) / 86400000;
  return {
    summary: { threshold, days: +days.toFixed(1), unknownShare: +(unknown / ticks).toFixed(3), bandShare: Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, +(v / ticks).toFixed(3)])), moves, movesPerDay: +(moves / days).toFixed(1), slots: { p50: q(seen, 0.5), p90: q(seen, 0.9), max: Math.max(...seen) }, launches: starts.length, wouldQueue: queued, wouldQueueShare: starts.length ? +(queued / starts.length).toFixed(3) : 0 },
    trace,
  };
}

const out = { from: iso(FROM), to: iso(TO), settings: DEFAULT_SETTINGS, providers: {} };
for (const provider of Object.keys(PROVIDERS)) {
  out.providers[provider] = {};
  // 90: the spike's threshold, like for like; 97: this machine's weekly threshold now (3% left, seeded from braid's BRAID.md).
  for (const threshold of [90, 97]) {
    const r = replay(provider, threshold);
    out.providers[provider][threshold] = r.summary;
    writeFileSync(new URL(`./slots-${provider}-built-${threshold}.csv`, import.meta.url), ["time,gap,band,slots_before,slots_after,in_use,why", ...r.trace.map((x) => x.join(","))].join("\n") + "\n");
  }
}
writeFileSync(new URL("./replay-built.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.providers));
