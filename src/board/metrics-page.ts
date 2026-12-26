// What the Metrics page shows beyond the daily chart (0132/F): the Overview's tiles and change markers, the By braid table with
// its drill-down, and the Thread trace. Read-only on the trace database. The tiles are the metrics of `braid stats --metric`
// themselves (the same functions, the same formatting), so a tile and the CLI print one number.
import type { DatabaseSync } from "node:sqlite";
import { k } from "../commands/stats-format.js";
import { cell } from "../commands/stats-metrics.js";
import { comparable, leftOut, ofAllowance, pointsText, shareOf, sharedPct, weeklyAllowanceKept, type Share } from "../trace/calibrate.js";
import { pushTo } from "../trace/group.js";
import { METRICS } from "../trace/metric-list.js";
import { PAPERWORK_COUNTS } from "../trace/metrics-events.js";
import { mergedInRange, withProgrammes } from "../trace/metrics-items.js";
import { isCold, ttlOf, type Ctx, type Metric } from "../trace/metrics.js";
import type { Facts } from "./item-facts.js";
import { DEFAULT_PRICE, loadPrices, localDay, priceFor, projectOf, readEffective, threadLabel, threadLabels, type EffectiveCall, type Query } from "../trace/stats.js";

export interface Tile {
  readonly id: string;
  readonly label: string;
  /** The figure as `braid stats` prints it, or "-" when the metric has no data (then `note` says why). */
  readonly value: string;
  readonly detail: string;
  /** The same figure for the compared range, when asked; usage with its unit, always the unit of `value`. */
  readonly was: string | null;
  /** What `was` leaves out, when it does. */
  readonly wasNote: string | null;
  readonly note: string | null;
}

export interface Marker {
  readonly at: number;
  readonly day: string;
  /** `mark` is the user's own (`braid trace mark`); `event` a recorded change (pause, resume, hold). */
  readonly kind: "mark" | "event";
  readonly label: string;
}

export interface BraidRow {
  readonly key: string;
  readonly effective: number;
  readonly calls: number;
  readonly roles: Readonly<Record<string, number>>;
  readonly merged: number | null;
  readonly perStrand: number | null;
  readonly fixRounds: number | null;
  /** Share of the row's usage that was cold re-reads, 0 to 1. */
  readonly cold: number;
}

export interface ThreadRow {
  readonly thread: string;
  readonly label: string;
  readonly role: string;
  readonly effective: number;
  readonly calls: number;
  readonly cold: number;
  readonly last: number;
}

export interface Drill {
  readonly group: string | null;
  readonly strands: { readonly key: string; readonly effective: number; readonly calls: number; readonly roles: Readonly<Record<string, number>> }[];
  readonly threads: ThreadRow[];
}

export { itemFacts, type Facts } from "./item-facts.js";

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
const run = (name: string, ctx: Ctx): Metric => (METRICS.find((m) => m.name === name) as { run: (c: Ctx) => Metric }).run(ctx);

/** One figure of a metric's row as `braid stats` prints it; null with the reason when the metric or the figure has no data. */
function figure(m: Metric, key: string, col: string): { text: string } | { why: string } {
  if (m.note !== null) {
    return { why: m.note.replace(/^no data: /, "") };
  }
  const row = m.rows.find((r) => r.key === key);
  const spec = m.columns.find((c) => c.id === col);
  if (row === undefined || spec === undefined) {
    return { why: "no rows in this range" };
  }
  const value = row.values[col] ?? null;
  return value === null ? { why: (row.note ?? "no figure").replace(/^no data: /, "") } : { text: cell(value, spec) };
}

/** The six tiles of the Overview for a range, from the same metric functions `braid stats --metric` runs. */
export function tilesOf(db: DatabaseSync, q: Query, facts: Facts, now: Date, prev: Query | null): Tile[] {
  const weekly = weeklyAllowanceKept(db);
  const measure = (range: Query): { total: number; share: Share | null } => {
    const calls = readEffective(db, range).calls;
    return { total: sum(calls.map((c) => c.effective)), share: weekly === null ? null : shareOf(weekly, calls, range) };
  };
  const mine = measure(q);
  const old = prev === null ? null : measure(prev);
  // Points only for calls that count toward the Claude window and could be shared out: anything else is no 0 points of it. Two ranges
  // with usage take one unit, by the comparison's rule: effective usage unless both are covered by points.
  const pair = old === null || old.total === 0 || mine.total === 0 ? null : [mine.share, old.share].flatMap((s) => (s === null ? [] : [s]));
  const pointsOk = pair === null || comparable(pair);
  const inPoints = (share: Share | null): Share | null => (share !== null && share.points > 0 && pointsOk ? share : null);
  /** Why a range that has points is shown in effective usage. */
  const whyUnits = (): string => {
    const i = (pair ?? []).findIndex((s) => !comparable([s]));
    const pct = pair?.[i] === undefined ? null : sharedPct(pair[i]);
    return `in effective usage to compare: ${pct === null ? "no call" : `only ${pct}% of the usage`} ${i === 0 ? "of this range" : "of the range before"} ${pct === null ? "counts toward the Claude weekly window" : "has points"}`;
  };
  const build = (range: Query, { total, share }: { total: number; share: Share | null }): { id: string; label: string; value: string; detail: string; note: string | null }[] => {
    const ctx: Ctx = { db, q: range, by: null, items: facts.items, itemsNote: facts.itemsNote, itemNotes: facts.notes, now };
    const notShared = share === null ? "" : `${share.unshared > 0 ? ` · ${k(share.unshared)} of it not shared out` : ""}${share.unseen > 0 ? ` · ${pointsText(share.unseen)} points gained with no usage seen on this computer` : ""}`;
    const shown = inPoints(share);
    const usageDetail = share !== null && share.points > 0 && !pointsOk ? `${whyUnits()} · ${pointsText(share.points)} points ${ofAllowance(share.windows)}${notShared}` : shown !== null ? `points ${ofAllowance(shown.windows)} · ${k(total)} effective${notShared}` : `${k(total)} effective · ${share !== null && share.counted === 0 ? "no call counts toward the Claude weekly window" : `no points of the weekly allowance to share out${notShared}`}`;
    const burn = run("burn", ctx);
    const pace = burn.note === null ? burn.rows.find((r) => /^claude/i.test(r.key)) : undefined;
    const elapsed = pace?.values["elapsed"] ?? null;
    const burnRatio = pace?.values["burn"] ?? null;
    const paceText = typeof elapsed === "number" ? ` · ${elapsed.toFixed(0)}% of the week gone${typeof burnRatio === "number" ? `, burn ${burnRatio.toFixed(2)}x` : ""}` : "";
    const tile = (id: string, label: string, m: Metric, key: string, col: string, detail: string) => {
      const f = figure(m, key, col);
      return { id, label, value: "text" in f ? f.text : "-", detail, note: "why" in f ? f.why : null };
    };
    const ratio = run("coordination", ctx);
    const unknown = (ratio.rows[0]?.values["unknown"] as number | undefined) ?? 0;
    const paper = run("paperwork", { ...ctx, totalOnly: true });
    const counted = paper.rows.find((r) => r.key === "all")?.values;
    const paperDetail = `${counted === undefined ? "" : `${counted["messages"]} over ${counted["strands"]} merged · `}${PAPERWORK_COUNTS}${range.provider === undefined ? "" : " · all providers"}`;
    const strand = run("cost-per-strand", ctx);
    const strands = strand.rows.filter((r) => typeof r.values["effective"] === "number" && typeof r.values["strands"] === "number");
    const strandCount = sum(strands.map((r) => r.values["strands"] as number));
    const perTier = strands.map((r) => `${r.key} ${k(r.values["median"] as number)}`).join(" · ");
    return [
      { id: "usage", label: "Effective usage", value: total === 0 ? "-" : shown !== null ? pointsText(shown.points) : k(total), detail: `${usageDetail}${paceText}`, note: null },
      tile("coordination", "Coordination ratio", ratio, "all", "ratio", `PM + coordinators per unit of all other work${unknown > 0 ? ` · ${k(unknown)} of unknown role on neither side` : ""}`),
      tile("paperwork", "Messages per merged strand", paper, "all", "perStrand", paperDetail),
      tile("cache", "Cache hit rate", run("cache", ctx), "all", "rate", "of input tokens read from cache"),
      tile("cold", "Cold re-reads", run("cold", ctx), "all", "share", "of effective usage: large contexts re-read after the cache expired"),
      strandCount > 0
        ? { id: "strand", label: "Per merged strand (own threads)", value: k(sum(strands.map((r) => r.values["effective"] as number)) / strandCount), detail: `mean effective usage over ${strandCount} merged, without coordinator and PM; median by tier ${perTier}`, note: null }
        : { id: "strand", label: "Per merged strand (own threads)", value: "-", detail: "mean effective usage of a merged strand without coordinator and PM, median by tier", note: strand.note?.replace(/^no data: /, "") ?? "no strand merged in this range" },
    ];
  };
  const now_ = build(q, mine);
  if (prev === null || old === null) {
    return now_.map((t) => ({ ...t, was: null, wasNote: null }));
  }
  const before = build(prev, old);
  const was = inPoints(old.share);
  const usage = was !== null ? { was: `${pointsText(was.points)} points`, left: leftOut(was) } : { was: old.total === 0 ? "-" : `${k(old.total)} effective`, left: "" };
  return now_.map((t, i) => (t.id === "usage" ? { ...t, was: usage.was, wasNote: usage.left === "" ? null : `leaves out ${usage.left}` } : { ...t, was: before[i]?.value ?? null, wasNote: null }));
}

/** The user's marks and the recorded changes of a range, for the chart's markers. */
export function markersOf(db: DatabaseSync, q: Query): Marker[] {
  const rows = db
    .prepare("SELECT at, kind, braid FROM events WHERE at >= ? AND at < ? AND (kind LIKE 'mark:%' OR kind IN ('pause', 'resume', 'hold')) AND (programme IS NULL OR ? IS NULL OR programme = ?) ORDER BY at")
    .all(q.since.getTime(), q.until.getTime(), q.programme ?? null, q.programme ?? null) as unknown as { at: number; kind: string; braid: string | null }[];
  return rows.map((r) => ({ at: r.at, day: localDay(r.at), kind: r.kind.startsWith("mark:") ? "mark" : "event", label: r.kind.startsWith("mark:") ? r.kind.slice(5) : `${r.kind}${r.braid === null ? "" : ` ${r.braid}`}` }));
}

export const providersIn = (db: DatabaseSync): string[] =>
  (db.prepare("SELECT DISTINCT provider FROM threads WHERE provider IS NOT NULL AND provider <> '' ORDER BY provider").all() as unknown as { provider: string }[]).map((r) => r.provider);

/**
 * A braid's row groups: the braid, a PM thread's programme (a PM has no braid), else none. When the range's braids belong to more than one
 * project, a braid is named with its project ("web 0138"): the same number in two projects is two braids.
 */
export function groupOf(calls: readonly EffectiveCall[]): (c: EffectiveCall) => string {
  const several = new Set(calls.filter((c) => c.braid !== null).map(projectOf)).size > 1;
  return (c) => (c.braid !== null ? (several ? `${projectOf(c)} ${c.braid}` : c.braid) : c.role === "pm" ? `PM: ${c.programme ?? "no programme"}` : "no braid");
}

const rolesOf = (calls: readonly EffectiveCall[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const c of calls) {
    out[c.role] = (out[c.role] ?? 0) + c.effective;
  }
  return out;
};

/** As `braid stats --metric cold`: over the calls only; a T3 per-turn total says nothing about a cold re-read. */
const coldShare = (calls: readonly EffectiveCall[]): number => {
  const per = calls.filter((c) => c.granularity === "call");
  const total = sum(per.map((c) => c.effective));
  return total > 0 ? sum(per.filter(isCold).map((c) => c.effective)) / total : 0;
};

/** The By braid table: usage split by role, strands merged in the range, usage per merged strand, fix rounds, cold re-reads. */
export function braidRows(db: DatabaseSync, q: Query, facts: Facts, now: Date): BraidRow[] {
  const calls = readEffective(db, q).calls;
  const group = groupOf(calls);
  const groups = new Map<string, EffectiveCall[]>();
  for (const c of calls) {
    pushTo(groups, group(c), c);
  }
  const ctx: Ctx = { db, q, by: "braid", items: facts.items, itemsNote: facts.itemsNote, now };
  const rounds = run("fix-rounds", ctx);
  const inRange = mergedInRange(q, facts.items ?? []);
  const merged = q.programme === undefined ? inRange : withProgrammes(db, inRange, facts.items ?? []).filter((i) => i.programme === undefined || i.programme === q.programme);
  return [...groups]
    .map(([key, cs]): BraidRow => {
      const effective = sum(cs.map((c) => c.effective));
      const braid = cs[0]?.braid ?? null;
      const isBraid = braid !== null && /^\d{4}$/.test(braid);
      // The row's own project: a strand or review of another project with the same number is not its.
      const projects = new Set(cs.map(projectOf));
      const mine = (project: string | undefined): boolean => project === undefined || projects.has(project);
      const n = facts.items === null || !isBraid ? null : merged.filter((i) => (i.id.split("/")[0] ?? i.id) === braid && mine(i.project)).length;
      const round = rounds.note === null && isBraid ? rounds.rows.find((r) => r.key === braid && mine(r.project))?.values["rounds"] : undefined;
      return { key, effective, calls: cs.length, roles: rolesOf(cs), merged: n, perStrand: n === null || n === 0 ? null : effective / n, fixRounds: typeof round === "number" ? round : null, cold: coldShare(cs) };
    })
    .sort((a, b) => b.effective - a.effective);
}

/** One braid row opened: its strands and its threads (all threads of the range for no group). */
export function drillOf(db: DatabaseSync, q: Query, group: string | null): Drill {
  const all = readEffective(db, q).calls;
  const of = groupOf(all);
  const calls = all.filter((c) => group === null || of(c) === group);
  const strands = new Map<string, EffectiveCall[]>();
  const threads = new Map<string, EffectiveCall[]>();
  for (const c of calls) {
    const key = c.braid === null ? "none" : c.strand === null || c.strand === "" ? `${c.braid} (braid level)` : `${c.braid}/${c.strand}`;
    pushTo(strands, key, c);
    pushTo(threads, c.thread, c);
  }
  const shown = [...threads]
    .map(([thread, cs]) => ({ thread, title: cs[0]?.title ?? null, role: cs[0]?.role ?? "unknown", effective: sum(cs.map((c) => c.effective)), calls: cs.length, cold: coldShare(cs), last: Math.max(...cs.map((c) => c.at)) }))
    .sort((a, b) => b.effective - a.effective)
    .slice(0, 60);
  const labels = threadLabels(shown.map((t) => ({ id: t.thread, title: t.title })));
  return {
    group,
    strands: group === null ? [] : [...strands].map(([key, cs]) => ({ key, effective: sum(cs.map((c) => c.effective)), calls: cs.length, roles: rolesOf(cs) })).sort((a, b) => b.effective - a.effective),
    threads: shown.map(({ title: _title, ...t }): ThreadRow => ({ ...t, label: labels.get(t.thread) ?? t.thread })),
  };
}

export interface TraceCall {
  readonly at: number;
  /** Effective usage split into [cache read, uncached input, cache write, output]. */
  readonly parts: readonly [number, number, number, number];
  readonly context: number;
  readonly gapMs: number | null;
  /** The gap before this call passed the cache TTL. */
  readonly idle: boolean;
  /** An idle call that re-wrote a large context. */
  readonly cold: boolean;
  readonly model: string;
}

export interface TraceMark {
  readonly at: number;
  readonly label: string;
}

export interface TraceView {
  readonly thread: string;
  readonly label: string;
  readonly role: string;
  readonly days: { readonly day: string; readonly calls: number }[];
  readonly day: string | null;
  readonly calls: TraceCall[];
  readonly markers: TraceMark[];
  /** T3 per-turn rows have no per-call gaps or context; they are left out and counted here. */
  readonly turns: number;
}

const EVENT_LABELS: Readonly<Record<string, string>> = { handover: "hand-off", "fresh-session": "fresh session", compaction: "compaction", "valve-ask": "valve ask" };

/** One thread call by call on one local day (the latest with calls when none is given). */
export function traceOf(db: DatabaseSync, thread: string, dayAsked: string | null): TraceView {
  const all = readEffective(db, { since: new Date(0), until: new Date(8.64e15), thread }).calls;
  const first = all[0];
  const perCall = all.filter((c) => c.granularity === "call");
  const counts = new Map<string, number>();
  for (const c of perCall) {
    counts.set(localDay(c.at), (counts.get(localDay(c.at)) ?? 0) + 1);
  }
  const days = [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([day, calls]) => ({ day, calls }));
  const day = dayAsked !== null && counts.has(dayAsked) ? dayAsked : (days[days.length - 1]?.day ?? null);
  const shown = perCall.filter((c) => localDay(c.at) === day);
  const prices = loadPrices(db);
  const calls = shown.map((c): TraceCall => {
    const p = priceFor(prices, c.model, c.at) ?? DEFAULT_PRICE;
    const t = c.tokens;
    const idle = c.gapMs !== null && c.gapMs > ttlOf(c);
    return { at: c.at, parts: [t.cache_read * p.cache_read, t.input * p.input, t.cache_write_5m * p.cache_write_5m + t.cache_write_1h * p.cache_write_1h, t.output * p.output + t.reasoning * p.reasoning], context: c.context, gapMs: c.gapMs, idle, cold: idle && isCold(c), model: c.model };
  });
  const markers: TraceMark[] = [];
  const lo = calls[0]?.at ?? 0;
  const hi = calls[calls.length - 1]?.at ?? 0;
  if (calls.length > 0 && first !== undefined) {
    const events = db
      .prepare("SELECT at, kind FROM events WHERE at >= ? AND at <= ? AND kind IN ('handover', 'fresh-session', 'compaction', 'valve-ask') AND (actor_thread = ? OR (actor_thread IS NULL AND kind = 'handover' AND (project IS NULL OR ? IS NULL OR project = ?) AND braid IS NOT NULL AND braid = ? AND IFNULL(strand, '') = ?)) ORDER BY at")
      .all(lo - 3_600_000, hi + 60_000, thread, first.project, first.project, first.braid, first.strand ?? "") as unknown as { at: number; kind: string }[];
    markers.push(...events.map((e) => ({ at: e.at, label: EVENT_LABELS[e.kind] ?? e.kind })));
    const received = db.prepare("SELECT at FROM messages WHERE receiver_thread = ? AND kind = 'handoff' AND at >= ? AND at <= ? ORDER BY at").all(thread, lo - 3_600_000, hi + 60_000) as unknown as { at: number }[];
    markers.push(...received.map((m) => ({ at: m.at, label: "hand-off received" })));
  }
  return { thread, label: first === undefined ? thread : threadLabel(first.thread, first.title), role: first?.role ?? "unknown", days, day, calls, markers: markers.sort((a, b) => a.at - b.at), turns: all.length - perCall.length };
}
