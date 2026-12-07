// Times the board's in-process T3 database read (readT3Usage) on a copy. Usage: node t3read.mjs <dist> <t3 db copy>
import { pathToFileURL } from "node:url"; import { join } from "node:path";
const [dist, db] = process.argv.slice(2);
const t3 = await import(pathToFileURL(join(dist, "usage/t3db.js")).href);
for (const hours of [2, 48, 24 * 8]) { const now = new Date(); const a = performance.now(); const r = t3.readT3Usage(db, new Date(now.getTime() - hours * 3600e3), now); console.log(`since ${hours}h: ${Math.round(performance.now() - a)} ms`, "unavailable" in r ? r.unavailable : `${r.threads?.length ?? "?"} threads`); }
