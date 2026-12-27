// The trace database (0132): one local SQLite file per user, opened only when tracing is on. The whole schema is created
// here at once (version 1), so later strands fill tables rather than change the format; a later change is a numbered
// migration (`MIGRATIONS`): each only adds, and changes nothing earlier (2: the pace's decision log, 0135; 5: price rows, 0201/D). Every column holds a number, an id, a title, a role or a label: never prompt or message text, file contents,
// tool inputs or outputs (the privacy rule; `ALLOWED_COLUMNS` is checked by a test).
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const SCHEMA_VERSION = 5;
export const BUSY_MS = 5_000;

export class TraceError extends Error {}

/** Each table and its columns. A text column here holds only ids, titles, roles, model names or labels. */
export const ALLOWED_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  meta: ["key", "value"],
  threads: ["thread", "sessions", "project", "programme", "braid", "strand", "role", "provider", "model", "settings", "title", "tied", "first_seen", "last_seen"],
  calls: ["id", "source", "granularity", "session", "agent", "thread", "project", "model", "at", "input", "cache_read", "cache_write_5m", "cache_write_1h", "output", "reasoning", "context", "gap_ms", "backfilled"],
  events: ["id", "at", "project", "programme", "braid", "strand", "kind", "actor_thread", "duration_ms", "exit_code"],
  messages: ["id", "at", "project", "braid", "strand", "sender_thread", "sender_role", "receiver_thread", "receiver_role", "channel", "kind", "length", "woken_calls", "woken_input", "woken_cache_read", "woken_cache_write_5m", "woken_cache_write_1h", "woken_output", "woken_reasoning", "run_end"],
  limits: ["id", "at", "provider", "window", "used_pct", "resets_at"],
  prices: ["model", "since", "input", "cache_read", "cache_write_5m", "cache_write_1h", "output", "reasoning"],
  cursors: ["file", "session", "agent", "project", "size", "offset", "head", "title", "hint", "role"],
  pace_decisions: ["id", "at", "provider", "window", "gap", "band", "slots_before", "slots_after", "in_use", "kind", "project", "braid", "strand", "role", "thread", "stage", "rank", "wait_ms", "budget_used", "elapsed", "used_before", "used_after", "event", "why", "speed_low", "speed_high", "forecast_low", "forecast_high"],
};

/** The kinds the pace's log was made with (0135/A); since version 4 `event` says what a row is, and `kind` holds one of these (its CHECK stays). */
export const PACE_KINDS = ["move", "start", "resume", "granted", "would-queue", "queued", "reserved", "expired", "seen-working", "asker-idle", "child-recorded", "reading-drop", "in-use-unknown", "no-board", "unreadable", "served-by-age"] as const;

/**
 * The price rows of migration 5 (0201/D): each model's list prices relative to Sonnet 5.5's uncached input ($2 per million tokens = 1),
 * from the day they came into force (`braids/0201-*` `D-*` `sources.md`): input, cache read, 5 m write, 1 h write, output. Haiku 5.5's
 * are those for prompts up to 100,000 tokens. Never edit a row: a changed price is a new row in a later migration.
 */
export const PRICES_5: readonly (readonly [model: string, since: string, input: number, cacheRead: number, write5m: number, write1h: number, output: number])[] = [
  ["claude-opus-5-5", "2026-09-22", 2, 0.1, 2.5, 4, 10],
  ["claude-opus-5-6", "2026-12-21", 2, 0.1, 2.5, 4, 10],
  ["claude-sonnet-5-5", "2026-09-28", 1, 0.1, 1.25, 2, 5],
  ["claude-sonnet-5-5", "2026-10-07", 1, 0.05, 1.25, 2, 5],
  ["claude-sonnet-5-6", "2026-12-21", 1, 0.05, 1.25, 2, 5],
  ["claude-haiku-5-5", "2026-10-07", 0.05, 0.005, 0.0625, 0.1, 0.25],
  ["claude-fable-5-2", "2026-11-09", 4, 0.1, 5, 8, 20],
];

/**
 * The numbered migrations after version 1, by the version they bring the database to. Each only adds: a table, an index, a column, a row.
 * 2 (0135, decided by the user 2026-12-05): the pace's decision log, one row per slot move and per launch verdict.
 * 3 (0135/B): the numbers the board's decision lines print (all nullable): the deciding window's budget used and time gone, and a
 * reading drop's used share before and after.
 * 4 (0135/C): what a row is (`event`), why, and the speed and forecast it was decided on. `slots_before`, `slots_after` and `in_use`
 * hold the places before, after and taken.
 * 5 (0201/D): `PRICES_5`; a row someone already added for the same model and date stays. A new database gets them here too.
 */
export const MIGRATIONS: Readonly<Record<number, string>> = {
  2: `
CREATE TABLE pace_decisions (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, provider TEXT NOT NULL, window TEXT, gap REAL, band TEXT
    CHECK (band IS NULL OR band IN ('wildly-under', 'under', 'on', 'over', 'considerably-over')),
  slots_before INTEGER, slots_after INTEGER, in_use INTEGER,
  kind TEXT NOT NULL CHECK (kind IN (${PACE_KINDS.map((k) => `'${k}'`).join(", ")})),
  project TEXT, braid TEXT, strand TEXT, role TEXT, thread TEXT, stage TEXT, rank INTEGER, wait_ms INTEGER
);
CREATE INDEX pace_decisions_at ON pace_decisions (at);
`,
  3: `
ALTER TABLE pace_decisions ADD COLUMN budget_used REAL;
ALTER TABLE pace_decisions ADD COLUMN elapsed REAL;
ALTER TABLE pace_decisions ADD COLUMN used_before REAL;
ALTER TABLE pace_decisions ADD COLUMN used_after REAL;
`,
  4: `
ALTER TABLE pace_decisions ADD COLUMN event TEXT;
ALTER TABLE pace_decisions ADD COLUMN why TEXT;
ALTER TABLE pace_decisions ADD COLUMN speed_low REAL;
ALTER TABLE pace_decisions ADD COLUMN speed_high REAL;
ALTER TABLE pace_decisions ADD COLUMN forecast_low REAL;
ALTER TABLE pace_decisions ADD COLUMN forecast_high REAL;
`,
  5: `
INSERT INTO prices (model, since, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning) VALUES
${PRICES_5.map(([model, since, ...weights]) => `  ('${model}', '${since}', ${weights.join(", ")}, 0)`).join(",\n")}
ON CONFLICT (model, since) DO NOTHING;
`,
};

// Times are milliseconds since the epoch (INTEGER); token counts INTEGER.
const SCHEMA = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE threads (
  thread TEXT PRIMARY KEY, sessions TEXT, project TEXT, programme TEXT, braid TEXT, strand TEXT, role TEXT NOT NULL DEFAULT 'unknown',
  provider TEXT, model TEXT, settings TEXT, title TEXT, tied TEXT NOT NULL CHECK (tied IN ('launch', 'title', 'inferred')),
  first_seen INTEGER, last_seen INTEGER
);
CREATE TABLE calls (
  id TEXT PRIMARY KEY, source TEXT NOT NULL, granularity TEXT NOT NULL CHECK (granularity IN ('call', 'turn')), session TEXT, agent TEXT,
  thread TEXT, project TEXT, model TEXT, at INTEGER NOT NULL, input INTEGER NOT NULL DEFAULT 0, cache_read INTEGER NOT NULL DEFAULT 0,
  cache_write_5m INTEGER NOT NULL DEFAULT 0, cache_write_1h INTEGER NOT NULL DEFAULT 0, output INTEGER NOT NULL DEFAULT 0,
  reasoning INTEGER NOT NULL DEFAULT 0, context INTEGER NOT NULL DEFAULT 0, gap_ms INTEGER, backfilled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX calls_at ON calls (at);
CREATE INDEX calls_session ON calls (session, agent, at);
CREATE INDEX calls_thread ON calls (thread, at);
CREATE TABLE events (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, project TEXT, programme TEXT, braid TEXT, strand TEXT, kind TEXT NOT NULL,
  actor_thread TEXT, duration_ms INTEGER, exit_code INTEGER
);
CREATE INDEX events_at ON events (at);
CREATE TABLE messages (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, project TEXT, braid TEXT, strand TEXT, sender_thread TEXT, sender_role TEXT,
  receiver_thread TEXT, receiver_role TEXT, channel TEXT CHECK (channel IN ('t3', 'request')),
  kind TEXT CHECK (kind IN ('ask', 'answer', 'report', 'hold-go', 'nudge', 'handoff', 'other')), length INTEGER,
  woken_calls INTEGER, woken_input INTEGER, woken_cache_read INTEGER, woken_cache_write_5m INTEGER, woken_cache_write_1h INTEGER,
  woken_output INTEGER, woken_reasoning INTEGER, run_end INTEGER
);
CREATE INDEX messages_at ON messages (at);
CREATE TABLE limits (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, provider TEXT NOT NULL, window TEXT NOT NULL, used_pct REAL, resets_at INTEGER);
CREATE INDEX limits_at ON limits (at);
CREATE TABLE prices (
  model TEXT NOT NULL, since TEXT NOT NULL, input REAL NOT NULL, cache_read REAL NOT NULL, cache_write_5m REAL NOT NULL,
  cache_write_1h REAL NOT NULL, output REAL NOT NULL, reasoning REAL NOT NULL, PRIMARY KEY (model, since)
);
CREATE TABLE cursors (
  file TEXT PRIMARY KEY, session TEXT NOT NULL, agent TEXT, project TEXT, size INTEGER NOT NULL, offset INTEGER NOT NULL, head TEXT,
  title TEXT, hint TEXT, role TEXT
);
`;

/**
 * The seeded prices (0132/B): weights per kind of token, relative to Sonnet's uncached input (1), so effective usage is
 * comparable across models. Within a family: cache read 0.1, 5 m write 1.25, 1 h write 2, output 5 times its input. Family
 * scale (input): Opus and Fable 5/3, Sonnet 1, Haiku 1/3 (list-price ratios; Fable is assumed to price as Opus). Claude's
 * thinking is billed as output and already inside `output`, so `reasoning` weighs 0. A `model` ending in `*` is a prefix.
 * A changed price is a new row with a later `since`, never an edit of a row. They hold for models `PRICES_5` doesn't name.
 */
const family = (model: string, scale: number) => ({
  model,
  since: "2026-01-01",
  input: scale,
  cache_read: scale * 0.1,
  cache_write_5m: scale * 1.25,
  cache_write_1h: scale * 2,
  output: scale * 5,
  reasoning: 0,
});
export const SEED_PRICES = [family("claude-opus-*", 5 / 3), family("claude-sonnet-*", 1), family("claude-haiku-*", 1 / 3), family("claude-fable-*", 5 / 3)];

/** The schema version a database says it has; 0 for a new, empty file. */
function versionOf(db: DatabaseSync): number {
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  if (has === undefined) {
    return 0;
  }
  const row = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value?: string } | undefined;
  return Number(row?.value ?? 0);
}

/**
 * Opens (creating when needed) the trace database at `path`: WAL, a busy timeout, and the schema. Throws TraceError for a
 * database a newer braid wrote (it is never written then).
 */
export function openTrace(path: string, now: Date = new Date()): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: BUSY_MS });
  try {
    // The version first: a database a newer braid wrote is not touched, not even its journal mode.
    let version = versionOf(db);
    if (version > SCHEMA_VERSION) {
      throw new TraceError(`the trace database ${path} has schema version ${version}, newer than this braid's ${SCHEMA_VERSION}; it is left as it is: update braid, or turn tracing on with another --path`);
    }
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
    if (version === 0) {
      db.exec("BEGIN IMMEDIATE");
      try {
        // Another process may have created it while this one waited for the lock.
        version = versionOf(db);
        if (version === 0) {
          db.exec(SCHEMA);
          db.prepare("INSERT INTO meta (key, value) VALUES ('schema_version', '1'), ('created', ?)").run(now.toISOString());
          const price = db.prepare("INSERT INTO prices (model, since, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
          for (const p of SEED_PRICES) {
            price.run(p.model, p.since, p.input, p.cache_read, p.cache_write_5m, p.cache_write_1h, p.output, p.reasoning);
          }
        }
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      version = versionOf(db);
    }
    migrate(db, version);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/** The database for reading only: null when there is none, or when its schema is older than `from` or newer than this braid's. Never creates or migrates. */
export function readTrace(path: string, from: number): DatabaseSync | null {
  if (!existsSync(path)) {
    return null;
  }
  const db = new DatabaseSync(path, { readOnly: true, timeout: BUSY_MS });
  try {
    const version = versionOf(db);
    if (version < from || version > SCHEMA_VERSION) {
      db.close();
      return null;
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/** Brings a database at `from` to `SCHEMA_VERSION`, one migration per transaction; another process may have run one meanwhile. */
function migrate(db: DatabaseSync, from: number): void {
  for (let v = from + 1; v <= SCHEMA_VERSION; v++) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (versionOf(db) < v) {
        db.exec(MIGRATIONS[v] ?? "");
        db.prepare("UPDATE meta SET value = ? WHERE key = 'schema_version'").run(String(v));
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

/** Adds `by` to a counter in `meta`. */
export function bump(db: DatabaseSync, key: string, by: number): void {
  if (by === 0) {
    return;
  }
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = CAST(value AS INTEGER) + excluded.value").run(key, String(by));
}

/** Runs `work` in one write transaction (BEGIN IMMEDIATE, so a second writer waits on the busy timeout rather than failing mid-way). */
export function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = work();
    db.exec("COMMIT");
    return out;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
