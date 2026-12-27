// The Metrics page's data (0132/B, F): `GET /api/metrics?programme=<slug|all>&days=<n>&provider=<p>&compare=1` is the Overview (effective
// usage per day stacked by role, the tiles, the markers) with the By braid table; `/api/metrics/drill?...&group=<braid>` opens a row;
// `/api/metrics/trace?thread=<id>&day=<date>` is one thread call by call; `/api/metrics/control?baseline=<name>` is the Control view (the saved baselines and the comparison of the last N days with one). Read-only; with tracing off or no database the view says how
// to turn tracing on.
import type { DatabaseSync } from "node:sqlite";
import { braidHome } from "../notify/config.js";
import { laterPeriod } from "../commands/stats-compare.js";
import { readBaselines, type Baseline } from "../trace/baselines.js";
import { compare, type Comparison } from "../trace/compare.js";
import { weeklyAllowanceKept } from "../trace/calibrate.js";
import { readTrace } from "../trace/config.js";
import { dataFingerprint } from "../trace/fingerprint.js";
import { computeStats, dailyByRole, openReadOnly, programmesIn, readEffective, sharingReads, untaggedUsage, type MetricsView, type Query } from "../trace/stats.js";
import { braidRows, drillOf, itemFacts, markersOf, providersIn, tilesOf, traceOf, type BraidRow, type Drill, type Facts, type Marker, type Tile, type TraceView } from "./metrics-page.js";

export const METRIC_DAYS = [7, 14, 30, 90] as const;
export const ALL_PROGRAMMES = "all";

/** The cache key of a page request: its path and its data parameters, sorted; `fresh` and anything else that doesn't change the answer is left out, so a refresh and the live ticks share one entry. */
export function answerKey(path: string, params: URLSearchParams): string {
  const data = ["programme", "days", "provider", "compare", "group", "thread", "day", "baseline"].map((k) => [k, params.get(k)] as const).filter(([, v]) => v !== null);
  return `${path}?${data.map(([k, v]) => `${k}=${v}`).join("&")}`;
}

const answers = new Map<string, { at: number; value: unknown }>();
/** When a page request last came (a `kept` call; the board's own refresh uses `keep` and does not count): the board warms the page's reads only while someone uses it. */
let usedAt = Number.NEGATIVE_INFINITY;
const IN_USE_MS = 300_000;
/** An answer computed at most every 20 s per key (a refresh asks `fresh` and gets a new one). A page request: it marks the page as in use. */
export function kept<T>(key: string, fresh: boolean, compute: () => T, now: number = Date.now()): T {
  usedAt = now;
  return keep(key, fresh, compute, now);
}

/** `kept` without marking use: what the board's own warm tick calls, so its refresh cannot keep itself going. */
function keep<T>(key: string, fresh: boolean, compute: () => T, now: number): T {
  const had = answers.get(key);
  if (!fresh && had !== undefined && now - had.at < 20_000) {
    return had.value as T;
  }
  const value = compute();
  // An answer still waiting for the item records is not kept: the page asks again in a moment and gets the finished one.
  if ((value as { itemsPending?: boolean } | null)?.itemsPending === true) {
    answers.delete(key);
    return value;
  }
  answers.set(key, { at: now, value });
  if (answers.size > 200) {
    answers.delete(answers.keys().next().value as string);
  }
  return value;
}

/** One role's usage in the range, with the compared range's when asked (share: 0 to 1 of the range's total). */
export interface RoleUsage {
  readonly role: string;
  readonly effective: number;
  readonly share: number;
  readonly was: { readonly effective: number; readonly share: number } | null;
}

export interface MetricsPageView extends MetricsView {
  readonly byRole: RoleUsage[];
  readonly providers: string[];
  readonly provider: string | null;
  readonly tiles: Tile[];
  readonly markers: Marker[];
  readonly braids: BraidRow[];
  /** Whether the tiles carry the compared range's figures, and the range they are compared with. */
  readonly compare: { readonly since: string; readonly until: string } | null;
  /** True while the item records are still being read for the first time: the strand figures wait for them and the page asks again. */
  readonly itemsPending: boolean;
  /** What the strand figures leave out: a project that can't be read, a list cut at its limit. */
  readonly itemNotes: readonly string[];
}

export interface PageOptions {
  readonly provider?: string | null;
  readonly compare?: boolean;
  /** The item facts (tests); read from the checkout and GitHub, at most every 5 minutes, when not given. */
  readonly facts?: Facts;
  /** Give the view made before when nothing it is made of changed; the Refresh button doesn't. */
  readonly reuse?: boolean;
}

/** The views made lately, by the database's content, the day and what was asked (0097/D): a collect writes every 5 minutes, and making a view reads and adds up every call of the range on the event loop. */
const views = new Map<string, { readonly at: number; readonly facts: Facts; readonly view: MetricsPageView }>();
const VIEW_KEPT_MS = 300_000;

const empty = (now: Date, note: string | null, on: boolean): MetricsPageView => ({ on, note, programmes: [], programme: null, since: now.toISOString(), until: now.toISOString(), roles: [], days: [], total: 0, unpriced: [], untagged: { effective: 0, of: 0 }, remote: 0, byRole: [], providers: [], provider: null, tiles: [], markers: [], braids: [], compare: null, itemsPending: false, itemNotes: [] });

/** What each Metrics request answers on a demo board: no data, and why. Nothing is read. */
export function sampleMetrics(path: string, group: string | null, now: Date = new Date()): object {
  const note = "The demo board reads no trace data: a real board's Metrics page shows your own usage.";
  if (path === "/api/metrics/trace") {
    return { note };
  }
  if (path === "/api/metrics/drill") {
    return { group, strands: [], threads: [] };
  }
  if (path === "/api/metrics/control") {
    return { on: true, note, baselines: [], comparison: null };
  }
  return empty(now, note, true);
}

/** Opens the database for a read; the callback's result, or the view that says why there is none. */
function reading<T>(home: string, fallback: (note: string | null, on: boolean) => T, use: (db: import("node:sqlite").DatabaseSync) => T): T {
  const config = readTrace(home);
  if (config === null || !config.enabled) {
    return fallback("Tracing is off. Turn it on with `braid trace on`; the board then collects the calls every 5 minutes and this page fills in.", false);
  }
  const opened = openReadOnly(config.path);
  if ("unavailable" in opened) {
    return fallback(`${opened.unavailable}. Run \`braid trace collect\` or wait for the board's next collect.`, true);
  }
  try {
    return use(opened.db);
  } finally {
    opened.db.close();
  }
}

let warmedFor: string | null = null;
let startedWarm = false;
/** How many times the warm tick read the weekly allowance and the range (the tests count them). */
export const warmReads = { count: 0 };
/** The key of the request the page makes first: `/api/metrics?days=7`. */
const DEFAULT_KEY = answerKey("/api/metrics", new URLSearchParams("days=7"));
const ANSWER_REFRESH_MS = 10_000;

/** Reads what every Metrics request needs and keeps (the weekly allowance, and the default view's 7-day range of calls) while the page is in use (a request in the last 5 minutes), when the trace database has changed since the last time, so the request that follows a collect finds them and doesn't pay for them. Cheap when nothing changed (a stat and a count). Never throws. */
export function warmMetrics(home: string = braidHome(), now: Date = new Date()): void {
  // The first tick after the board starts reads the weekly allowance and the default range once, as before anyone asks. After that nothing is read while nobody has asked for a page in the last 5 minutes: the next request pays for it.
  const inUse = now.getTime() - usedAt < IN_USE_MS;
  if (!inUse && startedWarm) {
    return;
  }
  startedWarm = true;
  try {
    reading(home, () => undefined, (db) => {
      const fingerprint = dataFingerprint(db);
      if (fingerprint !== null && fingerprint === warmedFor) {
        return;
      }
      warmReads.count += 1;
      sharingReads(() => {
        weeklyAllowanceKept(db);
        const { since, until } = rangeOf(7, now);
        const programme = programmesIn(db)[0];
        readEffective(db, { since, until, programme });
        untaggedUsage(db, { since, until });
      });
      warmedFor = fingerprint;
    });
    // The answer to the page's own first request is kept ready while the page is in use (refreshed after 10 s of a 20 s life), so an open or a reload finds it, however busy the loop is with the board's other work. Before the first request nothing is kept: the first open computes its answer.
    const nowMs = now.getTime();
    const had = answers.get(DEFAULT_KEY);
    if (inUse && (had === undefined || nowMs - had.at >= ANSWER_REFRESH_MS)) {
      keep(DEFAULT_KEY, true, () => metricsView(null, 7, home, now, { provider: null, compare: false, reuse: true }), nowMs);
    }
  } catch {
    // The first request reads it and says what is wrong.
  }
}

/** The range: the last `days` local days including today. */
export function rangeOf(days: number, now: Date): { range: number; since: Date; until: Date } {
  const range = METRIC_DAYS.includes(days as (typeof METRIC_DAYS)[number]) ? days : 7;
  return { range, since: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (range - 1)), until: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) };
}

/** Usage by role for the range and, when compared, the range before: the numbers of `braid stats --by role`, heaviest first. */
function usageByRole(db: DatabaseSync, q: Query, prev: Query | null): RoleUsage[] {
  const now = computeStats(db, "role", q).rows;
  const before = prev === null ? null : computeStats(db, "role", prev).rows;
  const roles = [...now.map((r) => r.key), ...(before ?? []).map((r) => r.key).filter((r) => !now.some((n) => n.key === r))];
  const at = (rows: typeof now, role: string): { effective: number; share: number } => {
    const r = rows.find((x) => x.key === role);
    return { effective: r?.effective ?? 0, share: r?.share ?? 0 };
  };
  return roles.map((role) => ({ role, ...at(now, role), was: before === null ? null : at(before, role) }));
}

/** The page's view: `programme` omitted is the most recently active one. */
export function metricsView(programme: string | null, days: number, home: string = braidHome(), now: Date = new Date(), options: PageOptions = {}): MetricsPageView {
  return reading(
    home,
    (note, on) => empty(now, note, on),
    (db) => sharingReads(() => {
      const { range, since, until } = rangeOf(days, now);
      const facts = options.facts ?? itemFacts(now.getTime());
      const mark = dataFingerprint(db);
      const key = JSON.stringify([mark, since.getTime(), range, programme, options.provider ?? null, options.compare === true]);
      const had = options.reuse === true && mark !== null ? views.get(key) : undefined;
      if (had !== undefined && had.facts === facts && now.getTime() - had.at < VIEW_KEPT_MS) {
        return had.view;
      }
      const programmes = programmesIn(db);
      const chosen = programme === ALL_PROGRAMMES ? null : (programme ?? programmes[0] ?? null);
      const providers = providersIn(db);
      const provider = options.provider !== undefined && options.provider !== null && providers.includes(options.provider) ? options.provider : null;
      const q = { since, until, programme: chosen ?? undefined, provider: provider ?? undefined };
      const data = dailyByRole(db, q);
      const prev = options.compare === true ? { ...q, since: new Date(since.getFullYear(), since.getMonth(), since.getDate() - range), until: since } : null;
      const view: MetricsPageView = {
        on: true,
        note: null,
        programmes,
        programme: chosen,
        since: since.toISOString(),
        until: until.toISOString(),
        ...data,
        byRole: usageByRole(db, q, prev),
        providers,
        provider,
        tiles: tilesOf(db, q, facts, now, prev),
        markers: markersOf(db, q),
        braids: braidRows(db, q, facts, now),
        compare: prev === null ? null : { since: prev.since.toISOString(), until: prev.until.toISOString() },
        itemsPending: facts.pending === true,
        itemNotes: facts.notes ?? [],
      };
      views.delete(key);
      views.set(key, { at: now.getTime(), facts, view });
      if (views.size > 20) {
        views.delete(views.keys().next().value as string);
      }
      return view;
    }),
  );
}

/** A braid row opened (or, with no group, the heaviest threads of the range). */
export function metricsDrill(programme: string | null, days: number, group: string | null, provider: string | null, home: string = braidHome(), now: Date = new Date()): Drill {
  return reading(
    home,
    () => ({ group, strands: [], threads: [] }),
    (db) => {
      const { since, until } = rangeOf(days, now);
      const programmes = programmesIn(db);
      const chosen = programme === ALL_PROGRAMMES ? null : (programme ?? programmes[0] ?? null);
      return drillOf(db, { since, until, programme: chosen ?? undefined, provider: provider ?? undefined }, group);
    },
  );
}

/** One thread call by call on one day. */
export function metricsTrace(thread: string, day: string | null, home: string = braidHome()): TraceView | { readonly note: string } {
  return reading<TraceView | { readonly note: string }>(
    home,
    (note) => ({ note: note ?? "no trace database" }),
    (db) => traceOf(db, thread, day),
  );
}

export interface ControlView {
  readonly on: boolean;
  readonly note: string | null;
  readonly baselines: Baseline[];
  readonly selected: string | null;
  /** The comparison of the baseline with the last N days (N = its length), the same numbers as `braid stats compare`. */
  readonly comparison: Comparison | null;
  /** True while the item records are read for the first time: the page asks again in a moment. */
  readonly itemsPending: boolean;
}

/** The Control view: every saved baseline, and the comparison with the chosen one (the first when none is named). */
export function metricsControl(baseline: string | null, home: string = braidHome(), now: Date = new Date(), facts: Facts = itemFacts(now.getTime())): ControlView {
  const baselines = readBaselines(home);
  const chosen = baselines.find((b) => b.name === baseline) ?? baselines[0] ?? null;
  const base = { baselines, selected: chosen?.name ?? null, itemsPending: facts.pending === true };
  return reading<ControlView>(
    home,
    (note, on) => ({ ...base, on, note, comparison: null }),
    (db) => {
      if (chosen === null) {
        return { ...base, on: true, note: "No baseline is saved yet. Save a period to compare later ones with: braid stats baseline save <name> --since <date> --until <date> [--programme <slug>].", comparison: null };
      }
      const later = laterPeriod(chosen, null, null, now);
      return { ...base, on: true, note: null, comparison: sharingReads(() => compare({ db, baseline: chosen, ...later, items: facts.items, itemsNote: facts.itemsNote, itemNotes: facts.notes })) };
    },
  );
}

export type { MetricsView, BraidRow, Drill, Marker, Tile, TraceView };
