// Output equality of two builds on the same data copy, the same clock and the same item facts: the JSON of the page's four endpoints
// (Overview with and without compare, By braid inside it, drill with and without a group, Control) must be identical.
// Usage: node equal.mjs <distA> <distB> <braid-home-A> [<braid-home-B>]   (the second home lets a known bad case show: a copy with one call dropped)
import { pathToFileURL } from "node:url"; import { join } from "node:path"; import { readFileSync, existsSync, writeFileSync } from "node:fs";
const [da, db, ha, hb = ha] = process.argv.slice(2);
const L = async (d, p) => import(pathToFileURL(join(d, p)).href);
const now = new Date(2026, 11, 6, 12, 0, 0);
const items = JSON.parse(readFileSync(join(import.meta.dirname, "facts.json"), "utf8"));
const facts = { items, itemsNote: "" };
const run = async (dist, home) => {
  const m = await L(dist, "board/metrics.js");
  const out = {};
  const programmes = m.metricsView(null, 7, home, now, { facts }).programmes;
  out.programmes = programmes;
  for (const prog of [null, "all", programmes[1] ?? null]) {
    for (const days of [7, 14]) {
      for (const compare of [false, true]) {
        const v = m.metricsView(prog, days, home, now, { facts, compare });
        out[`view ${prog} ${days} ${compare}`] = v;
        for (const g of [null, v.braids[0]?.key ?? null]) { out[`drill ${prog} ${days} ${g}`] = m.metricsDrill(prog, days, g, null, home, now); }
      }
    }
  }
  out.control = m.metricsControl("base0141", home, now, facts);
  return out;
};
// A side may be a saved answers file (<dist>.json): the old build's answers take minutes. A side that is a dist folder is run, and saved when `SAVE=<file>` is set for the first.
const side = async (d, h, save) => { if (d.endsWith(".json")) { return JSON.parse(readFileSync(d, "utf8")); } const o = await run(d, h); if (save) { writeFileSync(save, JSON.stringify(o)); } return o; };
const a = await side(da, ha, process.env.SAVE_A); const b = await side(db, hb, process.env.SAVE_B);
// `itemsPending` is the one field the new build adds to the view (false once the item records are read); it is left out of the comparison.
const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "itemsPending" ? undefined : v)));
let different = 0; let compared = 0;
const diff = (x, y, path) => {
  if (JSON.stringify(x) === JSON.stringify(y)) { return; }
  if (x && y && typeof x === "object" && typeof y === "object") { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { diff(x[k], y[k], `${path}.${k}`); } return; }
  different += 1; if (different <= 8) { console.log("DIFF", path, JSON.stringify(x), "!=", JSON.stringify(y)); }
};
const sa = strip(a); const sb = strip(b);
for (const k of Object.keys(sa)) { compared += 1; diff(sa[k], sb[k], k); }
console.log(`compared ${compared} answers (${Object.keys(a).length} keys, ${JSON.stringify(a).length} bytes of JSON), ${different} differences`);
process.exitCode = different === 0 ? 0 : 1;
