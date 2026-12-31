import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { DatabaseSync } from "node:sqlite";

// A synthetic T3 database with the tables and columns `braid clean` reads (0088/K), shaped as T3's real ones. Importing this file points
// BRAID_T3_DB at an empty one, so no test ever reads the real store.
const scratch = mkdtempSync(join(tmpdir(), "braid-t3-store-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const P = "orchestration_v2_projection_";
export interface StoredThread {
  id: string;
  /** Its checkout; none (T3's null) when not given. */
  folder?: string | null;
  parent?: string;
  /** The root thread T3 keeps for it; its parent, else itself, when not given (null: none). */
  root?: string | null;
  /** When T3 last changed it; when it was made, when not given. */
  updated?: string;
  /** `subagent` when it has a parent, unless given. */
  rel?: string | null;
  title?: string;
  project?: string;
  archived?: boolean;
  deleted?: boolean;
  /** Settled; a text is T3's own word (`active`: unsettled by hand). */
  settled?: boolean | string;
  pinned?: boolean;
  /** Its last run's status; `completed` when not given. */
  run?: string;
  /** The type of the workspace its run prepares. */
  prepares?: string;
  /** When its run was asked for. */
  requested?: string;
  /** When its last run ended; when it was asked for, when not given. */
  ended?: string;
  /** The folders its provider sessions ran in. */
  cwds?: string[];
  /** T3's pending background tasks on its provider thread. */
  tasks?: object[];
  /** An unfinished turn item: its type and status. */
  item?: [type: string, status: string];
  /** The delivery state of a subagent's result it is owed. */
  owed?: string;
  /** What T3 keeps of the tasks its parent gave it (0088/V), oldest first: the task's status, its result's delivery state, and when it ended. None when not given. */
  results?: [status: string, state: string | null, ended?: string | null][];
  request?: string;
  /** The Claude chats T3 ties to it (0088/X). */
  chats?: string[];
  /** A scheduled task of it: enabled, its next run (null once a one-off ran) and its schedule's type (`once` when not given). */
  scheduled?: [enabled: 0 | 1, nextRun: string | null, type?: string];
}

let n = 0;
/** Adds threads to a store. */
export function addThreads(file: string, threads: readonly StoredThread[]): void {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA synchronous = OFF; BEGIN");
  const add = (table: string, ...values: (string | null)[]) => db.prepare(`INSERT INTO ${table} VALUES (${values.map(() => "?").join(", ")})`).run(...values);
  for (const t of threads) {
    const time = "2026-12-23T00:00:00.000Z";
    const lineage = { rootThreadId: t.root === undefined ? (t.parent ?? t.id) : t.root, parentThreadId: t.parent ?? null, relationshipToParent: t.rel === undefined ? (t.parent === undefined ? null : "subagent") : t.rel };
    // Each a second after the one before: "oldest first" is the order they are given in.
    const created = new Date(Date.parse("2026-12-01T00:00:00.000Z") + 1000 * ++n).toISOString();
    const payload = { title: t.title ?? "t", worktreePath: t.folder ?? null, branch: null, lineage, settledOverride: t.settled === true ? "settled" : (t.settled || null), pinnedAt: t.pinned === true ? time : null };
    add(`${P}threads`, t.id, t.project ?? "p1", t.archived === true ? time : null, t.deleted === true ? time : null, JSON.stringify(payload), created, t.updated ?? created);
    add(`${P}runs`, `run-${++n}`, t.id, t.run ?? "completed", t.requested ?? time, JSON.stringify(t.prepares === undefined ? {} : { workspacePreparation: { type: t.prepares } }), String(n), t.ended ?? t.requested ?? time);
    for (const cwd of t.cwds ?? []) {
      add(`${P}provider_sessions`, `ps-${++n}`, t.id, JSON.stringify({ cwd }));
    }
    add(`${P}provider_threads`, `pt-${++n}`, t.id, "idle", JSON.stringify({ pendingBackgroundTasks: t.tasks ?? [] }), "claudeAgent", "Claude_A");
    for (const chat of t.chats ?? []) {
      add(`${P}provider_threads`, `pt-${++n}`, t.id, "idle", JSON.stringify({ nativeThreadRef: { driver: "claudeAgent", nativeId: chat, strength: "strong" }, pendingBackgroundTasks: [] }), "claudeAgent", "Claude_A");
    }
    add(`${P}turn_items`, `i-${++n}`, t.id, t.item?.[0] ?? "command_execution", t.item?.[1] ?? "completed");
    add(`${P}subagents`, `s-${++n}`, t.id, t.owed ?? "delivered", null, "completed", time, time);
    for (const [i, [status, state, ended]] of (t.results ?? []).entries()) {
      add(`${P}subagents`, `s-${++n}`, t.parent ?? "", state, t.id, status, new Date(Date.parse(time) + i).toISOString(), ended === undefined ? "2026-12-23T01:00:00.000Z" : ended);
    }
    add(`${P}runtime_requests`, `q-${++n}`, t.id, t.request ?? "resolved");
    if (t.scheduled !== undefined) {
      add("scheduled_tasks", `st-${++n}`, t.id, String(t.scheduled[0]), t.scheduled[1], JSON.stringify({ type: t.scheduled[2] ?? "once" }));
    }
  }
  db.exec("COMMIT");
  db.close();
}

/** A new store holding `threads`, or one archived thread when none is given (a database without any is not one T3 uses); `roots`: the folder of each project (`p1` has one no test uses). */
export function t3Store(threads: readonly StoredThread[] = [], roots: Record<string, string> = {}): string {
  const file = join(scratch, `s${++n}.sqlite`);
  const db = new DatabaseSync(file);
  db.exec("PRAGMA synchronous = OFF; BEGIN");
  db.exec(`CREATE TABLE ${P}threads (thread_id TEXT PRIMARY KEY, project_id TEXT NOT NULL, archived_at TEXT, deleted_at TEXT, payload_json TEXT, created_at TEXT, updated_at TEXT NOT NULL);
    CREATE INDEX ${P}threads_project_updated_idx ON ${P}threads (project_id, updated_at);
    CREATE INDEX ${P}threads_root_thread_idx ON ${P}threads (CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.lineage.rootThreadId') END);
    CREATE TABLE ${P}runs (run_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, status TEXT, requested_at TEXT, payload_json TEXT, ordinal INTEGER NOT NULL, completed_at TEXT);
    CREATE TABLE ${P}provider_sessions (provider_session_id TEXT PRIMARY KEY, thread_id TEXT, payload_json TEXT);
    CREATE TABLE ${P}provider_threads (provider_thread_id TEXT PRIMARY KEY, thread_id TEXT, status TEXT, payload_json TEXT, driver TEXT, provider_instance_id TEXT);
    CREATE INDEX ${P}provider_threads_native_id_idx ON ${P}provider_threads (driver, provider_instance_id, CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.nativeThreadRef.nativeId') END, thread_id)
      WHERE (CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.nativeThreadRef.nativeId') END) IS NOT NULL;
    CREATE INDEX ${P}provider_threads_thread_idx ON ${P}provider_threads (thread_id);
    CREATE INDEX ${P}runs_thread_ordinal_idx ON ${P}runs (thread_id, ordinal);
    CREATE TABLE ${P}turn_items (turn_item_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL);
    CREATE INDEX ${P}turn_items_thread_type_idx ON ${P}turn_items (thread_id, type, status);
    CREATE TABLE ${P}subagents (subagent_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, completion_delivery_state TEXT, child_thread_id TEXT, status TEXT, started_at TEXT, completed_at TEXT);
    CREATE TABLE ${P}runtime_requests (runtime_request_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, status TEXT);
    CREATE INDEX ${P}subagents_thread_idx ON ${P}subagents (thread_id);
    CREATE INDEX ${P}runtime_requests_thread_status_idx ON ${P}runtime_requests (thread_id, status);
    CREATE TABLE scheduled_tasks (task_id TEXT PRIMARY KEY, thread_id TEXT, enabled INTEGER, next_run_at TEXT, schedule_json TEXT);
    CREATE TABLE projection_projects (project_id TEXT PRIMARY KEY, workspace_root TEXT);`);
  for (const [id, root] of Object.entries({ p1: join(scratch, "project"), ...roots })) {
    db.prepare("INSERT INTO projection_projects VALUES (?, ?)").run(id, root);
  }
  db.exec("COMMIT");
  db.close();
  addThreads(file, threads.length === 0 ? [{ id: "someone", archived: true }] : threads);
  return file;
}

/** Makes a new store with these threads the one braid reads; returns its path. */
export function useStore(threads: readonly StoredThread[] = [], roots: Record<string, string> = {}): string {
  return (process.env["BRAID_T3_DB"] = t3Store(threads, roots));
}
useStore();
