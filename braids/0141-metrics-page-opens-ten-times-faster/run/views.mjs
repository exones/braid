// Times metricsView in-process for several parameter sets, item facts given (not part of it). Usage: node views.mjs <dist> <braid-home>
import { pathToFileURL } from "node:url"; import { join } from "node:path";
const [dist, home] = process.argv.slice(2);
const m = await import(pathToFileURL(join(dist, "board/metrics.js")).href);
const p = await import(pathToFileURL(join(dist, "board/metrics-page.js")).href);
let facts = p.itemFacts(Date.now(), process.cwd());
for (let i = 0; i < 200 && facts.pending === true; i++) { await new Promise((r) => setTimeout(r, 50)); facts = p.itemFacts(Date.now(), process.cwd()); }
const now = new Date();
for (const [prog, days, compare] of [[null, 7, false], [null, 14, false], ["all", 14, false], [null, 7, true], ["all", 7, false], [null, 7, false]]) {
  const a = performance.now();
  m.metricsView(prog, days, home, now, { compare, facts });
  console.log(`${prog ?? "default"} days=${days} compare=${compare}: ${Math.round(performance.now() - a)} ms`);
}
