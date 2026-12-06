// The Claude Code collector (0132/A): reads the transcripts `braid usage --source claude` reads (`<config dir>/projects/
// <project>/<session>.jsonl` and `<session>/subagents/*.jsonl`) incrementally, by file and byte offset, into `calls`, one row
// per model call keyed by its message id. Each file's rows and its offset commit in one transaction, so a collector killed
// between files neither loses nor doubles a call. A file that shrank, or whose first line changed (rewritten), is read again
// from the start; the message id keeps its calls from counting twice. Only numbers, ids, titles and role labels are stored:
// the first user message is read to label the session, never kept.
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { claudeConfigDir, shortTitle } from "../usage/transcripts.js";
import type { TraceConfig } from "./config.js";
import { bump, inTransaction } from "./db.js";
import { insertEvent } from "./events.js";
import { hintOf, inferThread, roleWordOf, upsertThread, type TraceRole } from "./threads.js";

export const DAY_MS = 86_400_000;
const CHUNK = 1 << 20;
const HEAD_BYTES = 256;

export interface CollectOptions {
  readonly configDir?: string;
  readonly now?: Date;
  /** Only files modified since then. */
  readonly since?: Date | null;
  /** A test hook, run after each file's transaction commits. */
  readonly afterFile?: (file: string) => void;
}

export interface CollectResult {
  /** Files with new bytes read. */
  readonly files: number;
  /** New call rows. */
  readonly added: number;
  /** Existing calls whose counts a later line of the same message updated. */
  readonly updated: number;
  /** Lines that were not JSON, skipped and counted. */
  readonly skipped: number;
  /** Calls older than the keep window, removed. */
  readonly pruned: number;
}

interface FileRef {
  readonly path: string;
  /** A hash of `<project folder>/<session>.jsonl` or `<project folder>/<session>/subagents/<agent>.jsonl`: never the path itself. */
  readonly key: string;
  /** `claude-<hash>` of the Claude Code project folder, whose name encodes the local working directory. */
  readonly project: string;
  readonly session: string;
  readonly agent: string | null;
}

interface Cursor {
  readonly size: number;
  readonly offset: number;
  readonly head: string | null;
  readonly title: string | null;
  readonly hint: string | null;
  readonly role: string | null;
}

interface CallRow {
  id: string;
  at: number;
  model: string;
  input: number;
  cacheRead: number;
  write5m: number;
  write1h: number;
  output: number;
  reasoning: number;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function files(configDir: string, since: Date | null): FileRef[] {
  const root = join(configDir, "projects");
  if (!existsSync(root)) {
    return [];
  }
  const out: FileRef[] = [];
  const recent = (path: string) => since === null || statSync(path).mtimeMs >= since.getTime();
  for (const folder of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    const pdir = join(root, folder);
    const project = projectId(folder);
    for (const e of readdirSync(pdir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.isFile() && e.name.endsWith(".jsonl")) {
        const session = e.name.slice(0, -".jsonl".length);
        const path = join(pdir, e.name);
        if (recent(path)) {
          out.push({ path, key: hashOf(`${folder}/${e.name}`), project, session, agent: null });
        }
      } else if (e.isDirectory()) {
        const sub = join(pdir, e.name, "subagents");
        if (!existsSync(sub)) {
          continue;
        }
        for (const n of readdirSync(sub).filter((n) => n.endsWith(".jsonl")).sort()) {
          const path = join(sub, n);
          if (recent(path)) {
            out.push({ path, key: hashOf(`${folder}/${e.name}/subagents/${n}`), project, session: e.name, agent: n.slice(0, -".jsonl".length) });
          }
        }
      }
    }
  }
  return out;
}

/** A stable, short hash: what the database keeps in place of a local path or folder name (the privacy rule: no paths, so no user names). */
export const hashOf = (text: string): string => createHash("sha1").update(text).digest("hex").slice(0, 16);

/** The id of a Claude Code project folder until a tie names the repository. */
export const projectId = (folder: string): string => `claude-${hashOf(folder).slice(0, 12)}`;

function headOf(fd: number, size: number): string {
  const buf = Buffer.alloc(Math.min(HEAD_BYTES, size));
  readSync(fd, buf, 0, buf.length, 0);
  return createHash("sha1").update(buf).digest("hex");
}

function firstText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map((p) => (p !== null && typeof p === "object" && typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : "")).join("\n");
  }
  return "";
}

interface Read {
  readonly calls: Map<string, CallRow>;
  readonly consumed: number;
  readonly skipped: number;
  readonly title: string | null;
  readonly first: string | null;
  /** Times of the `compact_boundary` rows: the session's context was compacted. */
  readonly compactions: number[];
}

/** Reads the complete lines from `offset` to the end; a last line without its newline is left for the next run. */
function readFrom(fd: number, offset: number, size: number, wantFirst: boolean): Read {
  const calls = new Map<string, CallRow>();
  let skipped = 0;
  let title: string | null = null;
  let first: string | null = null;
  const compactions: number[] = [];
  let pos = offset;
  let carry = Buffer.alloc(0);
  let consumed = offset;
  while (pos < size) {
    const buf = Buffer.alloc(Math.min(CHUNK, size - pos));
    const n = readSync(fd, buf, 0, buf.length, pos);
    if (n <= 0) {
      break;
    }
    pos += n;
    let data = carry.length === 0 ? buf.subarray(0, n) : Buffer.concat([carry, buf.subarray(0, n)]);
    let nl = data.indexOf(10);
    while (nl !== -1) {
      const line = data.subarray(0, nl).toString("utf8").trim();
      consumed += nl + 1;
      data = data.subarray(nl + 1);
      nl = data.indexOf(10);
      if (line === "") {
        continue;
      }
      let row: any;
      try {
        row = JSON.parse(line);
      } catch {
        skipped += 1;
        continue;
      }
      if (row === null || typeof row !== "object") {
        skipped += 1;
        continue;
      }
      if (row.type === "system" && row.subtype === "compact_boundary") {
        const at = Date.parse(row.timestamp);
        if (!Number.isNaN(at)) {
          compactions.push(at);
        }
        continue;
      }
      if (row.type === "custom-title") {
        const t = typeof row.customTitle === "string" ? row.customTitle : typeof row.title === "string" ? row.title : "";
        title = t.trim() === "" ? title : shortTitle(t);
        continue;
      }
      if (wantFirst && first === null && row.type === "user" && row.message?.role !== "assistant") {
        const text = firstText(row.message?.content);
        first = text.trim() === "" ? null : text;
        continue;
      }
      const message = row.message;
      const usage = message?.usage;
      if (row.type !== "assistant" || usage === undefined || usage === null || typeof message.id !== "string") {
        continue;
      }
      const at = Date.parse(row.timestamp);
      if (Number.isNaN(at)) {
        skipped += 1;
        continue;
      }
      const write = num(usage.cache_creation_input_tokens);
      const byTtl = usage.cache_creation;
      const has = byTtl !== null && typeof byTtl === "object";
      const w1h = has ? num(byTtl.ephemeral_1h_input_tokens) : 0;
      // Without the split, a cache write is the default 5-minute kind.
      const w5m = has ? num(byTtl.ephemeral_5m_input_tokens) : write;
      // One message can span several lines: the last line has the full output count.
      calls.set(message.id, {
        id: message.id,
        at,
        model: typeof message.model === "string" ? message.model : "unknown",
        input: num(usage.input_tokens),
        cacheRead: num(usage.cache_read_input_tokens),
        write5m: w5m,
        write1h: w1h,
        output: num(usage.output_tokens),
        reasoning: num(usage.output_tokens_details?.thinking_tokens),
      });
    }
    carry = Buffer.from(data);
  }
  return { calls, consumed, skipped, title, first, compactions };
}

/** The role a session's first message gives it, as a label: "You are the braid worker", else its role words; null when none. */
function firstRole(first: string): TraceRole | null {
  const role = roleWordOf(first) ?? inferThread(null, null, first).role;
  return role === "unknown" ? null : role;
}

/** One collect run over every transcript file; the caller opened `db` (tracing is on). */
export async function collectClaude(db: DatabaseSync, config: TraceConfig, opts: CollectOptions = {}): Promise<CollectResult> {
  const now = opts.now ?? new Date();
  const cutoff = now.getTime() - config.keepDays * DAY_MS;
  const since = Date.parse(config.since);
  const getCursor = db.prepare("SELECT size, offset, head, title, hint, role FROM cursors WHERE file = ?");
  const putCursor = db.prepare(
    "INSERT INTO cursors (file, session, agent, project, size, offset, head, title, hint, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (file) DO UPDATE SET size = excluded.size, offset = excluded.offset, head = excluded.head, title = excluded.title, hint = excluded.hint, role = excluded.role",
  );
  const insert = db.prepare(
    "INSERT OR IGNORE INTO calls (id, source, granularity, session, agent, thread, project, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning, context, backfilled) VALUES (?, 'claude', 'call', ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  const update = db.prepare(
    "UPDATE calls SET output = ?, reasoning = ?, input = ?, cache_read = ?, cache_write_5m = ?, cache_write_1h = ?, context = ? WHERE id = ? AND (output < ? OR reasoning < ?)",
  );
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let read = 0;
  const touched = new Set<string>();
  const compacted: { session: string; project: string; at: number }[] = [];
  for (const f of files(opts.configDir ?? claudeConfigDir(), opts.since ?? null)) {
    let size: number;
    try {
      size = statSync(f.path).size;
    } catch {
      continue;
    }
    const had = getCursor.get(f.key) as Cursor | undefined;
    // Unchanged since the last run (an equal-size rewrite is the one case this misses until the file grows again).
    if (size === 0 || (had !== undefined && had.size === size)) {
      continue;
    }
    // Let the event loop breathe between files (the board's process, a test's timers).
    await new Promise((r) => setImmediate(r));
    let fd: number;
    try {
      fd = openSync(f.path, "r");
    } catch {
      continue;
    }
    try {
      const head = headOf(fd, size);
      const fresh = had === undefined || size < had.offset || had.head !== head;
      const offset = fresh ? 0 : had.offset;
      if (!fresh && offset === size) {
        continue;
      }
      const r = readFrom(fd, offset, size, f.agent === null && (fresh || had?.hint == null));
      const main = f.agent === null;
      const title = main ? (r.title ?? (fresh ? null : (had?.title ?? null))) : null;
      const hint = main ? (r.first !== null ? hintOf(r.first) : fresh ? null : (had?.hint ?? null)) : null;
      const role = main ? (r.first !== null ? firstRole(r.first) : fresh ? null : ((had?.role as TraceRole | null) ?? null)) : null;
      inTransaction(db, () => {
        for (const c of r.calls.values()) {
          if (c.at < cutoff) {
            continue;
          }
          const id = `claude:${c.id}`;
          const context = c.input + c.cacheRead + c.write5m + c.write1h;
          const ins = insert.run(id, f.session, f.agent, f.project, c.model, c.at, c.input, c.cacheRead, c.write5m, c.write1h, c.output, c.reasoning, context, c.at < since ? 1 : 0);
          if (Number(ins.changes) > 0) {
            added += 1;
          } else if (Number(update.run(c.output, c.reasoning, c.input, c.cacheRead, c.write5m, c.write1h, context, id, c.output, c.reasoning).changes) > 0) {
            updated += 1;
          }
        }
        putCursor.run(f.key, f.session, f.agent, f.project, size, r.consumed, head, title, hint, role);
        bump(db, "skipped_lines", r.skipped);
      });
      skipped += r.skipped;
      read += 1;
      if (f.agent === null) {
        compacted.push(...r.compactions.map((at) => ({ session: f.session, project: f.project, at })));
      }
      touched.add(`${f.project}\u0000${f.session}`);
    } finally {
      closeSync(fd);
    }
    opts.afterFile?.(f.path);
  }
  // A session still only inferred whose title a launch or `braid title` row now carries: tie it again.
  const tiedTitles = (db.prepare("SELECT title FROM threads WHERE tied IN ('launch', 'title') AND title IS NOT NULL").all() as { title: string }[]).map((r) => r.title);
  if (tiedTitles.length > 0) {
    const inferred = db.prepare("SELECT c.project, c.session, c.title FROM cursors c JOIN threads t ON t.thread = 'claude:' || c.session WHERE c.agent IS NULL AND t.tied = 'inferred' AND c.title IS NOT NULL").all() as { project: string; session: string; title: string }[];
    for (const r of inferred) {
      if (tiedTitles.some((t) => titleMatches(r.title, t))) {
        touched.add(`${r.project}\u0000${r.session}`);
      }
    }
  }
  for (const key of touched) {
    const [project = "", session = ""] = key.split("\u0000");
    inTransaction(db, () => tieSession(db, project, session, now.getTime()));
  }
  // "Compaction seen" events, keyed by session and time so a file read again adds nothing; the thread is the session's tied one.
  inTransaction(db, () => {
    for (const c of compacted) {
      if (c.at < cutoff) {
        continue;
      }
      const thread = (db.prepare("SELECT thread FROM calls WHERE session = ? AND thread IS NOT NULL LIMIT 1").get(c.session) as { thread: string } | undefined)?.thread ?? `claude:${c.session}`;
      const t = db.prepare("SELECT project, programme, braid, strand FROM threads WHERE thread = ?").get(thread) as { project: string | null; programme: string | null; braid: string | null; strand: string | null } | undefined;
      insertEvent(db, { at: c.at, kind: "compaction", actorThread: thread, project: t?.project ?? c.project, programme: t?.programme ?? null, braid: t?.braid ?? null, strand: t?.strand ?? null, key: `compaction:${c.session}:${c.at}` });
    }
  });
  const pruned = inTransaction(db, () => {
    const n = Number(db.prepare("DELETE FROM calls WHERE at < ?").run(cutoff).changes);
    db.prepare("DELETE FROM events WHERE at < ?").run(cutoff);
    db.prepare("INSERT INTO meta (key, value) VALUES ('last_collect', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(now.toISOString());
    return n;
  });
  return { files: read, added, updated, skipped, pruned };
}

/** Whether a session's title (T3 cuts long ones and ends them with "..." or "…") is this full thread title. */
export function titleMatches(session: string, full: string): boolean {
  const cut = /(?:\.\.\.|…)$/.test(session);
  return session === full || (cut && full.startsWith(session.replace(/(?:\.\.\.|…)$/, "")));
}

/** Ties a session's calls to a thread: one launched or titled with this title, else an inferred row of its own; and its gaps. */
function tieSession(db: DatabaseSync, project: string, session: string, now: number): void {
  const label = db.prepare("SELECT title, hint, role FROM cursors WHERE session = ? AND project = ? AND agent IS NULL").get(session, project) as { title: string | null; hint: string | null; role: string | null } | undefined;
  const span = db.prepare("SELECT MIN(at) AS first, MAX(at) AS last FROM calls WHERE session = ?").get(session) as { first: number | null; last: number | null };
  const title = label?.title ?? null;
  // A row that already holds this session, else one whose title this (possibly cut) title matches.
  let thread = (db.prepare("SELECT thread FROM threads WHERE tied IN ('launch', 'title') AND (',' || sessions || ',') LIKE ? ORDER BY tied = 'launch' DESC LIMIT 1").get(`%,${session},%`) as { thread: string } | undefined)?.thread;
  if (thread === undefined && title !== null) {
    const rows = db.prepare("SELECT thread, title FROM threads WHERE tied IN ('launch', 'title') AND title IS NOT NULL ORDER BY tied = 'launch' DESC, last_seen DESC").all() as { thread: string; title: string }[];
    thread = rows.find((r) => titleMatches(title, r.title))?.thread;
  }
  const at = span.last ?? now;
  if (thread !== undefined) {
    const sessions = (db.prepare("SELECT sessions FROM threads WHERE thread = ?").get(thread) as { sessions: string | null }).sessions;
    const list = [...new Set([...(sessions ?? "").split(",").filter((s) => s !== ""), session])].join(",");
    db.prepare("UPDATE threads SET sessions = ?, first_seen = MIN(first_seen, ?), last_seen = MAX(last_seen, ?) WHERE thread = ?").run(list, span.first ?? at, at, thread);
    db.prepare("DELETE FROM threads WHERE thread = ? AND tied = 'inferred'").run(`claude:${session}`);
  } else {
    thread = `claude:${session}`;
    const inferred = inferThread(title, label?.hint ?? null);
    const role = inferred.role === "unknown" && label?.role != null ? (label.role as TraceRole) : inferred.role;
    upsertThread(db, { thread, sessions: [session], project: inferred.project ?? project, braid: inferred.braid, strand: inferred.strand, role, title, tied: "inferred", at: span.first ?? at });
    db.prepare("UPDATE threads SET last_seen = MAX(last_seen, ?) WHERE thread = ?").run(at, thread);
  }
  db.prepare("UPDATE calls SET thread = ? WHERE session = ? AND thread IS NOT ?").run(thread, session, thread);
  // A thread that names its repository (a launch, a title, a braid thread title) gives the calls that project instead of the folder's id.
  db.prepare("UPDATE calls SET project = (SELECT project FROM threads WHERE thread = ?) WHERE session = ? AND EXISTS (SELECT 1 FROM threads WHERE thread = ? AND project IS NOT NULL) AND project IS NOT (SELECT project FROM threads WHERE thread = ?)").run(thread, session, thread, thread);
  // The gap since the previous call of the same session and agent (a subagent keeps its own cache).
  db.prepare(
    "WITH g AS (SELECT id, at - LAG(at) OVER (PARTITION BY session, agent ORDER BY at) AS gap FROM calls WHERE session = ?) UPDATE calls SET gap_ms = g.gap FROM g WHERE calls.id = g.id AND calls.gap_ms IS NOT g.gap",
  ).run(session);
}
