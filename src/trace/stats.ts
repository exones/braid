// Effective usage from the trace database (0132/B): each call's tokens weighted by the price in force at its time, summed by a
// dimension. Read-only: every function takes a connection and never writes. A price row is `(model, since)`; a model ending in
// `*` is a prefix; the row in force is the longest matching model with the latest `since` not after the call. A model with no
// row is counted at the default (Sonnet's) and listed as unpriced. Read-only on a database a newer braid wrote is refused.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_VERSION, TraceError } from "./db.js";
import { dataFingerprint } from "./fingerprint.js";

export const BY = ["role", "braid", "strand", "thread", "model", "day"] as const;
export type By = (typeof BY)[number];

export interface PriceRow {
  readonly model: string;
  readonly since: string;
  readonly input: number;
  readonly cache_read: number;
  readonly cache_write_5m: number;
  readonly cache_write_1h: number;
  readonly output: number;
  readonly reasoning: number;
}

/** What an unpriced model is counted at: Sonnet's weights (input 1, read 0.1, writes 1.25 and 2, output 5). */
export const DEFAULT_PRICE: PriceRow = { model: "default", since: "", input: 1, cache_read: 0.1, cache_write_5m: 1.25, cache_write_1h: 2, output: 5, reasoning: 0 };

export interface CallTokens {
  readonly input: number;
  readonly cache_read: number;
  readonly cache_write_5m: number;
  readonly cache_write_1h: number;
  readonly output: number;
  readonly reasoning: number;
}

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The price row in force for `model` at `atMs`, or null when no row names the model (it is unpriced). Before a model's first row, the first row counts. */
export function priceFor(rows: readonly PriceRow[], model: string | null, atMs: number): PriceRow | null {
  if (model === null) {
    return null;
  }
  const mine = rows.filter((r) => (r.model.endsWith("*") ? model.startsWith(r.model.slice(0, -1)) : r.model === model));
  if (mine.length === 0) {
    return null;
  }
  // The most specific model name wins (an exact name, else the longest prefix), then the latest `since` not after the call.
  const specificity = (r: PriceRow): number => (r.model.endsWith("*") ? r.model.length - 1 : Number.MAX_SAFE_INTEGER);
  const best = Math.max(...mine.map(specificity));
  const named = mine.filter((r) => specificity(r) === best).sort((a, b) => a.since.localeCompare(b.since));
  const day = dayOf(atMs);
  const inForce = named.filter((r) => r.since <= day);
  return inForce.length > 0 ? (inForce[inForce.length - 1] as PriceRow) : (named[0] as PriceRow);
}

/** The same lookup as `priceFor` over one set of price rows, resolved per model once (the rows in force per model, sorted by `since`) and per day once, instead of filtering and sorting every row for every call. */
export function priceIndex(rows: readonly PriceRow[]): (model: string | null, atMs: number) => PriceRow | null {
  const perModel = new Map<string, readonly PriceRow[] | null>();
  const days = new Map<number, string>();
  const namedFor = (model: string): readonly PriceRow[] | null => {
    const mine = rows.filter((r) => (r.model.endsWith("*") ? model.startsWith(r.model.slice(0, -1)) : r.model === model));
    if (mine.length === 0) {
      return null;
    }
    const specificity = (r: PriceRow): number => (r.model.endsWith("*") ? r.model.length - 1 : Number.MAX_SAFE_INTEGER);
    const best = Math.max(...mine.map(specificity));
    return mine.filter((r) => specificity(r) === best).sort((x, y) => x.since.localeCompare(y.since));
  };
  return (model, atMs) => {
    if (model === null) {
      return null;
    }
    let named = perModel.get(model);
    if (named === undefined) {
      named = namedFor(model);
      perModel.set(model, named);
    }
    if (named === null) {
      return null;
    }
    const bucket = Math.floor(atMs / 86_400_000);
    let day = days.get(bucket);
    if (day === undefined) {
      day = dayOf(atMs);
      days.set(bucket, day);
    }
    let inForce: PriceRow | null = null;
    for (const r of named) {
      if (r.since <= day) {
        inForce = r;
      }
    }
    return inForce ?? (named[0] as PriceRow);
  };
}

/** A call's effective usage: each token kind times its weight. */
export const effectiveOf = (t: CallTokens, p: PriceRow): number =>
  t.input * p.input + t.cache_read * p.cache_read + t.cache_write_5m * p.cache_write_5m + t.cache_write_1h * p.cache_write_1h + t.output * p.output + t.reasoning * p.reasoning;

/** Opens the database for reading only; null (with the reason) when it can't be read. Never creates it. */
export function openReadOnly(path: string): { readonly db: DatabaseSync } | { readonly unavailable: string } {
  if (!existsSync(path)) {
    return { unavailable: `no trace database at ${path} yet` };
  }
  try {
    const db = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
    try {
      db.exec("PRAGMA query_only = ON");
      const row = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value?: string } | undefined;
      const version = Number(row?.value ?? 0);
      if (version > SCHEMA_VERSION) {
        throw new TraceError(`the trace database has schema version ${version}, newer than this braid's ${SCHEMA_VERSION}: update braid`);
      }
      return { db };
    } catch (error) {
      db.close();
      throw error;
    }
  } catch (error) {
    return { unavailable: `the trace database can't be read: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export interface Query {
  readonly since: Date;
  readonly until: Date;
  readonly project?: string | undefined;
  readonly programme?: string | undefined;
  /** The thread's provider (a thread with no known provider matches none). */
  readonly provider?: string | undefined;
  /** One thread: its id, or `session <8 hex>` for calls tied to no thread. */
  readonly thread?: string | undefined;
  /** Only the calls of threads tied to one of these braids (a story's number, as the threads name it). */
  readonly braids?: readonly string[] | undefined;
  /** Only the calls of these threads (by their index, so only those calls are read). */
  readonly threads?: readonly string[] | undefined;
}

export interface EffectiveCall {
  readonly at: number;
  readonly role: string;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly thread: string;
  readonly model: string;
  readonly effective: number;
  readonly priced: boolean;
  /** What the metrics (0132/E) read besides the usage: the thread's programme and title, the call's tokens, context size, gap since the previous call and granularity. */
  readonly programme: string | null;
  /** The repository name of the call's thread (or the call's own), a hash for a folder no listed project has; null when unknown. */
  readonly project: string | null;
  readonly title: string | null;
  readonly tokens: CallTokens;
  readonly context: number;
  readonly gapMs: number | null;
  readonly granularity: string;
}

export interface Read {
  readonly calls: EffectiveCall[];
  /** Models counted at the default, with their call counts (calls with no tokens don't count). */
  readonly unpriced: { readonly model: string; readonly calls: number }[];
}

interface CallRow extends CallTokens {
  readonly at: number;
  readonly session: string | null;
  readonly model: string | null;
  readonly thread: string | null;
  readonly role: string | null;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly programme: string | null;
  readonly project: string | null;
  readonly title: string | null;
  readonly context: number;
  readonly gap_ms: number | null;
  readonly granularity: string;
}

/** Every price row of the database. */
export function loadPrices(db: DatabaseSync): PriceRow[] {
  return db.prepare("SELECT model, since, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning FROM prices").all() as unknown as PriceRow[];
}

let reads: Map<string, Read> | null = null;
/** What the running `sharingReads` has worked out from an object it was handed (see `sharedOnce`). */
let shared = new WeakMap<object, unknown>();
/** The database's fingerprint for the running `sharingReads`, told once (the same database for the whole request). */
let sharedFingerprint: string | null | undefined;
/** Reads kept between requests, newest last: `fingerprint|query` to the read. Only while a `sharingReads` runs (the board's pages); the CLI and every writer read afresh. */
const keptReads = new Map<string, Read>();
const KEPT_READS_MAX_CALLS = 150_000;

/** Runs `work` with identical reads of one connection shared: the Metrics page asks for the same range many times in one request. Off otherwise, so a writer that reads again sees its own rows. The reads are also kept between requests while the database file is unchanged (see `dataFingerprint`): a request after a quiet minute doesn't read the range again. */
export function sharingReads<T>(work: () => T): T {
  if (reads !== null) {
    return work();
  }
  reads = new Map();
  shared = new WeakMap();
  sharedFingerprint = undefined;
  try {
    return work();
  } finally {
    reads = null;
    sharedFingerprint = undefined;
  }
}

/** `compute()` once per `sharingReads` for one `key`; outside one, every time. */
export function sharedOnce<T>(key: object, compute: () => T): T {
  if (reads === null) {
    return compute();
  }
  if (!shared.has(key)) {
    shared.set(key, compute());
  }
  return shared.get(key) as T;
}

/** Every call in the range with its effective usage. The filters narrow by the thread's programme and its (or the call's) project. */
export function readEffective(db: DatabaseSync, q: Query): Read {
  const key = reads === null ? null : JSON.stringify([q.since.getTime(), q.until.getTime(), q.project, q.programme, q.provider, q.thread, q.braids, q.threads]);
  const had = key === null ? undefined : reads?.get(key);
  if (had !== undefined) {
    return had;
  }
  let kept: string | null = null;
  if (key !== null) {
    sharedFingerprint ??= dataFingerprint(db);
    kept = sharedFingerprint === null ? null : `${sharedFingerprint}|${key}`;
    const old = kept === null ? undefined : keptReads.get(kept);
    if (old !== undefined) {
      keptReads.delete(kept as string);
      keptReads.set(kept as string, old);
      reads?.set(key, old);
      return old;
    }
  }
  const read = readEffectiveNow(db, q);
  if (key !== null) {
    reads?.set(key, read);
  }
  if (kept !== null) {
    keptReads.set(kept, read);
    let held = 0;
    for (const r of keptReads.values()) {
      held += r.calls.length;
    }
    for (const k of keptReads.keys()) {
      if (held <= KEPT_READS_MAX_CALLS || keptReads.size <= 1) {
        break;
      }
      held -= keptReads.get(k)?.calls.length ?? 0;
      keptReads.delete(k);
    }
  }
  return read;
}

/** The conditions of a query on `calls c LEFT JOIN threads t`. */
function filterOf(q: Query): { where: string; args: (string | number)[] } {
  const where = ["c.at >= ?", "c.at < ?"];
  const args: (string | number)[] = [q.since.getTime(), q.until.getTime()];
  if (q.project !== undefined) {
    where.push("COALESCE(t.project, c.project) = ?");
    args.push(q.project);
  }
  if (q.programme !== undefined) {
    where.push("t.programme = ?");
    args.push(q.programme);
  }
  if (q.provider !== undefined) {
    where.push("t.provider = ?");
    args.push(q.provider);
  }
  if (q.threads !== undefined) {
    where.push("c.thread IN (SELECT value FROM json_each(?))");
    args.push(JSON.stringify(q.threads));
  }
  if (q.braids !== undefined) {
    where.push(`t.braid IN (${q.braids.map(() => "?").join(", ")})`);
    args.push(...q.braids);
  }
  if (q.thread !== undefined) {
    if (q.thread.startsWith("session ")) {
      where.push("c.thread IS NULL AND c.session LIKE ?");
      args.push(`${q.thread.slice(8).replace(/[%_]/g, "")}%`);
    } else {
      where.push("c.thread = ?");
      args.push(q.thread);
    }
  }
  return { where: where.join(" AND "), args };
}

/** Effective usage summed by a column of the call's thread (`t.…`) or of the call (`c.…`), added up in the database: no row per call is made. The same prices as `readEffective`. */
export function usageBy(db: DatabaseSync, column: "t.programme IS NULL" | "c.thread", q: Query): Map<string | number | null, number> {
  const priceOf = priceIndex(loadPrices(db));
  const { where, args } = filterOf(q);
  const rows = db
    .prepare(
      `SELECT ${column} AS key, c.model, c.at / 86400000 AS day, SUM(c.input) AS input, SUM(c.cache_read) AS cache_read, SUM(c.cache_write_5m) AS cache_write_5m, SUM(c.cache_write_1h) AS cache_write_1h, SUM(c.output) AS output, SUM(c.reasoning) AS reasoning
       FROM calls c LEFT JOIN threads t ON t.thread = c.thread WHERE ${where} GROUP BY 1, 2, 3`,
    )
    .all(...args) as unknown as (CallTokens & { key: string | number | null; model: string | null; day: number })[];
  const out = new Map<string | number | null, number>();
  for (const r of rows) {
    out.set(r.key, (out.get(r.key) ?? 0) + effectiveOf(r, priceOf(r.model, r.day * 86_400_000) ?? DEFAULT_PRICE));
  }
  return out;
}

/** How much usage of a range has no programme: a figure for one programme leaves it out, so it is said beside it. */
export interface Untagged {
  readonly effective: number;
  /** All usage of the range, whatever its programme (the project and provider filters still count). */
  readonly of: number;
}

/** Kept between the page's requests while the database is unchanged, as `keptReads` is. */
const keptUntagged = new Map<string, Untagged>();

export function untaggedUsage(db: DatabaseSync, q: Query): Untagged {
  if (reads !== null) {
    sharedFingerprint ??= dataFingerprint(db);
  }
  const key = reads === null || sharedFingerprint === null || sharedFingerprint === undefined ? null : JSON.stringify([sharedFingerprint, q.since.getTime(), q.until.getTime(), q.project, q.provider, q.thread, q.braids]);
  const had = key === null ? undefined : keptUntagged.get(key);
  if (had !== undefined) {
    return had;
  }
  const by = usageBy(db, "t.programme IS NULL", { ...q, programme: undefined });
  const out = { effective: by.get(1) ?? 0, of: (by.get(1) ?? 0) + (by.get(0) ?? 0) };
  if (key !== null) {
    keptUntagged.set(key, out);
    if (keptUntagged.size > 50) {
      keptUntagged.delete(keptUntagged.keys().next().value as string);
    }
  }
  return out;
}

/** How many runs of agents on another computer started in the range: their usage is in no figure (0201/B). The project, programme and braid filters count; a provider filter doesn't, as nothing of it is known. */
export function remoteRuns(db: DatabaseSync, q: Query): number {
  const where = ["kind = 'remote-child'", "at >= ?", "at < ?"];
  const args: (string | number)[] = [q.since.getTime(), q.until.getTime()];
  if (q.project !== undefined) {
    where.push("project = ?");
    args.push(q.project);
  }
  if (q.programme !== undefined) {
    where.push("programme = ?");
    args.push(q.programme);
  }
  if (q.braids !== undefined) {
    where.push(`braid IN (${q.braids.map(() => "?").join(", ")})`);
    args.push(...q.braids);
  }
  return (db.prepare(`SELECT COUNT(*) AS n FROM events WHERE ${where.join(" AND ")}`).get(...args) as { n: number }).n;
}

function readEffectiveNow(db: DatabaseSync, q: Query): Read {
  const priceOf = priceIndex(loadPrices(db));
  const { where, args } = filterOf(q);
  const rows = db
    .prepare(
      `SELECT c.at, c.session, c.model, c.thread, c.input, c.cache_read, c.cache_write_5m, c.cache_write_1h, c.output, c.reasoning, c.context, c.gap_ms, c.granularity, t.role, t.braid, t.strand, t.programme, COALESCE(t.project, c.project) AS project, t.title
       FROM calls c LEFT JOIN threads t ON t.thread = c.thread WHERE ${where} ORDER BY c.at`,
    )
    .all(...args) as unknown as CallRow[];
  const unpriced = new Map<string, number>();
  const calls = rows.map((r): EffectiveCall => {
    const price = priceOf(r.model, r.at);
    const effective = effectiveOf(r, price ?? DEFAULT_PRICE);
    const model = r.model ?? "unknown";
    if (price === null && effective > 0) {
      unpriced.set(model, (unpriced.get(model) ?? 0) + 1);
    }
    return { at: r.at, role: r.role ?? "unknown", braid: r.braid, strand: r.strand, thread: r.thread ?? (r.session === null ? "unknown" : `session ${r.session.slice(0, 8)}`), model, effective, priced: price !== null, programme: r.programme, project: r.project, title: r.title, tokens: r, context: r.context, gapMs: r.gap_ms, granularity: r.granularity };
  });
  return { calls, unpriced: [...unpriced].map(([model, n]) => ({ model, calls: n })).sort((a, b) => b.calls - a.calls) };
}

/** What the calibration reads of every call in a range: when it happened, the model and its effective usage, priced as `readEffective` prices it. No join, no per-call object beyond three fields: the calibration reads every call from a week before the first limit snapshot, which is most of the database. */
export function readUsage(db: DatabaseSync, since: Date, until: Date): { at: number; model: string; effective: number }[] {
  const priceOf = priceIndex(loadPrices(db));
  const rows = db
    .prepare("SELECT at, model, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning FROM calls WHERE at >= ? AND at < ? ORDER BY at")
    .all(since.getTime(), until.getTime()) as unknown as (CallTokens & { at: number; model: string | null })[];
  return rows.map((r) => ({ at: r.at, model: r.model ?? "unknown", effective: effectiveOf(r, priceOf(r.model, r.at) ?? DEFAULT_PRICE) }));
}

/** The group key of a call by a dimension; `day` is the local date. */
export function keyOf(c: EffectiveCall, by: By): string {
  switch (by) {
    case "role":
      return c.role;
    case "braid":
      return c.braid ?? "none";
    case "strand":
      return c.braid === null ? "none" : c.strand === null || c.strand === "" ? c.braid : `${c.braid}/${c.strand}`;
    case "thread":
      return c.thread;
    case "model":
      return c.model;
    case "day":
      return localDay(c.at);
  }
}

/** A call's project as a figure names it: the same braid number in two projects is two braids. */
export const projectOf = (c: { readonly project: string | null }): string => c.project ?? "unknown project";

/** A group of a `braid` or `strand` grouping as a row shows it: `label` names the project only when the range holds more than one, `project` is its own field. */
export interface GroupName {
  readonly key: string;
  readonly label?: string;
  readonly project?: string;
}

const SEP = "\u0001";

/** Groups calls by `by`; a `braid` or `strand` group never mixes two projects' equal numbers. */
export function grouping(by: By | null, calls: readonly EffectiveCall[]): { of(c: EffectiveCall): string; name(group: string): GroupName } {
  const items = by === "braid" || by === "strand";
  const projects = new Set(items ? calls.filter((c) => c.braid !== null).map(projectOf) : []);
  const only = projects.size === 1 ? [...projects][0] : undefined;
  return {
    of: (c) => {
      const base = by === null ? "all" : keyOf(c, by);
      return items && projects.size > 1 && c.braid !== null ? `${projectOf(c)}${SEP}${base}` : base;
    },
    name: (group) => {
      const at = group.indexOf(SEP);
      if (at >= 0) {
        const project = group.slice(0, at);
        const key = group.slice(at + 1);
        return { key, label: `${project} ${key}`, project };
      }
      return items && only !== undefined && group !== "none" ? { key: group, project: only } : { key: group };
    },
  };
}

/** A thread for a table: its title (cut), else the id shortened; a launch thread's id is 64 hex characters. */
export function threadLabel(id: string, title: string | null): string {
  const short = id.length > 24 ? `${id.slice(0, 16)}…${id.slice(-4)}` : id;
  const name = title?.trim() ?? "";
  return name === "" ? short : name.length > 44 ? `${name.slice(0, 43)}…` : name;
}

/**
 * The labels of a list of threads (`threadLabel`), where titles that would read the same get a short id each, the shortest tail of
 * their ids (4 characters or more) that tells them apart.
 */
export function threadLabels(threads: readonly { readonly id: string; readonly title: string | null }[]): Map<string, string> {
  const labels = new Map(threads.map((t) => [t.id, threadLabel(t.id, t.title)]));
  const same = new Map<string, string[]>();
  for (const [id, label] of labels) {
    same.set(label, [...(same.get(label) ?? []), id]);
  }
  for (const [label, ids] of same) {
    if (ids.length < 2) {
      continue;
    }
    let length = 4;
    while (new Set(ids.map((id) => id.slice(-length))).size < ids.length) {
      length += 1;
    }
    for (const id of ids) {
      labels.set(id, `${label} · ${id.slice(-length)}`);
    }
  }
  return labels;
}

export function localDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface StatRow {
  readonly key: string;
  /** A short form of the key for a table (a thread's title, else a shortened id); `key` stays whole for `--json`. */
  readonly label?: string;
  /** The project of a `braid` or `strand` row. */
  readonly project?: string;
  readonly calls: number;
  readonly effective: number;
  /** Share of the range's total effective usage, 0 to 1. */
  readonly share: number;
  /** With `braid stats --window`: the effective usage of the calls that count toward the weekly window, and its points of the allowance. */
  readonly counted?: number;
  readonly points?: number;
}

export interface Stats {
  readonly by: By;
  readonly since: string;
  readonly until: string;
  readonly calls: number;
  readonly effective: number;
  readonly rows: StatRow[];
  readonly unpriced: Read["unpriced"];
  readonly untagged: Untagged;
  /** Runs of agents on another computer in the range, not in any figure. */
  readonly remote?: number;
  /** With `--window`: the usage that counts toward it in total, its points, and how much of it no points could be shared out to. */
  readonly counted?: number;
  readonly points?: number;
  readonly unshared?: number;
}

/** Effective usage grouped by one dimension: days in date order, everything else heaviest first. `part` gives a call's part of the weekly allowance (`partOf`), null when it doesn't count. */
export function computeStats(db: DatabaseSync, by: By, q: Query, part?: (c: EffectiveCall) => { readonly points: number; readonly unshared: number } | null): Stats {
  const read = readEffective(db, q);
  const group = grouping(by, read.calls);
  const groups = new Map<string, { calls: number; effective: number; counted: number; points: number; title?: string | null }>();
  let effective = 0;
  let counted = 0;
  let points = 0;
  let unshared = 0;
  for (const c of read.calls) {
    const key = group.of(c);
    const g = groups.get(key) ?? { calls: 0, effective: 0, counted: 0, points: 0, ...(by === "thread" ? { title: c.title } : {}) };
    g.calls += 1;
    g.effective += c.effective;
    const mine = part?.(c) ?? null;
    if (mine !== null) {
      g.counted += c.effective;
      g.points += mine.points;
      counted += c.effective;
      points += mine.points;
      unshared += mine.unshared;
    }
    groups.set(key, g);
    effective += c.effective;
  }
  const labels = by === "thread" ? threadLabels([...groups].map(([id, g]) => ({ id, title: g.title ?? null }))) : null;
  const rows = [...groups].map(([id, g]): StatRow => {
    const { key, label, project } = group.name(id);
    return { key, ...(label === undefined ? {} : { label }), ...(project === undefined ? {} : { project }), calls: g.calls, effective: g.effective, share: effective === 0 ? 0 : g.effective / effective, ...(labels === null ? {} : { label: labels.get(key) ?? key }), ...(part === undefined ? {} : { counted: g.counted, points: g.points }) };
  });
  rows.sort(by === "day" ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.effective - a.effective || (a.label ?? a.key).localeCompare(b.label ?? b.key));
  return { by, since: q.since.toISOString(), until: q.until.toISOString(), calls: read.calls.length, effective, rows, unpriced: read.unpriced, untagged: untaggedUsage(db, q), remote: remoteRuns(db, q), ...(part === undefined ? {} : { counted, points, unshared }) };
}

export interface DayByRole {
  readonly day: string;
  readonly total: number;
  readonly roles: Readonly<Record<string, number>>;
}

export interface MetricsView {
  readonly on: boolean;
  /** Why there is nothing to show (tracing off, no database), else null. */
  readonly note: string | null;
  readonly programmes: string[];
  readonly programme: string | null;
  readonly since: string;
  readonly until: string;
  readonly roles: string[];
  readonly days: DayByRole[];
  readonly total: number;
  readonly unpriced: Read["unpriced"];
  readonly untagged: Untagged;
  readonly remote: number;
}

/** Effective usage per local day stacked by role, every day of the range present (a quiet day is 0). */
export function dailyByRole(db: DatabaseSync, q: Query): Pick<MetricsView, "roles" | "days" | "total" | "unpriced" | "untagged" | "remote"> {
  const read = readEffective(db, q);
  const perDay = new Map<string, Record<string, number>>();
  const totals = new Map<string, number>();
  for (let t = new Date(q.since.getFullYear(), q.since.getMonth(), q.since.getDate()); t.getTime() < q.until.getTime(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) {
    perDay.set(localDay(t.getTime()), {});
  }
  let total = 0;
  for (const c of read.calls) {
    const day = perDay.get(localDay(c.at)) ?? {};
    day[c.role] = (day[c.role] ?? 0) + c.effective;
    perDay.set(localDay(c.at), day);
    totals.set(c.role, (totals.get(c.role) ?? 0) + c.effective);
    total += c.effective;
  }
  const roles = [...totals].sort((a, b) => b[1] - a[1]).map(([r]) => r);
  const days = [...perDay].sort((a, b) => a[0].localeCompare(b[0])).map(([day, r]) => ({ day, total: Object.values(r).reduce((s, n) => s + n, 0), roles: r }));
  return { roles, days, total, unpriced: read.unpriced, untagged: untaggedUsage(db, q), remote: remoteRuns(db, q) };
}

/** The programmes any thread names, most recently active first. */
export function programmesIn(db: DatabaseSync): string[] {
  const rows = db.prepare("SELECT programme FROM threads WHERE programme IS NOT NULL AND programme <> '' GROUP BY programme ORDER BY MAX(last_seen) DESC").all() as unknown as { programme: string }[];
  return rows.map((r) => r.programme);
}
