// The item metrics of 0132/E: cost per merged strand by tier, cost per review with its yield, fix rounds. They need what the
// trace tables don't hold (a strand's tier and merge), so they read an injected list of item facts (`braid stats` loads it
// from the briefs and `braid times`'s sources); without it they say why, never a zero.
import { keyOf, readEffective, type EffectiveCall } from "./stats.js";
import { pushTo } from "./group.js";
import { median, type Ctx, type ItemFact, type Metric, type MetricRow } from "./metrics.js";

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

/** The strands merged in the range with the effective usage tied to each (and the ids with no traced call); the programme filter picks strands by the programme their calls are tied to. */
export function mergedStrandSpend(ctx: Ctx, merged: readonly ItemFact[]): { spent: { item: ItemFact; effective: number }[]; without: string[] } {
  const cost = new Map<string, { effective: number; programme: string | null }>();
  // Only the calls of the braids the merged strands belong to can be summed into one of them (`keyOf(c, "strand")` starts with the call's braid): reading the whole history to throw most of it away took seconds on the Metrics page (0141).
  const braids = [...new Set(merged.map((i) => i.id.split("/")[0] ?? i.id))];
  for (const c of braids.length === 0 ? [] : readEffective(ctx.db, { ...ctx.q, since: new Date(0), programme: undefined, braids }).calls) {
    const key = keyOf(c, "strand");
    const had = cost.get(key);
    cost.set(key, { effective: (had?.effective ?? 0) + c.effective, programme: had?.programme ?? c.programme });
  }
  const spent: { item: ItemFact; effective: number }[] = [];
  const without: string[] = [];
  for (const i of merged) {
    const found = cost.get(i.id);
    if (found !== undefined && ctx.q.programme !== undefined && found.programme !== ctx.q.programme) {
      continue;
    }
    if (found === undefined && ctx.q.programme !== undefined) {
      continue;
    }
    if (found === undefined) {
      without.push(i.id);
      continue;
    }
    spent.push({ item: i, effective: found.effective });
  }
  return { spent, without };
}

/** Cost per merged strand by tier: every call tied to a strand (worker, reviewer and researcher threads; coordinators and PMs are tied to the braid, not split) of the strands merged in the range. A strand not merged is not counted. */
export function costPerMergedStrand(ctx: Ctx): Metric {
  const name = "cost-per-strand";
  const title = "Cost per merged strand, by tier";
  const how = "effective usage of calls tied to the strand (all time up to the range end), over strands whose PR merged in the range; braid-level coordinator and PM usage is not split across strands";
  if (ctx.items === null) {
    return { name, title, how, columns: [], rows: [], note: ctx.itemsNote };
  }
  const merged = ctx.items.filter((i) => i.merged !== null && Date.parse(i.merged) >= ctx.q.since.getTime() && Date.parse(i.merged) < ctx.q.until.getTime());
  if (merged.length === 0) {
    return { name, title, how, columns: [], rows: [], note: `no strand merged in this range (of ${ctx.items.length} items with a launch or PR record)` };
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
    rows.push({ key: "no calls", values: { strands: without.length, effective: null, mean: null, median: null }, note: `merged strands with no traced call tied to them (${without.slice(0, 5).join(", ")}${without.length > 5 ? ", ..." : ""})` });
  }
  return {
    name,
    title,
    how,
    note: null,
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
  readonly item: string;
  readonly effective: number;
}

/** The reviewer threads with calls in the range, each once, with the item it reviews. */
function reviewerThreads(ctx: Ctx): ReviewThread[] {
  const byThread = new Map<string, EffectiveCall[]>();
  for (const c of readEffective(ctx.db, ctx.q).calls.filter((x) => x.role === "reviewer")) {
    pushTo(byThread, c.thread, c);
  }
  return [...byThread].map(([thread, calls]) => {
    const first = calls[0] as EffectiveCall;
    return { thread, group: ctx.by === null ? "all" : keyOf(first, ctx.by), item: keyOf(first, "strand"), effective: sum(calls.map((c) => c.effective)) };
  });
}

/** Cost per review and review yield. The review record holds no finding count, so each review is an unknown yield, not zero findings. */
export function reviews(ctx: Ctx): Metric {
  const name = "reviews";
  const title = "Cost per review and review yield";
  const how = "a review is a reviewer thread with calls in the range; its cost is its effective usage; yield (blocking findings) is counted only where the review record holds a count: none does, so every review is \"unknown yield\"";
  const threads = reviewerThreads(ctx);
  if (threads.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no reviewer thread has calls in this range" };
  }
  const groups = new Map<string, ReviewThread[]>();
  for (const t of threads) {
    pushTo(groups, t.group, t);
  }
  const rows: MetricRow[] = [...groups].map(([key, ts]) => ({ key, values: { reviews: ts.length, effective: sum(ts.map((t) => t.effective)), perReview: sum(ts.map((t) => t.effective)) / ts.length, yield: `unknown (${ts.length})` } }));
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
  const threads = reviewerThreads(ctx).filter((t) => t.item !== "none");
  if (threads.length === 0) {
    return { name, title, how, columns: [], rows: [], note: "no reviewer thread tied to an item has calls in this range" };
  }
  const groups = new Map<string, Map<string, number>>();
  for (const t of threads) {
    const items = groups.get(t.group) ?? new Map<string, number>();
    items.set(t.item, (items.get(t.item) ?? 0) + 1);
    groups.set(t.group, items);
  }
  const rows: MetricRow[] = [...groups].map(([key, items]) => {
    const counts = [...items.values()];
    const rounds = sum(counts.map((n) => n - 1));
    return { key, values: { items: counts.length, reviews: sum(counts), rounds, perItem: rounds / counts.length } };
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
