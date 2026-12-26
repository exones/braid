// `braid stats baseline save|list|delete` and `braid stats compare <name>` (0132/G): named baselines and the like-for-like
// comparison with a later period (src/trace/compare.ts). Saving a baseline writes `~/.braid/baselines.json` only, never the trace
// database; comparing reads the database read-only.
import { deleteBaseline, readBaselines, saveBaseline, type Baseline } from "../trace/baselines.js";
import { pointsText } from "../trace/calibrate.js";
import { compare, type Comparison, type MetricVerdict, type Side, type Unit } from "../trace/compare.js";
import type { ItemFact } from "../trace/metrics.js";
import { openReadOnly } from "../trace/stats.js";
import { UsageError } from "./usage-error.js";
import { loadItemFacts } from "./stats-metrics.js";
import { day, k, table } from "./stats-format.js";

type Out = { stdout: string; stderr: string; code: number };

export const BASELINE_USAGE = 'usage: braid stats baseline save <name> --since <date|iso|7d> [--until <date|iso|1d>] [--programme <slug>] [--project <name>]   |   braid stats baseline list [--json]   |   braid stats baseline delete <name>   |   braid stats compare <name> [--since <date>] [--until <date>] [--programme <slug>] [--project <name>] [--json]';

export interface CompareDeps {
  readonly items?: { readonly facts: readonly ItemFact[]; readonly notes?: readonly string[] } | { readonly unavailable: string };
  readonly cwd?: string;
}

const midnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** The end of a period rounded up to a local midnight (a period is whole local days, the days the board's charts use). */
const ceilDay = (d: Date): Date => (d.getTime() === midnight(d).getTime() ? d : addDays(midnight(d), 1));

const DAY_MS = 86_400_000;
const dayCount = (since: Date, until: Date): number => Math.round((until.getTime() - since.getTime()) / DAY_MS) || 1;

interface Parsed {
  readonly since: Date | null;
  readonly until: Date | null;
  readonly programme: string | undefined;
  readonly project: string | undefined;
  readonly json: boolean;
}

export function baselineCommand(positionals: readonly string[], p: Parsed, home: string, now: Date): Out {
  const verb = positionals[1];
  if (verb === "list") {
    const list = readBaselines(home);
    if (p.json) {
      return { stdout: `${JSON.stringify(list, null, 2)}\n`, stderr: "", code: 0 };
    }
    return { stdout: list.length === 0 ? "No baselines saved. Save one: braid stats baseline save <name> --since <date> --until <date>\n" : `${table(["name", "from", "to", "days", "scope"], list.map((b) => [b.name, day(b.since), day(new Date(Date.parse(b.until) - 1).toISOString()), String(dayCount(new Date(b.since), new Date(b.until))), scopeText(b)]))}\n`, stderr: "", code: 0 };
  }
  const name = positionals[2];
  if (name === undefined || positionals.length !== 3) {
    throw new UsageError(BASELINE_USAGE);
  }
  if (verb === "delete") {
    return deleteBaseline(name, home) ? { stdout: `Deleted baseline "${name}".\n`, stderr: "", code: 0 } : { stdout: "", stderr: `no baseline named "${name}"\n`, code: 1 };
  }
  if (verb !== "save" || p.since === null) {
    throw new UsageError(BASELINE_USAGE);
  }
  const since = midnight(p.since);
  const until = p.until === null ? midnight(now) : ceilDay(p.until);
  if (until.getTime() <= since.getTime()) {
    throw new UsageError(p.until === null ? "a baseline needs at least one whole past day: it ends at the last midnight, so give --since before today" : "--until must be after --since");
  }
  const baseline: Baseline = { name, programme: p.programme ?? null, project: p.project ?? null, since: since.toISOString(), until: until.toISOString(), created: now.toISOString() };
  try {
    saveBaseline(baseline, home);
  } catch (error) {
    return { stdout: "", stderr: `${error instanceof Error ? error.message : String(error)}\n`, code: 1 };
  }
  return { stdout: `Saved baseline "${name}": ${day(baseline.since)} to ${day(new Date(until.getTime() - 1).toISOString())} (${daysWords(dayCount(since, until))}, ${scopeText(baseline)}). No database was changed.\n`, stderr: "", code: 0 };
}

const daysWords = (n: number): string => `${n} day${n === 1 ? "" : "s"}`;

const scopeText = (b: { programme: string | null; project: string | null }): string => [b.programme === null ? null : `programme ${b.programme}`, b.project === null ? null : `project ${b.project}`].filter((x) => x !== null).join(", ") || "everything";

/** The later period of a comparison: the last N days (N = the baseline's) unless given. */
export function laterPeriod(baseline: Baseline, since: Date | null, until: Date | null, now: Date): { since: Date; until: Date } {
  const n = dayCount(new Date(baseline.since), new Date(baseline.until));
  if (since !== null && until !== null) {
    return { since: midnight(since), until: ceilDay(until) };
  }
  if (since !== null) {
    return { since: midnight(since), until: addDays(midnight(since), n) };
  }
  if (until !== null) {
    const end = ceilDay(until);
    return { since: addDays(end, -n), until: end };
  }
  // Whole days only: today has part of its data, so the default period ends at the end of yesterday.
  return { since: addDays(midnight(now), -n), until: midnight(now) };
}

export function formatValue(v: number | null, unit: Unit): string {
  if (v === null) {
    return "-";
  }
  switch (unit) {
    case "points":
      return `${pointsText(v)} pt`;
    case "usage":
      return k(v);
    case "ratio":
      return `${v.toFixed(2)}x`;
    case "share":
      return `${(v * 100).toFixed(1)}%`;
  }
}

/** "median (min to max)" of a side, or why there is none. */
export function sideText(s: Side, unit: Unit): string {
  return s.median === null ? `no figures (0 days)` : `${formatValue(s.median, unit)} (${formatValue(s.min, unit)} to ${formatValue(s.max, unit)}; ${s.n} d)`;
}

export function renderComparison(c: Comparison): string {
  const per = (p: Comparison["before"]): string => `${day(p.since)} to ${day(new Date(Date.parse(p.until) - 1).toISOString())}, ${p.days} days (${p.weekdays} weekdays, ${p.weekends} weekend days), ${scopeText(p)}`;
  const lines = [`Baseline "${c.baseline}": ${per(c.before)}`, `Later period:  ${per(c.after)}`];
  if (c.unlike.length > 0) {
    lines.push(`The periods differ (${c.unlike.join("; ")}): no verdict is given, every row says can't decide.`);
  }
  for (const note of c.caveats) {
    lines.push(`Note: ${note}.`);
  }
  const rows = c.metrics.map((m) => [m.label, sideText(m.before, m.unit), sideText(m.after, m.unit), m.ratio === null ? "-" : `${m.ratio.toFixed(2)}x`, m.verdict]);
  lines.push(table(["metric", "before: median (range)", "after: median (range)", "after/before", "verdict"], rows));
  for (const m of c.metrics) {
    lines.push(`  ${m.label}: ${m.verdict}: ${m.why}`);
  }
  lines.push(`Daily ranges over whole local days; usage per day in ${c.usageUnit}${c.usageUnit === "effective usage" ? "" : ", the part of what the provider's percentage gained that day (a point can cost more usage in one window than in another)"}; usage per merged strand in effective usage. Better or worse only when the ranges don't overlap, the median moves beyond the baseline's own day-to-day spread and by more than 5%, with at least 5 days with a figure on each side; otherwise can't decide (braid-experimenter rules).`);
  return `${lines.join("\n")}\n`;
}

export function compareCommand(positionals: readonly string[], p: Parsed, home: string, dbPath: string, now: Date, deps: CompareDeps): Out {
  const name = positionals[1];
  if (name === undefined || positionals.length !== 2) {
    throw new UsageError(BASELINE_USAGE);
  }
  const baseline = readBaselines(home).find((b) => b.name === name);
  if (baseline === undefined) {
    const known = readBaselines(home).map((b) => b.name);
    return { stdout: "", stderr: `no baseline named "${name}"${known.length === 0 ? "; none is saved (braid stats baseline save)" : `; saved: ${known.join(", ")}`}\n`, code: 1 };
  }
  const opened = openReadOnly(dbPath);
  if ("unavailable" in opened) {
    return { stdout: "", stderr: `${opened.unavailable}\n`, code: 1 };
  }
  try {
    const later = laterPeriod(baseline, p.since, p.until, now);
    const loaded = deps.items ?? loadItemFacts(deps.cwd ?? process.cwd(), undefined, home);
    const result = compare({ db: opened.db, baseline, ...later, programme: p.programme, project: p.project, items: "facts" in loaded ? loaded.facts : null, itemsNote: "unavailable" in loaded ? loaded.unavailable : "", itemNotes: "facts" in loaded ? loaded.notes : [] });
    return { stdout: p.json ? `${JSON.stringify(result, null, 2)}\n` : renderComparison(result), stderr: "", code: 0 };
  } finally {
    opened.db.close();
  }
}

export type { MetricVerdict };
