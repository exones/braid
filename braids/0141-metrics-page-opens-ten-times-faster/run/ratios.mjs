// Ratios of medians per case from a results .jsonl: A, A2 (A/A), the pooled base (A+A2) and B. Usage: node ratios.mjs <file>
import { readFileSync } from "node:fs";
const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").slice(1).map((l) => JSON.parse(l)).filter((o) => o.readiness);
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const get = (labels, k) => rows.filter((r) => labels.includes(r.readiness.label)).map((r) => r.cases[k]);
for (const k of ["cold-open", "warm-open", "switch-days", "switch-prog"]) {
  const a = get(["A"], k), a2 = get(["A2"], k), b = get(["B"], k), p = get(["A", "A2"], k);
  const r = (x) => (med(x) / med(b)).toFixed(1);
  console.log(`${k}: A ${Math.round(med(a))} A2 ${Math.round(med(a2))} pooled ${Math.round(med(p))} B ${Math.round(med(b))} | A/A spread ${(Math.abs(med(a) - med(a2)) / Math.min(med(a), med(a2)) * 100).toFixed(0)}% | ratio vs A ${r(a)}x, vs A2 ${r(a2)}x, pooled ${r(p)}x | worst-case min(base)/max(B) ${(Math.min(...p) / Math.max(...b)).toFixed(1)}x`);
}
