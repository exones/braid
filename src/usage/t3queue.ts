// TEMPORARY: reads T3's local state database for the messages waiting in each thread (0196/A, docs/board.md "Wakes").
// Why: T3's API lists one thread's queue per call (`t3_queue` list), without the writer. What replaces it: one call in T3's API
// for every waiting message. When to remove it: with that call (D0110.1 in docs/decisions.md: T3's storage is private).
// The board's sweep (0196/B, src/board/sweep-queue.ts) also asks it what became of single messages (`readT3Runs`).
// Any surprise (file, table, column or field missing or changed, database locked) returns `unavailable` and the caller behaves as
// if nothing were known. Read-only, one query, a short busy timeout: it runs on the board's own thread.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { stable, t3DbPath } from "./t3db.js";

// Far below the 100 ms the board can afford: on Windows SQLite waits several times what it is told (a timeout of 100 took 450 ms
// on a locked database, 1 took 70). A busy database is read again at the next refresh.
const BUSY_MS = 1;
/** One read serves every project of a refresh. */
const TTL_MS = 5_000;

/**
 * Every waiting message. The first condition repeats the one of T3's partial index on the runs' status, so SQLite uses it;
 * `status = 'queued'` alone scans every run.
 */
export const QUEUE_SQL = `
  SELECT r.thread_id AS thread, r.run_id AS run, r.requested_at AS at,
    COALESCE(json_extract(r.payload_json, '$.queuePosition'), r.ordinal) AS position,
    m.message_id AS message,
    json_extract(m.payload_json, '$.createdBy') AS createdBy,
    json_extract(m.payload_json, '$.senderThreadId') AS sender,
    json_type(m.payload_json, '$.delegatedCompletion') AS report,
    json_type(m.payload_json, '$.notification') AS notification,
    json_extract(m.payload_json, '$.text') AS text,
    r.payload_json AS runPayload, json_remove(m.payload_json, '$.text') AS messagePayload
  FROM orchestration_v2_projection_runs AS r
  LEFT JOIN orchestration_v2_projection_messages AS m ON m.message_id = json_extract(r.payload_json, '$.userMessageId')
  WHERE r.status IN ('queued', 'preparing', 'starting', 'running', 'waiting') AND r.status = 'queued'
  ORDER BY r.thread_id, position, r.ordinal`;

export interface WaitingMessage {
  readonly run: string;
  /** When it was sent (ISO). */
  readonly at: string;
  /** The user; an agent (it names its thread); neither: the board, a scheduled task, T3 itself. */
  readonly writer: "user" | "agent" | "other";
  /** T3 keeps helpers' reports and notifications in lanes of their own; only a `message` can be reordered. */
  readonly lane: "message" | "report" | "notification";
  readonly text: string;
  /** The thread of the agent that sent it; null for the user's, the board's and T3's own. */
  readonly sender: string | null;
  /** Its place in the lane of messages; null when T3 gives none. */
  readonly position: number | null;
  /** The first field that makes it more than an agent's plain text (the user wrote it, whatever its sender says; an attachment, a wanted output, one braid doesn't know); null for a plain message. */
  readonly odd: string | null;
}

export interface ThreadQueue {
  readonly count: number;
  /** The oldest message's time (ISO). */
  readonly oldest: string;
  /** In T3's order. */
  readonly messages: readonly WaitingMessage[];
}

/** The waiting messages by thread id (percent-decoded, `stable`); a thread with none is absent. */
export type QueueView = ReadonlyMap<string, ThreadQueue>;
export type QueueResult = { readonly threads: QueueView } | { readonly unavailable: string };

export const waitingIn = (view: QueueView | null | undefined, thread: string): ThreadQueue | undefined => view?.get(stable(thread));

/** The fields of a plain message and of its run. Any other one with a value makes the message `odd`: it isn't understood, so it isn't moved. */
const PLAIN_MESSAGE = new Set(["createdBy", "creationSource", "senderThreadId", "id", "threadId", "runId", "nodeId", "role", "text", "streaming", "createdAt", "updatedAt", "followsThreadSelection"]);
const PLAIN_RUN = new Set(["id", "threadId", "ordinal", "providerInstanceId", "modelSelection", "providerThreadId", "userMessageId", "rootNodeId", "activeAttemptId", "status", "queuePosition", "requestedAt", "explicitQueue", "queueHeld"]);
/**
 * What each field that says who wrote a message, what it is and how it waits holds in an agent's plain one, from T3's schema and
 * what was seen; `undefined`: T3 may leave it out. Missing or anything else makes the message `odd`: only what is positively known
 * is moved.
 */
const KNOWN_MESSAGE: Readonly<Record<string, readonly unknown[]>> = { createdBy: ["agent"], creationSource: ["mcp"], role: ["user"], streaming: [false] };
const KNOWN_RUN: Readonly<Record<string, readonly unknown[]>> = { queueHeld: [undefined, false], explicitQueue: [undefined, true] };
const unknownField = (fields: Record<string, unknown>, known: Readonly<Record<string, readonly unknown[]>>): string | null => Object.entries(known).find(([name, values]) => !values.includes(fields[name]))?.[0] ?? null;
const empty = (v: unknown): boolean => v === null || v === false || (Array.isArray(v) && v.length === 0);

const fieldsOf = (payload: unknown): Record<string, unknown> => JSON.parse(String(payload)) as Record<string, unknown>;
const oddField = (fields: Record<string, unknown>, plain: ReadonlySet<string>): string | null => Object.entries(fields).find(([k, v]) => !plain.has(k) && !empty(v))?.[0] ?? null;

const str = (v: unknown): v is string => typeof v === "string" && v !== "";

export function readT3Queue(dbPath: string): QueueResult {
  if (!existsSync(dbPath)) {
    return { unavailable: "database file not found" };
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    const lists = new Map<string, WaitingMessage[]>();
    for (const row of db.prepare(QUEUE_SQL).all()) {
      const { thread, run, at, message, createdBy, sender, report, notification, text } = row;
      if (!str(thread) || !str(run) || !str(at) || !str(message) || typeof text !== "string") {
        return { unavailable: "a waiting run or its message lacks an expected field (T3 storage layout changed?)" };
      }
      const runFields = fieldsOf(row.runPayload);
      const place = runFields["queuePosition"];
      const list = lists.get(stable(thread)) ?? [];
      const messageFields = fieldsOf(row.messagePayload);
      list.push({
        run,
        at,
        writer: str(sender) ? "agent" : createdBy === "user" ? "user" : "other",
        lane: report !== null ? "report" : notification !== null ? "notification" : "message",
        text,
        sender: str(sender) ? sender : null,
        position: typeof place === "number" ? place : null,
        odd: unknownField(messageFields, KNOWN_MESSAGE) ?? unknownField(runFields, KNOWN_RUN) ?? oddField(runFields, PLAIN_RUN) ?? oddField(messageFields, PLAIN_MESSAGE),
      });
      lists.set(stable(thread), list);
    }
    return { threads: new Map([...lists].map(([thread, messages]) => [thread, { count: messages.length, oldest: messages.map((m) => m.at).sort()[0] as string, messages }])) };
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

/**
 * The queues now; null while they aren't known. `fresh`: read now, past the shared read (the notice gate does right before an edit). A
 * fresh read that fails answers null and leaves the shared read as it was, so the steps after it still know what waits.
 */
export type QueueSource = (fresh?: boolean) => QueueView | null;

export function t3QueueSource(read: () => QueueResult = () => readT3Queue(t3DbPath()), ttlMs = TTL_MS): QueueSource {
  let cached: { at: number; view: QueueView | null } | null = null;
  return (fresh = false) => {
    const now = Date.now();
    if (fresh || cached === null || now - cached.at >= ttlMs) {
      const r = read();
      if (fresh && !("threads" in r)) {
        return null;
      }
      cached = { at: now, view: "threads" in r ? r.threads : null };
    }
    return cached.view;
  };
}

/** `source` while `on`, unknown otherwise: the board asks nothing of the queues while signed out of T3. */
export const queuesWhile = (on: () => boolean, source: QueueSource): QueueSource => (fresh) => (on() ? source(fresh) : null);

/** What T3 says of one message's run now. */
export interface RunState {
  readonly status: string;
  /** Whether it ever started. */
  readonly started: boolean;
  readonly text: string | null;
  readonly sender: string | null;
  /** When it was sent (ISO). */
  readonly at: string;
}

/** The runs with these ids; one T3 doesn't have is absent. */
export function readT3Runs(dbPath: string, runs: readonly string[]): { readonly runs: ReadonlyMap<string, RunState> } | { readonly unavailable: string } {
  if (!existsSync(dbPath)) {
    return { unavailable: "database file not found" };
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: BUSY_MS });
    const rows = db
      .prepare(
        `SELECT r.run_id AS run, r.status AS status, r.requested_at AS at, json_extract(r.payload_json, '$.startedAt') AS started,
           json_extract(m.payload_json, '$.text') AS text, json_extract(m.payload_json, '$.senderThreadId') AS sender
         FROM orchestration_v2_projection_runs AS r
         LEFT JOIN orchestration_v2_projection_messages AS m ON m.message_id = json_extract(r.payload_json, '$.userMessageId')
         WHERE r.run_id IN (SELECT value FROM json_each(?))`,
      )
      .all(JSON.stringify(runs));
    return { runs: new Map(rows.map((r) => [String(r.run), { status: String(r.status), started: str(r.started), text: str(r.text) ? r.text : null, sender: str(r.sender) ? r.sender : null, at: String(r.at) }])) };
  } catch (error) {
    return { unavailable: (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "unreadable" };
  } finally {
    try {
      db?.close();
    } catch {
      // Nothing to do: the handle is going away.
    }
  }
}

/** The runs with these ids now, never cached; null while T3's database can't be read. */
export type RunsSource = (runs: readonly string[]) => ReadonlyMap<string, RunState> | null;

export const t3RunsSource: RunsSource = (runs) => {
  const r = readT3Runs(t3DbPath(), runs);
  return "runs" in r ? r.runs : null;
};
