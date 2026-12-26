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
import { inTransaction } from "./db.js";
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

/** A message between agents, of which only the label and the length of the text are kept. */
type Sent = Omit<T3Msg, "text"> & { readonly kind: MessageKind; readonly length: number };

interface T3Record {
  readonly message_id: string;
  readonly thread_id: string;
  readonly run_id: string | null;
  readonly created_at: string;
  readonly payload_json: string;
}

/** The requests searched for in T3's messages, and the messages kept per name. */
const SEARCHED_REQUESTS = 400;
const CARRIERS_PER_NAME = 5;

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
  const messages: Sent[] = [];
  const requests = opts.requests ?? (opts.root === null || opts.root === undefined ? [] : safeRequests(opts.root, fromMs));
  try {
    t3 = new Sqlite(path, { readOnly: true, timeout: 2000 });
    const from = new Date(fromMs).toISOString();
    const sent = t3.prepare("SELECT message_id, thread_id, run_id, created_at, payload_json FROM orchestration_v2_projection_messages WHERE role = 'user' AND created_at >= ? AND json_extract(payload_json, '$.senderThreadId') IS NOT NULL ORDER BY created_at");
    // Row by row, and a message's text is dropped once it is classified and measured: T3's messages are never all in memory.
    for (const r of sent.iterate(from) as Iterable<unknown>) {
      const m = parseMessage(r as T3Record);
      if (m !== null) {
        const { text, ...rest } = m;
        messages.push({ ...rest, kind: classify(text), length: text.length });
      }
    }
    // The messages that carry a request (a wake, a hand-off text naming it) need not have a sender thread: the board sends them.
    for (const [id, m] of carriersOf(t3, requests)) {
      carriers.set(id, m);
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
  const wakeOf = (m: Pick<T3Msg, "thread" | "run">):NonNullable<Row["wake"]> => ({ thread: who(m.thread).thread, run: m.run, sessions: natives.get(m.thread) ?? [] });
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
    rows.push({ key: `t3msg:${m.id}`, at: m.at, project: null, braid: null, strand: null, sender: who(m.sender), receiver: who(m.thread), channel: "t3", kind: m.kind, length: m.length, wake: wakeOf(m) });
  }
  // Everything is read and costed before the write lock: a collect holds it only to write, and other writers don't wait long.
  const kept = rows.filter((r) => r.at >= cutoff).map((r) => ({ row: r, id: idOf(r.key), end: r.wake?.run == null ? null : (runEnd.get(r.wake.run) ?? null) }));
  const costs = wokenCosts(db, kept);
  const sessions = receiverSessionsValue(db, kept, cutoff, every, who);
  // A row is written only when something in it differs. The project is its sender's thread's, else its receiver's.
  const columns = ["at", "project", "braid", "strand", "sender_thread", "sender_role", "receiver_thread", "receiver_role", "channel", "kind", "length", "woken_calls", "woken_input", "woken_cache_read", "woken_cache_write_5m", "woken_cache_write_1h", "woken_output", "woken_reasoning", "run_end"];
  const put = db.prepare(
    `INSERT INTO messages (id, ${columns.join(", ")}) VALUES (?, ?, COALESCE((SELECT project FROM threads WHERE thread = ?), (SELECT project FROM threads WHERE thread = ?)), ${columns.slice(2).map(() => "?").join(", ")}) ` +
      `ON CONFLICT (id) DO UPDATE SET ${columns.map((c) => `${c} = excluded.${c}`).join(", ")} WHERE (${columns.join(", ")}) IS NOT (${columns.map((c) => `excluded.${c}`).join(", ")})`,
  );
  let nT3 = 0;
  let nRequests = 0;
  let newest = watermark;
  inTransaction(db, () => {
    for (const k of kept) {
      const r = k.row;
      const cost = costs.get(k) ?? null;
      put.run(k.id, r.at, r.sender.thread, r.receiver.thread, r.braid, r.strand, r.sender.thread, r.sender.role, r.receiver.thread, r.receiver.role, r.channel, r.kind, r.length, cost?.calls ?? null, cost?.input ?? null, cost?.cacheRead ?? null, cost?.write5m ?? null, cost?.write1h ?? null, cost?.output ?? null, cost?.reasoning ?? null, k.end);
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
    // Rows written before the project existed are filled here, with no re-read.
    db.exec("UPDATE messages SET project = COALESCE((SELECT project FROM threads WHERE thread = messages.sender_thread), (SELECT project FROM threads WHERE thread = messages.receiver_thread)) WHERE project IS NULL");
    db.prepare("DELETE FROM messages WHERE at < ?").run(cutoff);
    db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE value IS NOT excluded.value").run(RECEIVER_SESSIONS, sessions);
    mark.run("ok");
  });
  return { status: "ok", t3: nT3, requests: nRequests, carried: used.size };
}

interface Kept {
  readonly row: Row;
  readonly id: number;
  readonly end: number | null;
}

/**
 * The woken cost of every message whose run has ended: the receiver's calls (its thread row's and those of the provider
 * sessions behind its T3 thread, each call once) from the message to the run's end. The calls of one receiver are read once
 * and summed in memory, so costing every message again stays cheap.
 */
function wokenCosts(db: DatabaseSync, kept: readonly Kept[]): Map<Kept, Cost> {
  const groups = new Map<string, { thread: string | null; sessions: readonly string[]; rows: (Kept & { readonly end: number })[] }>();
  for (const k of kept) {
    const { end, row } = k;
    if (end === null || row.wake === null) {
      continue;
    }
    const key = JSON.stringify([row.wake.thread, ...row.wake.sessions]);
    const group = groups.get(key) ?? { thread: row.wake.thread, sessions: row.wake.sessions, rows: [] };
    groups.set(key, group);
    group.rows.push(k as Kept & { readonly end: number });
  }
  const out = new Map<Kept, Cost>();
  for (const { thread, sessions, rows } of groups.values()) {
    const from = rows.reduce((a, k) => Math.min(a, k.row.at), Number.POSITIVE_INFINITY);
    const to = rows.reduce((a, k) => Math.max(a, k.end + END_SLACK_MS), 0);
    const calls = db
      .prepare(`SELECT at, input, cache_read AS cacheRead, cache_write_5m AS write5m, cache_write_1h AS write1h, output, reasoning FROM calls WHERE (thread = ?${sessions.map(() => " OR session = ?").join("")}) AND at >= ? AND at <= ? ORDER BY at`)
      .all(thread, ...sessions, from, to) as unknown as (Omit<Cost, "calls"> & { at: number })[];
    // sums[i]: the cost of the first i calls in time order.
    const sums: Cost[] = [{ calls: 0, input: 0, cacheRead: 0, write5m: 0, write1h: 0, output: 0, reasoning: 0 }];
    for (const c of calls) {
      const s = sums[sums.length - 1] as Cost;
      sums.push({ calls: s.calls + 1, input: s.input + c.input, cacheRead: s.cacheRead + c.cacheRead, write5m: s.write5m + c.write5m, write1h: s.write1h + c.write1h, output: s.output + c.output, reasoning: s.reasoning + c.reasoning });
    }
    /** How many calls are before `at`. */
    const before = (at: number): number => {
      let low = 0;
      let high = calls.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        [low, high] = (calls[mid] as { at: number }).at < at ? [mid + 1, high] : [low, mid];
      }
      return low;
    };
    for (const k of rows) {
      const first = sums[before(k.row.at)] as Cost;
      const last = sums[Math.max(before(k.row.at), before(k.end + END_SLACK_MS + 1))] as Cost;
      out.set(k, { calls: last.calls - first.calls, input: last.input - first.input, cacheRead: last.cacheRead - first.cacheRead, write5m: last.write5m - first.write5m, write1h: last.write1h - first.write1h, output: last.output - first.output, reasoning: last.reasoning - first.reasoning });
    }
  }
  return out;
}

/**
 * The value of `RECEIVER_SESSIONS`: T3's sessions of every stored message's receiver, of old messages too. A receiver that is
 * itself a T3 thread, or one of its sessions, takes that thread's sessions only: other rows list sessions of other threads of
 * the same title. Any other receiver takes those of the threads that resolve to it or name it. An entry T3 no longer knows
 * stays as it is while a message names it: T3 may forget a thread before the trace does.
 */
function receiverSessionsValue(db: DatabaseSync, kept: readonly Kept[], cutoff: number, natives: ReadonlyMap<string, readonly string[]>, who: (id: string | null) => Who): string {
  const replaced = new Set(kept.map((k) => k.id));
  const stored = new Set(
    (db.prepare("SELECT id, receiver_thread AS r FROM messages WHERE receiver_thread IS NOT NULL AND at >= ?").all(cutoff) as { id: number; r: string }[]).filter((m) => !replaced.has(m.id)).map((m) => m.r),
  );
  kept.forEach((k) => k.row.receiver.thread !== null && stored.add(k.row.receiver.thread));
  const plain = (id: string): string => idOfThread(id).replace(/^mcp:/, "");
  const own = new Map<string, string[]>();
  const listing = new Map<string, string[]>();
  for (const [thread, sessions] of natives) {
    own.set(plain(thread), [...(own.get(plain(thread)) ?? []), ...sessions]);
    for (const s of sessions) {
      listing.set(plain(s), [...(listing.get(plain(s)) ?? []), ...sessions]);
    }
  }
  const byId = new Map<string, string[]>();
  for (const r of stored) {
    byId.set(plain(r), [...(byId.get(plain(r)) ?? []), r]);
  }
  const rest = new Map<string, Set<string>>();
  for (const [thread, sessions] of natives) {
    const now = who(thread).thread;
    const named = [thread, ...sessions].flatMap((id) => byId.get(plain(id)) ?? []);
    for (const r of now !== null && stored.has(now) ? [...named, now] : named) {
      const list = rest.get(r) ?? new Set<string>();
      sessions.forEach((s) => list.add(s));
      rest.set(r, list);
    }
  }
  const had = receiverSessions(db);
  const value: Record<string, string[]> = {};
  for (const r of stored) {
    const now = own.get(plain(r)) ?? listing.get(plain(r)) ?? [...(rest.get(r) ?? [])];
    const sessions = now.length > 0 ? [...new Set(now)] : had[r];
    if (sessions !== undefined) {
      value[r] = sessions;
    }
  }
  return JSON.stringify(value);
}

/** The requests, open or closed, with an event since `fromMs`: answers, forwards and withdrawals are on closed ones. None when the checkout holds no record or can't be read. */
function safeRequests(root: string, fromMs: number): Request[] {
  try {
    return loadRecord(root).requests.filter((r) => r.events.some((e) => Date.parse(e.at) >= fromMs) || Date.parse(r.at) >= fromMs);
  } catch {
    return [];
  }
}

/**
 * The T3 messages that carry the requests, found in one pass: for each name of each of the first 400 requests, the first 5 by
 * time, from 1 minute before the request, whose payload holds the name. They are what one search per request and name with
 * `payload_json LIKE '%name%' ORDER BY created_at LIMIT 5` gives: the raw JSON text, ignoring the case of ASCII letters.
 * A message that can't be read still counts towards the 5.
 */
export function carriersOf(t3: DatabaseSync, requests: readonly Request[]): Map<string, T3Msg> {
  interface Search {
    readonly from: string;
    readonly found: { readonly at: string; readonly m: T3Msg | null }[];
  }
  const searches: Search[] = [];
  const byName = new Map<string, Search[]>();
  for (const q of requests.slice(0, SEARCHED_REQUESTS)) {
    const from = new Date(Date.parse(q.at) - 60_000).toISOString();
    for (const n of needlesOf(q)) {
      const search: Search = { from, found: [] };
      searches.push(search);
      const name = foldAscii(n);
      byName.set(name, [...(byName.get(name) ?? []), search]);    }
  }
  const carriers = new Map<string, T3Msg>();
  if (searches.length === 0) {
    return carriers;
  }
  const first = searches.map((s) => s.from).sort()[0] as string;
  const lists = [...byName.values()];
  const find = finder([...byName.keys()]);
  // No ORDER BY: it would copy every payload into a sorter. Each search keeps its own earliest as they are read.
  const rows = t3.prepare("SELECT message_id, thread_id, run_id, created_at, payload_json FROM orchestration_v2_projection_messages WHERE role = 'user' AND created_at >= ?");
  for (const row of rows.iterate(first) as Iterable<unknown>) {
    const r = row as T3Record;
    let m: T3Msg | null | undefined;
    for (const name of find(r.payload_json)) {
      for (const { from, found } of lists[name] as Search[]) {
        const last = found[CARRIERS_PER_NAME - 1];
        if (r.created_at < from || (last !== undefined && r.created_at >= last.at)) {
          continue;
        }
        m = m === undefined ? parseMessage(r) : m;
        const later = found.findIndex((f) => f.at > r.created_at);
        found.splice(later < 0 ? found.length : later, 0, { at: r.created_at, m });
        found.length = Math.min(found.length, CARRIERS_PER_NAME);
      }
    }
  }
  // In the order of the requests and their names: `requestRows` takes the first of two messages of one time.
  for (const { found } of searches) {
    for (const { m } of found) {
      if (m !== null) {
        carriers.set(m.id, m);
      }
    }
  }
  return carriers;
}

/** `A` to `Z` as `a` to `z`, every other character as it is: the letters whose case SQLite's LIKE ignores. */
const foldAscii = (text: string): string => text.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** A search for many names (folded, not empty) in one read of a text (Aho-Corasick): the indices of the names it holds. */
function finder(names: readonly string[]): (text: string) => ReadonlySet<number> {
  interface Node {
    readonly next: Map<number, Node>;
    fail: Node | null;
    ends: number[];
  }
  const node = (): Node => ({ next: new Map(), fail: null, ends: [] });
  const root = node();
  names.forEach((name, i) => {
    let at = root;
    for (let c = 0; c < name.length; c++) {
      const code = name.charCodeAt(c);
      const next = at.next.get(code) ?? node();
      at.next.set(code, next);
      at = next;
    }
    at.ends.push(i);
  });
  // Breadth first: a node's fail link is the longest proper suffix of its path that is also a path.
  const queue = [root];
  for (const parent of queue) {
    for (const [code, child] of parent.next) {
      let f = parent.fail;
      while (f !== null && !f.next.has(code)) {
        f = f.fail;
      }
      child.fail = f?.next.get(code) ?? root;
      child.ends = child.ends.concat(child.fail.ends);
      queue.push(child);
    }
  }
  return (text) => {
    const hits = new Set<number>();
    let at = root;
    for (let c = 0; c < text.length; c++) {
      let code = text.charCodeAt(c);
      code = code >= 65 && code <= 90 ? code + 32 : code;
      let next = at.next.get(code);
      while (next === undefined && at.fail !== null) {
        at = at.fail;
        next = at.next.get(code);
      }
      at = next ?? root;
      for (const i of at.ends) {
        hits.add(i);
      }
    }
    return hits;
  };
}

/** A message payload read into its parts; the text stays in this value only as long as it is being classified and measured. */
function parseMessage(r: T3Record): T3Msg | null {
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
