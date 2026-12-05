// `braid trace on [--path <p>] [--keep <days>] | off | status | collect [--since <when>]` (0132/A): the opt-in trace
// database. `on` and `off` write `~/.braid/trace.json`; `off` leaves the database in place. `status` and `collect` open the
// database only when tracing is on.
import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { braidHome } from "../notify/config.js";
import { collectClaude } from "../trace/collect.js";
import { tieProgrammes } from "../trace/record.js";
import { DEFAULT_KEEP_DAYS, defaultDbPath, noteFailure, readFailures, readTrace, traceFile, traceOn, writeTrace } from "../trace/config.js";
import { ALLOWED_COLUMNS, openTrace, SCHEMA_VERSION, TraceError } from "../trace/db.js";
import { parseSince } from "../usage/transcripts.js";
import { UsageError } from "./braids.js";
import { parse, str } from "./edit.js";

const USAGE = "usage: braid trace on [--path <file>] [--keep <days>] | off | status | collect [--since <iso|2h|1d>] [--quiet]";

export interface TraceDeps {
  readonly home?: string;
  readonly configDir?: string;
  readonly now?: Date;
  readonly cwd?: string;
}

export interface TraceOut {
  readonly stdout: string;
  readonly stderr: string;
  readonly code: number;
}

const ok = (stdout: string): TraceOut => ({ stdout, stderr: "", code: 0 });
const iso = (ms: number | null | undefined): string => (ms === null || ms === undefined ? "none" : new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"));

export async function traceCommand(args: readonly string[], deps: TraceDeps = {}): Promise<TraceOut> {
  const home = deps.home ?? braidHome();
  const now = deps.now ?? new Date();
  const [sub, ...rest] = args;
  if (sub === "on") {
    const { positionals, values } = parse("braid trace on", rest, { path: { type: "string" }, keep: { type: "string" } });
    if (positionals.length > 0) {
      throw new UsageError(USAGE);
    }
    const had = readTrace(home);
    const keepText = str(values, "keep");
    const keep = keepText === undefined ? (had?.keepDays ?? DEFAULT_KEEP_DAYS) : Number(keepText);
    if (!Number.isInteger(keep) || keep <= 0) {
      throw new UsageError(`--keep needs a whole number of days; got: ${keepText ?? ""}`);
    }
    const pathText = str(values, "path");
    const path = pathText === undefined ? (had?.path ?? defaultDbPath(home)) : isAbsolute(pathText) ? pathText : resolve(deps.cwd ?? process.cwd(), pathText);
    const since = had?.since !== undefined && Date.parse(had.since) > 0 ? had.since : now.toISOString();
    const config = { enabled: true, path, keepDays: keep, since };
    // Created now, so a newer database or an unwritable path is said at once.
    try {
      openTrace(path, now).close();
    } catch (error) {
      throw new UsageError(`tracing not turned on: ${error instanceof Error ? error.message : String(error)}`);
    }
    writeTrace(config, home);
    return ok(`Tracing: on. Database ${path}, calls and events kept ${keep} days. braid trace collect (the board runs it every 5 minutes) fills it; calls before ${since} are marked backfilled.\n`);
  }
  if (sub === "off") {
    if (rest.length > 0) {
      throw new UsageError(USAGE);
    }
    const had = readTrace(home);
    if (had === null) {
      return ok("Tracing: off (it was not set up).\n");
    }
    writeTrace({ ...had, enabled: false }, home);
    return ok(`Tracing: off. Nothing is written now; the database stays at ${had.path}${existsSync(had.path) ? "" : " (not created)"}.\n`);
  }
  if (sub === "status") {
    if (rest.length > 0) {
      throw new UsageError(USAGE);
    }
    return ok(status(home));
  }
  if (sub === "collect") {
    const { positionals, values } = parse("braid trace collect", rest, { since: { type: "string" }, quiet: { type: "boolean" } });
    if (positionals.length > 0) {
      throw new UsageError(USAGE);
    }
    const sinceText = str(values, "since");
    const since = sinceText === undefined ? null : parseSince(sinceText, now);
    if (sinceText !== undefined && since === null) {
      throw new UsageError(`--since needs an ISO time or 30m, 2h, 1d; got: ${sinceText}`);
    }
    const config = traceOn(home);
    if (config === null) {
      return { stdout: "", stderr: "Tracing is off: nothing collected (braid trace on turns it on).\n", code: 0 };
    }
    try {
      const db = openTrace(config.path, now);
      try {
        const r = await collectClaude(db, config, { ...(deps.configDir === undefined ? {} : { configDir: deps.configDir }), now, since });
        // Threads the collector only inferred get their programme from the plans of the checkout this runs in (none: unchanged).
        tieProgrammes(db, deps.cwd ?? process.cwd());
        return values.quiet === true ? ok("") : ok(`Collected Claude Code: ${r.files} files read, ${r.added} calls added, ${r.updated} updated, ${r.skipped} lines skipped, ${r.pruned} pruned.\n`);
      } finally {
        db.close();
      }
    } catch (error) {
      noteFailure(error, home);
      return { stdout: "", stderr: `trace collect failed: ${error instanceof Error ? error.message : String(error)} (counted; braid trace status shows it)\n`, code: error instanceof TraceError ? 1 : 0 };
    }
  }
  throw new UsageError(USAGE);
}

function status(home: string): string {
  const config = readTrace(home);
  const failures = readFailures(home);
  const failed = failures.count === 0 ? "Failures: none" : `Failures: ${failures.count}, last ${failures.at ?? "?"}: ${failures.last ?? ""}`;
  if (config === null) {
    return `Tracing: off (no ${traceFile(home)}; braid trace on turns it on).\n${failed}\n`;
  }
  const lines = [`Tracing: ${config.enabled ? "on" : "off"}. Database ${config.path}, keep ${config.keepDays} days, on since ${config.since}.`];
  if (!config.enabled) {
    return `${lines.join("\n")}\n${failed}\n`;
  }
  try {
    const db = openTrace(config.path);
    try {
      const meta = new Map((db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));
      lines.push(`Schema version ${meta.get("schema_version") ?? "?"} (this braid: ${SCHEMA_VERSION}); last collect ${meta.get("last_collect") ?? "never"}.`);
      lines.push(`Rows: ${Object.keys(ALLOWED_COLUMNS).map((t) => `${t} ${(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n}`).join(", ")}.`);
      const span = db.prepare("SELECT MIN(at) AS a, MAX(at) AS b, COUNT(*) AS n FROM calls").get() as { a: number | null; b: number | null; n: number };
      lines.push(`Calls: ${span.n}, oldest ${iso(span.a)}, newest ${iso(span.b)}.`);
      const back = db.prepare("SELECT MIN(at) AS a, MAX(at) AS b, COUNT(*) AS n FROM calls WHERE backfilled = 1").get() as { a: number | null; b: number | null; n: number };
      lines.push(`Backfilled: ${back.n} calls${back.n === 0 ? "" : `, ${iso(back.a)} to ${iso(back.b)}`}.`);
      const tied = db.prepare("SELECT tied, COUNT(*) AS n FROM threads GROUP BY tied ORDER BY tied").all() as { tied: string; n: number }[];
      lines.push(`Threads: ${tied.length === 0 ? "none" : tied.map((t) => `${t.n} ${t.tied}`).join(", ")}.`);
      lines.push(`Lines skipped (not JSON): ${meta.get("skipped_lines") ?? "0"}.`);
    } finally {
      db.close();
    }
  } catch (error) {
    lines.push(`The database can't be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  return `${lines.join("\n")}\n${failed}\n`;
}
