// CPU use per round, from the result files: node cpu-range.mjs <file.json>...
import { readFileSync } from "node:fs";
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(f, "utf8"));
  const c = (j.readiness ?? []).map((r) => r.cpuPercent ?? r.cpu).filter((x) => typeof x === "number").sort((a, b) => a - b);
  console.log(`${f}: ${c.length} rounds, CPU ${c[0]}-${c[c.length - 1]}%, median ${c[c.length >> 1]}%`);
}
