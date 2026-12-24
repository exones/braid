// Readiness table and reading behaviour per window: snapshot count, period, gaps between snapshots (T3 refresh + collector),
// resets seen, jumps between consecutive readings. Usage: node run/readiness.mjs > run/readiness.json
import { openRO, iso, q } from "./db.mjs";
const db = openRO();
const rows = db.prepare("SELECT provider, window, at, used_pct u, resets_at r FROM limits ORDER BY provider, window, at").all();
const by = new Map();
for (const x of rows) { const k = `${x.provider}/${x.window}`; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
const out = [];
for (const [k, xs] of by) {
  const gaps = [], ups = [], downs = [], resets = [], nullReset = xs.filter((x) => x.r == null).length;
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i];
    gaps.push((b.at - a.at) / 60000);
    const reset = a.r != null && b.r != null && b.r - a.r > 60 * 60000; // resetsAt moved later by over an hour: a new window
    if (reset) { resets.push({ at: iso(b.at), before: a.u, after: b.u, gapMin: Math.round((b.at - a.at) / 60000) }); continue; }
    const d = b.u - a.u;
    if (d > 0) ups.push({ d, min: (b.at - a.at) / 60000, at: b.at }); else if (d < 0) downs.push({ d, at: iso(b.at), from: a.u, to: b.u });
  }
  const g = gaps;
  const periodMin = (xs.at(-1).at - xs[0].at) / 60000;
  out.push({
    window: k, snapshots: xs.length, from: iso(xs[0].at), to: iso(xs.at(-1).at), periodDays: +(periodMin / 1440).toFixed(1),
    gapMin: { p50: +q(g, .5).toFixed(1), p90: +q(g, .9).toFixed(1), p99: +q(g, .99).toFixed(1), max: +Math.max(...g).toFixed(0) },
    gapsOver10: g.filter((x) => x > 10).length, gapsOver30: g.filter((x) => x > 30).length, gapsOver60: g.filter((x) => x > 60).length,
    minutesInGapsOver10: Math.round(g.filter((x) => x > 10).reduce((s, x) => s + x - 10, 0)), shareStale: +(g.filter((x) => x > 10).reduce((s, x) => s + x - 10, 0) / periodMin).toFixed(3),
    resets, nullReset,
    rises: ups.length, riseP50: +(q(ups.map((u) => u.d), .5) ?? 0).toFixed(1), riseP90: +(q(ups.map((u) => u.d), .9) ?? 0).toFixed(1), riseMax: +Math.max(0, ...ups.map((u) => u.d)).toFixed(1),
    falls: downs.length, fallsSample: downs.slice(0, 5),
    lastUsed: xs.at(-1).u,
  });
}
console.log(JSON.stringify(out, null, 1));
