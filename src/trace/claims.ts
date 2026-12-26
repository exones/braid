// What reacting to messages cost (0201/B), computed from the stored rows: each call counts once, under the newest message to
// its thread that was sent before it and whose run covers it. A message's own stored cost (`woken_*`) runs from the message to
// its run's end, so messages of one run, and of runs that overlap, counted the same calls again. Read-only.
import type { DatabaseSync } from "node:sqlite";
import { pushTo } from "./group.js";
import { DEFAULT_PRICE, effectiveOf, loadPrices, priceIndex, type CallTokens, type Query } from "./stats.js";
import { isProjectHash } from "./threads.js";
import { idOfThread, sessionsOf } from "./tie.js";

/** The slack after a run's end within which a turn-level call row (stamped when the turn's usage last updated) still belongs to it. */
export const END_SLACK_MS = 5_000;

const RANK: Readonly<Record<string, number>> = { launch: 2, title: 1, inferred: 0 };

export interface Threads {
  /** One key for every row of a thread (T3's and the transcript's share a session). */
  keyOf(thread: string | null, session?: string | null): string | null;
  /** The thread's one programme: its strongest tie's, the latest seen among equals. */
  programmeOf(key: string | null): string | null;
  /** The same for its project: a repository's name before a hash of a folder. */
  projectOf(key: string | null): string | null;
  /** The id of its strongest row; null when no row is it. */
  threadOf(key: string | null): string | null;
}

export function threadsOf(db: DatabaseSync): Threads {
  const rows = db.prepare("SELECT thread, sessions, project, programme, tied, last_seen FROM threads").all() as unknown as { thread: string; sessions: string | null; project: string | null; programme: string | null; tied: string; last_seen: number | null }[];
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let at = id;
    for (let up = parent.get(at); up !== undefined && up !== at; up = parent.get(at)) {
      parent.set(at, parent.get(up) ?? up);
      at = up;
    }
    return at;
  };
  const idsOfRow = (r: (typeof rows)[number]): string[] => [idOfThread(r.thread), ...sessionsOf(r.sessions)];
  for (const r of rows) {
    const [first, ...rest] = idsOfRow(r);
    for (const id of rest) {
      parent.set(find(id), find(first as string));
    }
  }
  // The strongest row first: its tie, then when it was last seen.
  const ranked = [...rows].sort((x, y) => (RANK[y.tied] ?? 0) - (RANK[x.tied] ?? 0) || (y.last_seen ?? 0) - (x.last_seen ?? 0));
  const first = <T>(pick: (r: (typeof rows)[number]) => T | null): Map<string, T> => {
    const out = new Map<string, T>();
    for (const r of ranked) {
      const key = find(idOfThread(r.thread));
      const value = pick(r);
      if (value !== null && !out.has(key)) {
        out.set(key, value);
      }
    }
    return out;
  };
  const programmes = first((r) => r.programme);
  const named = first((r) => (r.project === null || isProjectHash(r.project) ? null : r.project));
  const projects = first((r) => r.project);
  const ids = first((r) => r.thread);
  return {
    keyOf: (thread, session = null) => (thread !== null ? find(idOfThread(thread)) : session !== null ? find(session.toLowerCase()) : null),
    programmeOf: (key) => (key === null ? null : (programmes.get(key) ?? null)),
    projectOf: (key) => (key === null ? null : (named.get(key) ?? projects.get(key) ?? null)),
    threadOf: (key) => (key === null ? null : (ids.get(key) ?? null)),
  };
}

export interface Cost {
  calls: number;
  effective: number;
}

export interface OwnCall {
  readonly role: string;
  readonly effective: number;
  /** A message sent in the range claims it. */
  readonly claimed: boolean;
}

export interface Claims {
  /** The cost of each message that woke a run which was read, by message id (none claimed: no entry). */
  readonly byMessage: ReadonlyMap<number, Cost>;
  /** The calls of the query's range and filters, each said whether a message claims it. */
  readonly own: readonly OwnCall[];
}

interface CallRow extends CallTokens {
  readonly at: number;
  readonly thread: string | null;
  readonly session: string | null;
  readonly model: string | null;
  readonly role: string | null;
  readonly project: string | null;
}

interface Span {
  readonly id: number;
  readonly at: number;
  readonly end: number;
}

export function claimsOf(db: DatabaseSync, q: Query, threads: Threads): Claims {
  const since = q.since.getTime();
  const until = q.until.getTime();
  const messages = db
    .prepare("SELECT id, at, run_end, receiver_thread FROM messages WHERE run_end IS NOT NULL AND woken_calls IS NOT NULL AND run_end >= ? ORDER BY at, id")
    .all(since - END_SLACK_MS) as unknown as { id: number; at: number; run_end: number; receiver_thread: string | null }[];
  const spans = new Map<string, Span[]>();
  let last = until;
  for (const m of messages) {
    const key = threads.keyOf(m.receiver_thread);
    if (key !== null) {
      pushTo(spans, key, { id: m.id, at: m.at, end: m.run_end + END_SLACK_MS });
      last = Math.max(last, m.run_end + END_SLACK_MS + 1);
    }
  }
  const rows = db
    .prepare(
      `SELECT c.at, c.thread, c.session, c.model, c.input, c.cache_read, c.cache_write_5m, c.cache_write_1h, c.output, c.reasoning, t.role, COALESCE(t.project, c.project) AS project
       FROM calls c LEFT JOIN threads t ON t.thread = c.thread WHERE c.at >= ? AND c.at < ? ORDER BY c.at`,
    )
    .all(since, last) as unknown as CallRow[];
  const priceOf = priceIndex(loadPrices(db));
  const byMessage = new Map<number, Cost>();
  const own: OwnCall[] = [];
  // Per thread, in time order: the messages sent so far whose run may still cover a call, the newest on top.
  const open = new Map<string, { next: number; stack: Span[] }>();
  for (const c of rows) {
    const key = threads.keyOf(c.thread, c.session);
    const mine = key === null ? undefined : spans.get(key);
    let claim: Span | undefined;
    if (mine !== undefined) {
      const state = open.get(key as string) ?? { next: 0, stack: [] };
      open.set(key as string, state);
      for (let m = mine[state.next]; m !== undefined && m.at <= c.at; m = mine[++state.next]) {
        state.stack.push(m);
      }
      // A run that ended before this call ended before every later one.
      while (state.stack.length > 0 && (state.stack[state.stack.length - 1] as Span).end < c.at) {
        state.stack.pop();
      }
      claim = state.stack[state.stack.length - 1];
    }
    const effective = effectiveOf(c, priceOf(c.model, c.at) ?? DEFAULT_PRICE);
    if (claim !== undefined) {
      const cost = byMessage.get(claim.id) ?? { calls: 0, effective: 0 };
      cost.calls += 1;
      cost.effective += effective;
      byMessage.set(claim.id, cost);
    }
    if (c.at < until && (q.project === undefined || c.project === q.project) && (q.programme === undefined || threads.programmeOf(key) === q.programme)) {
      own.push({ role: c.role ?? "unknown", effective, claimed: claim !== undefined && claim.at >= since });
    }
  }
  return { byMessage, own };
}
