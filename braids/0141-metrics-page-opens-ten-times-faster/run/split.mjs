// Server-side split of one /api/metrics request, by calling the exported pieces of the build in dist/ in the order metricsView does.
// Usage: node split.mjs <dist-dir> <home>   (HOME etc. must already point at the temp home). Prints one JSON line of milliseconds.
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const [dist, home, compareArg = "0", daysArg = "7"] = process.argv.slice(2);
const load = (p) => import(pathToFileURL(join(dist, p)).href);
const stats = await load("trace/stats.js");
const page = await load("board/metrics-page.js");
const metrics = await load("board/metrics.js");
const cal = await load("trace/calibrate.js");
const cfg = await load("trace/config.js");
const t = {};
const time = (k, f) => { const a = performance.now(); const r = f(); t[k] = (t[k] ?? 0) + performance.now() - a; return r; };
const now = new Date();
const days = Number(daysArg);
const { since, until } = metrics.rangeOf(days, now);
const config = cfg.readTrace(home);
const opened = time("open", () => stats.openReadOnly(config.path));
const db = opened.db;
stats.sharingReads(() => {
  const programmes = time("programmes", () => stats.programmesIn(db));
  const chosen = programmes[0] ?? null;
  const providers = time("providers", () => page.providersIn(db));
  const q = { since, until, programme: chosen ?? undefined, provider: undefined };
  time("dailyByRole", () => stats.dailyByRole(db, q));
  const facts = time("itemFacts", () => page.itemFacts(now.getTime(), process.cwd()));
  time("readEffective(range)", () => stats.readEffective(db, q));
  time("calibrateAll", () => cal.calibrateAll(db));
  const prev = compareArg === "1" ? { ...q, since: new Date(since.getFullYear(), since.getMonth(), since.getDate() - days), until: since } : null;
  time("tilesOf(total)", () => page.tilesOf(db, q, facts, now, prev));
  time("markersOf", () => page.markersOf(db, q));
  time("braidRows", () => page.braidRows(db, q, facts, now));
});
db.close();
// whole request through the public function, then the serialisation
const a = performance.now();
const view = metrics.metricsView(null, days, home, now, { compare: compareArg === "1", facts: page.itemFacts(now.getTime(), process.cwd()) });
t["metricsView(total, facts cached)"] = performance.now() - a;
const b = performance.now();
const json = JSON.stringify(view);
t["JSON.stringify"] = performance.now() - b;
t["json bytes"] = json.length;
for (const k of Object.keys(t)) { t[k] = Math.round(t[k] * 10) / 10; }
console.log(JSON.stringify(t));
