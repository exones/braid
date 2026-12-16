// Draws the candidate cases for the sample, per class, with a fixed seed, and prints them compactly for the hand validation.
// Usage: node tools-draw.mjs <requests-dir> [class]
import { loadRequests, ev, evAt } from "./lib/records.mjs";
const rs = loadRequests({ dir: process.argv[2] });
const only = process.argv[3];
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function pick(arr, n, seed) { const r = rng(seed); const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
const toPm = rs.filter((r) => r.by === "coordinator" && r.to === "pm");
const answered = (r) => ev(r, "answered");
const cls = {
  R: toPm.filter((r) => !["action"].includes(r.kind) && (ev(r, "forwarded") ? answered(r)?.by === "user" : answered(r)?.by === "pm")),
  O: rs.filter((r) => r.kind !== "plan" && r.options?.length && answered(r)?.by === "pm" && answered(r).reason),
  S: rs.filter((r) => r.key),
  P: rs.filter((r) => r.kind === "plan" && answered(r)),
  V: rs.filter((r) => answered(r)?.reason && /(cheap|expensive|hard|easy|costly)[^.]{0,20}revers|revers/i.test(answered(r).reason)),
};
const n = { R: 38, O: 30, S: 30, P: 16, V: 13 };
const out = {};
for (const [k, pool] of Object.entries(cls)) {
  let chosen;
  if (k === "R") { // stratify by routing label and kind
    const groups = {};
    for (const r of pool) { const g = (ev(r, "forwarded") ? "user" : "pm") + ":" + r.kind; (groups[g] ||= []).push(r); }
    chosen = []; const gs = Object.keys(groups); const per = Math.ceil(n.R / gs.length);
    for (const g of gs) chosen.push(...pick(groups[g], Math.min(per, groups[g].length, Math.max(3, Math.round((n.R * groups[g].length) / pool.length)+1)), 7));
  } else if (k === "S") {
    const groups = {}; for (const r of pool) (groups[r.key] ||= []).push(r);
    chosen = []; for (const g of Object.keys(groups)) chosen.push(...pick(groups[g], Math.min(groups[g].length, Math.ceil((n.S * groups[g].length) / pool.length) + (groups[g].length < 5 ? 1 : 0)), 11));
  } else chosen = pick(pool, n[k], 13);
  out[k] = { pool: pool.length, chosen: chosen.sort((a, b) => a.code.localeCompare(b.code)) };
}
for (const [k, v] of Object.entries(out)) {
  console.error(k, "pool", v.pool, "chosen", v.chosen.length);
  if (only && only !== k) continue;
  for (const r of v.chosen) {
    const a = answered(r), f = ev(r, "forwarded");
    console.log(`### ${k} ${r.code} item=${r.item} ${r.kind} ${r.by}->${r.to} key=${r.key ?? "-"} ${r.events[0].at.slice(0, 16)}`);
    console.log(`T: ${r.text}`);
    console.log(`C: ${(r.context || "").replace(/\s+/g, " ").slice(0, k === "S" ? 420 : k === "O" ? 380 : 520)}`);
    if (r.options?.length) console.log(`O: ${r.options.map((o, i) => String.fromCharCode(65 + i) + "=" + o).join(" | ")}`);
    if (f) console.log(`F(pm): ${(f.text || "").replace(/\s+/g, " ").slice(0, 300)}`);
    if (a) console.log(`A(${a.by}): ${(a.text || "").replace(/\s+/g, " ").slice(0, 220)}${a.reason ? " R: " + a.reason.replace(/\s+/g, " ").slice(0, 260) : ""}`);
  }
}
