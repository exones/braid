// `braid stats [--by role|braid|strand|thread|model|day] [--since <when>] [--until <when>] [--project <p>] [--programme <p>] [--json]`
// and `braid stats sql "<select>"` (0132/B): effective usage from the trace database, read-only. Opening the database never
// creates or writes it, and `sql` refuses anything but a read (the connection is read-only too).
import { braidHome } from "../notify/config.js";
import { calibrateAll, claudeWeekly, countsFor, type Calibration } from "../trace/calibrate.js";
import { traceOn } from "../trace/config.js";
import { remoteNote } from "../trace/remote-note.js";
import { BY, computeStats, openReadOnly, type By, type Stats } from "../trace/stats.js";
import { parseSince } from "../usage/transcripts.js";
import { UsageError } from "./usage-error.js";
import { baselineCommand, BASELINE_USAGE, compareCommand, type CompareDeps } from "./stats-compare.js";
import { renderMetric, runMetrics, type MetricDeps } from "./stats-metrics.js";
import { parse, str } from "./args.js";
import { day, k, table } from "./stats-format.js";

export const STATS_USAGE =
  'usage: braid stats [--by role|braid|strand|thread|model|day] [--since <date|iso|7d|12h>] [--until <date|iso|1d>] [--project <name>] [--programme <slug>] [--window] [--json]   |   braid stats --metric <name> | --metrics [--by ...] [--since ...] [--until ...] [--project <name>] [--programme <slug>] [--json]   |   braid stats sql "<select ...>" [--json]   |   braid stats baseline save|list|delete ... and braid stats compare <name> (see braid stats baseline)';

export interface StatsDeps extends MetricDeps, CompareDeps {
  readonly home?: string;
  readonly now?: Date;
}

type Out = { stdout: string; stderr: string; code: number };
const SQL_ROWS = 10_000;

/** A time as `parseSince` reads it, except that a bare date (2026-12-01) is local midnight, the day the board and `--by day` use; as an end (`--until`) it is the next midnight, so the named day is included. */
function when(text: string, now: Date, end = false): Date | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return date === null ? parseSince(text, now) : new Date(Number(date[1]), Number(date[2]) - 1, Number(date[3]) + (end ? 1 : 0));
}

/** The last day a period covers: its end is exclusive, so a period ending at a midnight ends the day before. */
const lastDay = (until: string): string => day(new Date(Date.parse(until) - 1).toISOString());

/** How much of the range has no programme, for every view: a programme's figures leave it out. */
const untaggedLine = (u: Stats["untagged"]): string =>
  `No programme: ${k(u.effective)} of the range's ${k(u.of)} (${u.of === 0 ? "0" : ((100 * u.effective) / u.of).toFixed(1)}%), in no programme's figures`;

const remoteLines = (s: Stats): string[] => {
  const note = remoteNote(s.remote ?? 0);
  return note === null ? [] : [note];
};

export function renderStats(s: Stats): string {
  const head = [s.by, "calls", "effective", "share"];
  const rows = s.rows.map((r) => [r.label ?? r.key, String(r.calls), k(r.effective), `${(r.share * 100).toFixed(1)}%`]);
  rows.push(["total", String(s.calls), k(s.effective), s.effective === 0 ? "0%" : "100%"]);
  const lines = [`Effective usage by ${s.by}, ${day(s.since)} to ${lastDay(s.until)}: tokens weighted by price ratios (Sonnet uncached input = 1), the price in force at each call`, table(head, rows)];
  lines.push(untaggedLine(s.untagged));
  lines.push(...remoteLines(s));
  if (s.unpriced.length > 0) {
    lines.push(`Unpriced, counted at the default weights: ${s.unpriced.map((u) => `${u.model} (${u.calls} calls)`).join(", ")}`);
  }
  return `${lines.join("\n")}\n`;
}

const pct = (n: number): string => (n >= 10 ? n.toFixed(1) : n.toFixed(2));

/** The table with a "% of the weekly window" column and the calibration it rests on, stated. */
export function renderWindow(s: Stats, cal: Calibration | null, windowStart: Date | null = null): string {
  if (cal === null || cal.factor === null) {
    return `${renderStats(s)}No share of the weekly window yet: ${cal === null ? "no limit snapshots of a Claude weekly window (braid trace collect takes them every 5 minutes while the board runs)" : (cal.note ?? "not calibrated")}.\n`;
  }
  const { factor, low, high } = cal;
  // One stretch has no spread: the point alone, never a bracket of equal numbers.
  const spread = low !== null && high !== null;
  const cell = (counted: number): string => (spread ? `${pct(counted * factor)} (${pct(counted * low)} to ${pct(counted * high)})` : pct(counted * factor));
  const head = [s.by, "calls", "effective", "share", "% of weekly window"];
  const rows = s.rows.map((r) => [r.label ?? r.key, String(r.calls), k(r.effective), `${(r.share * 100).toFixed(1)}%`, cell(r.counted ?? 0)]);
  rows.push(["total", String(s.calls), k(s.effective), s.effective === 0 ? "0%" : "100%", cell(s.counted ?? 0)]);
  const unseen = cal.unseenShare === null ? "none" : `${(cal.unseenShare * 100).toFixed(0)}%`;
  return [
    `Effective usage by ${s.by}, ${day(s.since)} to ${lastDay(s.until)}, and its share of the ${cal.provider} ${cal.window} window`,
    table(head, rows),
    `Window share: ${(factor * 1e6).toFixed(3)} points per million effective units, ${spread ? `quartiles ${(low * 1e6).toFixed(3)} to ${(high * 1e6).toFixed(3)} (the bracket in each row is that spread)` : `no spread (${cal.stretches} stretch)`}, from ${cal.stretches} ${cal.stretches === 1 ? "stretch" : "stretches"} between ${cal.snapshots} snapshots; unseen share ${unseen} of the points gained (usage the database can't see); excluded: ${cal.excluded.noUsage} with no usage seen, ${cal.excluded.fell} where the percentage fell. Only ${cal.provider}'s own models count toward it.`,
    untaggedLine(s.untagged),
    ...remoteLines(s),
    ...(cal.stretches < 5 ? ["Indicative only: fewer than 5 stretches."] : []),
    ...(windowStart !== null && new Date(s.since).getTime() < windowStart.getTime() ? [`The range starts before the current window began (${windowStart.toISOString().slice(0, 16).replace("T", " ")} UTC): one factor, the current window's, is applied to all of it, so the shares can add up to more than the 100% a single window holds. For one window, start at that time.`] : []),
    "",
  ].join("\n");
}

/** When the current period of a calibrated window began: its latest reset time minus a week (null for a window that isn't weekly or has no reset time). */
function windowStartOf(db: import("node:sqlite").DatabaseSync, cal: Calibration): Date | null {
  const row = db.prepare("SELECT resets_at FROM limits WHERE provider = ? AND window = ? AND resets_at IS NOT NULL ORDER BY at DESC LIMIT 1").get(cal.provider, cal.window) as { resets_at: number } | undefined;
  return row === undefined || !/^seven_day/.test(cal.window) ? null : new Date(row.resets_at - 7 * 86_400_000);
}

/** The trace database path when tracing has a database to read; else the message to print. */
function databasePath(home: string): { path: string } | { stderr: string } {
  const config = traceOn(home);
  if (config === null) {
    return { stderr: "Tracing is off, so there is nothing to show. Turn it on with: braid trace on\n" };
  }
  return { path: config.path };
}

export function statsCommand(args: readonly string[], deps: StatsDeps = {}): Out {
  const home = deps.home ?? braidHome();
  const now = deps.now ?? new Date();
  const { positionals, values } = parse("braid stats", args, {
    by: { type: "string" },
    since: { type: "string" },
    until: { type: "string" },
    project: { type: "string" },
    programme: { type: "string" },
    json: { type: "boolean" },
    window: { type: "boolean" },
    metric: { type: "string" },
    metrics: { type: "boolean" },
  });
  const json = values.json === true;
  if (positionals[0] === "baseline" || positionals[0] === "compare") {
    const since = str(values, "since") === undefined ? null : when(str(values, "since") as string, now);
    const until = str(values, "until") === undefined ? null : when(str(values, "until") as string, now, true);
    if ((str(values, "since") !== undefined && since === null) || (str(values, "until") !== undefined && until === null)) {
      throw new UsageError(BASELINE_USAGE);
    }
    const parsed = { since, until, programme: str(values, "programme"), project: str(values, "project"), json };
    if (positionals[0] === "baseline") {
      return baselineCommand(positionals, parsed, home, now);
    }
    const config = databasePath(home);
    return "path" in config ? compareCommand(positionals, parsed, home, config.path, now, deps) : { stdout: "", stderr: config.stderr, code: 1 };
  }
  const found = databasePath(home);
  if (positionals[0] === "sql") {
    if (positionals.length !== 2) {
      throw new UsageError(STATS_USAGE);
    }
    return "path" in found ? sql(found.path, positionals[1] ?? "", json) : { stdout: "", stderr: found.stderr, code: 1 };
  }
  const asked = str(values, "by");
  const by = (asked ?? "role") as By;
  const since = when(str(values, "since") ?? "7d", now);
  const until = when(str(values, "until") ?? "0m", now, true);
  if (positionals.length > 0 || !BY.includes(by) || since === null || until === null) {
    throw new UsageError(STATS_USAGE);
  }
  if (!("path" in found)) {
    return { stdout: "", stderr: found.stderr, code: 1 };
  }
  const opened = openReadOnly(found.path);
  if ("unavailable" in opened) {
    return { stdout: "", stderr: `${opened.unavailable}\n`, code: 1 };
  }
  try {
    if (values.metric !== undefined || values.metrics === true) {
      if (values.metric !== undefined && values.metrics === true) {
        throw new UsageError(STATS_USAGE);
      }
      if (values.window === true) {
        throw new UsageError("--window applies to the usage table, not to --metric");
      }
      const metrics = runMetrics({ db: opened.db, q: { since, until, project: str(values, "project"), programme: str(values, "programme") }, by: asked === undefined ? null : by, names: str(values, "metric") === undefined ? "all" : [str(values, "metric") as string], now }, deps);
      return { stdout: json ? `${JSON.stringify(values.metric === undefined ? metrics : metrics[0], null, 2)}\n` : metrics.map(renderMetric).join("\n"), stderr: "", code: 0 };
    }
    // --window: the Claude weekly window's calibration (src/trace/calibrate.ts) turns effective usage into "% of the window".
    const cal = values.window === true ? claudeWeekly(calibrateAll(opened.db)) : null;
    const counts = cal === null ? undefined : (c: { model: string }) => countsFor(cal.provider, cal.window, c.model);
    const stats = computeStats(opened.db, by, { since, until, project: str(values, "project"), programme: str(values, "programme") }, counts);
    if (values.window === true) {
      return { stdout: json ? `${JSON.stringify({ ...stats, window: cal }, null, 2)}\n` : renderWindow(stats, cal, cal === null ? null : windowStartOf(opened.db, cal)), stderr: "", code: 0 };
    }
    return { stdout: json ? `${JSON.stringify(stats, null, 2)}\n` : renderStats(stats), stderr: "", code: 0 };
  } finally {
    opened.db.close();
  }
}

/** `braid stats sql`: one SELECT (or WITH) on a read-only connection; anything that would write is refused. */
function sql(path: string, query: string, json: boolean): Out {
  const text = query.trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(text) || text.includes(";")) {
    return { stdout: "", stderr: "refused: braid stats sql takes one SELECT (or WITH ... SELECT) and never writes\n", code: 1 };
  }
  const opened = openReadOnly(path);
  if ("unavailable" in opened) {
    return { stdout: "", stderr: `${opened.unavailable}\n`, code: 1 };
  }
  try {
    const rows = opened.db.prepare(text).all() as Record<string, unknown>[];
    const shown = rows.slice(0, SQL_ROWS);
    const note = rows.length > SQL_ROWS ? `only the first ${SQL_ROWS} of ${rows.length} rows are shown\n` : "";
    if (json) {
      return { stdout: `${JSON.stringify(shown, null, 2)}\n`, stderr: note, code: 0 };
    }
    const head = Object.keys(shown[0] ?? {});
    const out = head.length === 0 ? "(no rows)\n" : `${table(head, shown.map((r) => head.map((h) => String(r[h] ?? ""))))}\n`;
    return { stdout: out, stderr: note, code: 0 };
  } catch (error) {
    return { stdout: "", stderr: `refused or failed: ${error instanceof Error ? error.message : String(error)}\n`, code: 1 };
  } finally {
    opened.db.close();
  }
}
