// metricsView n times with the same parameters, to see the steady state. Usage: node repeat.mjs <dist> <braid-home> [n]
import { pathToFileURL } from "node:url"; import { join } from "node:path";
const [dist, home, n = "8"] = process.argv.slice(2);
const m = await import(pathToFileURL(join(dist, "board/metrics.js")).href);
const p = await import(pathToFileURL(join(dist, "board/metrics-page.js")).href);
const cal = await import(pathToFileURL(join(dist, "trace/calibrate.js")).href);
let facts = p.itemFacts(Date.now(), process.cwd());
for (let i = 0; i < 200 && facts.pending === true; i++) { await new Promise((r) => setTimeout(r, 50)); facts = p.itemFacts(Date.now(), process.cwd()); }
const out = [];
for (let i = 0; i < Number(n); i++) { const a = performance.now(); m.metricsView(null, 7, home, new Date(), { facts }); out.push(Math.round(performance.now() - a)); }
console.log(out.join(" "), "ms");
