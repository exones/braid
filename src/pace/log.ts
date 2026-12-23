// The pace's decision log (0135, decision 17): rows in the trace database's `pace_decisions` table (migration 2), written only
// when tracing is on. Only numbers, ids, roles and labels (0132's privacy rule). A failure is counted, never thrown: the log
// never stops a launch or a tick.
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "../trace/config.js";
import { openTrace, readTrace, type PACE_KINDS } from "../trace/db.js";

export type PaceKind = (typeof PACE_KINDS)[number];

export interface PaceRow {
  readonly at: number;
  readonly provider: string;
  readonly kind: PaceKind;
  readonly window?: string | null;
  readonly gap?: number | null;
  readonly band?: string | null;
  readonly slotsBefore?: number | null;
  readonly slotsAfter?: number | null;
  readonly inUse?: number | null;
  readonly project?: string | null;
  readonly braid?: string | null;
  readonly strand?: string | null;
  readonly role?: string | null;
  readonly thread?: string | null;
  /** The launch's queue stage and rank; empty in shadow, filled once launches queue (0135's later strands). */
  readonly stage?: string | null;
  readonly rank?: number | null;
  readonly waitMs?: number | null;
  /** The deciding window's share of its aim used and share of time gone, in percent (migration 3). */
  readonly budgetUsed?: number | null;
  readonly elapsed?: number | null;
  /** A reading drop's used share before and after (migration 3). */
  readonly usedBefore?: number | null;
  readonly usedAfter?: number | null;
}

/** Writes the rows when tracing is on; nothing otherwise. Returns whether tracing was on. */
export function logPace(rows: readonly PaceRow[], home: string = braidHome()): boolean {
  let config;
  try {
    config = traceOn(home);
  } catch {
    return false;
  }
  if (config === null) {
    return false;
  }
  if (rows.length === 0) {
    return true;
  }
  try {
    const db = openTrace(config.path);
    try {
      const insert = db.prepare(
        "INSERT INTO pace_decisions (at, provider, window, gap, band, slots_before, slots_after, in_use, kind, project, braid, strand, role, thread, stage, rank, wait_ms, budget_used, elapsed, used_before, used_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      );
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const r of rows) {
          insert.run(r.at, r.provider, r.window ?? null, r.gap ?? null, r.band ?? null, r.slotsBefore ?? null, r.slotsAfter ?? null, r.inUse ?? null, r.kind, r.project ?? null, r.braid ?? null, r.strand ?? null, r.role ?? null, r.thread ?? null, r.stage ?? null, r.rank ?? null, r.waitMs ?? null, r.budgetUsed ?? null, r.elapsed ?? null, r.usedBefore ?? null, r.usedAfter ?? null);
        }
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    } finally {
      db.close();
    }
  } catch (error) {
    noteFailure(error, home);
  }
  return true;
}

export interface LoggedRow extends Required<Omit<PaceRow, "kind">> {
  readonly kind: string;
}

/** The rows since `since` (ms), oldest first; null when tracing is off. `readOnly` (the board) neither creates nor migrates the
 * database, and reads no rows from one without them. */
export function readPaceLog(since: number, home: string = braidHome(), readOnly = false): LoggedRow[] | null {
  const config = traceOn(home);
  if (config === null) {
    return null;
  }
  const db = readOnly ? readTrace(config.path, 3) : openTrace(config.path);
  if (db === null) {
    return [];
  }
  try {
    const rows = db
      .prepare(
        "SELECT at, provider, window, gap, band, slots_before AS slotsBefore, slots_after AS slotsAfter, in_use AS inUse, kind, project, braid, strand, role, thread, stage, rank, wait_ms AS waitMs, budget_used AS budgetUsed, elapsed, used_before AS usedBefore, used_after AS usedAfter FROM pace_decisions WHERE at >= ? ORDER BY at, id",
      )
      .all(since);
    return rows as unknown as LoggedRow[];
  } finally {
    db.close();
  }
}

/**
 * The share of tokens spent in the last `hours` by threads of roles that take no slot (S11, case 12), per provider; null when
 * tracing is off or nothing was spent.
 */
export function unslottedShare(now: number, hours = 24, home: string = braidHome()): Map<string, number> | null {
  const config = traceOn(home);
  if (config === null) {
    return null;
  }
  // Read only: the board and `braid pace` never create or migrate the database.
  const db = readTrace(config.path, 1);
  if (db === null) {
    return null;
  }
  try {
    const rows = db
      .prepare(
        `SELECT t.provider AS provider, SUM(CASE WHEN t.role IN ('worker', 'reviewer') THEN 0 ELSE c.input + c.cache_read + c.cache_write_5m + c.cache_write_1h + c.output END) AS other,
         SUM(c.input + c.cache_read + c.cache_write_5m + c.cache_write_1h + c.output) AS total
         FROM calls c JOIN threads t ON t.thread = c.thread WHERE c.at >= ? AND t.provider IS NOT NULL GROUP BY t.provider`,
      )
      .all(now - hours * 3_600_000) as { provider: string; other: number; total: number }[];
    const out = new Map<string, number>();
    for (const r of rows) {
      if (r.total > 0) {
        out.set(r.provider, r.other / r.total);
      }
    }
    return out.size === 0 ? null : out;
  } finally {
    db.close();
  }
}
