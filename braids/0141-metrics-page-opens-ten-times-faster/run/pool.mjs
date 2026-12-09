// Pools all runs of the given labels: median, min-max, n per case. Usage: node pool.mjs <label,label> <file>...
import { readFileSync } from "node:fs";
const [labels, ...files] = process.argv.slice(2); const want = labels.split(",");
const rows = files.flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((o) => o.readiness && want.includes(o.readiness.label)));
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
for (const k of ["cold-open", "warm-open", "switch-days", "switch-prog"]) { const v = rows.map((r) => r.cases[k]); console.log(`${k}: n=${v.length} median ${Math.round(med(v))} ms range ${Math.round(Math.min(...v))}-${Math.round(Math.max(...v))}`); }
for (const k of ["metrics7", "metrics7compare", "drill7", "control"]) { const v = rows.map((r) => r.server[k].ms); console.log(`server ${k}: n=${v.length} median ${Math.round(med(v))} ms range ${Math.min(...v)}-${Math.max(...v)}`); }
