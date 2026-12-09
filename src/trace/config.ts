// The trace setting (0132): one per-user file, `~/.braid/trace.json`, like `notify.json`. With no file, or `enabled: false`,
// tracing is off and nothing opens or creates the trace database. A failure that can't reach the database (it is locked,
// the disk is full) is counted in `trace-failures.json` beside it, so `braid trace status` can show it.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { braidHome } from "../notify/config.js";

export const DEFAULT_KEEP_DAYS = 180;

export interface TraceConfig {
  readonly enabled: boolean;
  /** The database file. */
  readonly path: string;
  /** Calls and events older than this many days are pruned by the collector. */
  readonly keepDays: number;
  /** When tracing was first turned on (ISO): calls before it are marked backfilled. */
  readonly since: string;
}

export const traceFile = (home: string = braidHome()): string => join(home, "trace.json");
export const failuresFile = (home: string = braidHome()): string => join(home, "trace-failures.json");
export const defaultDbPath = (home: string = braidHome()): string => join(home, "trace.sqlite");

/** The setting as stored, on or off; null when missing or unreadable. */
export function readTrace(home: string = braidHome()): TraceConfig | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(traceFile(home), "utf8"));
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const { enabled, path, keepDays, since } = parsed as Record<string, unknown>;
    return {
      enabled: enabled === true,
      path: typeof path === "string" && path !== "" ? path : defaultDbPath(home),
      keepDays: typeof keepDays === "number" && Number.isInteger(keepDays) && keepDays > 0 ? keepDays : DEFAULT_KEEP_DAYS,
      since: typeof since === "string" && !Number.isNaN(Date.parse(since)) ? since : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

/** The setting only when tracing is on; every writer checks this first and does nothing on null. */
export function traceOn(home: string = braidHome()): TraceConfig | null {
  const c = readTrace(home);
  return c !== null && c.enabled ? c : null;
}

export function writeTrace(config: TraceConfig, home: string = braidHome()): void {
  mkdirSync(home, { recursive: true });
  const file = traceFile(home);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(config, null, 2)}\n`);
  renameSync(tmp, file);
}

export interface Failures {
  readonly count: number;
  readonly last: string | null;
  readonly at: string | null;
}

export function readFailures(home: string = braidHome()): Failures {
  try {
    const p = JSON.parse(readFileSync(failuresFile(home), "utf8")) as Record<string, unknown>;
    return { count: typeof p.count === "number" ? p.count : 0, last: typeof p.last === "string" ? p.last : null, at: typeof p.at === "string" ? p.at : null };
  } catch {
    return { count: 0, last: null, at: null };
  }
}

/** Counts a failure; never throws (a trace failure never fails the command that triggered it). */
export function noteFailure(error: unknown, home: string = braidHome()): void {
  try {
    const had = readFailures(home);
    const why = (error instanceof Error ? error.message : String(error)).split("\n")[0]?.slice(0, 200) ?? "";
    mkdirSync(home, { recursive: true });
    writeFileSync(failuresFile(home), `${JSON.stringify({ count: had.count + 1, last: why, at: new Date().toISOString() })}\n`);
  } catch {
    // nothing more to do
  }
}
