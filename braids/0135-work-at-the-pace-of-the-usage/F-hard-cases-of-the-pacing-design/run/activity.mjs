// The Claude account's activity per 10-minute bucket since 2026-12-05 23:00Z, from the trace database (read-only):
// threads with at least one call in the bucket, by role, and effective tokens by role (seeded prices). Also each thread's
// active time and effective tokens (runs per role), and an hourly fit of the weekly window's rise against the active
// slotted and unslotted threads. Usage: node run/activity.mjs  (writes run/activity-buckets.csv, prints a summary JSON)
import { writeFileSync } from "node:fs";
import { openRO, iso, q } from "./db.mjs";
const db = openRO();
const FROM = Date.parse("2026-12-05T23:00:00Z"), B = 10 * 60000;
const SLOTTED = new Set(["worker", "reviewer"]);
const calls = db.prepare(`
  SELECT c.at, c.thread, COALESCE(t.role,'unknown') role,
   (CASE WHEN c.model LIKE 'claude-opus%' OR c.model LIKE 'claude-fable%' THEN 5.0/3 WHEN c.model LIKE 'claude-sonnet%' THEN 1 WHEN c.model LIKE 'claude-haiku%' THEN 1.0/3 ELSE 1 END)
   * (input + 0.1*cache_read + 1.25*cache_write_5m + 2*cache_write_1h + 5*output) eff
  FROM calls c LEFT JOIN threads t ON t.thread=c.thread WHERE c.at >= ? AND (c.model LIKE 'claude-%') ORDER BY c.at`).all(FROM);
const now = calls.at(-1).at, N = Math.ceil((now - FROM) / B);
const buckets = Array.from({ length: N }, () => ({ act: new Map(), eff: {} }));
const threads = new Map();
for (const c of calls) {
  const b = buckets[Math.floor((c.at - FROM) / B)];
  b.act.set(c.thread, c.role);
  b.eff[c.role] = (b.eff[c.role] ?? 0) + c.eff;
  const t = threads.get(c.thread) ?? { role: c.role, first: c.at, last: c.at, eff: 0, bs: new Set() };
  t.last = c.at; t.eff += c.eff; t.bs.add(Math.floor((c.at - FROM) / B)); threads.set(c.thread, t);
}
// The weekly window's reading per bucket: the last snapshot at or before the bucket's end (as the controller would see it).
const snaps = db.prepare("SELECT at, used_pct u, resets_at r FROM limits WHERE provider='Claude_Everix' AND window='seven_day' ORDER BY at").all();
let si = -1;
const lines = ["bucket,slotted,unslotted,workers,reviewers,coordinators,pms,others,eff_slotted_M,eff_unslotted_M,used_pct,reading_age_min"];
const series = [];
for (let i = 0; i < N; i++) {
  const end = FROM + (i + 1) * B;
  while (si + 1 < snaps.length && snaps[si + 1].at <= end) si++;
  const roles = [...buckets[i].act.values()];
  const cnt = (r) => roles.filter((x) => x === r).length;
  const slotted = roles.filter((r) => SLOTTED.has(r)).length;
  const effS = Object.entries(buckets[i].eff).filter(([r]) => SLOTTED.has(r)).reduce((s, [, v]) => s + v, 0);
  const effU = Object.entries(buckets[i].eff).filter(([r]) => !SLOTTED.has(r)).reduce((s, [, v]) => s + v, 0);
  const s = si >= 0 ? snaps[si] : null;
  const row = { t: FROM + i * B, slotted, unslotted: roles.length - slotted, effS, effU, used: s?.u ?? null, r: s?.r ?? null, age: s ? (end - s.at) / 60000 : null };
  series.push(row);
  lines.push([iso(row.t), slotted, row.unslotted, cnt("worker"), cnt("reviewer"), cnt("coordinator"), cnt("pm"), roles.length - slotted - cnt("coordinator") - cnt("pm"), (effS / 1e6).toFixed(2), (effU / 1e6).toFixed(2), row.used ?? "", row.age?.toFixed(0) ?? ""].join(","));
}
writeFileSync(new URL("./activity-buckets.csv", import.meta.url), lines.join("\n") + "\n");
// Runs per role: active buckets (10 min each) and effective tokens per thread.
const runs = {};
for (const t of threads.values()) (runs[t.role] ??= []).push(t);
const runStats = Object.fromEntries(Object.entries(runs).map(([r, ts]) => [r, {
  threads: ts.length,
  activeHours: { p50: +(q(ts.map((t) => t.bs.size), .5) / 6).toFixed(1), p90: +(q(ts.map((t) => t.bs.size), .9) / 6).toFixed(1), max: +(Math.max(...ts.map((t) => t.bs.size)) / 6).toFixed(1) },
  spanHours: { p50: +(q(ts.map((t) => t.last - t.first), .5) / 3.6e6).toFixed(1), p90: +(q(ts.map((t) => t.last - t.first), .9) / 3.6e6).toFixed(1) },
  effM: { p50: +(q(ts.map((t) => t.eff), .5) / 1e6).toFixed(1), p90: +(q(ts.map((t) => t.eff), .9) / 1e6).toFixed(1), max: +(Math.max(...ts.map((t) => t.eff)) / 1e6).toFixed(1) },
}]));
// Concurrency of slotted agents (per bucket).
const sl = series.map((s) => s.slotted), busy = series.filter((s) => s.slotted + s.unslotted > 0);
// Points of the weekly window per billion effective tokens, per day: the sum of the rises between consecutive snapshots
// (a fall, a reset or a drop with the same reset time adds nothing), against the day's effective tokens.
const days = new Map();
for (let i = 1; i < snaps.length; i++) { const a = snaps[i - 1], b = snaps[i]; if (b.u > a.u && Math.abs(b.r - a.r) < 3.6e6) { const d = iso(b.at).slice(0, 10); days.set(d, (days.get(d) ?? 0) + b.u - a.u); } }
const effDay = new Map();
for (const s of series) { const d = iso(s.t).slice(0, 10); const x = effDay.get(d) ?? { eff: 0, effS: 0 }; x.eff += s.effS + s.effU; x.effS += s.effS; effDay.set(d, x); }
const perDay = [...effDay].map(([d, x]) => ({ day: d, rise: days.get(d) ?? 0, effM: +(x.eff / 1e6).toFixed(0), slottedShare: +(x.effS / Math.max(1, x.eff)).toFixed(2), ptsPerBillion: x.eff > 5e7 ? +((days.get(d) ?? 0) / (x.eff / 1e9)).toFixed(1) : null }));
console.log(JSON.stringify({
  buckets: N, from: iso(FROM), to: iso(now),
  slottedConcurrency: { p50: q(sl, .5), p90: q(sl, .9), p99: q(sl, .99), max: Math.max(...sl), shareOfBucketsWithAny: +(sl.filter((x) => x > 0).length / N).toFixed(2) },
  unslottedConcurrency: { p50: q(series.map((s) => s.unslotted), .5), p90: q(series.map((s) => s.unslotted), .9), max: Math.max(...series.map((s) => s.unslotted)) },
  busyBucketsReadingAge: { buckets: busy.length, staleOver10: busy.filter((s) => s.age > 10).length, staleOver30: busy.filter((s) => s.age > 30).length, staleOver60: busy.filter((s) => s.age > 60).length },
  runStats, perDay,
}, null, 1));
