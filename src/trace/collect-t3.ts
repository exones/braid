// The T3 collector (0132/C): one `calls` row per provider turn from T3's local database (`readT3Turns`, read-only, temporary
// per D0110.1), granularity `turn`. T3 gives a turn's total, not its calls, so nothing is split into invented calls. A
// provider thread already covered by a finer source (a Claude Code session in the transcripts, a Codex session file) is
// not stored from here, and rows stored before that source arrived are removed: no call counts twice. Any surprise in T3's
// storage skips the source with a reason (`braid trace status` shows it) and the collect goes on.
import type { DatabaseSync } from "node:sqlite";
import { readT3Turns, stable, t3DbPath, type T3Turn } from "../usage/t3db.js";
import { DAY_MS, hashOf, titleMatches } from "./collect.js";
import type { TraceConfig } from "./config.js";
import { inTransaction } from "./db.js";
import { inferThread, upsertThread, type TraceRole } from "./threads.js";

export interface SourceResult {
  readonly status: "ok" | "skipped";
  readonly reason?: string;
  readonly added: number;
  readonly updated: number;
  /** Turns not stored because a finer source covers their session. */
  readonly covered: number;
}

export interface T3Options {
  readonly t3Path?: string;
  readonly now?: Date;
  readonly since?: Date | null;
}

/** A skip reason as stored and shown: any file path in it is replaced, so the database holds no local path. */
export const cleanReason = (text: string): string => text.replace(/(?:[A-Za-z]:)?[\\/][^\s'",;]+/g, "<path>").slice(0, 200);

/** Removes the T3 rows of sessions a finer source (transcripts, Codex files) now covers. */
function dropCovered(db: DatabaseSync): void {
  db.prepare("DELETE FROM calls WHERE source = 't3' AND EXISTS (SELECT 1 FROM calls AS finer WHERE finer.session = calls.session AND finer.source IN ('claude', 'codex'))").run();
}

/** Re-read this far before the newest turn collected, so a turn that was still running is updated when it completes. */
const OVERLAP_MS = 2 * DAY_MS;

export function collectT3(db: DatabaseSync, config: TraceConfig, opts: T3Options = {}): SourceResult {
  const now = opts.now ?? new Date();
  const cutoff = now.getTime() - config.keepDays * DAY_MS;
  const mark = db.prepare("INSERT INTO meta (key, value) VALUES ('t3_status', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  const watermark = Number((db.prepare("SELECT value FROM meta WHERE key = 't3_watermark'").get() as { value?: string } | undefined)?.value ?? 0);
  const from = Math.max(cutoff, opts.since?.getTime() ?? (watermark > 0 ? watermark - OVERLAP_MS : 0));
  const read = readT3Turns(opts.t3Path ?? t3DbPath(), new Date(from));
  if ("unavailable" in read) {
    // T3 can't be read, but rows it gave before may now be covered by a finer source: that needs only this database.
    const reason = cleanReason(read.unavailable);
    inTransaction(db, () => {
      dropCovered(db);
      mark.run(`skipped: ${reason}`);
    });
    return { status: "skipped", reason, added: 0, updated: 0, covered: 0 };
  }
  const since = Date.parse(config.since);
  // Read before the write lock: a collect holds it only to write.
  const fine = new Set((db.prepare("SELECT DISTINCT session FROM calls WHERE source IN ('claude', 'codex') AND session IS NOT NULL").all() as { session: string }[]).map((r) => r.session));
  return inTransaction(db, () => {
    // Rows stored before a finer source covered their session.
    dropCovered(db);
    let covered = 0;
    const has = db.prepare("SELECT input, cache_read, cache_write_5m, output, reasoning FROM calls WHERE id = ?");
    const insert = db.prepare(
      "INSERT INTO calls (id, source, granularity, session, agent, thread, project, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning, context, backfilled) VALUES (?, 't3', 'turn', ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)",
    );
    const update = db.prepare("UPDATE calls SET at = ?, input = ?, cache_read = ?, cache_write_5m = ?, output = ?, reasoning = ?, context = ?, model = ? WHERE id = ?");
    let added = 0;
    let updated = 0;
    let newest = watermark;
    const groups = new Map<string, { turn: T3Turn; ids: string[]; first: number; last: number }>();
    for (const t of read.turns) {
      newest = Math.max(newest, t.at);
      const key = t.appThread ?? t.nativeThread ?? t.id;
      const g = groups.get(key) ?? { turn: t, ids: [], first: t.at, last: t.at };
      g.turn = t.at >= g.turn.at ? t : g.turn;
      g.first = Math.min(g.first, t.at);
      g.last = Math.max(g.last, t.at);
      groups.set(key, g);
      if (t.at < cutoff) {
        continue;
      }
      if (t.nativeThread !== null && fine.has(t.nativeThread)) {
        covered += 1;
        continue;
      }
      const id = `t3:${t.id}`;
      g.ids.push(id);
      const project = t.projectId === null ? null : `t3-${hashOf(t.projectId).slice(0, 12)}`;
      const had = has.get(id) as Record<string, number> | undefined;
      if (had === undefined) {
        insert.run(id, t.nativeThread, project, t.model, t.at, t.input, t.cacheRead, t.cacheWrite, t.output, t.reasoning, t.context, t.at < since ? 1 : 0);
        added += 1;
      } else if (had.input !== t.input || had.cache_read !== t.cacheRead || had.cache_write_5m !== t.cacheWrite || had.output !== t.output || had.reasoning !== t.reasoning) {
        update.run(t.at, t.input, t.cacheRead, t.cacheWrite, t.output, t.reasoning, t.context, t.model, id);
        updated += 1;
      }
    }
    const named = namedRows(db);
    for (const g of groups.values()) {
      tieT3Thread(db, named, g.turn, g.ids, g.first, g.last);
    }
    if (newest > 0) {
      db.prepare("INSERT INTO meta (key, value) VALUES ('t3_watermark', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(String(newest));
    }
    mark.run("ok");
    return { status: "ok" as const, added, updated, covered };
  });
}

/** A launched or titled thread row, as `tieT3Thread` matches it: its id decoded once, its sessions and when it was last seen. */
interface Named {
  readonly thread: string;
  readonly id: string;
  readonly title: string | null;
  readonly sessions: Set<string>;
  readonly launched: boolean;
  lastSeen: number;
}

/** Read once per collect and kept up to date by `tieT3Thread`: reading them for each T3 thread held the write lock for seconds. */
function namedRows(db: DatabaseSync): Named[] {
  const rows = db.prepare("SELECT thread, title, sessions, tied, last_seen FROM threads WHERE tied IN ('launch', 'title') ORDER BY tied = 'launch' DESC, last_seen DESC").all() as { thread: string; title: string | null; sessions: string | null; tied: string; last_seen: number | null }[];
  return rows.map((r) => ({ thread: r.thread, id: stable(r.thread), title: r.title, sessions: new Set((r.sessions ?? "").split(",")), launched: r.tied === "launch", lastSeen: r.last_seen ?? Number.NEGATIVE_INFINITY }));
}

/** Ties a T3 thread's turn rows (and a Codex session's calls) to a thread: a launched or titled one that names it, else an inferred row of its own. */
function tieT3Thread(db: DatabaseSync, rows: readonly Named[], t: T3Turn, ids: readonly string[], first: number, last: number): void {
  const app = t.appThread;
  const bare = app?.replace(/^thread:/, "") ?? null;
  // A launched row before a titled one, then the latest seen.
  let named: Named | undefined;
  for (const r of rows) {
    if (
      ((app !== null && (r.id === app || r.id === bare)) || (t.nativeThread !== null && r.sessions.has(t.nativeThread)) || (t.title !== null && r.title !== null && (r.title === t.title || titleMatches(t.title, r.title)))) &&
      (named === undefined || Number(r.launched) > Number(named.launched) || (r.launched === named.launched && r.lastSeen > named.lastSeen))
    ) {
      named = r;
    }
  }
  const settings = { provider: t.provider, model: t.model === "unknown" ? null : t.model };
  let thread: string;
  if (named !== undefined) {
    thread = named.thread;
    upsertThread(db, { thread, sessions: t.nativeThread === null ? [] : [t.nativeThread], ...settings, role: "unknown", tied: "inferred", at: first });
    db.prepare("UPDATE threads SET last_seen = MAX(last_seen, ?) WHERE thread = ?").run(last, thread);
    if (t.nativeThread !== null) {
      named.sessions.add(t.nativeThread);
    }
    named.lastSeen = Math.max(named.lastSeen, last);
  } else {
    thread = `t3:${app ?? t.nativeThread ?? t.id}`;
    const inferred = inferThread(t.title, null);
    upsertThread(db, { thread, sessions: t.nativeThread === null ? [] : [t.nativeThread], project: inferred.project, braid: inferred.braid, strand: inferred.strand, role: inferred.role as TraceRole, ...settings, title: t.title, tied: "inferred", at: first });
    db.prepare("UPDATE threads SET last_seen = MAX(last_seen, ?) WHERE thread = ?").run(last, thread);
  }
  const setThread = db.prepare("UPDATE calls SET thread = ? WHERE id = ? AND thread IS NOT ?");
  for (const id of ids) {
    setThread.run(thread, id, thread);
  }
  if (t.nativeThread !== null) {
    // A Codex session file the T3 thread covers: the same thread.
    db.prepare("UPDATE calls SET thread = ? WHERE source = 'codex' AND session = ? AND thread IS NOT ?").run(thread, t.nativeThread, thread);
    if (thread !== `codex:${t.nativeThread}`) {
      db.prepare("DELETE FROM threads WHERE thread = ? AND tied = 'inferred'").run(`codex:${t.nativeThread}`);
    }
  }
  db.prepare("UPDATE calls SET project = (SELECT project FROM threads WHERE thread = ?) WHERE thread = ? AND source IN ('t3', 'codex') AND (SELECT project FROM threads WHERE thread = ?) IS NOT NULL").run(thread, thread, thread);
}
