// Preload (node --require): times every write transaction of the process by the code that began it, and every single write
// statement outside one that takes 20 ms or more. Writes the list to $TXLOG when the process ends.
const sqlite = require("node:sqlite");
const { existsSync, readFileSync, writeFileSync } = require("node:fs");
const log = [];
const open = new WeakMap();
const where = () =>
  new Error().stack
    .split("\n")
    .map((l) => /at (?:(\S+) )?.*[\\/]dist[\\/](trace|commands|usage|braids)[\\/]([\w-]+)\.js:(\d+)/.exec(l))
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => `${m[3]}:${m[4]}`)
    .join("<") || "?";
const exec = sqlite.DatabaseSync.prototype.exec;
sqlite.DatabaseSync.prototype.exec = function (sql) {
  const out = exec.call(this, sql);
  if (/^\s*BEGIN IMMEDIATE/i.test(sql)) open.set(this, { at: performance.now(), by: where() });
  else if (/^\s*(COMMIT|ROLLBACK)/i.test(sql) && open.has(this)) {
    const t = open.get(this);
    open.delete(this);
    log.push({ by: t.by, ms: performance.now() - t.at });
  }
  return out;
};
const run = sqlite.StatementSync.prototype.run;
sqlite.StatementSync.prototype.run = function (...args) {
  const at = performance.now();
  const out = run.apply(this, args);
  const ms = performance.now() - at;
  if (ms >= 20) log.push({ by: `statement ${where()}`, ms });
  return out;
};
// The collector's search of T3's messages for the text that carries a request takes minutes on a large copy and holds no lock.
// $T3CACHE keeps its answers: the same query on the same copy, so both builds get the same rows.
const all = sqlite.StatementSync.prototype.all;
const cacheFile = process.env.T3CACHE;
const cache = new Map(cacheFile && existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : []);
let added = false;
sqlite.StatementSync.prototype.all = function (...args) {
  if (!cacheFile || !this.sourceSQL.includes("payload_json LIKE ?")) return all.apply(this, args);
  const key = JSON.stringify(args);
  if (!cache.has(key)) {
    cache.set(key, all.apply(this, args));
    added = true;
  }
  return cache.get(key);
};
process.on("exit", () => {
  if (added) writeFileSync(cacheFile, JSON.stringify([...cache]));
  if (process.env.TXLOG) writeFileSync(process.env.TXLOG, JSON.stringify(log));
});
