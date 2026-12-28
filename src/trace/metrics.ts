// The metrics of 0132's Goal item 4 (0132/E), computed from the trace tables and read-only: no function here writes. A metric
// returns rows with named columns, or a note "no data: <reason>" when its source is missing for the range: a missing source
// is never printed as zero. The call metrics (this file) read calls, the item metrics read an injected list of item facts
// (tier, PR and merge times), the event metrics (metrics-events.ts) read events, messages and limits.
import type { DatabaseSync } from "node:sqlite";
import { pushTo } from "./group.js";
import { grouping, readEffective, type By, type EffectiveCall, type GroupName, type Query } from "./stats.js";

export type ColKind = "int" | "usage" | "share" | "pct" | "ratio" | "dur" | "text";
export interface Col {
  readonly id: string;
  readonly label: string;
  readonly kind: ColKind;
}
export type Cell = number | string | null;
export interface MetricRow {
  readonly key: string;
  /** A short form of the key for a table (a thread's title with its id tail); `key` stays whole for `--json`. */
  readonly label?: string;
  /** The project of a `braid` or `strand` row. */
  readonly project?: string;
  readonly values: Readonly<Record<string, Cell>>;
  /** Why this row has no figure (printed as "no data: ..."), else absent. */
  readonly note?: string;
}
export interface Metric {
  readonly name: string;
  readonly title: string;
  readonly columns: readonly Col[];
  readonly rows: readonly MetricRow[];
  /** Why the whole metric has no data, else null. */
  readonly note: string | null;
  /** One line on how it was counted. */
  readonly how: string;
  /** What the figures leave out (a project that can't be read, a list cut at its limit). */
  readonly warnings?: readonly string[];
}

/** What an item metric reads about an item: its tier and the times of its launch, PR and merge (ISO), from `braid times`'s sources. */
export interface ItemFact {
  /** `0132/E` for a strand, `0105` for a story without strands. */
  readonly id: string;
  /** The repository name, as `threads.project` has it, and the programme its own plans give the braid. Unknown when left out. */
  readonly project?: string;
  readonly programme?: string | null;
  readonly tier: string | null;
  readonly launched: string | null;
  readonly prOpened: string | null;
  readonly merged: string | null;
}

export interface Ctx {
  readonly db: DatabaseSync;
  readonly q: Query;
  /** The grouping of the call metrics; null: one row for everything. */
  readonly by: By | null;
  /** The items, or null with `itemsNote` saying why they could not be read. */
  readonly items: readonly ItemFact[] | null;
  readonly itemsNote: string;
  readonly itemNotes?: readonly string[] | undefined;
  readonly now: Date;
  /** The reader shows only a metric's row for everything, so one that has rows per group besides may leave them out. */
  readonly totalOnly?: boolean;
}

export const TTL_5M_MS = 5 * 60_000;
export const TTL_1H_MS = 60 * 60_000;
/** A call that wrote more than this to the cache after an idle gap re-wrote a context ("cold re-read"). */
export const COLD_WRITE_TOKENS = 50_000;

const noData = (name: string, title: string, how: string, why: string): Metric => ({ name, title, columns: [], rows: [], note: why, how });

/** A call after a gap past its cache TTL that wrote a context over the threshold: a cold re-read. */
export const isCold = (c: EffectiveCall): boolean => c.gapMs !== null && c.gapMs > ttlOf(c) && c.tokens.cache_write_5m + c.tokens.cache_write_1h > COLD_WRITE_TOKENS;

/** The TTL a call's cache is read against: 1 hour when the call wrote the 1-hour tier, else 5 minutes. */
export const ttlOf = (c: EffectiveCall): number => (c.tokens.cache_write_1h > 0 ? TTL_1H_MS : TTL_5M_MS);

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
export const median = (xs: readonly number[]): number | null => {
  if (xs.length === 0) {
    return null;
  }
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};

/** The calls the per-call metrics may read: T3 turns are totals, not calls, so they have no gap or context to read. */
function perCall(ctx: Ctx): { calls: EffectiveCall[]; turns: number; range: readonly EffectiveCall[] } | { note: string } {
  const all = readEffective(ctx.db, ctx.q).calls;
  const calls = all.filter((c) => c.granularity === "call");
  if (all.length === 0) {
    return { note: "no calls in this range (is tracing on, and has `braid trace collect` run?)" };
  }
  if (calls.length === 0) {
    return { note: `the ${all.length} calls in this range are T3 per-turn totals, which carry no per-call tokens, gaps or context sizes` };
  }
  return { calls, turns: all.length - calls.length, range: all };
}

/** `range` (every call of the range) decides whether a braid or strand row names its project. */
function grouped(calls: readonly EffectiveCall[], by: By | null, range: readonly EffectiveCall[] = calls): [GroupName, EffectiveCall[]][] {
  const group = grouping(by, range);
  const out = new Map<string, EffectiveCall[]>();
  for (const c of calls) {
    pushTo(out, group.of(c), c);
  }
  const all = [...out].map(([id, cs]): [GroupName, EffectiveCall[]] => [group.name(id), cs]);
  return by === "day" ? all.sort((a, b) => a[0].key.localeCompare(b[0].key)) : all;
}

const turnsNote = (turns: number): string => (turns === 0 ? "" : `; ${turns} T3 per-turn rows are left out`);

export const COORDINATION_ROLES: readonly string[] = ["pm", "coordinator"];
const WORK_ROLES: readonly string[] = ["worker", "reviewer", "researcher", "checker", "sprinter"];

/**
 * The coordination ratio's sides, by the role of each call's thread (a thread's native helpers count with it): PM and
 * coordinators over every other known role. Unknown roles are on neither side. The one definition: `braid stats`, the
 * page's tile and the comparison all read it.
 */
export function coordinationOf(calls: readonly EffectiveCall[]): { coordination: number; work: number; unknown: number; ratio: number | null } {
  let coordination = 0;
  let work = 0;
  let unknown = 0;
  for (const c of calls) {
    if (COORDINATION_ROLES.includes(c.role)) {
      coordination += c.effective;
    } else if (WORK_ROLES.includes(c.role)) {
      work += c.effective;
    } else {
      unknown += c.effective;
    }
  }
  return { coordination, work, unknown, ratio: work > 0 ? coordination / work : null };
}

/** Coordination ratio: PM and coordinator effective usage per unit of all other work. */
export function coordinationRatio(ctx: Ctx): Metric {
  const name = "coordination";
  const title = "Coordination ratio (PM + coordinators per unit of all other work)";
  const how = "effective usage of pm and coordinator threads over worker, reviewer, researcher, checker and sprinter threads (a thread's native helpers count with its role); unknown roles are on neither side";
  const all = readEffective(ctx.db, ctx.q).calls;
  if (all.length === 0) {
    return noData(name, title, how, "no calls in this range");
  }
  const rows: MetricRow[] = [];
  for (const [name, cs] of grouped(all, ctx.by === "role" ? null : ctx.by)) {
    const values = coordinationOf(cs);
    rows.push(values.ratio !== null ? { ...name, values } : { ...name, values, note: "no work usage in this group, so no ratio" });
  }
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "coordination", label: "coordination", kind: "usage" },
      { id: "work", label: "work", kind: "usage" },
      { id: "unknown", label: "unknown role", kind: "usage" },
      { id: "ratio", label: "ratio", kind: "ratio" },
    ],
    rows,
  };
}

/** Cache hit rate: cache reads over every input token (uncached, read, written). */
export function cacheHitRate(ctx: Ctx): Metric {
  const name = "cache";
  const title = "Cache hit rate (cache read tokens over all input tokens)";
  const how = "per-call rows only: cache_read / (input + cache_read + cache writes)";
  const read = perCall(ctx);
  if ("note" in read) {
    return noData(name, title, how, read.note);
  }
  const rows: MetricRow[] = [];
  for (const [name, cs] of grouped(read.calls, ctx.by, read.range)) {
    const cache = sum(cs.map((c) => c.tokens.cache_read));
    const total = sum(cs.map((c) => c.tokens.input + c.tokens.cache_read + c.tokens.cache_write_5m + c.tokens.cache_write_1h));
    rows.push(total > 0 ? { ...name, values: { calls: cs.length, input: total, rate: cache / total } } : { ...name, values: { calls: cs.length, input: 0, rate: null }, note: "no input tokens" });
  }
  return {
    name,
    title,
    how: how + turnsNote(read.turns),
    note: null,
    columns: [
      { id: "calls", label: "calls", kind: "int" },
      { id: "input", label: "input tokens", kind: "usage" },
      { id: "rate", label: "hit rate", kind: "share" },
    ],
    rows,
  };
}

/** Cold re-reads: a call after a gap past its cache TTL that wrote a context over the threshold, and their share of usage. */
export function coldRereads(ctx: Ctx): Metric {
  const name = "cold";
  const title = "Cold re-reads (a context re-written after a gap past the cache TTL)";
  const how = `gap > TTL (5 min, or 1 h when the call wrote the 1 h tier) and cache writes over ${COLD_WRITE_TOKENS / 1000}k tokens; share = their effective usage over the group's`;
  const read = perCall(ctx);
  if ("note" in read) {
    return noData(name, title, how, read.note);
  }
  const rows: MetricRow[] = [];
  for (const [name, cs] of grouped(read.calls, ctx.by, read.range)) {
    const cold = cs.filter(isCold);
    const total = sum(cs.map((c) => c.effective));
    rows.push({ ...name, values: { calls: cs.length, cold: cold.length, effective: sum(cold.map((c) => c.effective)), share: total > 0 ? sum(cold.map((c) => c.effective)) / total : null } });
  }
  return {
    name,
    title,
    how: how + turnsNote(read.turns),
    note: null,
    columns: [
      { id: "calls", label: "calls", kind: "int" },
      { id: "cold", label: "cold re-reads", kind: "int" },
      { id: "effective", label: "their usage", kind: "usage" },
      { id: "share", label: "share of usage", kind: "share" },
    ],
    rows,
  };
}

const BUCKETS: readonly { readonly label: string; readonly below: number }[] = [
  { label: "under 50k", below: 50_000 },
  { label: "50k to 100k", below: 100_000 },
  { label: "100k to 200k", below: 200_000 },
  { label: "200k to 400k", below: 400_000 },
  { label: "400k and over", below: Infinity },
];

/** Context tax: the cost of a call against the size of its context. */
export function contextTax(ctx: Ctx): Metric {
  const name = "context";
  const title = "Context tax (cost per call against context size)";
  const how = "per-call rows with a known context size (more than 0), by size bucket; the grouping --by is not applied";
  const read = perCall(ctx);
  if ("note" in read) {
    return noData(name, title, how, read.note);
  }
  const known = read.calls.filter((c) => c.context > 0);
  if (known.length === 0) {
    return noData(name, title, how, "no call in this range has a context size");
  }
  const rows: MetricRow[] = [];
  for (const b of BUCKETS) {
    const lower = BUCKETS[BUCKETS.indexOf(b) - 1]?.below ?? 0;
    const cs = known.filter((c) => c.context >= lower && c.context < b.below);
    if (cs.length > 0) {
      rows.push({ key: b.label, values: { calls: cs.length, effective: sum(cs.map((c) => c.effective)), perCall: sum(cs.map((c) => c.effective)) / cs.length } });
    }
  }
  return {
    name,
    title,
    how: how + turnsNote(read.turns),
    note: null,
    columns: [
      { id: "calls", label: "calls", kind: "int" },
      { id: "effective", label: "effective", kind: "usage" },
      { id: "perCall", label: "per call", kind: "usage" },
    ],
    rows,
  };
}

/** Idle-wake cost: calls that came after a gap past their cache TTL, whatever they re-wrote. */
export function idleWake(ctx: Ctx): Metric {
  const name = "idle-wake";
  const title = "Idle-wake cost (calls after a gap past the cache TTL)";
  const how = "gap > TTL (5 min, or 1 h when the call wrote the 1 h tier); by role unless --by is given";
  const read = perCall(ctx);
  if ("note" in read) {
    return noData(name, title, how, read.note);
  }
  const rows: MetricRow[] = [];
  for (const [name, cs] of grouped(read.calls, ctx.by ?? "role", read.range)) {
    const idle = cs.filter((c) => c.gapMs !== null && c.gapMs > ttlOf(c));
    const total = sum(cs.map((c) => c.effective));
    rows.push({ ...name, values: { calls: cs.length, idle: idle.length, effective: sum(idle.map((c) => c.effective)), share: total > 0 ? sum(idle.map((c) => c.effective)) / total : null } });
  }
  rows.sort((a, b) => ((b.values["effective"] as number) ?? 0) - ((a.values["effective"] as number) ?? 0));
  return {
    name,
    title,
    how: how + turnsNote(read.turns),
    note: null,
    columns: [
      { id: "calls", label: "calls", kind: "int" },
      { id: "idle", label: "after idle", kind: "int" },
      { id: "effective", label: "their usage", kind: "usage" },
      { id: "share", label: "share of usage", kind: "share" },
    ],
    rows,
  };
}
