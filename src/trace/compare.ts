// Baseline comparison (0132/G), following braid-experimenter's rules: like for like, daily ranges, the noise from the baseline's
// own day-to-day spread, and "can't decide" as a real answer. Each metric is a series of daily values over a period; a verdict
// compares the median of the later period with the baseline's.
//
// Verdict per metric, with the numbers named before they are looked at:
//   - the periods must be like for like (same day count, same scope: programme and project), else every verdict is "can't decide";
//   - each side needs at least MIN_DAYS days with a value;
//   - "better" or "worse" only when the two ranges (min to max of the daily values) do not overlap, the difference of the medians is
//     beyond the baseline's own spread (its max minus min) and beyond THRESHOLD of the baseline's median; the direction says which;
//   - anything else is "can't decide": the change is inside the day-to-day noise.
import type { DatabaseSync } from "node:sqlite";
import { calibrateAll, claudeWeekly, countsFor } from "./calibrate.js";
import type { Baseline } from "./baselines.js";
import { isCold, median, type ItemFact } from "./metrics.js";
import { mergedStrandSpend } from "./metrics-items.js";
import { localDay, readEffective, type EffectiveCall, type Query } from "./stats.js";

export const MIN_DAYS = 5;
/** The smallest change that matters, as a share of the baseline's median. */
export const THRESHOLD = 0.05;

export type Verdict = "better" | "worse" | "can't decide";
export type Unit = "pct" | "usage" | "ratio" | "share";

export interface Side {
  readonly n: number;
  readonly median: number | null;
  readonly min: number | null;
  readonly max: number | null;
  /** The daily values, by day (null: no figure that day). */
  readonly daily: readonly { readonly day: string; readonly value: number | null }[];
}

export interface MetricVerdict {
  readonly id: string;
  readonly label: string;
  readonly unit: Unit;
  readonly lowerIsBetter: boolean;
  readonly before: Side;
  readonly after: Side;
  /** The baseline's own day-to-day spread (max - min), and the smallest difference that counts. */
  readonly noise: number | null;
  readonly threshold: number | null;
  /** Median after over median before. */
  readonly ratio: number | null;
  readonly verdict: Verdict;
  readonly why: string;
  /** Set when the metric has no data at all (items unreadable, no calls). */
  readonly note: string | null;
}

export interface Period {
  readonly since: string;
  readonly until: string;
  readonly days: number;
  readonly weekdays: number;
  readonly weekends: number;
  readonly programme: string | null;
  readonly project: string | null;
}

export interface Comparison {
  readonly baseline: string;
  readonly before: Period;
  readonly after: Period;
  /** Why the periods are not like for like (every verdict is then "can't decide"). */
  readonly unlike: readonly string[];
  /** Things to know that do not stop a verdict (weekday mix, overlap, days with no calls). */
  readonly caveats: readonly string[];
  /** What the usage figures are: the share of the weekly window (calibrated) or effective usage. */
  readonly usageUnit: "% of the weekly window" | "effective usage";
  readonly metrics: readonly MetricVerdict[];
}

/** The local days of a period: midnight to midnight. */
export function daysOf(since: Date, until: Date): string[] {
  const out: string[] = [];
  for (let d = new Date(since.getFullYear(), since.getMonth(), since.getDate()); d.getTime() < until.getTime(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    out.push(localDay(d.getTime()));
  }
  return out;
}

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

function sideOf(days: readonly string[], values: ReadonlyMap<string, number | null>): Side {
  const daily = days.map((day) => ({ day, value: values.get(day) ?? null }));
  const have = daily.flatMap((d) => (d.value === null ? [] : [d.value]));
  return { n: have.length, median: median(have), min: have.length === 0 ? null : Math.min(...have), max: have.length === 0 ? null : Math.max(...have), daily };
}

export function periodOf(since: Date, until: Date, scope: { programme: string | null; project: string | null }): Period {
  const days = daysOf(since, until);
  const weekend = days.filter((d) => [0, 6].includes(new Date(`${d}T12:00:00`).getDay())).length;
  return { since: since.toISOString(), until: until.toISOString(), days: days.length, weekdays: days.length - weekend, weekends: weekend, programme: scope.programme, project: scope.project };
}

interface Spec {
  readonly id: string;
  readonly label: string;
  readonly unit: Unit;
  readonly lowerIsBetter: boolean;
}
const SPECS: readonly Spec[] = [
  { id: "usage", label: "Effective usage per day", unit: "usage", lowerIsBetter: true },
  { id: "coordination", label: "Coordination ratio", unit: "ratio", lowerIsBetter: true },
  { id: "cold", label: "Cold re-reads (share of usage)", unit: "share", lowerIsBetter: true },
  { id: "cache", label: "Cache hit rate", unit: "share", lowerIsBetter: false },
  { id: "strand", label: "Usage per merged strand", unit: "usage", lowerIsBetter: true },
];

interface Series {
  readonly values: ReadonlyMap<string, number | null>;
  readonly note: string | null;
}

/** The daily series of every metric for one period; `scale` turns effective usage into the share of the weekly window (1 when not calibrated). */
function seriesFor(db: DatabaseSync, q: Query, items: readonly ItemFact[] | null, itemsNote: string, counted: (c: EffectiveCall) => boolean, scale: number): Map<string, Series> {
  const calls = readEffective(db, q).calls;
  const byDay = new Map<string, EffectiveCall[]>();
  for (const c of calls) {
    const key = localDay(c.at);
    byDay.set(key, [...(byDay.get(key) ?? []), c]);
  }
  const out = new Map<string, Map<string, number | null>>(SPECS.map((s) => [s.id, new Map()]));
  const notes = new Map<string, string | null>();
  for (const [day, cs] of byDay) {
    out.get("usage")?.set(day, sum(cs.filter(counted).map((c) => c.effective)) * scale);
    const of = (roles: readonly string[]): number => sum(cs.filter((c) => roles.includes(c.role)).map((c) => c.effective));
    const worker = of(["worker"]);
    out.get("coordination")?.set(day, worker > 0 ? of(["pm", "coordinator"]) / worker : null);
    // The call metrics read per-call rows only: a T3 per-turn total carries no gap, context or per-kind tokens.
    const per = cs.filter((c) => c.granularity === "call");
    const perTotal = sum(per.map((c) => c.effective));
    out.get("cold")?.set(day, perTotal > 0 ? sum(per.filter(isCold).map((c) => c.effective)) / perTotal : null);
    const input = sum(per.map((c) => c.tokens.input + c.tokens.cache_read + c.tokens.cache_write_5m + c.tokens.cache_write_1h));
    out.get("cache")?.set(day, input > 0 ? sum(per.map((c) => c.tokens.cache_read)) / input : null);
  }
  if (items === null) {
    notes.set("strand", itemsNote.replace(/^no data: /, ""));
  } else {
    const merged = items.filter((i) => i.merged !== null && Date.parse(i.merged) >= q.since.getTime() && Date.parse(i.merged) < q.until.getTime());
    const { spent } = mergedStrandSpend({ db, q, by: null, items, itemsNote, now: new Date() }, merged);
    const perDay = new Map<string, number[]>();
    for (const s of spent) {
      const day = localDay(Date.parse(s.item.merged as string));
      perDay.set(day, [...(perDay.get(day) ?? []), s.effective * scale]);
    }
    for (const [day, xs] of perDay) {
      out.get("strand")?.set(day, sum(xs) / xs.length);
    }
  }
  return new Map(SPECS.map((s) => [s.id, { values: out.get(s.id) as Map<string, number | null>, note: notes.get(s.id) ?? null }]));
}

function verdictOf(spec: Spec, before: Side, after: Side, unlike: readonly string[]): Pick<MetricVerdict, "verdict" | "why" | "noise" | "threshold" | "ratio"> {
  const ratio = before.median !== null && before.median !== 0 && after.median !== null ? after.median / before.median : null;
  const noise = before.max !== null && before.min !== null ? before.max - before.min : null;
  const threshold = before.median === null ? null : Math.abs(before.median) * THRESHOLD;
  const cant = (why: string) => ({ verdict: "can't decide" as const, why, noise, threshold, ratio });
  if (unlike.length > 0) {
    return cant(`the periods are not like for like: ${unlike.join("; ")}`);
  }
  if (before.n < MIN_DAYS || after.n < MIN_DAYS) {
    return cant(`fewer than ${MIN_DAYS} days with a figure (${before.n} before, ${after.n} after)`);
  }
  if (before.median === null || after.median === null || before.min === null || before.max === null || after.min === null || after.max === null || noise === null || threshold === null) {
    return cant("no figures");
  }
  const diff = after.median - before.median;
  const apart = after.min > before.max || after.max < before.min;
  if (!apart) {
    return cant(`the ranges overlap (before ${before.min.toFixed(2)} to ${before.max.toFixed(2)}, after ${after.min.toFixed(2)} to ${after.max.toFixed(2)}): the change is inside the day-to-day spread`);
  }
  if (Math.abs(diff) <= noise) {
    return cant(`the median moved ${Math.abs(diff).toFixed(2)}, not beyond the baseline's own day-to-day spread of ${noise.toFixed(2)}`);
  }
  if (Math.abs(diff) <= threshold) {
    return cant(`the median moved ${Math.abs(diff).toFixed(2)}, under the ${(THRESHOLD * 100).toFixed(0)}% that matters (${threshold.toFixed(2)})`);
  }
  const improved = spec.lowerIsBetter ? diff < 0 : diff > 0;
  return { verdict: improved ? "better" : "worse", why: `median ${before.median.toFixed(2)} to ${after.median.toFixed(2)}; ranges apart; beyond the baseline's spread ${noise.toFixed(2)} and the ${(THRESHOLD * 100).toFixed(0)}% threshold`, noise, threshold, ratio };
}

export interface CompareInput {
  readonly db: DatabaseSync;
  readonly baseline: Baseline;
  /** The later period, local midnights. */
  readonly since: Date;
  readonly until: Date;
  /** Scope of the later period; defaults to the baseline's. */
  readonly programme?: string | null | undefined;
  readonly project?: string | null | undefined;
  readonly items: readonly ItemFact[] | null;
  readonly itemsNote: string;
}

export function compare(input: CompareInput): Comparison {
  const { db, baseline } = input;
  const bSince = new Date(baseline.since);
  const bUntil = new Date(baseline.until);
  const scope = { programme: input.programme === undefined ? baseline.programme : input.programme, project: input.project === undefined ? baseline.project : input.project };
  const before = periodOf(bSince, bUntil, { programme: baseline.programme, project: baseline.project });
  const after = periodOf(input.since, input.until, scope);
  const unlike: string[] = [];
  if (before.days !== after.days) {
    unlike.push(`${before.days} days against ${after.days}`);
  }
  if (before.programme !== after.programme) {
    unlike.push(`programme ${before.programme ?? "all"} against ${after.programme ?? "all"}`);
  }
  if (before.project !== after.project) {
    unlike.push(`project ${before.project ?? "all"} against ${after.project ?? "all"}`);
  }
  const caveats: string[] = [];
  if (before.days === after.days && (before.weekdays !== after.weekdays || before.weekends !== after.weekends)) {
    caveats.push(`the weekday mix differs: ${before.weekdays} weekdays and ${before.weekends} weekend days against ${after.weekdays} and ${after.weekends}`);
  } else if (before.days !== after.days) {
    caveats.push(`weekdays and weekend days: ${before.weekdays} and ${before.weekends} against ${after.weekdays} and ${after.weekends}`);
  }
  if (bSince.getTime() < input.until.getTime() && input.since.getTime() < bUntil.getTime()) {
    caveats.push("the later period overlaps the baseline's: the same days are on both sides");
  }
  const cal = claudeWeekly(calibrateAll(db));
  const factor = cal?.factor ?? null;
  const counted = (c: EffectiveCall): boolean => cal === null || factor === null || countsFor(cal.provider, cal.window, c.model);
  const scale = factor ?? 1;
  const mk = (since: Date, until: Date, p: Period): { days: string[]; series: Map<string, Series> } => {
    const days = daysOf(since, until);
    return { days, series: seriesFor(db, { since, until, programme: p.programme ?? undefined, project: p.project ?? undefined }, input.items, input.itemsNote, counted, scale) };
  };
  const b = mk(bSince, bUntil, before);
  const a = mk(input.since, input.until, after);
  const metrics = SPECS.map((spec): MetricVerdict => {
    const bs = b.series.get(spec.id) as Series;
    const as = a.series.get(spec.id) as Series;
    const sb = sideOf(b.days, bs.values);
    const sa = sideOf(a.days, as.values);
    const note = bs.note ?? as.note;
    const v = note !== null && unlike.length === 0 ? { verdict: "can't decide" as const, why: `no data: ${note}`, noise: null, threshold: null, ratio: null } : verdictOf(spec, sb, sa, unlike);
    return { id: spec.id, label: spec.id === "usage" && factor !== null ? "Effective usage per day (% of the weekly window)" : spec.label, unit: spec.id === "usage" || spec.id === "strand" ? (factor !== null ? "pct" : "usage") : spec.unit, lowerIsBetter: spec.lowerIsBetter, before: sb, after: sa, note, ...v };
  });
  const empty = metrics.every((m) => m.before.n === 0);
  if (empty) {
    caveats.push("the baseline's days have no calls in the database (never traced, or pruned by retention)");
  }
  return { baseline: baseline.name, before, after, unlike, caveats, usageUnit: factor !== null ? "% of the weekly window" : "effective usage", metrics };
}
