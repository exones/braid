import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// The price rows of schema 5 (0201/D): in new and existing databases, once, with every earlier row as it was. Temporary databases only.
type Price = { model: string; since: string; input: number; cache_read: number; cache_write_5m: number; cache_write_1h: number; output: number; reasoning: number };
const { openTrace, SCHEMA_VERSION } = (await load("../../dist/trace/db.js")) as { openTrace(path: string): DatabaseSync; SCHEMA_VERSION: number };
const { loadPrices, priceFor } = (await load("../../dist/trace/stats.js")) as { loadPrices(db: DatabaseSync): Price[]; priceFor(rows: Price[], model: string, at: number): Price | null };

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-prices-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const TABLE: (string | number)[][] = [
  ["claude-fable-5-2", "2026-11-09", 4, 0.1, 5, 8, 20, 0],
  ["claude-haiku-5-5", "2026-10-07", 0.05, 0.005, 0.0625, 0.1, 0.25, 0],
  ["claude-opus-5-5", "2026-09-22", 2, 0.1, 2.5, 4, 10, 0],
  ["claude-opus-5-6", "2026-12-21", 2, 0.1, 2.5, 4, 10, 0],
  ["claude-sonnet-5-5", "2026-09-28", 1, 0.1, 1.25, 2, 5, 0],
  ["claude-sonnet-5-5", "2026-10-07", 1, 0.05, 1.25, 2, 5, 0],
  ["claude-sonnet-5-6", "2026-12-21", 1, 0.05, 1.25, 2, 5, 0],
];
const rows = (db: DatabaseSync, where = "1"): (string | number)[][] => db.prepare(`SELECT * FROM prices WHERE ${where} ORDER BY model, since`).all().map((r) => Object.values(r) as (string | number)[]);
const NEW = "model NOT LIKE '%*'";
const OLD = "model LIKE '%*'";
const version = (db: DatabaseSync): number => Number((db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value);

/** A database as an earlier braid left it: this one's, with what came after `v` taken away. */
function old(name: string, v: number): string {
  const path = join(scratch, `${name}.sqlite`);
  openTrace(path).close();
  const raw = new DatabaseSync(path);
  raw.exec(`DELETE FROM prices WHERE ${NEW}`);
  const later = [...(v < 3 ? ["budget_used", "elapsed", "used_before", "used_after"] : []), ...(v < 4 ? ["event", "why", "speed_low", "speed_high", "forecast_low", "forecast_high"] : [])];
  for (const column of v < 2 ? [] : later) {
    raw.exec(`ALTER TABLE pace_decisions DROP COLUMN ${column}`);
  }
  raw.exec(`${v < 2 ? "DROP TABLE pace_decisions;" : ""} UPDATE meta SET value = '${v}' WHERE key = 'schema_version'`);
  raw.close();
  return path;
}

test("a new database has the table's rows beside the seeded ones", () => {
  const db = openTrace(join(scratch, "new.sqlite"));
  assert.deepEqual(rows(db, NEW), TABLE);
  assert.equal(rows(db, OLD).length, 4);
  db.close();
});

for (const v of [1, 2, 3, 4]) {
  test(`a database at schema ${v} gets the rows once, and its own rows stay as they were`, () => {
    const path = old(`v${v}`, v);
    const raw = new DatabaseSync(path);
    raw.exec("UPDATE prices SET output = 9 WHERE model = 'claude-haiku-*'"); // whatever is there, right or wrong
    const before = rows(raw);
    raw.close();
    for (let open = 0; open < 2; open++) {
      const db = openTrace(path);
      assert.equal(version(db), SCHEMA_VERSION);
      assert.deepEqual(rows(db, NEW), TABLE);
      assert.deepEqual(rows(db, OLD), before);
      db.close();
    }
  });
}

test("a row someone already added for the same model and date stays, and the others come", () => {
  const path = old("own", 4);
  const raw = new DatabaseSync(path);
  raw.exec("INSERT INTO prices VALUES ('claude-opus-5-5', '2026-09-22', 7, 7, 7, 7, 7, 7), ('claude-opus-5-5', '2026-12-01', 8, 8, 8, 8, 8, 8)");
  raw.close();
  const db = openTrace(path);
  assert.deepEqual(rows(db, "model = 'claude-opus-5-5'"), [["claude-opus-5-5", "2026-09-22", 7, 7, 7, 7, 7, 7], ["claude-opus-5-5", "2026-12-01", 8, 8, 8, 8, 8, 8]]);
  assert.deepEqual(rows(db, `${NEW} AND model <> 'claude-opus-5-5'`), TABLE.filter((r) => r[0] !== "claude-opus-5-5"));
  db.close();
});

test("a migration that fails half way leaves the old version and none of its rows; the next open does it whole", () => {
  const path = old("crash", 4);
  const raw = new DatabaseSync(path);
  raw.exec("CREATE TRIGGER stop BEFORE INSERT ON prices WHEN NEW.model = 'claude-fable-5-2' BEGIN SELECT RAISE(ABORT, 'power cut'); END");
  assert.throws(() => openTrace(path), /power cut/);
  assert.equal(version(raw), 4);
  assert.deepEqual(rows(raw, NEW), []);
  raw.exec("DROP TRIGGER stop");
  raw.close();
  const db = openTrace(path);
  assert.equal(version(db), SCHEMA_VERSION);
  assert.deepEqual(rows(db, NEW), TABLE);
  db.close();
});

test("two processes that open an old database at once both succeed, and the rows come once", async () => {
  const path = old("race", 1);
  const module = new URL("../dist/trace/db.js", import.meta.url).href;
  // Each waits until the same moment, so the two migrations meet.
  const code = `const { openTrace } = await import(${JSON.stringify(module)}); while (Date.now() < Number(process.argv[2])) {} openTrace(process.argv[1]).close();`;
  const at = String(Date.now() + 1500);
  const exits = await Promise.all([0, 1, 2].map(() => new Promise<string>((done) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code, path, at], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += String(d); });
    child.on("close", (exit) => done(`${exit}${exit === 0 ? "" : err}`));
  })));
  assert.deepEqual(exits, ["0", "0", "0"]);
  const db = openTrace(path);
  assert.deepEqual(rows(db, NEW), TABLE);
  assert.equal(rows(db).length, TABLE.length + 4);
  db.close();
});

test("a call is weighed at the price of its model on its day", () => {
  const db = openTrace(join(scratch, "new.sqlite"));
  const prices = loadPrices(db);
  const weights = (model: string, day: string) => {
    const p = priceFor(prices, model, Date.parse(`${day}T12:00:00Z`));
    return p === null ? null : [p.input, p.cache_read, p.cache_write_5m, p.cache_write_1h, p.output];
  };
  for (const [model, since, ...w] of TABLE) {
    assert.deepEqual(weights(model as string, since as string), w.slice(0, 5), `${model} on ${since}`);
  }
  assert.equal(weights("claude-sonnet-5-5", "2026-10-06")?.[1], 0.1, "the day before the cache read price fell");
  assert.equal(weights("claude-sonnet-5-5", "2026-12-25")?.[1], 0.05);
  // A model the table doesn't name keeps its family's seeded row; one nothing names is unpriced.
  assert.equal(weights("claude-opus-4-8", "2026-12-25")?.[0], 5 / 3);
  assert.equal(weights("grok-4.6", "2026-12-25"), null);
  db.close();
});
