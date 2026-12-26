// Copies the trace database and T3's database, each with one VACUUM INTO over a read-only connection (0201/G). The copy of
// T3 holds one read transaction for as long as it takes. Arguments: trace db, T3 db, the folder to write to.
const { DatabaseSync } = require("node:sqlite");
const { mkdirSync, rmSync, statSync } = require("node:fs");
const { join } = require("node:path");
const [, , trace, t3, out] = process.argv;
mkdirSync(out, { recursive: true });
for (const [from, name] of [[trace, "trace.sqlite"], [t3, "t3.sqlite"]]) {
  const to = join(out, name);
  rmSync(to, { force: true });
  const started = performance.now();
  const db = new DatabaseSync(from, { readOnly: true, timeout: 5000 });
  db.prepare("VACUUM INTO ?").run(to);
  db.close();
  console.log(`${name}: ${Math.round(statSync(to).size / 1e6)} MB in ${Math.round((performance.now() - started) / 1000)} s`);
}
