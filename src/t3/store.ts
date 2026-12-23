// T3's local database, read-only (0083, 0088/E; 0088/D reads it the same way): for the facts T3's interfaces don't give, such as
// the subagents of a deleted thread, which its lists hide. The file is opened read-only, only `SELECT`s run, and nothing is
// guessed: a missing or locked file, or a table or column that changed, gives `{ unavailable: <why> }`. It is T3's private
// layout, so a T3 update can change it.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { t3Home } from "../braids/limits.js";

/** The reader waits this long for a lock; it runs on the board's own thread, so not long. */
const BUSY_MS = 500;

/** T3's database: `BRAID_T3_DB` (as `braid usage` reads it), else `<T3CODE_HOME or ~/.t3>/userdata/statev2.sqlite`. */
export function t3StorePath(env: NodeJS.ProcessEnv = process.env): string {
  const set = env["BRAID_T3_DB"];
  return set !== undefined && set !== "" ? set : join(t3Home(env), "userdata", "statev2.sqlite");
}

export type Row = Readonly<Record<string, unknown>>;
/** Runs one `SELECT` with its parameters; any other statement throws. */
export type Select = (sql: string, ...params: readonly string[]) => readonly Row[];
export type StoreRead<T> = { readonly value: T } | { readonly unavailable: string };

/** Reads the store with `read`, once every table and column it names in `tables` is there; one written `name!` must also be declared NOT NULL. Never throws. */
export function readT3Store<T>(path: string, tables: Readonly<Record<string, readonly string[]>>, read: (select: Select) => T): StoreRead<T> {
  if (!existsSync(path)) {
    return { unavailable: `there is no T3 database at ${path}` };
  }
  let db: DatabaseSync | null = null;
  try {
    const open = new DatabaseSync(path, { readOnly: true, timeout: BUSY_MS });
    db = open;
    const select: Select = (sql, ...params) => {
      if (!/^\s*SELECT\b/i.test(sql)) {
        throw new Error("only SELECT runs on T3's database");
      }
      return open.prepare(sql).all(...params) as Row[];
    };
    for (const [table, columns] of Object.entries(tables)) {
      const have = new Map(select('SELECT name, "notnull" AS required FROM pragma_table_info(?)', table).map((r) => [r["name"], r["required"]]));
      if (have.size === 0) {
        return { unavailable: `T3's database has no table ${table}` };
      }
      const missing = columns.map((c) => c.replace("!", "")).find((c) => !have.has(c));
      if (missing !== undefined) {
        return { unavailable: `T3's table ${table} has no column ${missing}` };
      }
      const loose = columns.find((c) => c.endsWith("!") && have.get(c.slice(0, -1)) !== 1);
      if (loose !== undefined) {
        return { unavailable: `T3's table ${table} may have no value in column ${loose.slice(0, -1)}` };
      }
    }
    return { value: read(select) };
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { unavailable: `T3's database can't be read (${why.split("\n")[0]})` };
  } finally {
    try {
      db?.close();
    } catch {
      // Nothing to do: the handle is going away.
    }
  }
}
