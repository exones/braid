// TEMPORARY: reads T3's local state database for per-thread token and context usage.
// Why: `braid usage` reads only Claude Code transcripts, so Codex and Cursor agents are invisible to it. T3, which every
//   agent runs in, records `contextUsage` per provider thread and `tokenUsage` and `turnTokenUsage` per provider turn in one
//   shape for all providers.
// What replaces it: a per-thread usage field in T3's API, MCP tools or CLI (the public idea is
//   https://github.com/pingdotgg/t3code/discussions/13073).
// When to remove it: when T3 exposes that officially. Removing it is deleting this file, its test and the call in
//   src/commands/usage.ts (see D0110.1 in docs/decisions.md).
// It depends on T3's private storage layout, so it may break with a T3 update: any surprise (file, table, column or field
// missing or changed, database locked) returns `unavailable` with a reason and the caller falls back to the transcripts.
// Read-only: the file is opened read-only, nothing is written, no checkpoint or VACUUM, a short busy timeout.
//
// What the payloads hold (from T3's public contracts, pingdotgg/t3code, packages/contracts):
// - a provider turn's `tokenUsage` is the live snapshot of the context window after the newest model call of the turn
//   (`usedTokens` is the context size, `inputTokens` is about the context, not a sum over the turn's calls);
// - its `turnTokenUsage` (`usageStatus` complete, partial or unavailable) is the turn's total over the main agent's calls:
//   `inputTokens` includes cache reads and writes, `outputTokens` includes the `reasoningTokens` subset.
// So tokens are summed from `turnTokenUsage` when T3 has it, else from `tokenUsage` (the last call only, an undercount).
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const T3_ROW_CAP = 5000;
export const T3_SOURCE_LABEL = "T3 local database (temporary until T3 exposes usage; may break with a T3 update)";
const TURNS = "orchestration_v2_projection_provider_turns";
const THREADS = "orchestration_v2_projection_provider_threads";
const APP_THREADS = "orchestration_v2_projection_threads";
const LOOKUP_CAP = 100_000;
const BUSY_MS = 2000;

export interface T3Kinds {
  /** Uncached input: the input tokens minus the cached ones. */
  input: number;
  cachedInput: number;
  /** Output tokens, reasoning included. */
  output: number;
  /** The reasoning part of `output`; shown, not added to it. */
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
  /** False when some turn had no per-turn total, so its tokens are the last call only (an undercount). */
  readonly exact: boolean;
  readonly contextNow: number;
  readonly contextMax: number;
  /** Prompt-cache TTL of the newest turn in ms, or null. */
  readonly cacheTtlMs: number | null;
  /** The newest turn's `promptCacheExpiresAt` is after now; null when T3 gives no expiry. */
  readonly cacheWarm: boolean | null;
  /** The newest turn ran on a prompt cache shorter than 1 hour (its TTL is known). */
  readonly shortCache: boolean;
  /** The T3 app thread ids its turns name, percent-decoded (`stable`): how the board finds a coordinator's or PM's provider thread. */
  readonly appIds: readonly string[];
  /** The time of its newest turn (ms since the epoch), or null when no turn says one. */
  readonly lastAt: number | null;
}

/** `capped`: more than the row cap of turns lie in the window, so the oldest are not counted. */
export type T3Result = { readonly threads: T3Thread[]; readonly capped: boolean } | { readonly unavailable: string };

export function t3DbPath(): string {
  const set = process.env.BRAID_T3_DB;
  return set !== undefined && set !== "" ? set : join(homedir(), ".t3", "userdata", "statev2.sqlite");
}

/** Cache read 0.1, uncached input 1, output 5 (reasoning is part of output). */
export const weighT3 = (t: T3Kinds): number => t.cachedInput * 0.1 + t.input + t.output * 5;

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

function requireTable(db: DatabaseSync, table: string): string[] {
  const cols = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  if (cols.length === 0) {
    throw new Error(`table ${table} is missing`);
  }
  if (!cols.includes("payload_json")) {
    throw new Error(`table ${table} has no payload_json column`);
  }
  return cols;
}

const parseRow = (raw: unknown): Record<string, unknown> | null => {
  try {
    const p: unknown = JSON.parse(String(raw));
    return isObj(p) ? p : null;
  } catch {
    return null; // A payload that isn't JSON is skipped; if none is usable, the caller reports the layout as changed.
  }
};

// The turn's own time, from its payload (not a table column, which can be rewritten when T3 rebuilds its projections).
const TURN_TIME = "COALESCE(json_extract(payload_json, '$.tokenUsage.updatedAt'), json_extract(payload_json, '$.completedAt'), json_extract(payload_json, '$.startedAt'))";

/** Turns in the window, newest first, at most T3_ROW_CAP; `capped` when more lie in the window. The filter is in SQL, so the cap counts only rows in the window. */
function turnsSince(db: DatabaseSync, since: Date): { rows: Record<string, unknown>[]; capped: boolean } {
  requireTable(db, TURNS);
  const found = db.prepare(`SELECT payload_json FROM ${TURNS} WHERE ${TURN_TIME} >= ? ORDER BY ${TURN_TIME} DESC LIMIT ${T3_ROW_CAP + 1}`).all(since.toISOString()) as { payload_json: unknown }[];
  const rows: Record<string, unknown>[] = [];
  for (const row of found.slice(0, T3_ROW_CAP)) {
    const p = parseRow(row.payload_json);
    if (p !== null) {
      rows.push(p);
    }
  }
  return { rows, capped: found.length > T3_ROW_CAP };
}

/** Every row of a lookup table: its payload and the first id-like column it has, when it has one. */
function lookupRows(db: DatabaseSync, table: string): { payload: Record<string, unknown>; key: string | null }[] {
  const cols = requireTable(db, table);
  const keyCol = ["thread_id", "id", "threadId"].find((c) => cols.includes(c)) ?? null;
  const rows = db.prepare(`SELECT payload_json${keyCol === null ? "" : `, ${keyCol} AS k`} FROM ${table} LIMIT ${LOOKUP_CAP}`).all() as { payload_json: unknown; k?: unknown }[];
  const out: { payload: Record<string, unknown>; key: string | null }[] = [];
  for (const r of rows) {
    const payload = parseRow(r.payload_json);
    if (payload !== null) {
      out.push({ payload, key: typeof r.k === "string" ? r.k : null });
    }
  }
  return out;
}

const decoded = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Percent-decoded until the string stops changing, so one id compares equal however many times it was encoded. */
export function stable(s: string): string {
  let x = s;
  for (let i = 0; i < 6; i++) {
    const next = decoded(x);
    if (next === x) {
      break;
    }
    x = next;
  }
  return x;
}

/**
 * The T3 app thread ids a payload reference can name. A provider thread id holds the app thread id percent-encoded once
 * or twice (`…pending%3Arun%3Athread%3Athread%253Adelegated-task…%3Aordinal%3A1`): decode step by step until the string
 * stops changing and, at each step, take what lies between `run:thread:` and `:ordinal:`; also the step itself.
 */
export function appSlices(ref: string): string[] {
  return sliceLevels(ref);
}

function sliceLevels(ref: string): string[] {
  const out: string[] = [];
  let level = ref;
  for (let i = 0; i < 5; i++) {
    const from = level.indexOf("run:thread:");
    const to = level.lastIndexOf(":ordinal:");
    if (from >= 0 && to > from) {
      out.push(level.slice(from + "run:thread:".length, to));
    }
    const next = decoded(level);
    if (next === level) {
      break;
    }
    level = next;
  }
  return out;
}

export function appThreadIds(ref: string): string[] {
  const out: string[] = [];
  let level = ref;
  for (let i = 0; i < 5; i++) {
    out.push(level);
    const from = level.indexOf("run:thread:");
    const to = level.lastIndexOf(":ordinal:");
    if (from >= 0 && to > from) {
      out.push(level.slice(from + "run:thread:".length, to));
    }
    const next = decoded(level);
    if (next === level) {
      break;
    }
    level = next;
  }
  return out;
}

const providerThreadOf = (p: Record<string, unknown>): string | null => text(p.providerThreadId);
/** The payload fields that name the T3 app thread (`runAttemptId` and `providerThreadId` contain its id). */
const refsOf = (p: Record<string, unknown>): string[] => [text(p.threadId), text(p.runAttemptId), providerThreadOf(p)].filter((v): v is string => v !== null);

interface Group {
  refs: string[];
  model: string;
  provider: string;
  turns: number;
  tokens: T3Kinds;
  exact: boolean;
  ttl: number | null;
  expires: number | null;
  used: number | null;
  max: number | null;
  newest: number;
}

/**
 * Threads with turns in [since, now], heaviest first. Never throws: a missing file or table, a changed payload, a locked
 * database all give `{ unavailable: <reason> }`.
 */
export function readT3Usage(dbPath: string, since: Date, now: Date): T3Result {
  if (!existsSync(dbPath)) {
    return { unavailable: "database file not found" };
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    const { rows: turns, capped } = turnsSince(db, since);
    const groups = new Map<string, Group>();
    // The turn payload doesn't name the provider instance (the account); its provider thread does, as `readT3Turns` reads it.
    const instances = instancesOf(db);
    let usable = 0;
    for (const p of turns) {
      const id = providerThreadOf(p);
      const u = isObj(p.tokenUsage) ? p.tokenUsage : null;
      const per = isObj(p.turnTokenUsage) && p.turnTokenUsage.usageStatus !== "unavailable" && typeof p.turnTokenUsage.inputTokens === "number" && typeof p.turnTokenUsage.outputTokens === "number" ? p.turnTokenUsage : null;
      const last = u !== null && typeof u.inputTokens === "number" && typeof u.outputTokens === "number" ? u : null;
      const src = per ?? last;
      if (id === null || src === null) {
        continue;
      }
      const at = Date.parse(String(u?.updatedAt ?? p.completedAt ?? p.startedAt));
      const stamp = Number.isNaN(at) ? 0 : at;
      if (stamp !== 0 && (stamp < since.getTime() || stamp > now.getTime())) {
        continue;
      }
      usable++;
      const g = groups.get(id) ?? { refs: refsOf(p), model: "unknown", provider: "unknown", turns: 0, tokens: { input: 0, cachedInput: 0, output: 0, reasoning: 0 }, exact: true, ttl: null, expires: null, used: null, max: null, newest: -1 };
      const input = num(src.inputTokens);
      const cached = Math.min(input, num(src.cachedInputTokens));
      g.turns++;
      g.exact = g.exact && per !== null;
      // T3's input includes the cached part: uncached input is the rest.
      g.tokens.input += input - cached;
      g.tokens.cachedInput += cached;
      g.tokens.output += num(src.outputTokens);
      g.tokens.reasoning += num(per === null ? src.reasoningOutputTokens : src.reasoningTokens);
      if (stamp >= g.newest) {
        g.newest = stamp;
        g.model = text(p.model) ?? g.model;
        g.provider = instances.get(id) ?? text(p.providerInstanceId) ?? text(p.provider) ?? g.provider;
        g.ttl = typeof u?.promptCacheTtlMs === "number" ? u.promptCacheTtlMs : null;
        const exp = Date.parse(String(u?.promptCacheExpiresAt));
        g.expires = Number.isNaN(exp) ? null : exp;
        g.used = typeof u?.usedTokens === "number" ? u.usedTokens : null;
        g.max = typeof u?.maxTokens === "number" ? u.maxTokens : null;
      }
      groups.set(id, g);
    }
    if (turns.length > 0 && usable === 0) {
      return { unavailable: "no turn payload has the expected tokenUsage or turnTokenUsage fields (T3 storage layout changed?)" };
    }
    const contexts = contextsOf(db);
    const titles = titlesOf(db);
    const threads: T3Thread[] = [...groups.entries()].map(([id, g]) => {
      const ctx = contexts.get(id);
      const named = titleOf(titles, g.refs);
      return {
        id,
        title: named ?? appIdOf(g.refs) ?? id,
        provider: g.provider,
        model: g.model,
        turns: g.turns,
        tokens: g.tokens,
        weighted: weighT3(g.tokens),
        exact: g.exact,
        contextNow: g.used ?? ctx?.used ?? 0,
        contextMax: g.max ?? ctx?.max ?? 0,
        cacheTtlMs: g.ttl,
        cacheWarm: g.expires === null ? null : g.expires > now.getTime(),
        shortCache: g.ttl !== null && g.ttl < 3_600_000,
        appIds: [...new Set(g.refs.flatMap((ref) => appThreadIds(ref).map(stable)))],
        lastAt: g.newest > 0 ? g.newest : null,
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

/** The provider instance of each provider thread, by the ids its row names. */
function instancesOf(db: DatabaseSync): Map<string, string> {
  const out = new Map<string, string>();
  for (const { payload } of lookupRows(db, THREADS)) {
    const instance = text(payload.providerInstanceId);
    for (const id of [text(payload.id), providerThreadOf(payload)]) {
      if (id !== null && instance !== null) {
        out.set(id, instance);
      }
    }
  }
  return out;
}

/** The fallback context of each provider thread: its `contextUsage`, when the turn has no `tokenUsage.usedTokens`. */
function contextsOf(db: DatabaseSync): Map<string, { used: number; max: number }> {
  const out = new Map<string, { used: number; max: number }>();
  for (const { payload } of lookupRows(db, THREADS)) {
    const id = providerThreadOf(payload);
    const c = payload.contextUsage;
    if (id !== null && isObj(c) && typeof c.usedTokens === "number") {
      out.set(id, { used: num(c.usedTokens), max: num(c.maxTokens) });
    }
  }
  return out;
}

/** The app thread id a payload names, when one can be found in its references. */
function appIdOf(refs: string[]): string | undefined {
  for (const ref of refs) {
    const slice = appSlices(ref)[0];
    if (slice !== undefined) {
      return stable(slice);
    }
  }
  return undefined;
}

/** The title of the app thread one of the payload references names, directly or through its encoded form. */
function titleOf(titles: Map<string, string>, refs: string[]): string | undefined {
  for (const ref of refs) {
    for (const id of appThreadIds(ref)) {
      const title = titles.get(stable(id));
      if (title !== undefined) {
        return title;
      }
    }
  }
  return undefined;
}

/** Thread titles from the app thread projection (optional: a missing table or field just means threads are labelled by id). */
function titlesOf(db: DatabaseSync): Map<string, string> {
  const out = new Map<string, string>();
  try {
    for (const { payload, key } of lookupRows(db, APP_THREADS)) {
      const title = text(payload.title);
      if (title === null) {
        continue;
      }
      for (const id of [text(payload.threadId), text(payload.id), key]) {
        if (id !== null) {
          out.set(stable(id), title);
        }
      }
    }
  } catch {
    // No title table: threads are labelled by id.
  }
  return out;
}

/**
 * The folder of the T3 project each thread runs in, by its app thread id and by its provider's own session id (both in lower case).
 * Read by the trace's ties to name a thread's project; the folder is compared, never stored. Empty when T3 can't be read.
 */
export function readT3Folders(dbPath: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(dbPath)) {
    return out;
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    const apps = db.prepare(`SELECT t.thread_id AS id, p.workspace_root AS folder FROM ${APP_THREADS} t JOIN projection_projects p ON p.project_id = t.project_id`).all() as { id: string; folder: string }[];
    for (const { id, folder } of apps) {
      out.set(stable(id).toLowerCase(), folder);
    }
    const natives = db.prepare(`SELECT thread_id AS id, json_extract(payload_json, '$.nativeThreadRef.nativeId') AS native FROM ${THREADS}`).all() as { id: string | null; native: unknown }[];
    for (const { id, native } of natives) {
      const folder = id === null ? undefined : out.get(stable(id).toLowerCase());
      if (folder !== undefined && typeof native === "string") {
        out.set(native.toLowerCase(), folder);
      }
    }
  } catch {
    // T3's storage changed or is locked: the threads keep the hash they have
  } finally {
    db?.close();
  }
  return out;
}

/** One provider turn with its own total (0132/C): what the trace collector stores, one row per turn. */
export interface T3Turn {
  /** T3's provider turn id (stable; a running turn is read again until it completes). */
  readonly id: string;
  /** The provider's own thread (session) id: a Claude Code session id, a Codex session id, a Cursor agent id. */
  readonly nativeThread: string | null;
  /** The T3 app thread id, percent-decoded. */
  readonly appThread: string | null;
  readonly projectId: string | null;
  /** The T3 thread title, when T3's state has it. */
  readonly title: string | null;
  /** `claudeAgent`, `codex`, `cursor`: the provider driver. */
  readonly driver: string;
  readonly provider: string;
  readonly model: string;
  readonly at: number;
  /** Uncached input: T3's input minus the cached reads and the cache writes. */
  readonly input: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
  /** Output tokens, reasoning included. */
  readonly output: number;
  readonly reasoning: number;
  /** The context size at the turn's last call, or 0. */
  readonly context: number;
}

export type T3TurnResult = { readonly turns: T3Turn[]; readonly withoutTotals: number } | { readonly unavailable: string };

/**
 * Every turn whose time is at or after `since` and that has a per-turn total (`turnTokenUsage`, not `unavailable`), oldest
 * first. A turn with only the last call's `tokenUsage` is not returned: it would undercount; it counts once its total
 * arrives (`withoutTotals` says how many were left out). Never throws: any surprise gives `{ unavailable: <reason> }`.
 */
export function readT3Turns(dbPath: string, since: Date): T3TurnResult {
  if (!existsSync(dbPath)) {
    return { unavailable: "database file not found" };
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    requireTable(db, TURNS);
    const found = db.prepare(`SELECT payload_json FROM ${TURNS} WHERE ${TURN_TIME} >= ? ORDER BY ${TURN_TIME} ASC`).all(since.toISOString()) as { payload_json: unknown }[];
    const threads = new Map<string, Record<string, unknown>>();
    for (const { payload } of lookupRows(db, THREADS)) {
      const id = text(payload.id);
      if (id !== null) {
        threads.set(id, payload);
      }
    }
    const apps = new Map<string, Record<string, unknown>>();
    try {
      for (const { payload, key } of lookupRows(db, APP_THREADS)) {
        for (const id of [text(payload.id), text(payload.threadId), key]) {
          if (id !== null) {
            apps.set(stable(id), payload);
          }
        }
      }
    } catch {
      // No app thread table: turns are tied by their provider thread alone.
    }
    const turns: T3Turn[] = [];
    let withoutTotals = 0;
    let parsed = 0;
    let recognised = false;
    for (const row of found) {
      const p = parseRow(row.payload_json);
      if (p === null) {
        continue;
      }
      parsed++;
      recognised = recognised || isObj(p.turnTokenUsage) || isObj(p.tokenUsage);
      const total = isObj(p.turnTokenUsage) ? p.turnTokenUsage : null;
      const id = text(p.id);
      if (id === null || total === null || total.usageStatus === "unavailable" || typeof total.inputTokens !== "number" || typeof total.outputTokens !== "number") {
        withoutTotals++;
        continue;
      }
      const ref = providerThreadOf(p);
      const thread = ref === null ? undefined : threads.get(ref);
      const usage = isObj(p.tokenUsage) ? p.tokenUsage : null;
      const at = Date.parse(String(usage?.updatedAt ?? p.completedAt ?? p.startedAt));
      if (Number.isNaN(at)) {
        continue;
      }
      const appRaw = text(thread?.appThreadId) ?? (ref === null ? null : (appSlices(ref)[0] ?? null));
      const appThread = appRaw === null ? null : stable(appRaw);
      const app = appThread === null ? undefined : apps.get(appThread) ?? apps.get(stable(appThread.replace(/^thread:/, "")));
      const selection = isObj(app?.modelSelection) ? app.modelSelection : null;
      const native = isObj(thread?.nativeThreadRef) ? text(thread.nativeThreadRef.nativeId) : null;
      const cacheRead = Math.min(num(total.inputTokens), num(total.cachedInputTokens));
      const cacheWrite = Math.min(num(total.inputTokens) - cacheRead, num(total.cacheCreationTokens));
      turns.push({
        id,
        nativeThread: native,
        appThread,
        projectId: text(app?.projectId),
        title: text(app?.title),
        driver: text(thread?.driver) ?? "unknown",
        provider: text(thread?.providerInstanceId) ?? text(p.providerInstanceId) ?? "unknown",
        model: text(p.model) ?? text(selection?.model) ?? "unknown",
        at,
        input: num(total.inputTokens) - cacheRead - cacheWrite,
        cacheRead,
        cacheWrite,
        output: num(total.outputTokens),
        reasoning: num(total.reasoningTokens),
        context: num(usage?.usedTokens),
      });
    }
    if (found.length > 0 && parsed === 0) {
      return { unavailable: "no turn payload is JSON (T3 storage layout changed?)" };
    }
    if (found.length > 0 && !recognised) {
      return { unavailable: "no turn payload has tokenUsage or turnTokenUsage (T3 storage layout changed?)" };
    }
    return { turns, withoutTotals };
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

/** A child T3 ran on another computer: its local id, its parent app thread (and that thread's provider sessions), title and start. */
export interface T3RemoteChild {
  readonly id: string;
  readonly parentThread: string | null;
  readonly parentSessions: readonly string[];
  readonly title: string | null;
  readonly at: number;
}

const SUBAGENTS = "orchestration_v2_projection_subagents";

/**
 * The remote children started at or after `since` (`driver` "remote", `remoteChild` in the payload). Nothing of the other
 * computer is returned. Never throws: any surprise gives `{ unavailable: <reason> }`.
 */
export function readT3RemoteChildren(dbPath: string, since: Date): { readonly children: T3RemoteChild[] } | { readonly unavailable: string } {
  if (!existsSync(dbPath)) {
    return { unavailable: "database file not found" };
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    const cols = requireTable(db, SUBAGENTS);
    const missing = ["subagent_id", "thread_id", "driver", "started_at", "updated_at"].filter((c) => !cols.includes(c));
    if (missing.length > 0) {
      return { unavailable: `table ${SUBAGENTS} has no ${missing.join(", ")} column` };
    }
    const rows = db
      .prepare(`SELECT subagent_id AS id, thread_id AS parent, COALESCE(started_at, updated_at) AS at, payload_json FROM ${SUBAGENTS} WHERE driver = 'remote' AND COALESCE(started_at, updated_at) >= ?`)
      .all(since.toISOString()) as { id: string; parent: string | null; at: string; payload_json: unknown }[];
    const sessions = db.prepare(`SELECT json_extract(payload_json, '$.nativeThreadRef.nativeId') AS native FROM ${THREADS} WHERE thread_id = ?`);
    const ofParent = new Map<string, string[]>();
    const children: T3RemoteChild[] = [];
    let marked = 0;
    for (const r of rows) {
      const p = parseRow(r.payload_json);
      const at = Date.parse(r.at);
      if (p === null || !isObj(p.remoteChild) || Number.isNaN(at)) {
        continue;
      }
      marked++;
      let natives = r.parent === null ? [] : ofParent.get(r.parent);
      if (natives === undefined) {
        natives = [];
        try {
          natives = (sessions.all(r.parent) as { native: unknown }[]).flatMap((s) => (typeof s.native === "string" ? [s.native] : []));
        } catch {
          // no provider threads: the parent is found by its thread id alone
        }
        ofParent.set(r.parent as string, natives);
      }
      children.push({ id: r.id, parentThread: r.parent === null ? null : stable(r.parent), parentSessions: natives, title: text(p.title) ?? text(p.remoteChild.title), at });
    }
    if (rows.length > 0 && marked === 0) {
      return { unavailable: "no remote child has the expected remoteChild field (T3 storage layout changed?)" };
    }
    return { children };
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
