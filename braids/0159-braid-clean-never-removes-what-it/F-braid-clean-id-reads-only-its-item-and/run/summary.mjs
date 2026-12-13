// node summary.mjs <runs.jsonl> : median, range and run count per variant, longest gap, B/A ratios.
import { readFileSync } from "node:fs";
const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l));
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const by = {}; for (const r of rows) (by[r.variant] ??= []).push(r);
const out = {};
for (const [v, rs] of Object.entries(by)) {
  const w = rs.map((r) => r.wallS), g = rs.map((r) => r.longestGapS);
  out[v] = { n: rs.length, median: med(w), min: Math.min(...w), max: Math.max(...w), gapMedian: med(g), gapMin: Math.min(...g), gapMax: Math.max(...g), distinctOutputs: new Set(rows.filter((x) => x.variant === v || true).map((x) => x.outHash)).size, loadMax: Math.max(...rs.map((r) => Number(r.cpuLoadAndFreeGbBefore.split(" ")[0]))) };
  console.log(v, JSON.stringify(out[v]));
}
if (out.A && out.B) console.log("B/A", (out.B.median / out.A.median).toFixed(2), "B/A2", out.A2 ? (out.B.median / out.A2.median).toFixed(2) : "-", "A/A spread %", out.A2 ? (Math.abs(out.A.median - out.A2.median) / Math.min(out.A.median, out.A2.median) * 100).toFixed(1) : "-");
