// 0188/D: what a local SQLite cache would change against today's JSON cache files in .braid/. One fresh process per run.
// Usage: node cache.mjs prepare <copy of blob-cache.json> <scratch folder>   (makes cache.sqlite from the JSON copy, once)
//        node cache.mjs <variant> <scratch folder>   variant: json-read | sqlite-read | json-write | sqlite-write
// json-read: read and parse the whole file, then look up 200 keys (what a read run does at attach).
// sqlite-read: open the database, look up the same 200 keys. json-write: add 20 entries and rewrite the whole file through a
// temp file and a rename (what a read run does at exit). sqlite-write: insert the same 20 entries in one transaction (WAL).
// Prints one line: variant, ms (the work only, after the module load), entries.
import { readFileSync, writeFileSync, renameSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
const [mode, a, b] = process.argv.slice(2);
if (mode === "prepare") {
  const map = JSON.parse(readFileSync(a, "utf8"));
  const entries = Object.entries(map.entries ?? map);
  copyFileSync(a, join(b, "cache.json"));
  const db = new DatabaseSync(join(b, "cache.sqlite"));
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS kept (k TEXT PRIMARY KEY, v TEXT)");
  const ins = db.prepare("INSERT OR REPLACE INTO kept VALUES (?, ?)");
  db.exec("BEGIN"); for (const [k, v] of entries) ins.run(k, JSON.stringify(v)); db.exec("COMMIT");
  writeFileSync(join(b, "keys.json"), JSON.stringify(entries.filter((_, i) => i % Math.max(1, Math.floor(entries.length / 200)) === 0).slice(0, 200).map(([k]) => k)));
  console.log("prepared", entries.length, "entries");
  process.exit(0);
}
const dir = a;
const keys = JSON.parse(readFileSync(join(dir, "keys.json"), "utf8"));
const extra = Array.from({ length: 20 }, (_, i) => [`bench-${process.pid}-${i}`, "x".repeat(2000)]);
const t0 = performance.now();
let n = 0;
if (mode === "json-read" || mode === "json-write") {
  const raw = JSON.parse(readFileSync(join(dir, "cache.json"), "utf8"));
  const map = new Map(Object.entries(raw.entries ?? raw));
  if (mode === "json-read") { for (const k of keys) if (map.get(k) !== undefined) n++; }
  else {
    for (const [k, v] of extra) map.set(k, v);
    const file = join(dir, "cache-w.json"); const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(map))); renameSync(tmp, file); n = map.size;
  }
} else {
  const db = new DatabaseSync(join(dir, "cache.sqlite"));
  if (mode === "sqlite-read") { const q = db.prepare("SELECT v FROM kept WHERE k = ?"); for (const k of keys) if (q.get(k) !== undefined) n++; }
  else { const ins = db.prepare("INSERT OR REPLACE INTO kept VALUES (?, ?)"); db.exec("BEGIN"); for (const [k, v] of extra) ins.run(k, v); db.exec("COMMIT"); n = extra.length; }
  db.close();
}
console.log(`${mode}\t${(performance.now() - t0).toFixed(1)}\t${n}`);
