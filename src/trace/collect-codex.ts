// The Codex collector (0132/C): reads Codex's session files (`<codex home>/sessions/<year>/<month>/<day>/rollout-*.jsonl`)
// incrementally, by file and byte offset, into `calls`, one row per model call. A `token_count` event carries the last
// call's counts (`last_token_usage`) and the running total; Codex repeats an event when nothing was called, so an event is
// a call only when the running total moved. The call's model is the newest `turn_context`'s. A call's id is its session and
// the byte offset of its line, so reading a file again never doubles a call. The cursor row keeps the session id, the
// model in `title` and the last running total in `hint` (numbers and model names only; nothing of the conversation).
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { DAY_MS, hashOf } from "./collect.js";
import { cleanReason, type SourceResult } from "./collect-t3.js";
import type { TraceConfig } from "./config.js";
import { bump, inTransaction } from "./db.js";

const CHUNK = 1 << 20;
const HEAD_BYTES = 256;

export interface CodexOptions {
  readonly codexHome?: string;
  readonly now?: Date;
  readonly since?: Date | null;
}

export const codexHome = (): string => {
  const set = process.env.CODEX_HOME;
  return set !== undefined && set !== "" ? set : join(homedir(), ".codex");
};

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function listFiles(root: string, since: Date | null): { path: string; rel: string }[] {
  const out: { path: string; rel: string }[] = [];
  const walk = (dir: string, rel: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, e.name);
      if (e.isDirectory()) {
        walk(path, `${rel}${e.name}/`);
      } else if (e.isFile() && e.name.startsWith("rollout-") && e.name.endsWith(".jsonl") && (since === null || statSync(path).mtimeMs >= since.getTime())) {
        out.push({ path, rel: `${rel}${e.name}` });
      }
    }
  };
  walk(root, "");
  return out;
}

interface Cursor {
  readonly session: string;
  readonly size: number;
  readonly offset: number;
  readonly head: string | null;
  readonly title: string | null;
  readonly hint: string | null;
  readonly project: string | null;
}

interface Call {
  readonly id: string;
  readonly at: number;
  readonly model: string;
  readonly input: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
  readonly output: number;
  readonly reasoning: number;
  readonly context: number;
}

const sessionOfName = (rel: string): string => /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/.exec(rel)?.[1] ?? hashOf(rel);

export function collectCodex(db: DatabaseSync, config: TraceConfig, opts: CodexOptions = {}): SourceResult {
  const now = opts.now ?? new Date();
  const cutoff = now.getTime() - config.keepDays * DAY_MS;
  const since = Date.parse(config.since);
  const root = join(opts.codexHome ?? codexHome(), "sessions");
  const mark = db.prepare("INSERT INTO meta (key, value) VALUES ('codex_status', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  if (!existsSync(root)) {
    mark.run("skipped: no Codex session folder");
    return { status: "skipped", reason: "no Codex session folder", added: 0, updated: 0, covered: 0 };
  }
  const getCursor = db.prepare("SELECT session, size, offset, head, title, hint, project FROM cursors WHERE file = ?");
  const putCursor = db.prepare(
    "INSERT INTO cursors (file, session, agent, project, size, offset, head, title, hint, role) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL) ON CONFLICT (file) DO UPDATE SET session = excluded.session, project = excluded.project, size = excluded.size, offset = excluded.offset, head = excluded.head, title = excluded.title, hint = excluded.hint",
  );
  const insert = db.prepare(
    "INSERT OR IGNORE INTO calls (id, source, granularity, session, agent, thread, project, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning, context, backfilled) VALUES (?, 'codex', 'call', ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)",
  );
  let added = 0;
  const touched = new Set<string>();
  try {
    for (const f of listFiles(root, opts.since ?? null)) {
      let size: number;
      let fd: number;
      try {
        size = statSync(f.path).size;
        fd = openSync(f.path, "r");
      } catch {
        continue;
      }
      try {
        const had = getCursor.get(hashOf(f.rel)) as Cursor | undefined;
        if (size === 0 || (had !== undefined && had.size === size)) {
          continue;
        }
        const headBuf = Buffer.alloc(Math.min(HEAD_BYTES, size));
        readSync(fd, headBuf, 0, headBuf.length, 0);
        const head = hashOf(headBuf.toString("latin1"));
        const fresh = had === undefined || size < had.offset || had.head !== head;
        let offset = fresh ? 0 : had.offset;
        let session = fresh ? sessionOfName(f.rel) : had.session;
        let project = fresh ? null : had.project;
        let model = fresh ? "unknown" : (had.title ?? "unknown");
        let lastTotal = fresh ? -1 : Number(had.hint ?? -1);
        const calls: Call[] = [];
        let badLines = 0;
        let carry = Buffer.alloc(0);
        let pos = offset;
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
            const lineStart = offset;
            const line = data.subarray(0, nl).toString("utf8").trim();
            offset += nl + 1;
            data = data.subarray(nl + 1);
            nl = data.indexOf(10);
            if (line === "") {
              continue;
            }
            let row: any;
            try {
              row = JSON.parse(line);
            } catch {
              badLines += 1;
              continue;
            }
            const p = row?.payload;
            if (row?.type === "session_meta" && p !== null && typeof p === "object") {
              session = typeof p.id === "string" ? p.id : session;
              project = typeof p.cwd === "string" ? `codex-${hashOf(p.cwd).slice(0, 12)}` : project;
            } else if (row?.type === "turn_context" && typeof p?.model === "string") {
              model = p.model;
            } else if (row?.type === "event_msg" && p?.type === "token_count" && p.info !== null && typeof p.info === "object") {
              const total = num(p.info.total_token_usage?.total_tokens);
              const last = p.info.last_token_usage;
              const at = Date.parse(row.timestamp);
              if (last === null || typeof last !== "object" || Number.isNaN(at) || total === lastTotal) {
                continue;
              }
              lastTotal = total;
              const prompt = num(last.input_tokens);
              const cacheRead = Math.min(prompt, num(last.cached_input_tokens));
              const cacheWrite = Math.min(prompt - cacheRead, num(last.cache_write_input_tokens));
              calls.push({ id: `codex:${session}:${lineStart}`, at, model, input: prompt - cacheRead - cacheWrite, cacheRead, cacheWrite, output: num(last.output_tokens), reasoning: num(last.reasoning_output_tokens), context: prompt });
            }
          }
          carry = Buffer.from(data);
        }
        inTransaction(db, () => {
          for (const c of calls) {
            if (c.at >= cutoff && Number(insert.run(c.id, session, project, c.model, c.at, c.input, c.cacheRead, c.cacheWrite, c.output, c.reasoning, c.context, c.at < since ? 1 : 0).changes) > 0) {
              added += 1;
            }
          }
          putCursor.run(hashOf(f.rel), session, project, size, offset, head, model, String(lastTotal));
          bump(db, "skipped_lines", badLines);
        });
        touched.add(session);
      } finally {
        closeSync(fd);
      }
    }
    inTransaction(db, () => {
      // The gap since the previous call of the same session.
      for (const session of touched) {
        db.prepare("WITH g AS (SELECT id, at - LAG(at) OVER (PARTITION BY session ORDER BY at) AS gap FROM calls WHERE session = ?) UPDATE calls SET gap_ms = g.gap FROM g WHERE calls.id = g.id AND calls.gap_ms IS NOT g.gap").run(session);
        // Not yet tied to a T3 thread (the T3 pass ties it when T3 knows the session): an inferred row of its own.
        const thread = `codex:${session}`;
        const at = (db.prepare("SELECT MIN(at) AS first, MAX(at) AS last FROM calls WHERE session = ?").get(session) as { first: number; last: number | null });
        if (at.last !== null && db.prepare("SELECT 1 FROM calls WHERE session = ? AND thread IS NOT NULL").get(session) === undefined) {
          db.prepare("INSERT OR IGNORE INTO threads (thread, sessions, role, provider, tied, first_seen, last_seen) VALUES (?, ?, 'unknown', 'codex', 'inferred', ?, ?)").run(thread, session, at.first, at.last);
          db.prepare("UPDATE calls SET thread = ? WHERE session = ? AND thread IS NULL").run(thread, session);
        }
      }
      mark.run("ok");
    });
  } catch (error) {
    const reason = cleanReason(error instanceof Error ? (error.message.split("\n")[0] ?? "unreadable") : "unreadable");
    mark.run(`skipped: ${reason}`);
    return { status: "skipped", reason, added, updated: 0, covered: 0 };
  }
  return { status: "ok", added, updated: 0, covered: 0 };
}
