// Times the pieces of the range read in-process. Usage: node reads.mjs <dist> <braid-home>
import { pathToFileURL } from "node:url"; import { join } from "node:path";
const [dist, home] = process.argv.slice(2);
const L = (p) => import(pathToFileURL(join(dist, p)).href);
const stats = await L("trace/stats.js"); const cal = await L("trace/calibrate.js"); const m = await L("board/metrics.js"); const cfg = await L("trace/config.js");
const { db } = stats.openReadOnly(cfg.readTrace(home).path);
const now = new Date(); const { since, until } = m.rangeOf(7, now);
const t = (k, f) => { const a = performance.now(); const r = f(); console.log(k.padEnd(34), Math.round(performance.now() - a), "ms"); return r; };
const progs = stats.programmesIn(db);
for (let i = 0; i < 2; i++) {
  const r = t("readEffective 7d, default prog", () => stats.readEffective(db, { since, until, programme: progs[0] }));
  t("readEffective 7d, all", () => stats.readEffective(db, { since, until }));
  t("calibrateAll", () => cal.calibrateAll(db));
  console.log("calls", r.calls.length);
  t("raw SQL rows 7d (no join, 8 cols)", () => db.prepare("select at, model, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning from calls where at >= ? and at < ?").all(since.getTime(), until.getTime()).length);
  t("count(*) calls", () => db.prepare("select count(*) from calls").get());
}
console.log(JSON.stringify(db.prepare("select min(at) a, max(at) b, count(*) n from limits").get()), db.prepare("select count(*) n from calls where at>=?").get(since.getTime()));
