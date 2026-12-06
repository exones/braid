// Builds the isolated temp home of the measurement: a consistent copy of the real trace database (read-only open, VACUUM INTO),
// a trace.json that points to it, and the facts of the copy. Usage: node prepare-home.mjs <temp-home> [<source-trace.sqlite>]
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync, statSync, existsSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const [home, source = join(homedir(), ".braid", "trace.sqlite")] = process.argv.slice(2);
if (home === undefined) { throw new Error("usage: prepare-home.mjs <temp-home> [<source>]"); }
const dir = join(home, ".braid");
mkdirSync(dir, { recursive: true });
const target = join(dir, "trace.sqlite");
if (existsSync(target)) { rmSync(target); }
const src = new DatabaseSync(source, { readOnly: true });
src.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
src.close();
writeFileSync(join(dir, "trace.json"), JSON.stringify({ enabled: true, path: target, keepDays: 180, since: "2026-12-05T22:52:49.614Z" }, null, 2));
const db = new DatabaseSync(target, { readOnly: true });
const one = (sql) => db.prepare(sql).get();
const facts = { target, bytes: statSync(target).size, calls: one("select count(*) n, min(at) first, max(at) last from calls"), threads: one("select count(*) n from threads"), tables: db.prepare("select name from sqlite_master where type in ('table','index') order by name").all().map((r) => r.name) };
db.close();
console.log(JSON.stringify(facts, null, 1));
