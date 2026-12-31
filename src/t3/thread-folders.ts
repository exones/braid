// Which T3 thread has a folder, for `braid clean` (0088/K): from T3's database (store.ts), because T3's thread lists name no folder. One read
// answers for every folder. The rule is keep: a thread that is neither archived nor deleted keeps the folder it is in, whatever its state or
// title; an archived or deleted one keeps it while it still works (0088/P); and so does anything the read can't tell (no database, a changed layout, a thread with no folder that may be in this one).
// The board's archiving asks the same `childGoesOn` (src/board/orphans.ts, 0088/O). A value of a type or a word T3 doesn't write today counts
// as "goes on" or "can't tell", never as "free"; the values T3 writes were read from a real database (0088/O, report.md).
import { statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { STORE_SAYS } from "../braids/remove-worktree.js";
import { normPath } from "../braids/worktrees.js";
import { readT3Store, t3StorePath, type Row } from "./store.js";

const THREADS = "orchestration_v2_projection_threads";
const RUNS = "orchestration_v2_projection_runs";
const SESSIONS = "orchestration_v2_projection_provider_sessions";
const PROVIDER_THREADS = "orchestration_v2_projection_provider_threads";
const ITEMS = "orchestration_v2_projection_turn_items";
const SUBAGENTS = "orchestration_v2_projection_subagents";
const REQUESTS = "orchestration_v2_projection_runtime_requests";
const PROJECTS = "projection_projects";
const SCHEDULED = "scheduled_tasks";
const TABLES = {
  [THREADS]: ["thread_id", "project_id", "archived_at", "deleted_at", "payload_json"],
  [RUNS]: ["thread_id", "status", "requested_at", "payload_json"],
  [SESSIONS]: ["thread_id", "payload_json"],
  [PROVIDER_THREADS]: ["thread_id", "status", "payload_json"],
  // NOT NULL, as T3 declares them: looking for an item with none would read every item.
  [ITEMS]: ["thread_id!", "type!", "status!"],
  [SUBAGENTS]: ["thread_id", "completion_delivery_state"],
  [REQUESTS]: ["thread_id", "status"],
  [PROJECTS]: ["project_id", "workspace_root"],
  [SCHEDULED]: ["thread_id", "enabled", "next_run_at", "schedule_json"],
};
/** The statuses of work that is over; any other one, a new one of a later T3 included, counts as going on. */
const OVER = "'completed', 'interrupted', 'failed', 'cancelled'";

/** The columns of a thread `oddThread` and its place in the family need. */
// `json_type` is SQL null when the key itself is gone (a changed layout) and 'null' when T3 names no folder.
const THREAD_ROWS = `SELECT thread_id AS id, project_id AS project, archived_at AS archived, deleted_at AS deleted, json_type(payload_json, '$.worktreePath') AS has, json_extract(payload_json, '$.worktreePath') AS folder,
      json_type(payload_json, '$.lineage') AS lineage, json_type(payload_json, '$.lineage.parentThreadId') AS hasParent, json_extract(payload_json, '$.lineage.parentThreadId') AS parent,
      json_type(payload_json, '$.lineage.relationshipToParent') AS hasRel, json_extract(payload_json, '$.lineage.relationshipToParent') AS rel, json_extract(payload_json, '$.title') AS title FROM ${THREADS}`;
/** What shows that a thread hasn't stopped, each a query that can be narrowed to one thread with ` AND thread_id = ?`. */
const SIGNS = {
  runs: `SELECT thread_id AS id, status, ifnull(json_type(payload_json, '$.workspacePreparation'), 'null') AS has, json_extract(payload_json, '$.workspacePreparation.type') AS prepares, requested_at AS since FROM ${RUNS} WHERE (status IS NULL OR status NOT IN (${OVER}, 'rolled_back'))`,
  // T3's own signs of background work: a provider thread's pending tasks, and an unfinished command, tool or subagent (T3's partial index).
  // `json_array_length` is 0 for anything that is no list, so the type is asked too.
  turns: `SELECT thread_id AS id, status, CASE json_type(payload_json, '$.pendingBackgroundTasks') WHEN 'array' THEN json_array_length(payload_json, '$.pendingBackgroundTasks') END AS tasks FROM ${PROVIDER_THREADS}
      WHERE (status IS NULL OR status NOT IN ('idle', 'not_loaded') OR json_type(payload_json, '$.pendingBackgroundTasks') IS NOT 'array' OR json_array_length(payload_json, '$.pendingBackgroundTasks') IS NOT 0)`,
  items: `SELECT thread_id AS id, type, status FROM ${ITEMS} WHERE type IN ('command_execution', 'dynamic_tool', 'subagent') AND status NOT IN (${OVER})`,
  // A subagent's result that T3 still owes its parent wakes the parent; T3 writes no state for one it owes nothing.
  owed: `SELECT thread_id AS id FROM ${SUBAGENTS} WHERE completion_delivery_state NOT IN ('delivered', 'acknowledged', 'disposed')`,
  requests: `SELECT thread_id AS id FROM ${REQUESTS} WHERE (status IS NULL OR status NOT IN ('resolved', 'cancelled'))`,
  // An enabled task may wake its thread, with a next run or none (a webhook's); only a one-off that ran, enabled with none, won't.
  scheduled: `SELECT thread_id AS id FROM ${SCHEDULED} WHERE enabled IS NOT 0 AND (next_run_at IS NOT NULL OR json_extract(schedule_json, '$.type') IS NOT 'once')`,
};
type Signs = Readonly<Record<keyof typeof SIGNS, readonly Row[]>>;
const readSigns = (read: (sql: string) => readonly Row[]): Signs => ({ runs: read(SIGNS.runs), turns: read(SIGNS.turns), items: read(SIGNS.items), owed: read(SIGNS.owed), requests: read(SIGNS.requests), scheduled: read(SIGNS.scheduled) });

/** The sign each thread has, the strongest when it has several. */
function busyBy(r: Signs): Map<string, string> {
  const busy = new Map<string, string>();
  const note = (rows: readonly Row[], what: (row: Row) => string): void => {
    for (const row of rows) {
      busy.set(String(row["id"]), what(row));
    }
  };
  note(r.scheduled, () => "it has a scheduled wake-up");
  note(r.requests, () => "it waits for an answer");
  note(r.owed, () => "a subagent's result is on its way to it");
  note(r.items, (i) => `a ${i["type"] === "subagent" ? "subagent" : i["type"] === "dynamic_tool" ? "tool call" : "command"} is ${String(i["status"])}`);
  note(r.turns, (t) => (t["tasks"] === 0 ? `its turn is ${String(t["status"])}` : t["tasks"] === null ? "T3 doesn't say whether it has background tasks" : "it has a pending background task"));
  note(r.runs, (run) => `its run is ${String(run["status"])}`);
  return busy;
}
/** Work under way that names no thread may be anyone's. (A scheduled task without a thread starts a new one.) */
const NAMELESS = "T3's database has work under way that names no thread";
const nameless = (r: Signs): boolean => [r.runs, r.turns, r.items, r.owed, r.requests].some((rows) => rows.some((row) => text(row["id"]) === null));

export interface StoredThread {
  readonly id: string;
  /** As T3 stores it: cut off when long. Empty when T3 gives none. */
  readonly title: string;
  /** Neither archived nor deleted. */
  readonly open: boolean;
  /** Keeps the folder it is in: it is open, or it or a subagent of it still works. */
  readonly holds: boolean;
  /** The thread it is a subagent of; null for a top-level thread and a fork. */
  readonly parent: string | null;
  /** The thread that waits for its work: its parent, but for a fork. A relationship braid doesn't know counts here and not as a subagent. */
  readonly worksFor: string | null;
  /** The folder of its project; null when T3 names none. */
  readonly project: string | null;
  /** The checkout T3 keeps for it; null when T3 names none. */
  readonly folder: string | null;
  /** Every folder it is or may be in, as `normPath` gives it; null when that can't be told. Worked out when asked: `normPath` asks the file system. */
  readonly places: () => readonly string[] | null;
  /** When T3 was asked for the new checkout it is making for it (ms): the thread can't be in a folder older than that. Null: no such limit, also once a session of it ran. */
  readonly since: number | null;
  /** What shows that it hasn't stopped; null when nothing does. */
  readonly busy: string | null;
}

/** T3's threads by id, or why they can't be read. */
export type StoredThreads = { readonly threads: ReadonlyMap<string, StoredThread> } | { readonly why: string };

const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
/** A folder: an absolute path. A relative one would be read against braid's own folder. */
const folderOf = (v: unknown): string | null => (typeof v === "string" && isAbsolute(v) ? v : null);
/** A time as T3 writes it (ISO); `Date.parse` alone also takes "1". */
const timeOf = (v: unknown): number => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : Number.NaN);

/** What a thread's row has that T3 doesn't write today, or null. */
function oddThread(t: Row): string | null {
  if (text(t["id"]) === null) {
    return "id";
  }
  if (t["has"] !== "null" && (t["has"] !== "text" || folderOf(t["folder"]) === null)) {
    return "folder";
  }
  const parent = t["hasParent"] === "text" ? text(t["parent"]) : null;
  if (t["lineage"] !== "object" || (parent === null && t["hasParent"] !== "null") || (t["hasRel"] !== "null" && (t["hasRel"] !== "text" || parent === null))) {
    return "parent";
  }
  return ["archived", "deleted"].find((k) => t[k] !== null && Number.isNaN(timeOf(t[k]))) ?? null;
}

/** Why these threads' rows can't be trusted, or null. */
function oddAmong(rows: readonly Row[]): string | null {
  const odd = rows.map(oddThread).find((what) => what !== null);
  return odd === undefined || odd === null ? null : `T3's database gives a thread's ${odd === "archived" || odd === "deleted" ? `${odd} time` : odd} in another way than braid knows`;
}

const worksFor = (row: Row): string | null => (row["rel"] === "fork" ? null : text(row["parent"]));

/** Reads every thread once. `listed`: threads T3's own list just named; one the database lacks means it isn't the one T3 uses now. */
export function readStoredThreads(listed: Iterable<string> = [], path: string = t3StorePath()): StoredThreads {
  const read = readT3Store(path, TABLES, (select) => ({
    threads: select(THREAD_ROWS),
    roots: select(`SELECT project_id AS id, workspace_root AS root FROM ${PROJECTS}`),
    sessions: select(`SELECT s.thread_id AS id, json_extract(s.payload_json, '$.cwd') AS cwd FROM ${SESSIONS} s JOIN ${THREADS} t ON t.thread_id = s.thread_id WHERE json_extract(t.payload_json, '$.worktreePath') IS NULL`),
    ...readSigns(select),
  }));
  if ("unavailable" in read) {
    return { why: read.unavailable };
  }
  const r = read.value;
  // Nobody has a folder in a database without threads: it is not the one T3 uses, or it was emptied.
  if (r.threads.length === 0) {
    return { why: "T3's database has no thread" };
  }
  const odd = oddAmong(r.threads);
  if (odd !== null) {
    return { why: odd };
  }
  if (nameless(r)) {
    return { why: NAMELESS };
  }
  const busy = busyBy(r);
  const roots = new Map(r.roots.map((p) => [String(p["id"]), folderOf(p["root"])]));
  const cwds = new Map<string, (string | null)[]>();
  for (const s of r.sessions) {
    cwds.set(String(s["id"]), [...(cwds.get(String(s["id"])) ?? []), folderOf(s["cwd"])]);
  }
  // T3 is still preparing a checkout for these: a new one (since when), or one that exists (null).
  const preparing = new Map<string, number | null>();
  for (const run of r.runs.filter((x) => x["has"] !== "null" && x["prepares"] !== "root")) {
    const asked = run["prepares"] === "worktree" ? timeOf(run["since"]) : Number.NaN;
    const known = preparing.get(String(run["id"]));
    preparing.set(String(run["id"]), Number.isNaN(asked) || known === null ? null : Math.min(asked, known ?? asked));
  }
  const rows = new Map(r.threads.map((t) => [String(t["id"]), t]));
  /** Where a thread is: its checkout; with none, where its sessions ran, else its parent's place (a provider's own subagent), else the project's folder. */
  const placesOf = (row: Row, seen: ReadonlySet<string>): readonly string[] | null => {
    const id = String(row["id"]);
    const folder = text(row["folder"]);
    if (folder !== null) {
      return [folder];
    }
    const ran = cwds.get(id);
    if (preparing.has(id) || seen.has(id) || ran?.includes(null) === true) {
      return null;
    }
    if (ran !== undefined) {
      return ran as string[];
    }
    if (row["rel"] === "subagent") {
      const parent = rows.get(String(row["parent"]));
      return parent === undefined ? null : placesOf(parent, new Set([...seen, id]));
    }
    const root = row["rel"] === "fork" || row["parent"] === null ? (roots.get(String(row["project"])) ?? null) : null;
    return root === null ? null : [root];
  };
  // Many threads name the same folder, and `normPath` asks the file system.
  const normed = new Map<string, string>();
  const norm = (p: string): string => {
    const known = normed.get(p) ?? normPath(p);
    normed.set(p, known);
    return known;
  };
  /** Every thread `busyOf` finds a sign for: those with one, and up from them all they work for (the set grows while it is walked). */
  const working = new Set(busy.keys());
  for (const id of working) {
    const above = worksFor(rows.get(id) ?? {});
    if (above !== null) {
      working.add(above);
    }
  }
  const threads = new Map<string, StoredThread>();
  for (const [id, row] of rows) {
    const open = row["archived"] === null && row["deleted"] === null;
    const holds = open || working.has(id);
    let known: readonly string[] | null | undefined;
    const places = (): readonly string[] | null => (known === undefined ? (known = holds ? (placesOf(row, new Set())?.map(norm) ?? null) : []) : known);
    threads.set(id, { id, title: text(row["title"]) ?? "", open, holds, parent: row["rel"] === "subagent" ? text(row["parent"]) : null, worksFor: worksFor(row), project: roots.get(String(row["project"])) ?? null, folder: text(row["folder"]), places, since: cwds.has(id) ? null : (preparing.get(id) ?? null), busy: busy.get(id) ?? null });
  }
  for (const id of listed) {
    if (!threads.has(id)) {
      return { why: `T3's database doesn't have thread ${id}, which T3 lists` };
    }
  }
  return { threads };
}

/** The recorded children of a finished item that don't keep its folders once stopped: thread id to the folder recorded (null: none). */
export type OwnChildren = ReadonlyMap<string, string | null>;

const cantTell = (why: string): string => `${STORE_SAYS} can't rule out a thread in it (${why})`;

/** Whether the folder was there before `since`, by its creation time; false when either can't be told. */
function olderThan(folder: string, since: number | null): boolean {
  try {
    const made = statSync(folder).birthtimeMs;
    return since !== null && made > 0 && made < since;
  } catch {
    return false;
  }
}

/** What shows that the thread, or a subagent of it at any depth, hasn't stopped; null when all of them have. */
function busyOf(threads: ReadonlyMap<string, Pick<StoredThread, "id" | "worksFor" | "busy">>, id: string): string | null {
  const family = new Set([id]);
  // A set grows while it is walked: each member's subagents join it. An archived or deleted one that still works counts too.
  for (const member of family) {
    const t = threads.get(member);
    if (t?.busy != null) {
      return member === id ? t.busy : `its subagent ${member}: ${t.busy}`;
    }
    for (const child of threads.values()) {
      if (child.worksFor === member) {
        family.add(child.id);
      }
    }
  }
  return null;
}

/** Why a recorded child counts as going on: it hasn't stopped, or the read can't tell. Null when it has stopped, archived or deleted ones too, or T3 has no such thread. */
export function childGoesOn(stored: StoredThreads, id: string): string | null {
  if ("why" in stored) {
    return `${STORE_SAYS} can't say whether thread ${id} has stopped (${stored.why})`;
  }
  const busy = busyOf(stored.threads, id);
  return busy === null ? null : goesOn(id, busy);
}
const goesOn = (id: string, busy: string): string => `${STORE_SAYS} says thread ${id} goes on (${busy})`;

/** What `readThread` found of a thread: what tells whose it is, and why it counts as going on, as `childGoesOn` says it. */
export interface ThreadNow extends Pick<StoredThread, "id" | "title" | "parent" | "project"> {
  readonly goes: string | null;
}

const ROOT = "CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.lineage.rootThreadId') END";
/** NOT NULL, as T3 declares them, where looking for a row without a value would read the whole table. */
const NOW_TABLES = {
  ...TABLES,
  [THREADS]: ["thread_id", "project_id!", "archived_at", "deleted_at", "payload_json", "updated_at!"],
  [RUNS]: ["thread_id!", "status", "requested_at", "payload_json"],
  [SUBAGENTS]: ["thread_id!", "completion_delivery_state"],
  [REQUESTS]: ["thread_id!", "status"],
};

/**
 * One thread as `readStoredThreads` and `childGoesOn` would give it now, read by id (0088/X): asked before each of hundreds of removals, where a read of all of
 * T3's threads takes too long. Null: T3 has no such thread. `before`: what `readStoredThreads` gave when that check passed for every thread, `since` when it began. What
 * can have changed after it is read again: the threads below the same root as this one (T3's subagents share their parent's), those without one, and every
 * thread T3 changed since; then the signs of this thread and all that work for it. Whatever `readStoredThreads` refuses in those rows, this refuses too.
 * Every query goes through an index of T3's but the one of scheduled tasks, which have none by thread.
 */
export function readThread(id: string, before: ReadonlyMap<string, StoredThread>, since: Date, listed: Iterable<string> = [], path: string = t3StorePath()): ThreadNow | null | { readonly why: string } {
  // A minute more than needed: T3 may write a time a little before its row.
  const from = new Date(since.getTime() - 60_000).toISOString();
  const read = readT3Store(path, NOW_TABLES, (select) => {
    const own = select(`${THREAD_ROWS} WHERE thread_id = ?`, id)[0];
    const lost = [...listed].find((l) => select(`SELECT 1 AS yes FROM ${THREADS} WHERE thread_id = ?`, l).length === 0);
    if (own === undefined || lost !== undefined) {
      return { lost, own: null };
    }
    const root = text(select(`SELECT ${ROOT} AS root FROM ${THREADS} WHERE thread_id = ?`, id)[0]?.["root"]);
    const rows = [own, ...(root === null ? [] : select(`${THREAD_ROWS} WHERE ${ROOT} = ?`, root)), ...select(`${THREAD_ROWS} WHERE ${ROOT} IS NULL`)];
    for (let project: unknown = ""; typeof project === "string"; project = select(`SELECT project_id AS id FROM ${THREADS} WHERE project_id > ? ORDER BY project_id LIMIT 1`, project)[0]?.["id"]) {
      rows.push(...select(`${THREAD_ROWS} WHERE project_id = ? AND updated_at >= ?`, project, from));
    }
    const threads = new Map<string, Pick<StoredThread, "id" | "worksFor" | "busy">>(before);
    rows.forEach((row) => threads.set(String(row["id"]), { id: String(row["id"]), worksFor: worksFor(row), busy: null }));
    const family = new Set([id]);
    for (const member of family) {
      for (const t of threads.values()) {
        if (t.worksFor === member) {
          family.add(t.id);
        }
      }
    }
    const signs = [...family].map((member) => readSigns((sql) => select(`${sql} AND thread_id = ?`, member)));
    // Only a provider thread may have no thread at all; an empty one counts as none too.
    const loose = { ...readSigns((sql) => select(`${sql} AND thread_id = ?`, "")), scheduled: [] };
    const unnamed = select(`${SIGNS.turns} AND thread_id IS NULL`);
    const project = select(`SELECT workspace_root AS root FROM ${PROJECTS} WHERE project_id = ?`, String(own["project"]))[0];
    return { lost, own, rows, threads, family, signs, loose: { ...loose, turns: [...loose.turns, ...unnamed] }, project };
  });
  if ("unavailable" in read) {
    return { why: read.unavailable };
  }
  const r = read.value;
  if (r.lost !== undefined) {
    return { why: `T3's database doesn't have thread ${r.lost}, which T3 lists` };
  }
  if (r.own === null) {
    return null;
  }
  const why = oddAmong(r.rows) ?? (nameless(r.loose) ? NAMELESS : null);
  if (why !== null) {
    return { why };
  }
  const busy = new Map(r.signs.flatMap((s) => [...busyBy(s)]));
  const family = new Map([...r.family].map((member) => [member, { id: member, worksFor: r.threads.get(member)?.worksFor ?? null, busy: busy.get(member) ?? null }]));
  const goes = busyOf(family, id);
  return { id, title: text(r.own["title"]) ?? "", parent: r.own["rel"] === "subagent" ? text(r.own["parent"]) : null, project: folderOf(r.project?.["root"]), goes: goes === null ? null : goesOn(id, goes) };
}

/**
 * Why a T3 thread keeps `folder`, or null when none does. `own`: the recorded worker and reviewer children of the finished item the folder is
 * removed for, each with the folder its record names. They and their subagents don't keep it once each has stopped; a top-level thread or a fork among them gets no exception.
 */
export function folderHeld(stored: StoredThreads, folder: string, own: OwnChildren = new Map()): string | null {
  if ("why" in stored) {
    return cantTell(stored.why);
  }
  const { threads } = stored;
  const f = normPath(folder);
  /** The recorded child the thread is or descends from. */
  const childOf = (t: StoredThread): string | null => {
    const seen = new Set<string>();
    for (let at: StoredThread | undefined = t; at !== undefined && at.parent !== null && !seen.has(at.id); at = threads.get(at.parent)) {
      if (own.has(at.id)) {
        return at.id;
      }
      seen.add(at.id);
    }
    return null;
  };
  // A recorded child the database lacks can't be shown to have stopped: it keeps the folder its record names, or any when it names none.
  const forgotten = [...own].find(([id, at]) => !threads.has(id) && (at === null || normPath(at) === f))?.[0];
  // A thread that surely has the folder says more than one that may: this is the answer only when no thread does.
  let unsure = forgotten === undefined ? null : cantTell(`it has no thread ${forgotten}, which is recorded for the item`);
  for (const t of threads.values()) {
    if (!t.holds) {
      continue;
    }
    const child = childOf(t);
    const places = t.places();
    // A thread of the item with no folder may be in any folder of the item, wherever its sessions ran.
    if (places === null ? child !== null || !olderThan(folder, t.since) : child !== null && t.folder === null) {
      unsure ??= cantTell(`it names no folder for thread ${t.id}`);
      continue;
    }
    if (places === null || !places.some((p) => p === f || p.startsWith(`${f}/`))) {
      continue;
    }
    if (child === null) {
      return `${STORE_SAYS} has it as the checkout of thread ${t.id}${t.open ? "" : `, which is archived or deleted but goes on (${busyOf(threads, t.id) ?? "it works"})`}`;
    }
    const goes = childGoesOn(stored, child);
    if (goes !== null) {
      return goes;
    }
  }
  return unsure;
}
