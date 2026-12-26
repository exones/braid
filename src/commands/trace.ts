// `braid trace on [--path <p>] [--keep <days>] | off | status | collect [--since <when>] | repair [--write]` (0132/A): the opt-in trace
// database. `on` and `off` write `~/.braid/trace.json`; `off` leaves the database in place. `status` and `collect` open the
// database only when tracing is on.
import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { braidHome } from "../notify/config.js";
import { collectClaude } from "../trace/collect.js";
import { collectCodex } from "../trace/collect-codex.js";
import { collectT3 } from "../trace/collect-t3.js";
import { findRoot } from "../braids/store.js";
import { collectMessages } from "../trace/messages.js";
import { collectRemote } from "../trace/collect-remote.js";
import { snapshotLimits } from "../trace/snapshots.js";
import { keptFile, writeKept } from "../trace/record.js";
import { repairTrace } from "../trace/repair.js";
import { tieProgrammes } from "../trace/tie.js";
import { DEFAULT_KEEP_DAYS, defaultDbPath, noteFailure, readFailures, readTrace, traceFile, traceOn, writeTrace } from "../trace/config.js";
import { insertEvent } from "../trace/events.js";
import { ALLOWED_COLUMNS, openTrace, SCHEMA_VERSION, TraceError } from "../trace/db.js";
import { parseSince } from "../usage/transcripts.js";
import { UsageError } from "./usage-error.js";
import { parse, str } from "./args.js";

const USAGE = "usage: braid trace on [--path <file>] [--keep <days>] | off | status | collect [--since <iso|2h|1d>] [--quiet] | repair [--write] | mark \"<label>\" [--programme <slug>] [--at <iso>]";
export const MARK_MAX = 60;

export interface TraceDeps {
  readonly home?: string;
  readonly configDir?: string;
  /** Codex's home folder (tests); default `$CODEX_HOME` or `~/.codex`. */
  readonly codexHome?: string;
  /** T3's database (tests); default `$BRAID_T3_DB` or `~/.t3/userdata/statev2.sqlite`. */
  readonly t3Path?: string;
  readonly now?: Date;
  readonly cwd?: string;
  /** T3's provider caches folder (tests); default `<T3CODE_HOME or ~/.t3>/caches`. */
  readonly caches?: string;
  /** Test hooks of `repair` (`RepairOptions`). */
  readonly afterBackup?: (file: string) => void;
  readonly beforeCommit?: () => void;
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
  if (sub === "mark") {
    // A marker for the Metrics page's chart ("size valve on"): an event whose kind is `mark:<label>`. The label is the user's own words, one line, short.
    const { positionals, values } = parse("braid trace mark", rest, { programme: { type: "string" }, at: { type: "string" } });
    const label = (positionals[0] ?? "").trim();
    if (positionals.length !== 1 || label === "" || /[\r\n]/.test(label)) {
      throw new UsageError(USAGE);
    }
    if (label.length > MARK_MAX) {
      throw new UsageError(`the label is at most ${MARK_MAX} characters (it is a marker name, not a note); got ${label.length}`);
    }
    const atText = str(values, "at");
    const at = atText === undefined ? now : new Date(atText);
    if (Number.isNaN(at.getTime())) {
      throw new UsageError(`--at needs an ISO time; got: ${atText ?? ""}`);
    }
    const config = traceOn(home);
    if (config === null) {
      return { stdout: "", stderr: "Tracing is off: no marker written (braid trace on turns it on).\n", code: 1 };
    }
    const db = openTrace(config.path, now);
    try {
      insertEvent(db, { at: at.getTime(), kind: `mark:${label}`, programme: str(values, "programme") ?? null, exitCode: 0 });
    } finally {
      db.close();
    }
    return ok(`Marked ${iso(at.getTime())}: ${label}
`);
  }
  if (sub === "repair") {
    const { positionals, values } = parse("braid trace repair", rest, { write: { type: "boolean" } });
    if (positionals.length > 0) {
      throw new UsageError(USAGE);
    }
    const config = readTrace(home);
    if (config === null || !existsSync(config.path)) {
      return { stdout: "", stderr: "There is no trace database to repair (braid trace on makes one).\n", code: 1 };
    }
    try {
      return repairTrace(config.path, values.write === true, { home, cwd: deps.cwd ?? process.cwd(), now, t3Path: deps.t3Path, configDir: deps.configDir, afterBackup: deps.afterBackup, beforeCommit: deps.beforeCommit });
    } catch (error) {
      return { stdout: "", stderr: `trace repair failed, nothing was corrected: ${error instanceof Error ? error.message : String(error)}\n`, code: 1 };
    }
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
        // First the launches and titles recorded while the database was locked, so this collect's sessions find them.
        writeKept(db, config.path, home);
        const r = await collectClaude(db, config, { ...(deps.configDir === undefined ? {} : { configDir: deps.configDir }), now, since });
        // Codex's session files, then T3's turns (which skip what the finer sources above already cover); a source that can't be read is skipped with its reason.
        const codex = collectCodex(db, config, { ...(deps.codexHome === undefined ? {} : { codexHome: deps.codexHome }), now, since });
        const t3 = collectT3(db, config, { ...(deps.t3Path === undefined ? {} : { t3Path: deps.t3Path }), now, since });
        // Limit snapshots (at most every 5 minutes), then the messages between agent threads: after T3, whose calls their woken cost sums. Claude, then Codex, then T3 stays the order.
        const snapshots = snapshotLimits(db, now, deps.caches);
        const messages = collectMessages(db, config, { ...(deps.t3Path === undefined ? {} : { t3Path: deps.t3Path }), now, since, root: rootOf(deps.cwd ?? process.cwd()) });
        // Threads and events without a project or programme get theirs from the plans of every project in braid's list.
        tieProgrammes(db, deps.cwd ?? process.cwd(), { home, t3Path: deps.t3Path, configDir: deps.configDir });
        // After the tie: a child on another computer takes its parent's project and programme.
        collectRemote(db, config, { ...(deps.t3Path === undefined ? {} : { t3Path: deps.t3Path }), now });
        const said = (name: string, s: { status: string; reason?: string; added: number; updated: number; covered: number }, what: string) =>
          s.status === "ok" ? `Collected ${name}: ${s.added} ${what} added, ${s.updated} updated${s.covered > 0 ? `, ${s.covered} already counted from finer data` : ""}.
` : `Skipped ${name}: ${s.reason ?? "unreadable"}.
`;
        return values.quiet === true
          ? ok("")
          : ok(`Collected Claude Code: ${r.files} files read, ${r.added} calls added, ${r.updated} updated, ${r.skipped} lines skipped, ${r.pruned} pruned.
${said("Codex", codex, "calls")}${said("T3", t3, "turns")}Collected limit snapshots: ${snapshots} added.
${messages.status === "ok" ? `Collected messages: ${messages.t3} T3, ${messages.requests} from requests (${messages.carried} T3 messages carry a request and are counted once).` : `Skipped messages: ${messages.reason ?? "unreadable"}.`}
`);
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

/** The checkout whose braid-records branch the collector reads; none outside a braid repository. */
function rootOf(cwd: string): string | null {
  try {
    return findRoot(cwd);
  } catch {
    return null;
  }
}

function status(home: string): string {
  const config = readTrace(home);
  const failures = readFailures(home);
  const kept = config === null || !existsSync(keptFile(config.path)) ? "" : "Launch or title records wait for the next collect to write them.\n";
  const failed = failures.count === 0 ? "Failures: none" : `Failures: ${failures.count}, last ${failures.at ?? "?"}: ${failures.last ?? ""}`;
  if (config === null) {
    return `Tracing: off (no ${traceFile(home)}; braid trace on turns it on).\n${failed}\n${kept}`;
  }
  const lines = [`Tracing: ${config.enabled ? "on" : "off"}. Database ${config.path}, keep ${config.keepDays} days, on since ${config.since}.`];
  if (!config.enabled) {
    return `${lines.join("\n")}\n${failed}\n${kept}`;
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
      const by = db.prepare("SELECT source, granularity, COUNT(*) AS n, MIN(at) AS a, MAX(at) AS b FROM calls GROUP BY source, granularity ORDER BY source").all() as { source: string; granularity: string; n: number; a: number; b: number }[];
      lines.push(`Sources: ${by.length === 0 ? "none" : by.map((s) => `${s.source} ${s.n} per ${s.granularity} (${iso(s.a).slice(0, 10)} to ${iso(s.b).slice(0, 10)})`).join(", ")}.`);
      for (const [name, key] of [["Codex session files", "codex_status"], ["T3 database (Claude threads without transcripts, Codex without session files, Cursor)", "t3_status"], ["T3's list of agents on another computer", "remote_status"]] as const) {
        const st = meta.get(key);
        lines.push(`${name}: ${st === undefined ? "not read yet" : st === "ok" ? "read" : st}.`);
      }
      const lim = db.prepare("SELECT provider, window, COUNT(*) AS n, MAX(at) AS b FROM limits GROUP BY provider, window ORDER BY provider, window").all() as { provider: string; window: string; n: number; b: number }[];
      lines.push(`Limit snapshots: ${lim.length === 0 ? "none yet" : lim.map((l) => `${l.provider} ${l.window} ${l.n} (newest ${iso(l.b)})`).join(", ")}.`);
      const kinds = db.prepare("SELECT kind, COUNT(*) AS n FROM events GROUP BY kind ORDER BY n DESC").all() as { kind: string; n: number }[];
      lines.push(`Events: ${kinds.length === 0 ? "none yet" : kinds.map((e) => `${e.kind} ${e.n}`).join(", ")}.`);
      const msgs = db.prepare("SELECT kind, COUNT(*) AS n FROM messages GROUP BY kind ORDER BY n DESC").all() as { kind: string; n: number }[];
      lines.push(`Messages: ${msgs.length === 0 ? "none yet" : msgs.map((m) => `${m.kind} ${m.n}`).join(", ")} (${meta.get("messages_status") ?? "not read yet"}).`);
      lines.push("Cursor: only through T3's per-turn totals (it keeps no usage files of its own).");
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
  return `${lines.join("\n")}\n${failed}\n${kept}`;
}
