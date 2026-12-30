// The pace's decision log (0135, decision 17): rows in the trace database's `pace_decisions` table (migrations 2 to 4), written only
// when tracing is on: one per change of places, per reading asked of T3, and per first time the places stay for a reason worth
// telling. Only numbers, ids and labels (0132's privacy rule). A failure is counted, never thrown: the log never stops a tick.
// Rows of the slots' time (0135/A: launches, slot moves) have no `event`; `braid pace log` still prints them.
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "../trace/config.js";
import { openTrace, readTrace, type PACE_KINDS } from "../trace/db.js";

/** What a row is, with the kind it is stored under (the table's CHECK knows only the first version's). */
const KIND_OF = {
  start: "start",
  places: "move",
  "new-window": "reading-drop",
  "reading-drop": "reading-drop",
  "room-free": "move",
  "no-reading": "unreadable",
  asked: "unreadable",
  // 0135/J: a launch or a take that found no place, a worker launch that took one, a take past the places, a PM told that a place is free.
  refused: "queued",
  launched: "granted",
  given: "granted",
  told: "reserved",
  // 0135/M: returning items take the count over the number, and it ends.
  overbooked: "move",
  "overbooked-end": "move",
} as const satisfies Record<string, (typeof PACE_KINDS)[number]>;

export type PaceEvent = keyof typeof KIND_OF;

export interface PaceRow {
  readonly at: number;
  readonly provider: string;
  readonly event: PaceEvent;
  /** A label: the rule's verdict, or how an asking ended. */
  readonly why?: string | null;
  readonly window?: string | null;
  readonly placesBefore?: number | null;
  readonly placesAfter?: number | null;
  readonly taken?: number | null;
  readonly speedLow?: number | null;
  readonly speedHigh?: number | null;
  readonly forecastLow?: number | null;
  readonly forecastHigh?: number | null;
  readonly usedBefore?: number | null;
  readonly usedAfter?: number | null;
  /** How long an asking took. */
  readonly waitMs?: number | null;
  /** Of a refusal, a start or a message: the project, the item (`0135`, `0135/J`) and what asked (`worker`, `take`). */
  readonly project?: string | null;
  readonly item?: string | null;
  readonly role?: string | null;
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
        "INSERT INTO pace_decisions (at, provider, kind, event, why, window, slots_before, slots_after, in_use, speed_low, speed_high, forecast_low, forecast_high, used_before, used_after, wait_ms, project, braid, strand, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      );
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const r of rows) {
          const [braid = null, strand = null] = r.item?.split("/") ?? [];
          insert.run(r.at, r.provider, KIND_OF[r.event], r.event, r.why ?? null, r.window ?? null, r.placesBefore ?? null, r.placesAfter ?? null, r.taken ?? null, r.speedLow ?? null, r.speedHigh ?? null, r.forecastLow ?? null, r.forecastHigh ?? null, r.usedBefore ?? null, r.usedAfter ?? null, r.waitMs ?? null, r.project ?? null, braid, strand, r.role ?? null);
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

export interface LoggedRow {
  readonly at: number;
  readonly provider: string;
  /** What the row is; an old row's kind. */
  readonly event: string;
  readonly why: string | null;
  readonly window: string | null;
  /** The places before and after; the slots in an old row. */
  readonly placesBefore: number | null;
  readonly placesAfter: number | null;
  /** The places taken; the agents running in an old row. */
  readonly taken: number | null;
  readonly speedLow: number | null;
  readonly speedHigh: number | null;
  readonly forecastLow: number | null;
  readonly forecastHigh: number | null;
  readonly usedBefore: number | null;
  readonly usedAfter: number | null;
  readonly waitMs: number | null;
  /** Of a launch, a take or a message (and an old row's launch): the item, its project and what asked. */
  readonly project: string | null;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly role: string | null;
  /** Written before the places (0135/A). */
  readonly old: boolean;
}

/** The rows since `since` (ms), oldest first; null when tracing is off. `readOnly` (the board) neither creates nor migrates the
 * database, and reads no rows from one that isn't migrated yet. */
export function readPaceLog(since: number, home: string = braidHome(), readOnly = false): LoggedRow[] | null {
  const config = traceOn(home);
  if (config === null) {
    return null;
  }
  const db = readOnly ? readTrace(config.path, 4) : openTrace(config.path);
  if (db === null) {
    return [];
  }
  try {
    const rows = db
      .prepare(
        "SELECT at, provider, COALESCE(event, kind) AS event, why, window, slots_before AS placesBefore, slots_after AS placesAfter, in_use AS taken, speed_low AS speedLow, speed_high AS speedHigh, forecast_low AS forecastLow, forecast_high AS forecastHigh, used_before AS usedBefore, used_after AS usedAfter, wait_ms AS waitMs, project, braid, strand, role, event IS NULL AS old FROM pace_decisions WHERE at >= ? ORDER BY at, id",
      )
      .all(since) as unknown as (Omit<LoggedRow, "old"> & { old: number })[];
    return rows.map((r) => ({ ...r, old: r.old === 1 }));
  } finally {
    db.close();
  }
}
