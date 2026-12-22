// Band changes per day and which window sets the provider's gap (the tighter-window rule), per provider, over the recorded
// snapshots at each snapshot time (fresh readings only). Read-only. Usage: node run/bands.mjs > run/bands.json
import { openRO, iso } from "./db.mjs";
import { gapOf, band } from "./controller.mjs";
import { PROVIDERS } from "./replay.mjs";
const db = openRO();
const FROM = Date.parse("2026-12-05T23:00:00Z");
const TH = { weekly: 90, session: 90 };
const out = {};
for (const [p, windows] of Object.entries(PROVIDERS)) {
  const st = db.prepare("SELECT at, used_pct used, resets_at resetsAt FROM limits WHERE provider = ? AND window = ? AND at >= ? ORDER BY at");
  const per = windows.map((w) => new Map(st.all(p, w.id, FROM).map((s) => [s.at, s])));
  const times = [...per[0].keys()];
  let flips = 0, last = null, bigSteps = 0;
  const setter = {}, gaps = [];
  let prevGap = null;
  for (const t of times) {
    const gs = windows.map((w, i) => { const s = per[i].get(t); return s ? { id: w.id, g: gapOf({ used: s.used, resetsAt: s.resetsAt, mins: w.mins, threshold: TH[w.kind] }, t) } : null; }).filter((x) => x && x.g != null);
    if (!gs.length) continue;
    const min = gs.reduce((a, b) => (b.g < a.g ? b : a));
    setter[min.id] = (setter[min.id] ?? 0) + 1;
    const b = band(min.g);
    if (last != null && b !== last) flips++;
    if (prevGap != null && Math.abs(min.g - prevGap) >= 10) bigSteps++;
    prevGap = min.g;
    last = b;
    gaps.push(min.g);
  }
  const days = (times.at(-1) - times[0]) / 86400000;
  out[p] = { readings: times.length, bandChangesPerDay: +(flips / days).toFixed(1), stepsOf10PointsOrMore: bigSteps, windowSettingTheGap: setter, gapMin: +Math.min(...gaps).toFixed(1), gapMax: +Math.max(...gaps).toFixed(1), last: iso(times.at(-1)) };
}
console.log(JSON.stringify(out, null, 1));
