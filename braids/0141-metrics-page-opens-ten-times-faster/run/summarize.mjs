// Per-case median and range per variant from one or more results .jsonl files. Usage: node summarize.mjs <file>...
import { readFileSync } from "node:fs";
const rows = []; 
for (const f of process.argv.slice(2)) { for (const l of readFileSync(f, "utf8").trim().split("\n").slice(1)) { const o = JSON.parse(l); if (o.failed) { console.log("FAILED", o.failed, o.stderr.replace(/\s+/g, " ").slice(0, 160)); continue; } if (o.readiness) { rows.push(o); } } }
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n === 0 ? NaN : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const labels = [...new Set(rows.map((r) => r.readiness.label))];
const keys = ["cold-open", "warm-open", "switch-days", "switch-prog"];
const srv = ["metrics7", "metrics7compare", "drill7", "control"];
for (const l of labels) {
  const rs = rows.filter((r) => r.readiness.label === l);
  console.log(`${l} (${rs.length} runs, load before ${rs.map((r) => r.readiness.cpuLoadBefore).join("/")}%)`);
  for (const k of keys) { const v = rs.map((r) => r.cases[k]); console.log(`  ${k.padEnd(12)} median ${Math.round(med(v))} ms  range ${Math.round(Math.min(...v))}-${Math.round(Math.max(...v))}  runs ${v.map(Math.round).join(", ")}`); }
  for (const k of srv) { const v = rs.map((r) => r.server[k]?.ms); console.log(`  server ${k.padEnd(16)} median ${Math.round(med(v))} ms  range ${Math.min(...v)}-${Math.max(...v)}`); }
}
