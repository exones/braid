// The `events` table (0132/D): one row per command or board action that changes state. The CLI's dispatcher wraps every
// command once (`traceCommandEvent`); a read-only command maps to no kind and writes nothing. With tracing off the wrapper
// reads only `trace.json`; with it on the row is written after the command ran and a failure is counted, never thrown, so
// the record never changes a command's output or exit code. A row holds an id, a kind, times and codes: never the command's
// text arguments.
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { loadRecord, resolveName } from "../braids/requests.js";
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "./config.js";
import { openTrace } from "./db.js";

export interface EventRow {
  readonly at: number;
  readonly project?: string | null;
  readonly programme?: string | null;
  readonly braid?: string | null;
  readonly strand?: string | null;
  readonly kind: string;
  readonly actorThread?: string | null;
  readonly durationMs?: number | null;
  readonly exitCode?: number | null;
  /** A key that makes the row idempotent (a transcript's compaction line); without one every call adds a row. */
  readonly key?: string;
}

/** A 48-bit integer from a key: stable, so collecting the same source twice writes one row. */
export const idOf = (key: string): number => Number.parseInt(createHash("sha1").update(key).digest("hex").slice(0, 12), 16);

/**
 * The event kind of a command, or null when it only reads. `pause --hold` is a hold, `pause --provider` a pause; waits and
 * the gate are events too (their duration is the wait). Commands that write only machine settings (`trace`, `t3 set`,
 * `projects`, `notify`) are not braid state.
 */
export function eventKindOf(argv: readonly string[]): string | null {
  const [first, second] = argv;
  switch (first) {
    case "launch":
    case "start":
    case "accept":
    case "ask":
    case "answer":
    case "withdraw":
    case "forward":
    case "review":
    case "clean":
    case "eta":
    case "handover":
    case "title":
    case "log":
    case "report":
    case "brief":
    case "edit":
    case "new":
      return first;
    case "strand":
      return second === "new" ? "new-strand" : null;
    case "pause":
      return argv.includes("--hold") ? "hold" : "pause";
    case "resume":
      // `resume --limit` clears the pause through the board's one resume path, which records it (src/board/resume.ts): not twice.
      return argv.includes("--limit") ? null : "resume";
    case "wait":
      return "ci-wait";
    case "pr":
      return second === "wait" ? "ci-wait" : null;
    case "gate":
      return "gate";
    case "note":
      return "note";
    case "inbox":
      return ["take", "pass", "drop", "reopen"].includes(second ?? "") ? `inbox-${second}` : null;
    case "import-backlog":
      return argv.includes("--dry-run") ? null : "import-backlog";
    default:
      return null;
  }
}

/** The item a command names: its first argument that reads as a braid (`0132`) or strand (`0132/D`) id. */
export function itemOfArgs(argv: readonly string[]): { braid: string | null; strand: string | null } {
  for (const a of argv.slice(1)) {
    const m = /^(\d{4})(?:\/([A-Z]{1,2}))?$/.exec(a);
    if (m !== null) {
      return { braid: m[1] ?? null, strand: m[2] ?? null };
    }
  }
  return { braid: null, strand: null };
}

/** The thread id a command names with `--thread` (an id, never text). */
export function threadOfArgs(argv: readonly string[]): string | null {
  const i = argv.indexOf("--thread");
  const v = i === -1 ? undefined : argv[i + 1];
  return v !== undefined && /^[A-Za-z0-9:_.-]{1,200}$/.test(v) ? v : null;
}

/** Inserts one event; a keyed row already there is left alone. Returns whether a row was added. */
export function insertEvent(db: DatabaseSync, e: EventRow): boolean {
  const id = e.key === undefined ? null : idOf(`event:${e.key}`);
  const r = db
    .prepare("INSERT OR IGNORE INTO events (id, at, project, programme, braid, strand, kind, actor_thread, duration_ms, exit_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, e.at, e.project ?? null, e.programme ?? null, e.braid ?? null, e.strand ?? null, e.kind, e.actorThread ?? null, e.durationMs ?? null, e.exitCode ?? null);
  return Number(r.changes) > 0;
}

/**
 * Writes the event the row builder gives when tracing is on; the builder runs only then. Never throws. Under the test runner
 * (NODE_TEST_CONTEXT) a call with no explicit `home` writes nothing, so a test of a board step can never reach the real database.
 */
export function recordEventRow(build: () => EventRow | null, explicitHome?: string): void {
  if (explicitHome === undefined && process.env.NODE_TEST_CONTEXT !== undefined) {
    return;
  }
  const home = explicitHome ?? braidHome();
  let config;
  try {
    config = traceOn(home);
  } catch {
    return;
  }
  if (config === null) {
    return;
  }
  try {
    const row = build();
    if (row === null) {
      return;
    }
    const db = openTrace(config.path);
    try {
      insertEvent(db, row);
    } finally {
      db.close();
    }
  } catch (error) {
    noteFailure(error, home);
  }
}

/** Commands whose non-zero exit is itself the result (a red gate, a CI wait that ended red): their event is kept. */
const KEEP_ON_FAILURE = new Set(["gate", "ci-wait"]);

/**
 * The braid and strand of the request a command names by its handle, code or words (`answer yellow-bear-7f3k`): read from
 * the request record, open or closed. null when the command names no request or none is found.
 */
export function requestItemOf(root: string, argv: readonly string[]): { braid: string | null; strand: string | null } | null {
  try {
    const requests = loadRecord(root).requests;
    // Flags may come before the name (`answer --thread <id> <handle>`): every argument that is not a flag is tried, the first that names one request wins.
    for (const name of argv.slice(1).filter((a) => !a.startsWith("-"))) {
      const found = resolveName(name, requests);
      if (found !== null && "one" in found) {
        const m = /^(\d{4})(?:\/([A-Z]{1,2}))?$/.exec(found.one.id);
        return m === null ? null : { braid: m[1] ?? null, strand: m[2] ?? null };
      }
    }
  } catch {
    // an unreadable record: no braid
  }
  return null;
}

/** What the wrapper knows about the run beyond its arguments and exit code. */
export interface CommandRun {
  /** The command marked itself a no-op (`markNoChange`, src/trace/nochange.ts). */
  readonly changedNothing?: boolean;
  /** The checkout to read a request's braid from, for the commands that name a request. */
  readonly root?: () => string | null;
}

/**
 * The event of a finished command; a read-only command writes none, and neither does a refused one (non-zero exit, except a
 * gate or a CI wait, whose exit is their result) or one that changed nothing: `events` records state changes. `project` is
 * read only when a row is written.
 */
export function traceCommandEvent(argv: readonly string[], startedAt: number, exitCode: number, project: () => string | null, home?: string, run: CommandRun = {}): void {
  const kind = eventKindOf(argv);
  if (kind === null || run.changedNothing === true || (exitCode !== 0 && !KEEP_ON_FAILURE.has(kind))) {
    return;
  }
  recordEventRow(() => {
    let item = itemOfArgs(argv);
    if (item.braid === null && (kind === "answer" || kind === "withdraw" || kind === "forward")) {
      const root = run.root?.() ?? null;
      item = (root === null ? null : requestItemOf(root, argv)) ?? item;
    }
    return { at: startedAt, kind, ...item, project: project(), actorThread: threadOfArgs(argv), durationMs: Math.max(0, Date.now() - startedAt), exitCode };
  }, home);
}
