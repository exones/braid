// Copies the trace db (VACUUM INTO) and the T3 tables the collector reads (row by row), both over read-only connections.
const { DatabaseSync } = require("node:sqlite");
const { existsSync, rmSync } = require("node:fs");
const [, , trace, t3, outTrace, outT3] = process.argv;
for (const f of [outTrace, outT3]) if (existsSync(f)) rmSync(f);
const src = new DatabaseSync(trace, { readOnly: true, timeout: 5000 });
src.prepare("VACUUM INTO ?").run(outTrace);
src.close();
const from = new DatabaseSync(t3, { readOnly: true, timeout: 5000 });
const to = new DatabaseSync(outT3);
to.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF");
const tables = ["projection_projects", "orchestration_v2_projection_threads", "orchestration_v2_projection_runs", "orchestration_v2_projection_provider_threads", "orchestration_v2_projection_provider_turns", "orchestration_v2_projection_messages", "orchestration_v2_projection_subagents"];
from.exec("BEGIN");
for (const t of tables) {
  to.exec(from.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(t).sql);
  const cols = from.prepare(`PRAGMA table_info(${t})`).all().map((c) => `"${c.name}"`);
  const put = to.prepare(`INSERT INTO ${t} (${cols}) VALUES (${cols.map(() => "?")})`);
  to.exec("BEGIN");
  let n = 0;
  for (const row of from.prepare(`SELECT ${cols} FROM ${t}${t.endsWith("_messages") ? " WHERE role = 'user'" : ""}`).iterate()) {
    put.run(...Object.values(row));
    n++;
  }
  for (const i of from.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name=? AND sql IS NOT NULL").all(t)) to.exec(i.sql);
  to.exec("COMMIT");
  console.log(t, n);
}
