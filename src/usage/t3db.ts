// TEMPORARY: reads T3's local state database for per-thread token and context usage.
// Why: `braid usage` reads only Claude Code transcripts, so Codex and Cursor agents are invisible to it. T3, which every
//   agent runs in, records `contextUsage` per provider thread and `tokenUsage` per provider turn in one shape for all providers.
// What replaces it: a per-thread usage field in T3's API, MCP tools or CLI (the public idea is
//   https://github.com/pingdotgg/t3code/discussions/13073).
// When to remove it: when T3 exposes that officially. Removing it is deleting this file, its test and the call in
//   src/commands/usage.ts (see D0110.1 in docs/decisions.md).
// It depends on T3's private storage layout, so it may break with a T3 update: any surprise (file, table, column or field
// missing or changed, database locked) returns `unavailable` with a reason and the caller falls back to the transcripts.
// Read-only: the file is opened read-only, nothing is written, no checkpoint or VACUUM, a short busy timeout.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const T3_ROW_CAP = 5000;
export const T3_SOURCE_LABEL = "T3 local database (temporary until T3 exposes usage; may break with a T3 update)";
const TURNS = "orchestration_v2_projection_provider_turns";
const THREADS = "orchestration_v2_projection_provider_threads";
const ROW_CAP = T3_ROW_CAP;
const BUSY_MS = 2000;

export interface T3Kinds {
  input: number;
  cachedInput: number;
  output: number;
  reasoning: number;
}

export interface T3Thread {
  /** The provider thread id the turns are grouped by. */
  readonly id: string;
  /** The T3 thread title when T3's state has it, else the app thread id found in the payload, else the provider thread id. */
  readonly title: string;
  readonly provider: string;
  readonly model: string;
  readonly turns: number;
  readonly tokens: T3Kinds;
  readonly weighted: number;
  readonly contextNow: number;
  readonly contextMax: number;
  /** Prompt-cache TTL of the newest turn in ms, or null. */
  readonly cacheTtlMs: number | null;
  /** The newest turn's `promptCacheExpiresAt` is after now; null when T3 gives no expiry. */
  readonly cacheWarm: boolean | null;
  /** The newest turn ran on a prompt cache shorter than 1 hour (its TTL is known). */
  readonly shortCache: boolean;
}

/** `capped`: the row cap was reached, so older turns in the window are not counted. */
export type T3Result = { readonly threads: T3Thread[]; readonly capped: boolean } | { readonly unavailable: string };

export function t3DbPath(): string {
  const set = process.env.BRAID_T3_DB;
  return set !== undefined && set !== "" ? set : join(homedir(), ".t3", "userdata", "statev2.sqlite");
}

/** Same weights as the transcripts (cache read 0.1, input 1, output 5); reasoning tokens count as output. */
export const weighT3 = (t: T3Kinds): number => t.cachedInput * 0.1 + t.input + (t.output + t.reasoning) * 5;

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** The bound for the time column, in the unit it holds: ISO text, epoch ms or epoch seconds (a value under 1e11 is seconds). */
function timeBound(sample: { t?: string; v?: unknown } | undefined, since: Date): string | number {
  if (sample?.t === "integer" || sample?.t === "real") {
    return typeof sample.v === "number" && Math.abs(sample.v) < 1e11 ? Math.floor(since.getTime() / 1000) : since.getTime();
  }
  return since.toISOString();
}

/** The column to filter and order by: the first one that looks like an update time. */
function timeColumn(db: DatabaseSync, table: string): string | null {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (cols.length === 0) {
    throw new Error(`table ${table} is missing`);
  }
  if (!cols.some((c) => c.name === "payload_json")) {
    throw new Error(`table ${table} has no payload_json column`);
  }
  return cols.find((c) => /^updated_?at$/i.test(c.name))?.name ?? null;
}

function payloads(db: DatabaseSync, table: string, since: Date): { rows: Record<string, unknown>[]; capped: boolean } {
  const col = timeColumn(db, table);
  let sql = `SELECT payload_json FROM ${table}`;
  const args: (string | number)[] = [];
  if (col !== null) {
    const sample = db.prepare(`SELECT typeof(${col}) AS t, ${col} AS v FROM ${table} WHERE ${col} IS NOT NULL LIMIT 1`).get() as { t?: string } | undefined;
    sql += ` WHERE ${col} >= ?`;
    args.push(timeBound(sample, since));
    sql += ` ORDER BY ${col} DESC`;
  } else {
    // No time column: the newest rows are the last written, so the cap must keep those.
    sql += " ORDER BY rowid DESC";
  }
  sql += ` LIMIT ${ROW_CAP}`;
  const out: Record<string, unknown>[] = [];
  const found = db.prepare(sql).all(...args) as { payload_json: unknown }[];
  for (const row of found) {
    try {
      const p: unknown = JSON.parse(String(row.payload_json));
      if (isObj(p)) {
        out.push(p);
      }
    } catch {
      // A payload that isn't JSON is skipped; if none parse, the caller reports the layout as changed.
    }
  }
  return { rows: out, capped: found.length >= ROW_CAP };
}

const providerThreadOf = (p: Record<string, unknown>): string | null => text(p.providerThreadId);
/** The payload fields that name the T3 app thread (`runAttemptId` and `providerThreadId` contain its id). */
const appRefsOf = (p: Record<string, unknown>): string[] => [text(p.threadId), providerThreadOf(p), text(p.runAttemptId)].filter((v): v is string => v !== null);

/**
 * Threads with turns updated in [since, now], heaviest first. Never throws: a missing file or table, a changed
 * payload, a locked database all give `{ unavailable: <reason> }`.
 */
export function readT3Usage(dbPath: string, since: Date, now: Date): T3Result {
  if (!existsSync(dbPath)) {
    return { unavailable: "database file not found" };
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    const { rows: turns, capped } = payloads(db, TURNS, since);
    const threadRows = payloads(db, THREADS, new Date(0)).rows;
    const contexts = new Map<string, { used: number; max: number }>();
    for (const t of threadRows) {
      const id = providerThreadOf(t);
      const c = t.contextUsage;
      if (id !== null && isObj(c) && typeof c.usedTokens === "number") {
        contexts.set(id, { used: num(c.usedTokens), max: num(c.maxTokens) });
      }
    }
    const titles = titlesOf(db);
    const groups = new Map<string, { refs: string[]; model: string; provider: string; turns: number; tokens: T3Kinds; ttl: number | null; expires: number | null; newest: number }>();
    let usable = 0;
    for (const p of turns) {
      const u = p.tokenUsage;
      const id = providerThreadOf(p);
      if (id === null || !isObj(u) || typeof u.inputTokens !== "number" || typeof u.outputTokens !== "number") {
        continue;
      }
      const at = Date.parse(String(u.updatedAt));
      const stamp = Number.isNaN(at) ? 0 : at;
      if (stamp !== 0 && (stamp < since.getTime() || stamp > now.getTime())) {
        continue;
      }
      usable++;
      const g = groups.get(id) ?? { refs: appRefsOf(p), model: "unknown", provider: "unknown", turns: 0, tokens: { input: 0, cachedInput: 0, output: 0, reasoning: 0 }, ttl: null, expires: null, newest: -1 };
      g.turns++;
      g.tokens.input += num(u.inputTokens);
      g.tokens.cachedInput += num(u.cachedInputTokens);
      g.tokens.output += num(u.outputTokens);
      g.tokens.reasoning += num(u.reasoningOutputTokens);
      if (stamp >= g.newest) {
        g.newest = stamp;
        g.model = text(p.model) ?? g.model;
        g.provider = text(p.providerInstanceId) ?? text(p.provider) ?? g.provider;
        g.ttl = typeof u.promptCacheTtlMs === "number" ? u.promptCacheTtlMs : null;
        const exp = Date.parse(String(u.promptCacheExpiresAt));
        g.expires = Number.isNaN(exp) ? null : exp;
      }
      groups.set(id, g);
    }
    if (turns.length > 0 && usable === 0 && groups.size === 0) {
      return { unavailable: "no turn payload has the expected tokenUsage fields (T3 storage layout changed?)" };
    }
    const threads: T3Thread[] = [...groups.entries()].map(([id, g]) => {
      const ctx = contexts.get(id);
      return {
        id,
        title: titleOf(titles, g.refs) ?? g.refs[0] ?? id,
        provider: g.provider,
        model: g.model,
        turns: g.turns,
        tokens: g.tokens,
        weighted: weighT3(g.tokens),
        contextNow: ctx?.used ?? 0,
        contextMax: ctx?.max ?? 0,
        cacheTtlMs: g.ttl,
        cacheWarm: g.expires === null ? null : g.expires > now.getTime(),
        shortCache: g.ttl !== null && g.ttl < 3_600_000,
      };
    });
    return { threads: threads.sort((a, b) => b.weighted - a.weighted), capped };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { unavailable: reason.split("\n")[0] ?? "unreadable" };
  } finally {
    try {
      db?.close();
    } catch {
      // Nothing to do: the handle is going away.
    }
  }
}

/** The title of the app thread whose id one of the payload references contains. */
function titleOf(titles: Map<string, string>, refs: string[]): string | undefined {
  for (const [id, title] of titles) {
    if (refs.some((r) => r.includes(id))) {
      return title;
    }
  }
  return undefined;
}

/** Thread titles from the app thread projection when it exists (optional: a missing table or field just means no titles). */
function titlesOf(db: DatabaseSync): Map<string, string> {
  const out = new Map<string, string>();
  try {
    for (const t of payloads(db, "orchestration_v2_projection_threads", new Date(0)).rows) {
      const id = text(t.threadId) ?? text(t.id);
      const title = text(t.title);
      if (id !== null && title !== null) {
        out.set(id, title);
      }
    }
  } catch {
    // No title table: threads are labelled by id.
  }
  return out;
}
