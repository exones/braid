// The item metrics of 0132/E: cost per merged strand by tier, cost per review with its yield, fix rounds. They need what the
// trace tables don't hold (a strand's tier and merge), so they read an injected list of item facts (`braid stats` loads it
// from the briefs and `braid times`'s sources); without it they say why, never a zero.
import type { DatabaseSync } from "node:sqlite";
import { grouping, keyOf, projectOf, readEffective, sharedOnce, type EffectiveCall, type GroupName } from "./stats.js";
import { pushTo } from "./group.js";
import { COORDINATION_ROLES, median, type Ctx, type ItemFact, type Metric, type MetricRow } from "./metrics.js";

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

const braidOf = (id: string): string => id.split("/")[0] ?? id;
const unplanned = (i: ItemFact): boolean => i.programme === null && i.project !== undefined;

/**
 * For the braids of `items` that no plan names: the programmes the calls of each item carry, by `project id`, over all time. Driven
 * from the threads, a few thousand rows, with one seek in the index on `calls (thread, at)` each: never a scan of the calls.
 */
function programmesOfCalls(db: DatabaseSync, items: readonly ItemFact[]): Map<string, Set<string>> {
  const braids = [...new Set(items.filter(unplanned).map((i) => braidOf(i.id)))];
  const rows = db
    .prepare(
      `SELECT DISTINCT t.braid, t.strand, t.programme, COALESCE(t.project, (SELECT c.project FROM calls c WHERE c.thread = t.thread AND c.project IS NOT NULL LIMIT 1)) AS project
       FROM threads t WHERE t.braid IN (${braids.map(() => "?").join(", ")}) AND t.programme IS NOT NULL AND t.programme <> ''
       AND EXISTS (SELECT 1 FROM calls c WHERE c.thread = t.thread)`,
    )
    .all(...braids) as unknown as { braid: string; strand: string | null; programme: string; project: string | null }[];
  const seen = new Map<string, Set<string>>();
  for (const r of rows) {
    const key = `${projectOf(r)} ${r.strand === null || r.strand === "" ? r.braid : `${r.braid}/${r.strand}`}`;
    seen.set(key, (seen.get(key) ?? new Set()).add(r.programme));
  }
  return seen;
}

/**
 * `items` with the programme of those no plan names (`programme: null`): the one programme the item's own calls carry in its own
 * project; with none or several it stays without one. A plan's programme is never changed. `all` is the whole list `items` is taken
 * from: the calls are asked about its braids once per page request, and not at all when no item of `items` needs it.
 */
export function withProgrammes(db: DatabaseSync, items: readonly ItemFact[], all: readonly ItemFact[] = items): readonly ItemFact[] {
  if (!items.some(unplanned)) {
    return items;
  }
  const seen = sharedOnce(all, () => programmesOfCalls(db, all));
  return items.map((i) => {
    const own = i.programme === null ? seen.get(`${i.project} ${i.id}`) : undefined;
    return own?.size === 1 ? { ...i, programme: [...own][0] as string } : i;
  });
}

/** The threads tied to one of these items, in its project (a thread with no project of its own may be: its calls say). */
function threadsOfItems(db: DatabaseSync, items: readonly ItemFact[]): string[] {
  const braids = [...new Set(items.map((i) => braidOf(i.id)))];
  const rows = db.prepare(`SELECT thread, braid, strand, project FROM threads WHERE braid IN (${braids.map(() => "?").join(", ")})`).all(...braids) as unknown as { thread: string; braid: string; strand: string | null; project: string | null }[];
  const ids = new Set(items.map((i) => i.id));
  const wanted = new Set(items.map((i) => (i.project === undefined ? i.id : `${i.project} ${i.id}`)));
  return rows
    .filter((r) => {
      const id = r.strand === null || r.strand === "" ? r.braid : `${r.braid}/${r.strand}`;
      return wanted.has(id) || (r.project === null ? ids.has(id) : wanted.has(`${r.project} ${id}`));
    })
    .map((r) => r.thread);
}

/**
 * The strands merged in the range with the effective usage tied to each (and the ids with no traced call). A call counts for the strand of
 * its own project only; the programme and project filters pick strands by the item's own project and programme. An item that names no
 * project or programme (a caller's own list) is matched by id alone, and its programme by the calls tied to it. Coordinators' and PMs'
 * calls are left out: a story without strands shares its braid number with them. Unknown roles stay counted.
 */
export function mergedStrandSpend(ctx: Ctx, merged: readonly ItemFact[]): { spent: { item: ItemFact; effective: number }[]; without: string[] } {
  const cost = new Map<string, { effective: number; programme: string | null }>();
  const add = (key: string, c: EffectiveCall): void => {
    const had = cost.get(key);
    cost.set(key, { effective: (had?.effective ?? 0) + c.effective, programme: had?.programme ?? c.programme });
  };
  // Only the calls of the merged strands' own threads are summed into one of them: reading the whole history to throw most of it away
  // took seconds on the Metrics page (0141), and so did reading every thread of their braids once every project's braids counted (0201/C).
  const threads = merged.length === 0 ? [] : threadsOfItems(ctx.db, merged);
  for (const c of threads.length === 0 ? [] : readEffective(ctx.db, { ...ctx.q, since: new Date(0), programme: undefined, threads }).calls) {
    if (COORDINATION_ROLES.includes(c.role)) {
      continue;
    }
    const key = keyOf(c, "strand");
    add(key, c);
    add(`${projectOf(c)} ${key}`, c);
  }
  const spent: { item: ItemFact; effective: number }[] = [];
  const without: string[] = [];
  const several = new Set(merged.map((i) => i.project)).size > 1;
  for (const i of ctx.q.programme === undefined ? merged : withProgrammes(ctx.db, merged, ctx.items ?? merged)) {
    if (ctx.q.project !== undefined && i.project !== undefined && i.project !== ctx.q.project) {
      continue;
    }
    const found = cost.get(i.project === undefined ? i.id : `${i.project} ${i.id}`);
    if (ctx.q.programme !== undefined && (i.programme !== undefined ? i.programme : (found?.programme ?? null)) !== ctx.q.programme) {
      continue;
    }
    if (found === undefined) {
      without.push(several && i.project !== undefined ? `${i.project} ${i.id}` : i.id);
      continue;
    }
    spent.push({ item: i, effective: found.effective });
  }
  return { spent, without };
}

/** The items whose PR merged in the range: the merged strands of every figure per merged strand. */
export const mergedInRange = (q: Ctx["q"], items: readonly ItemFact[]): ItemFact[] => items.filter((i) => i.merged !== null && Date.parse(i.merged) >= q.since.getTime() && Date.parse(i.merged) < q.until.getTime());

/** Cost per merged strand by tier: every call tied to a strand or story, without coordinators' and PMs', of those merged in the range. A strand not merged is not counted. */
export function costPerMergedStrand(ctx: Ctx): Metric {
  const name = "cost-per-strand";
  const title = "Cost per merged strand, by tier";
  const how = "the strand's own threads, without its coordinator and PM (also for a story without strands; unknown roles count): effective usage of calls tied to the strand (all time up to the range end), over strands whose PR merged in the range; coordinator and PM usage is not split across strands";
  const warnings = ctx.itemNotes === undefined || ctx.itemNotes.length === 0 ? {} : { warnings: ctx.itemNotes };
  if (ctx.items === null) {
    return { name, title, how, columns: [], rows: [], note: ctx.itemsNote, ...warnings };
  }
  const merged = mergedInRange(ctx.q, ctx.items);
  if (merged.length === 0) {
    return { name, title, how, columns: [], rows: [], note: `no strand merged in this range (of ${ctx.items.length} items with a launch or PR record)`, ...warnings };
  }
  const { spent, without } = mergedStrandSpend(ctx, merged);
  const tiers = new Map<string, number[]>();
  for (const s of spent) {
    const tier = s.item.tier ?? "untiered";
    pushTo(tiers, tier, s.effective);
  }
  const rows: MetricRow[] = [...tiers]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, xs]) => ({ key, values: { strands: xs.length, effective: sum(xs), mean: sum(xs) / xs.length, median: median(xs) } }));
  if (without.length > 0) {
    rows.push({ key: "no calls", values: { strands: without.length, effective: null, mean: null, median: null }, note: `merged strands with no traced call of their own, coordinator and PM left out (${without.slice(0, 5).join(", ")}${without.length > 5 ? ", ..." : ""})` });
  }
  return {
    name,
    title,
    how,
    note: null,
    ...warnings,
    columns: [
      { id: "strands", label: "strands", kind: "int" },
      { id: "effective", label: "effective", kind: "usage" },
      { id: "mean", label: "mean", kind: "usage" },
      { id: "median", label: "median", kind: "usage" },
    ],
    rows,
  };
}

interface ReviewThread {
  readonly thread: string;
  readonly group: string;
  /** The item it reviews, told apart by project; `none` when tied to none. */
  readonly item: string;
  readonly effective: number;
}

/**
 * One call of each reviewer thread with calls in the range, whatever its programme: its first, without its usage. Fix rounds count
 * threads, so the range's calls aren't read again for them.
 */
function reviewerFirstCalls(db: DatabaseSync, q: Ctx["q"]): EffectiveCall[] {
  const where = ["t.role = 'reviewer'"];
  const args: (string | number)[] = [q.since.getTime(), q.until.getTime()];
  if (q.project !== undefined) {
    where.push("COALESCE(t.project, c.project) = ?");
    args.push(q.project);
  }
  if (q.provider !== undefined) {
    where.push("t.provider = ?");
    args.push(q.provider);
  }
  if (q.thread !== undefined) {
    where.push("t.thread = ?");
    args.push(q.thread);
  }
  const rows = db
    .prepare(
      `SELECT t.thread, t.role, t.braid, t.strand, t.programme, COALESCE(t.project, c.project) AS project, c.model, c.at
       FROM threads t JOIN calls c ON c.rowid = (SELECT f.rowid FROM calls f WHERE f.thread = t.thread AND f.at >= ? AND f.at < ? ORDER BY f.at LIMIT 1)
       WHERE ${where.join(" AND ")}`,
    )
    .all(...args) as unknown as EffectiveCall[];
  return rows.map((r) => ({ ...r, model: r.model ?? "unknown", effective: 0 }));
}

/** The reviewer threads with calls in the range, each once, with the item it reviews. */
function reviewerThreads(ctx: Ctx): { threads: ReviewThread[]; name(group: string): GroupName } {
  const range = readEffective(ctx.db, ctx.q).calls;
  let calls = range.filter((x) => x.role === "reviewer");
  const { programme } = ctx.q;
  const items = ctx.items ?? [];
  if (programme !== undefined && items.length > 0) {
    // A review belongs to the programme of the item it reviews, as a strand's cost does; its own thread's counts only for an item with no record.
    const all = reviewerFirstCalls(ctx.db, ctx.q);
    const keyOfItem = (c: EffectiveCall): string => `${projectOf(c)} ${keyOf(c, "strand")}`;
    const reviewed = new Set(all.map(keyOfItem));
    const known = new Map(withProgrammes(ctx.db, items.filter((i) => reviewed.has(`${i.project} ${i.id}`)), items).map((i) => [`${i.project} ${i.id}`, i.programme]));
    calls = all.filter((c) => {
      const of = known.get(keyOfItem(c));
      return (of === undefined ? c.programme : of) === programme;
    });
  }
  // The whole range decides whether rows name their project, also when only one project has reviewers.
  const group = grouping(ctx.by, [...range, ...calls]);
  const byThread = new Map<string, EffectiveCall[]>();
  for (const c of calls) {
    pushTo(byThread, c.thread, c);
  }
  const threads = [...byThread].map(([thread, own]) => {
    const first = own[0] as EffectiveCall;
    const item = keyOf(first, "strand");
    return { thread, group: group.of(first), item: item === "none" ? item : `${projectOf(first)} ${item}`, effective: sum(own.map((c) => c.effective)) };
  });
  return { threads, name: group.name };
}

/** Cost per review and review yield. The review record holds no finding count, so each review is an unknown yield, not zero findings. */
export function reviews(ctx: Ctx): Metric {
  const name = "reviews";
  const title = "Cost per review and review yield";
  const how = "a review is a reviewer thread with calls in the range; its cost is its effective usage; yield (blocking findings) is counted only where the review record holds a count: none does, so every review is \"unknown yield\"";
  // Cost per review is a figure of usage, so it follows the threads' own programme, as usage does.
  const { threads, name: nameOf } = reviewerThreads({ ...ctx, items: null });
  if (threads.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no reviewer thread has calls in this range" };
  }
  const groups = new Map<string, ReviewThread[]>();
  for (const t of threads) {
    pushTo(groups, t.group, t);
  }
  const rows: MetricRow[] = [...groups].map(([group, ts]) => ({ ...nameOf(group), values: { reviews: ts.length, effective: sum(ts.map((t) => t.effective)), perReview: sum(ts.map((t) => t.effective)) / ts.length, yield: `unknown (${ts.length})` } }));
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "reviews", label: "reviews", kind: "int" },
      { id: "effective", label: "effective", kind: "usage" },
      { id: "perReview", label: "per review", kind: "usage" },
      { id: "yield", label: "blocking findings", kind: "text" },
    ],
    rows,
  };
}

/** Fix rounds: a new review of the same item after the first is one more round (a fix is re-reviewed by a new reviewer thread). Inferred from reviewer threads. */
export function fixRounds(ctx: Ctx): Metric {
  const name = "fix-rounds";
  const title = "Fix rounds (reviews of an item after its first)";
  const how = "per item, reviewer threads with calls in the range minus one; reviewer threads tied to no item are not counted";
  const read = reviewerThreads(ctx);
  const threads = read.threads.filter((t) => t.item !== "none");
  if (threads.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no reviewer thread tied to an item has calls in this range" };
  }
  const groups = new Map<string, Map<string, number>>();
  for (const t of threads) {
    const items = groups.get(t.group) ?? new Map<string, number>();
    items.set(t.item, (items.get(t.item) ?? 0) + 1);
    groups.set(t.group, items);
  }
  const rows: MetricRow[] = [...groups].map(([group, items]) => {
    const counts = [...items.values()];
    const rounds = sum(counts.map((n) => n - 1));
    return { ...read.name(group), values: { items: counts.length, reviews: sum(counts), rounds, perItem: rounds / counts.length } };
  });
  return {
    name,
    title,
    how,
    note: null,
    columns: [
      { id: "items", label: "items reviewed", kind: "int" },
      { id: "reviews", label: "reviews", kind: "int" },
      { id: "rounds", label: "fix rounds", kind: "int" },
      { id: "perItem", label: "per item", kind: "ratio" },
    ],
    rows,
  };
}

/** Live-check failures: no table records the result of a live check, so there is no figure to give. */
export function liveCheckFailures(): Metric {
  return {
    name: "live-checks",
    title: "Live-check failures",
    how: "no source",
    columns: [],
    rows: [],
    note: "nothing in the trace tables records the result of a live check (a worker's or the PM's); a failed check is only visible as a later fix round",
  };
}
