// The `messages` table (0132/D): one row per message between agent threads. Two sources: T3 thread messages that carry a
// sending thread (`senderThreadId` in the message's payload, `creationSource: "mcp"`, measured 2026-12-05), and braid
// requests, answers and forwards read from the `braid-records` branch. A request and the T3 message that carries it (the
// wake or hand-off text names the request's code or two words) are one row. The text is read only to classify it and
// measure its length, then dropped: the row holds ids, roles, labels, a length and the woken run's token counts.
// The woken cost is the receiver's calls from the message until its run ends (the run's `completed_at`); a message whose run
// is still going has no cost yet and is read again at the next collect.
import { existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { DatabaseSync as Sqlite } from "node:sqlite";
import { handleOf, loadRecord, type Request } from "../braids/requests.js";
import { stable, t3DbPath } from "../usage/t3db.js";
import { END_SLACK_MS, RECEIVER_SESSIONS, receiverSessions } from "./claims.js";
import { DAY_MS } from "./collect.js";
import { cleanReason } from "./collect-t3.js";
import type { TraceConfig } from "./config.js";
import { idOf } from "./events.js";
import { idOfThread } from "./tie.js";

export type MessageKind = "ask" | "answer" | "report" | "hold-go" | "nudge" | "handoff" | "other";

/**
 * The kind of a message from its shape, in this order: a hold, a pause, a resume or a wake is `hold-go`; a hand-off ask or
 * a fresh-session start is `handoff`; an answer; a report (a final report, a PR line); a nudge (a reminder, a status ping);
 * an ask (a question, a request); a line led by a braid id is a report; else `other`. A task brief to a sub-agent is a `handoff`. Only the label leaves this function.
 */
export function classify(text: string): MessageKind {
  const head = text.trimStart().slice(0, 400);
  if (/^(?:hold|pause|paused|stop|resume|go on|go\b|wake:)/i.test(head) || /\bgo on where you left off\b/i.test(head) || /\bhold from the board\b/i.test(head)) {
    return "hold-go";
  }
  // A task brief to a sub-agent or a fresh thread is a hand-off of work: "Act as the review sub-agent for ...", "Use the braid
  // skill and plan ...", "Read-only research task", "Read and report for EACH ...".
  if (/hand-?off|fresh (?:session|context)/i.test(head) || /^(?:act as (?:the|a) [\w-]+ sub-?agent|use the [\w-]+ skill|read-only (?:research|code exploration|task)|read (?:these docs )?and report)\b/i.test(head)) {
    return "handoff";
  }
  if (/^(?:answer|answered|re:|reply)\b/i.test(head) || /\b(?:is|was) answered\b/i.test(head) || /^the answer\b/i.test(head)) {
    return "answer";
  }
  if (/^(?:report\b|final report|\*\*[^*\n]+\*\*\s*[—-]\s*(?:done|blocked)|PR https?:|done\b)/i.test(head) || /\bchecks (?:green|pending|failed)\b/i.test(text.slice(-300))) {
    return "report";
  }
  if (/^(?:nudge|ping|reminder|any update|status\b|still\b|are you|ping)/i.test(head) || (text.length < 160 && /\b(?:update|status|progress)\b.*\?\s*$/i.test(text))) {
    return "nudge";
  }
  // The shapes the braid agents write to each other: "From the PM, ..." is the PM speaking to a coordinator (an answer or a
  // decision); "From the coordinator: ..." or "Coordinator on 0046/F: ..." is a coordinator to the PM (an ask when it holds a
  // question, else a report).
  if (/^(?:(?:correction )?from the [^:,(]{0,60}?(?:pm|programme manager)\b|pm:|(?:skill )?news from the (?:[\w-]+ )?pm\b)/i.test(head)) {
    return "answer";
  }
  if (/^(?:from (?:the |0\d{3}'s )?(?:[\w-]+ )?coordinator|coordinator\b)/i.test(head)) {
    return text.includes("?") ? "ask" : "report";
  }
  if (/\?\s*$/.test(text.trim()) || /^(?:ask|question|request|please (?:decide|answer|review)|decide|review)\b/i.test(head)) {
    return "ask";
  }
  // A line led by a braid or strand id ("0132 (Metrics: ...), ...", "**0132/D** ...") is a coordinator's or PM's status line about that item.
  if (/^[*_\s]*\d{4}(?:\/[A-Z]{1,2})?\b/.test(head)) {
    return "report";
  }
  return "other";
}

export interface MessagesOptions {
  readonly t3Path?: string;
  readonly now?: Date;
  /** A checkout whose `braid-records` branch holds the requests; none: the request half is skipped. */
  readonly root?: string | null;
  /** The requests to read instead of loading them from `root` (tests). */
  readonly requests?: readonly Request[];
  readonly since?: Date | null;
}

export interface MessagesResult {
  readonly status: "ok" | "skipped";
  readonly reason?: string;
  /** Rows written (added or refreshed). */
  readonly t3: number;
  readonly requests: number;
  /** T3 messages not stored because a request row carries them. */
  readonly carried: number;
}

interface Who {
  readonly thread: string | null;
  readonly role: string;
}

interface Row {
  readonly key: string;
  readonly at: number;
  readonly project: string | null;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly sender: Who;
  readonly receiver: Who;
  readonly channel: "t3" | "request";
  readonly kind: MessageKind;
  readonly length: number;
  /** The receiver's thread whose run the message woke, and the message's run id, when known. */
  readonly wake: { readonly thread: string | null; readonly run: string | null; readonly sessions: readonly string[] } | null;
}

interface T3Msg {
  readonly id: string;
  readonly thread: string;
  readonly run: string | null;
  readonly at: number;
  readonly sender: string | null;
  readonly text: string;
}

/** Resolves a T3 thread id to the trace's thread row: the id as launched, `mcp:<id>`, a decoded id, or `t3:<id>`. */
function resolver(db: DatabaseSync, natives: ReadonlyMap<string, readonly string[]>): (id: string | null) => Who {
  const rows = db.prepare("SELECT thread, role, sessions FROM threads").all() as unknown as { thread: string; role: string; sessions: string | null }[];
  const byThread = new Map(rows.map((r) => [r.thread, r]));
  const bySession = new Map<string, { thread: string; role: string }>();
  for (const r of rows) {
    for (const s of (r.sessions ?? "").split(",").filter((s) => s !== "")) {
      bySession.set(s, r);
    }
  }
  return (id) => {
    if (id === null) {
      return { thread: null, role: "unknown" };
    }
    const plain = stable(id);
    for (const c of [id, plain, `mcp:${plain}`, `t3:${id}`, `t3:${plain}`, `t3:thread:${plain}`]) {
      const hit = byThread.get(c);
      if (hit !== undefined) {
        return { thread: hit.thread, role: hit.role };
      }
    }
    // A long-lived thread runs many provider sessions (a fresh start is a new one): the trace's thread row may name any of them.
    for (const session of [plain, ...(natives.get(id) ?? [])]) {
      const s = bySession.get(session);
      if (s !== undefined) {
        return { thread: s.thread, role: s.role };
      }
    }
    return { thread: `t3:${plain}`, role: "unknown" };
  };
}

interface Cost {
  readonly calls: number;
  readonly input: number;
  readonly cacheRead: number;
  readonly write5m: number;
  readonly write1h: number;
  readonly output: number;
  readonly reasoning: number;
}

export function collectMessages(db: DatabaseSync, config: TraceConfig, opts: MessagesOptions = {}): MessagesResult {
  const now = opts.now ?? new Date();
  const cutoff = now.getTime() - config.keepDays * DAY_MS;
  const path = opts.t3Path ?? t3DbPath();
  const mark = db.prepare("INSERT INTO meta (key, value) VALUES ('messages_status', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  const skip = (raw: string): MessagesResult => {
    // A reason holds no local path: the same cleaning the T3 collector gives its own.
    const reason = cleanReason(raw);
    mark.run(`skipped: ${reason}`.slice(0, 200));
    return { status: "skipped", reason, t3: 0, requests: 0, carried: 0 };
  };
  if (!existsSync(path)) {
    return skip("T3 database file not found");
  }
  const watermark = Number((db.prepare("SELECT value FROM meta WHERE key = 'messages_watermark'").get() as { value?: string } | undefined)?.value ?? 0);
  const pending = (db.prepare("SELECT MIN(at) AS at FROM messages WHERE channel = 't3' AND run_end IS NULL").get() as { at: number | null }).at;
  const fromMs = Math.max(cutoff, opts.since?.getTime() ?? Math.min(watermark > 0 ? watermark - 2 * DAY_MS : 0, pending ?? Number.POSITIVE_INFINITY));
  let t3: Sqlite | null = null;
  const runEnd = new Map<string, number | null>();
  const natives = new Map<string, string[]>();
  const every = new Map<string, string[]>();
  const carriers = new Map<string, T3Msg>();
  const messages: T3Msg[] = [];
  const requests = opts.requests ?? (opts.root === null || opts.root === undefined ? [] : safeRequests(opts.root, fromMs));
  try {
    t3 = new Sqlite(path, { readOnly: true, timeout: 2000 });
    const from = new Date(fromMs).toISOString();
    const found = t3
      .prepare("SELECT message_id, thread_id, run_id, created_at, payload_json FROM orchestration_v2_projection_messages WHERE role = 'user' AND created_at >= ? AND json_extract(payload_json, '$.senderThreadId') IS NOT NULL ORDER BY created_at")
      .all(from) as unknown as { message_id: string; thread_id: string; run_id: string | null; created_at: string; payload_json: string }[];
    for (const r of found) {
      const m = parseMessage(r);
      if (m !== null) {
        messages.push(m);
      }
    }
    // The messages that carry a request (a wake, a hand-off text naming it) need not have a sender thread: the board sends them.
    const byText = t3.prepare("SELECT message_id, thread_id, run_id, created_at, payload_json FROM orchestration_v2_projection_messages WHERE role = 'user' AND created_at >= ? AND payload_json LIKE ? ESCAPE '\\' ORDER BY created_at LIMIT 5");
    for (const q of requests.slice(0, 400)) {
      const needles = needlesOf(q);
      for (const n of needles) {
        for (const r of byText.all(new Date(Date.parse(q.at) - 60_000).toISOString(), `%${n.replace(/[\\%_]/g, "\\$&")}%`) as unknown as { message_id: string; thread_id: string; run_id: string | null; created_at: string; payload_json: string }[]) {
          const m = parseMessage(r);
          if (m !== null) {
            carriers.set(m.id, m);
          }
        }
      }
    }
    const ids = new Set<string>();
    for (const m of [...messages, ...carriers.values()]) {
      if (m.run !== null) {
        ids.add(m.run);
      }
    }
    // The provider sessions behind each thread (T3 keeps them in provider_threads): the calls of a woken run are found by them.
    try {
      const pt = t3.prepare("SELECT thread_id AS id, json_extract(payload_json, '$.nativeThreadRef.nativeId') AS native FROM orchestration_v2_projection_provider_threads");
      for (const r of pt.all() as unknown as { id: string | null; native: unknown }[]) {
        if (r.id !== null && typeof r.native === "string") {
          every.set(r.id, [...(every.get(r.id) ?? []), r.native]);
        }
      }
      // `natives`, which the rows are resolved and counted by, holds the messages' own threads only.
      for (const m of [...messages, ...carriers.values()]) {
        natives.set(m.thread, every.get(m.thread) ?? []);
      }
    } catch {
      // no provider_threads table: the woken cost is found by the thread row alone
    }
    const run = t3.prepare("SELECT completed_at FROM orchestration_v2_projection_runs WHERE run_id = ?");
    for (const id of ids) {
      const at = (run.get(id) as { completed_at: string | null } | undefined)?.completed_at;
      runEnd.set(id, at === null || at === undefined || Number.isNaN(Date.parse(at)) ? null : Date.parse(at));
    }
  } catch (error) {
    return skip(error instanceof Error ? (error.message.split("\n")[0] ?? "unreadable") : "unreadable");
  } finally {
    try {
      t3?.close();
    } catch {
      // the handle is going away
    }
  }
  const who = resolver(db, natives);
  const wakeOf = (m: T3Msg): NonNullable<Row["wake"]> => ({ thread: who(m.thread).thread, run: m.run, sessions: natives.get(m.thread) ?? [] });
  // Each request event's carrier: the nearest T3 message after it that names the request, used once.
  const used = new Set<string>();
  const rows: Row[] = [];
  for (const q of requests) {
    for (const row of requestRows(q, who, wakeOf, carriers, used)) {
      rows.push(row);
    }
  }
  for (const m of messages) {
    if (used.has(m.id)) {
      continue;
    }
    rows.push({ key: `t3msg:${m.id}`, at: m.at, project: null, braid: null, strand: null, sender: who(m.sender), receiver: who(m.thread), channel: "t3", kind: classify(m.text), length: m.text.length, wake: wakeOf(m) });
  }
  // The receiver's calls: its thread row's, and those of the provider sessions behind its T3 thread (each call once).
  const costOf = (thread: string | null, sessions: readonly string[], from: number, to: number): Cost =>
    db
      .prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(input), 0) AS input, COALESCE(SUM(cache_read), 0) AS cacheRead, COALESCE(SUM(cache_write_5m), 0) AS write5m, COALESCE(SUM(cache_write_1h), 0) AS write1h, COALESCE(SUM(output), 0) AS output, COALESCE(SUM(reasoning), 0) AS reasoning FROM calls WHERE (thread = ?${sessions.map(() => " OR session = ?").join("")}) AND at >= ? AND at <= ?`,
      )
      .get(thread, ...sessions, from, to) as unknown as Cost;
  const put = db.prepare(
    "INSERT OR REPLACE INTO messages (id, at, project, braid, strand, sender_thread, sender_role, receiver_thread, receiver_role, channel, kind, length, woken_calls, woken_input, woken_cache_read, woken_cache_write_5m, woken_cache_write_1h, woken_output, woken_reasoning, run_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  let nT3 = 0;
  let nRequests = 0;
  let newest = watermark;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const r of rows) {
      if (r.at < cutoff) {
        continue;
      }
      const end = r.wake?.run == null ? null : (runEnd.get(r.wake.run) ?? null);
      let cost: Cost | null = null;
      if (end !== null && r.wake !== null) {
        cost = costOf(r.wake.thread, r.wake.sessions, r.at, end + END_SLACK_MS);
      }
      put.run(idOf(r.key), r.at, r.project, r.braid, r.strand, r.sender.thread, r.sender.role, r.receiver.thread, r.receiver.role, r.channel, r.kind, r.length, cost?.calls ?? null, cost?.input ?? null, cost?.cacheRead ?? null, cost?.write5m ?? null, cost?.write1h ?? null, cost?.output ?? null, cost?.reasoning ?? null, end);
      if (r.channel === "t3") {
        nT3 += 1;
      } else {
        nRequests += 1;
      }
      newest = Math.max(newest, r.at);
    }
    if (newest > 0) {
      db.prepare("INSERT INTO meta (key, value) VALUES ('messages_watermark', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(String(newest));
    }
    // The project of a row is its sender's thread's, else its receiver's; rows written before this existed are filled here too, with no re-read.
    db.exec("UPDATE messages SET project = COALESCE((SELECT project FROM threads WHERE thread = messages.sender_thread), (SELECT project FROM threads WHERE thread = messages.receiver_thread)) WHERE project IS NULL");
    db.prepare("DELETE FROM messages WHERE at < ?").run(cutoff);
    keepReceiverSessions(db, every, who);
    mark.run("ok");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { status: "ok", t3: nT3, requests: nRequests, carried: used.size };
}

/**
 * Records T3's sessions of every stored message's receiver (`RECEIVER_SESSIONS`), of old messages too. A receiver is the row
 * the thread resolves to now, or a stored id that still names the thread or one of its sessions. Entries already there stay
 * while a message names them: T3 may forget a thread before the trace does.
 */
function keepReceiverSessions(db: DatabaseSync, natives: ReadonlyMap<string, readonly string[]>, who: (id: string | null) => Who): void {
  const receivers = (db.prepare("SELECT DISTINCT receiver_thread AS id FROM messages WHERE receiver_thread IS NOT NULL").all() as { id: string }[]).map((r) => r.id);
  const stored = new Set(receivers);
  const byId = new Map<string, string[]>();
  for (const r of receivers) {
    const id = idOfThread(r.replace(/^mcp:/, ""));
    byId.set(id, [...(byId.get(id) ?? []), r]);
  }
  const had = receiverSessions(db);
  const found = new Map(Object.entries(had).filter(([r]) => stored.has(r)).map(([r, list]) => [r, new Set(list)]));
  for (const [thread, sessions] of natives) {
    const named = [thread, ...sessions].flatMap((id) => byId.get(idOfThread(id)) ?? []);
    const now = who(thread).thread;
    for (const r of new Set(now !== null && stored.has(now) ? [...named, now] : named)) {
      const list = found.get(r) ?? new Set<string>();
      sessions.forEach((s) => list.add(s));
      found.set(r, list);
    }
  }
  const value = JSON.stringify(Object.fromEntries([...found].map(([r, list]) => [r, [...list]])));
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(RECEIVER_SESSIONS, value);
}

/** The requests, open or closed, with an event since `fromMs`: answers, forwards and withdrawals are on closed ones. None when the checkout holds no record or can't be read. */
function safeRequests(root: string, fromMs: number): Request[] {
  try {
    return loadRecord(root).requests.filter((r) => r.events.some((e) => Date.parse(e.at) >= fromMs) || Date.parse(r.at) >= fromMs);
  } catch {
    return [];
  }
}

/** A message payload read into its parts; the text stays in this value only as long as it is being classified and measured. */
function parseMessage(r: { message_id: string; thread_id: string; run_id: string | null; created_at: string; payload_json: string }): T3Msg | null {
  try {
    const p = JSON.parse(r.payload_json) as Record<string, unknown>;
    const at = Date.parse(r.created_at);
    if (Number.isNaN(at)) {
      return null;
    }
    return { id: r.message_id, thread: r.thread_id, run: r.run_id, at, sender: typeof p.senderThreadId === "string" ? p.senderThreadId : null, text: typeof p.text === "string" ? p.text : "" };
  } catch {
    return null;
  }
}

/** What names a request in a message: its code, its handle (`yellow-bear-7f3k`) and its two words. */
const needlesOf = (q: Request): string[] => [q.code, handleOf(q), q.words].filter((n): n is string => typeof n === "string" && n !== "");

/** A resolved thread keeps its own role; an unknown one takes the role the request says. */
const known = (w: Who, role: string): Who => (w.role === "unknown" ? { ...w, role } : w);

/** The rows of one request: its opening, its forward to the user, its answer and its withdrawal, each with the T3 message that carried it, if any. */
function requestRows(q: Request, who: (id: string | null) => Who, wakeOf: (m: T3Msg) => NonNullable<Row["wake"]>, carriers: ReadonlyMap<string, T3Msg>, used: Set<string>): Row[] {
  const item = /^(\d{4})(?:\/([A-Z]{1,2}))?$/.exec(q.id);
  const base = { project: null, braid: item?.[1] ?? null, strand: item?.[2] ?? null, channel: "request" as const };
  const asker: Who = q.thread === null ? { thread: null, role: q.by ?? "coordinator" } : { ...who(q.thread), role: who(q.thread).role === "unknown" ? (q.by ?? "coordinator") : who(q.thread).role };
  const pm: Who = q.pm === undefined ? { thread: null, role: "pm" } : { ...who(q.pm), role: "pm" };
  const names = needlesOf(q);
  const mine = [...carriers.values()].filter((m) => names.some((n) => m.text.includes(n))).sort((a, b) => a.at - b.at);
  const carrier = (at: number): T3Msg | undefined => {
    const m = mine.find((c) => c.at >= at - 1000 && !used.has(c.id));
    if (m !== undefined) {
      used.add(m.id);
    }
    return m;
  };
  const out: Row[] = [];
  const to = q.to ?? "user";
  const openedAt = Date.parse(q.at);
  if (to !== "self") {
    const receiver: Who = to === "pm" ? pm : to === "user" ? { thread: null, role: "user" } : { thread: null, role: "coordinator" };
    const c = carrier(openedAt);
    out.push({ ...base, key: `request:${q.code}:opened`, at: openedAt, sender: asker, receiver: c === undefined ? receiver : known(who(c.thread), receiver.role), kind: q.kind === "review" ? "report" : "ask", length: q.text.length, wake: c === undefined ? null : wakeOf(c) });
  }
  for (const e of q.events) {
    const at = Date.parse(e.at);
    if (e.event === "forwarded") {
      out.push({ ...base, key: `request:${q.code}:forwarded:${e.at}`, at, sender: pm, receiver: { thread: null, role: "user" }, kind: "ask", length: (e.text ?? q.note ?? "").length, wake: null });
    } else if (e.event === "withdrawn") {
      // The asker (or the PM, for a programme request) calls the request back: a notice to whoever it was put to, no agent run woken.
      const receiver: Who = to === "pm" ? pm : to === "user" ? { thread: null, role: "user" } : { thread: null, role: "coordinator" };
      out.push({ ...base, key: `request:${q.code}:withdrawn:${e.at}`, at, sender: e.by === "pm" ? pm : e.by === "coordinator" ? asker : { thread: null, role: e.by }, receiver, kind: "report", length: (e.text ?? "").length, wake: null });
    } else if (e.event === "answered") {
      const c = carrier(at);
      const sender: Who = e.by === "pm" ? pm : e.by === "coordinator" ? asker : { thread: null, role: e.by };
      out.push({ ...base, key: `request:${q.code}:answered:${e.at}`, at, sender, receiver: c === undefined ? asker : known(who(c.thread), asker.role), kind: "answer", length: (e.text ?? "").length, wake: c === undefined ? null : wakeOf(c) });
    }
  }
  return out;
}
