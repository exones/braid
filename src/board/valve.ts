// The size valve (0104/C, docs/board.md "Long threads"): a coordinator or PM thread that runs for days grows without limit, and every
// wake re-reads its whole context. Two triggers per coordinator and PM thread the board shows:
// - size: T3's item count (`itemCount`, from the list the board reads anyway) is at or past `limits.thread-items`, counted from the
//   last fresh session;
// - cache: its context (src/usage/t3db.ts) is at or over `limits.handoff-context`, it has been idle `limits.handoff-idle` minutes and
//   its prompt cache is still warm. A cold or unknown cache doesn't trigger: the message would itself re-read the context uncached.
// The card shows a mark while either is on. At a safe moment (the nudge's stall conditions: the thread idle, none of its children
// running, not held or paused, its last run not stopped on a usage limit; for the size trigger also no open request of its own) the
// board sends the thread one message: write your hand-off now, then end your turn. Once a hand-off newer than that message is on
// record (`braid handoff <n>`'s newest file; a PM's in `pm/<slug>/handoffs/` on its plan branch) and the thread is idle again, the
// board starts it in a fresh context over T3's MCP (`t3_thread_send` with `freshContext: true`) with the hand-off reference's resume
// message. No newer hand-off: no restart, the mark stays and says the hand-off is missing. Signed out of T3 (no MCP): no restart.
// The memory is the alarm clock, `.braid/broke.json`, key `valve <thread>`: one message per crossing; again only after a fresh
// session (the count is counted from the restart, the context dropped) and a new crossing. As the nudge: send first, record after;
// the file is read again right before each send, so a second board of the project skips what the first recorded. The valve acts
// per refresh and never waits: a hold doesn't queue behind it.
import { gitAsync } from "../braids/gitio.js";
import { askerOf, handleOf, type Request } from "../braids/requests.js";
import { newestHandoff } from "../commands/handoff.js";
import { McpError, type McpClient } from "../t3mcp/client.js";
import { readT3Usage, stable, t3DbPath, type T3Thread } from "../usage/t3db.js";
import { readLimits } from "../braids/limits.js";
import type { BoardData, BraidCard, Signals } from "./model.js";
import { checkerOf, livePm, type Programme } from "./programme.js";
import { readBrokeNow, writeBroke } from "./signals.js";
import type { T3, T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";
import { recordEventRow } from "../trace/events.js";

/** The three `limits:` keys of BRAID.md the valve reads. */
export interface ValveLimits {
  /** `thread-items`. */
  readonly items: number;
  /** `handoff-context`, tokens. */
  readonly context: number;
  /** `handoff-idle`, in milliseconds. */
  readonly idleMs: number;
}

/** What the usage source says of one thread: its context now, whether its prompt cache is warm (null: no expiry known) and its newest turn. */
export interface ThreadUsage {
  readonly context: number;
  readonly warm: boolean | null;
  readonly lastAt: number | null;
}

/** A thread's usage by its T3 thread id; null when the source doesn't know it. */
export type UsageOf = (thread: string) => ThreadUsage | null;

/** The usage of each app thread from T3's turns: the provider thread with the newest turn (a fresh session is a new provider thread). */
export function usageIndex(threads: readonly T3Thread[]): UsageOf {
  const by = new Map<string, T3Thread>();
  for (const t of threads) {
    for (const id of t.appIds) {
      const had = by.get(id);
      if (had === undefined || (t.lastAt ?? 0) > (had.lastAt ?? 0)) {
        by.set(id, t);
      }
    }
  }
  return (thread) => {
    const t = by.get(stable(thread));
    return t === undefined ? null : { context: t.contextNow, warm: t.cacheWarm, lastAt: t.lastAt };
  };
}

/** How long one read of T3's database serves the board (every project shares it): about a refresh or two. */
const USAGE_TTL_MS = 60_000;
/** The turns read: a warm cache is under an hour old, so two hours is enough. */
const USAGE_WINDOW_MS = 2 * 60 * 60_000;

/** A usage source; `fresh`: read now, past any cache (the valve does right before a restart). */
export type UsageSource = (fresh?: boolean) => UsageOf | null;

/** The usage source of a running board: T3's local database, read at most once a minute unless asked fresh; null while it can't be read. */
export function t3dbUsage(read: (since: Date, now: Date) => ReturnType<typeof readT3Usage> = (since, now) => readT3Usage(t3DbPath(), since, now), ttlMs = USAGE_TTL_MS): UsageSource {
  let cached: { at: number; usage: UsageOf | null } | null = null;
  return (fresh = false) => {
    const now = Date.now();
    if (fresh || cached === null || now - cached.at >= ttlMs) {
      const r = read(new Date(now - USAGE_WINDOW_MS), new Date(now));
      cached = { at: now, usage: "threads" in r ? usageIndex(r.threads) : null };
    }
    return cached.usage;
  };
}

/** The valve's limits from BRAID.md's `limits:` block; throws on a bad value, naming the key. Plain readLimits: these keys stay per project; only the session and weekly thresholds are machine-wide (0135). */
export function valveLimits(root: string): ValveLimits {
  const l = readLimits(root);
  return { items: l.threadItems, context: l.handoffContext, idleMs: l.handoffIdle * 60_000 };
}

export type Trigger = "size" | "cache";

/** One thread's valve record in the alarm clock. */
export interface ValveRecord {
  readonly kind: "coordinator" | "pm";
  /** The braid number or the programme slug. */
  readonly who: string;
  readonly trigger: Trigger;
  /** When the hand-off was asked. */
  readonly asked: string;
  /** The item count then (after a restart: at the restart, the base the next crossing counts from); null when T3 gave none. */
  readonly items: number | null;
  /** The context then, tokens; null when not known. */
  readonly context: number | null;
  /** The newest hand-off's file name then; a restart needs a newer one. */
  readonly handoff: string | null;
  /** When the thread started fresh (by the board, or seen: its context dropped); null while the hand-off is pending. */
  readonly fresh: string | null;
  /** When the board found the thread idle after the ask with no newer hand-off. */
  readonly missing: string | null;
  /** True when the board couldn't restart it (not signed in to T3) when it asked. */
  readonly manual: boolean;
}

export type ValveRecords = Readonly<Record<string, ValveRecord>>;

const PREFIX = "valve ";
export const valveKey = (thread: string): string => `${PREFIX}${thread}`;

/** The valve's records from the alarm clock's keys (`valve <thread>`, a JSON value each); a broken one is skipped. */
export function valveRecords(clock: Readonly<Record<string, string>>): ValveRecords {
  const out: Record<string, ValveRecord> = {};
  for (const [key, value] of Object.entries(clock)) {
    if (!key.startsWith(PREFIX) || typeof value !== "string") {
      continue;
    }
    try {
      const r = JSON.parse(value) as Partial<ValveRecord> | null;
      if (r !== null && typeof r === "object" && (r.kind === "coordinator" || r.kind === "pm") && typeof r.who === "string" && (r.trigger === "size" || r.trigger === "cache") && typeof r.asked === "string") {
        const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
        const s = (v: unknown): string | null => (typeof v === "string" ? v : null);
        out[key.slice(PREFIX.length)] = { kind: r.kind, who: r.who, trigger: r.trigger, asked: r.asked, items: n(r.items), context: n(r.context), handoff: s(r.handoff), fresh: s(r.fresh), missing: s(r.missing), manual: r.manual === true };
      }
    } catch {
      // a broken record is read as none
    }
  }
  return out;
}

/** The valve's records as they are on the file now (read right before each send). */
export const readValve = (root: string): ValveRecords => valveRecords(readBrokeNow(root));

function writeValve(root: string, thread: string, rec: ValveRecord): void {
  writeBroke(root, valveKey(thread), JSON.stringify(rec));
}

/** True while the hand-off is asked and the thread hasn't started fresh. */
export const pending = (rec: ValveRecord | undefined): rec is ValveRecord => rec !== undefined && rec.fresh === null;

/** The item count a thread counts from: the count at its last fresh session, unless T3's count went down since. */
function baseOf(rec: ValveRecord | undefined, items: number): number {
  return rec !== undefined && rec.fresh !== null && rec.items !== null && items >= rec.items ? rec.items : 0;
}

/** The size trigger: the count, from the last fresh session, at or past the limit. An unknown count never triggers. */
export function sizeOn(items: number | null, rec: ValveRecord | undefined, lim: ValveLimits): boolean {
  return items !== null && items - baseOf(rec, items) >= lim.items;
}

/**
 * The cache trigger: the context at or over the limit, idle at least `handoff-idle` and the cache warm. A cold cache or one with no
 * expiry known doesn't trigger, nor a context read from before the last fresh session.
 */
export function cacheOn(u: ThreadUsage | null, rec: ValveRecord | undefined, lim: ValveLimits, now: Date): boolean {
  if (u === null || u.warm !== true || u.lastAt === null || u.context < lim.context || now.getTime() - u.lastAt < lim.idleMs) {
    return false;
  }
  return !(rec !== undefined && rec.fresh !== null && u.lastAt <= Date.parse(rec.fresh));
}

/** A pending thread that started fresh without the board (its context fell to under half since the ask): its newest turn's time. */
export function freshElsewhere(rec: ValveRecord | undefined, u: ThreadUsage | null): number | null {
  if (!pending(rec) || u === null || u.lastAt === null || rec.context === null || u.lastAt <= Date.parse(rec.asked)) {
    return null;
  }
  return u.context < rec.context / 2 ? u.lastAt : null;
}

/** A coordinator or PM thread the board shows, with what the valve reads of it. */
export interface Watched {
  readonly kind: "coordinator" | "pm";
  readonly who: string;
  readonly thread: string;
  /** The braid's programme (a PM answers it), for the coordinator's resume text; null for a PM or a braid without one. */
  readonly programme: string | null;
  /** The PM's plan ref (`pm/<slug>` or `origin/pm/<slug>`); null for a coordinator. */
  readonly ref: string | null;
  readonly items: number | null;
  readonly usage: ThreadUsage | null;
  /** Why the thread isn't at a safe moment for each trigger and for the restart; null when it is. */
  readonly unsafe: { readonly size: string | null; readonly cache: string | null; readonly restart: string | null };
}

const LIVE = new Set(["queued", "preparing", "starting", "running", "waiting"]);
/** Whether a thread's T3 status says a turn runs or is about to. */
export const busy = (state: string | undefined): boolean => state !== undefined && LIVE.has(state);

/** Why a braid's coordinator isn't at a safe moment; `requests`: whether its own open requests count. */
function coordinatorUnsafe(card: BraidCard, thread: string, t3: T3, sig: Signals, requests: boolean): string | null {
  if (t3.coordinators?.get(card.id)?.id === thread || busy(t3.states?.get(thread))) {
    return "the thread is working";
  }
  const agents = [...(t3.threads ?? new Map<string, readonly unknown[]>())].filter(([key, list]) => (key === card.id || key.startsWith(`${card.id}/`)) && list.length > 0);
  if (agents.length > 0) {
    return `an agent of ${agents.map(([key]) => key).join(", ")} runs`;
  }
  if (card.pause !== null || card.heldWith !== undefined) {
    return "the braid is paused or held";
  }
  if (sig.failures?.get(thread)?.kind === "limit") {
    return "its last run stopped on a usage limit";
  }
  if (!requests) {
    return null;
  }
  const mine = (r: Request): boolean => r.id.slice(0, 4) === card.id && askerOf(r) === "coordinator";
  const open = [...(sig.open ?? [...sig.requests.values()]), ...(sig.waits ?? [])].filter(mine);
  return open.length > 0 ? `its request ${handleOf(open[0] as Request)} is open` : null;
}

/** Why a PM isn't at a safe moment. `only`: the project has one live programme (the checker rule). */
function pmUnsafe(p: Programme, thread: string, t3: T3, only: boolean, requests: boolean): string | null {
  if (busy(p.pmState ?? undefined) || busy(t3.states?.get(thread))) {
    return "the thread is working";
  }
  if (checkerOf(t3.pmChecks ?? [], p.slug, p.braids, only)) {
    return "its live checker runs";
  }
  if (p.hold !== null) {
    return "the programme is held";
  }
  if (p.handling.length > 0) {
    return `it is handling ${p.handling.join(", ")}`;
  }
  return requests && (p.asks.length > 0 || p.forwards.length > 0) ? "its request to the user is open" : null;
}

/** The coordinator threads of the cards not Done and the PM threads of the live programmes, with their size, usage and safety. */
export function watched(board: BoardData, t3: T3, sig: Signals, usage: UsageOf | null): Watched[] {
  if (t3.status.state !== "ok") {
    return [];
  }
  const live = (thread: string): boolean => t3.states?.get(thread) !== "archived";
  const out: Watched[] = [];
  for (const card of board.braids) {
    const c = card.lane === "Done" ? undefined : (t3.coordinators?.get(card.id) ?? t3.idleCoordinators?.get(card.id));
    if (c === undefined || !live(c.id) || t3.unasked?.has(card.id) === true) {
      continue;
    }
    const unsafe = (requests: boolean) => coordinatorUnsafe(card, c.id, t3, sig, requests);
    out.push({ kind: "coordinator", who: card.id, thread: c.id, programme: card.programme, ref: null, items: t3.sizes?.get(c.id) ?? null, usage: usage?.(c.id) ?? null, unsafe: { size: unsafe(true), cache: unsafe(false), restart: unsafe(false) } });
  }
  const only = board.programmes.filter(livePm).length === 1;
  for (const p of board.programmes) {
    const thread = p.thread;
    if (!livePm(p) || thread === null || !live(thread)) {
      continue;
    }
    const unsafe = (requests: boolean) => pmUnsafe(p, thread, t3, only, requests);
    out.push({ kind: "pm", who: p.slug, thread, programme: null, ref: p.branch, items: t3.sizes?.get(thread) ?? null, usage: usage?.(thread) ?? null, unsafe: { size: unsafe(true), cache: unsafe(false), restart: unsafe(false) } });
  }
  return out;
}

/** What the valve does for a thread now. */
export type Step = { readonly do: "ask"; readonly trigger: Trigger } | { readonly do: "restart" } | { readonly do: "seen fresh"; readonly at: number } | null;

/**
 * The step for a watched thread. Pending: seen fresh when its context dropped elsewhere, else a restart when the board can, the
 * thread is at a safe moment and a newer hand-off is on record (`newer`, asked only then). Not pending: an ask for the cache trigger
 * (an open request doesn't block it) or the size trigger, when on and safe.
 */
export async function stepOf(w: Watched, rec: ValveRecord | undefined, lim: ValveLimits, now: Date, canRestart: boolean, newer: () => Promise<boolean>): Promise<Step> {
  if (pending(rec)) {
    const seen = freshElsewhere(rec, w.usage);
    if (seen !== null) {
      return { do: "seen fresh", at: seen };
    }
    return canRestart && w.unsafe.restart === null && (await newer()) ? { do: "restart" } : null;
  }
  if (cacheOn(w.usage, rec, lim, now) && w.unsafe.cache === null) {
    return { do: "ask", trigger: "cache" };
  }
  return sizeOn(w.items, rec, lim) && w.unsafe.size === null ? { do: "ask", trigger: "size" } : null;
}

const thousands = (n: number): string => n.toLocaleString("en-US");
const tokens = (n: number): string => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const minutes = (ms: number): number => Math.floor(ms / 60_000);
const hhmm = (iso: string): string => new Date(iso).toISOString().slice(11, 16);

/** The card's mark: what is on (size, context), and where the hand-off stands; null when there is nothing to show. */
export function markOf(w: Watched, rec: ValveRecord | undefined, lim: ValveLimits, now: Date): string | null {
  const parts: string[] = [];
  if (w.items !== null && (sizeOn(w.items, rec, lim) || (pending(rec) && rec.trigger === "size"))) {
    parts.push(`Long thread: ${thousands(w.items)} items (hand-off due past ${thousands(lim.items)})`);
  }
  const u = w.usage;
  if (u !== null && u.lastAt !== null && (cacheOn(u, rec, lim, now) || (pending(rec) && rec.trigger === "cache"))) {
    parts.push(`Large context: ${tokens(u.context)} tokens (hand-off due past ${tokens(lim.context)}), idle ${minutes(now.getTime() - u.lastAt)} min, cache ${u.warm === true ? "warm" : u.warm === false ? "cold" : "unknown"}`);
  }
  if (pending(rec)) {
    if (parts.length === 0) {
      parts.push(rec.trigger === "size" ? "Long thread" : "Large context");
    }
    const state = rec.missing !== null ? `hand-off missing (asked ${hhmm(rec.asked)} UTC)` : rec.manual ? `hand-off asked ${hhmm(rec.asked)} UTC; start it fresh by hand (the board isn't signed in to T3)` : `hand-off asked ${hhmm(rec.asked)} UTC`;
    return `${parts.join(" · ")} · ${state}`;
  }
  return parts.length === 0 ? null : parts.join(" · ");
}

/** The board with each watched coordinator's card and PM's programme marked (`long`). */
export function markLong(board: BoardData, t3: T3, sig: Signals, usage: UsageOf | null, lim: ValveLimits, records: ValveRecords, now: Date): BoardData {
  const marks = new Map<string, string>();
  for (const w of watched(board, t3, sig, usage)) {
    const mark = markOf(w, records[w.thread], lim, now);
    if (mark !== null) {
      marks.set(`${w.kind} ${w.who}`, mark);
    }
  }
  if (marks.size === 0) {
    return board;
  }
  return {
    ...board,
    braids: board.braids.map((b) => (marks.has(`coordinator ${b.id}`) ? { ...b, valve: marks.get(`coordinator ${b.id}`) ?? null } : b)),
    programmes: board.programmes.map((p) => (marks.has(`pm ${p.slug}`) ? { ...p, valve: marks.get(`pm ${p.slug}`) ?? null } : p)),
  };
}

/**
 * The ask. No quote or shell character: it goes through `t3 thread send` (cmd.exe on Windows). It names the limits, not the live
 * numbers: the notice window (src/board/notices.ts) knows a notice by its text, so it must read the same at the next refresh.
 */
export function handoffMessage(w: Watched, trigger: Trigger, lim: ValveLimits, canRestart: boolean): string {
  const why =
    trigger === "size"
      ? `your thread is past ${thousands(lim.items)} items, so every wake re-reads a long history`
      : `your context is over ${tokens(lim.context)} tokens and idle for ${minutes(lim.idleMs)} minutes; once its prompt cache expires, an hour after the last activity, the next wake re-reads all of it uncached`;
  const where = w.kind === "pm" ? `a new file in pm/${w.who}/handoffs/ on the branch pm/${w.who}, named in the plan Resuming note` : `a new file in the braid folder handoffs/ of ${w.who}`;
  const then = canRestart
    ? "The board starts your fresh session once the hand-off is on record, so open no fresh-session request for it; tell the PM, if any, only that it was written."
    : "The board cannot start a fresh session here (not signed in to T3), so open the fresh-session request as the reference says.";
  return `From the board: ${why}. Write your hand-off now, as the hand-off reference of the braid skill says (${where}, committed and pushed), then end your turn. ${then}`;
}

/** The fresh session's first message: the hand-off reference's resume text. */
export function resumeMessage(w: Watched, handoff: string | null): string {
  if (w.kind === "pm") {
    return `Fresh session for programme ${w.who}. Reread your skills (braid-pm), check out the branch pm/${w.who} in a worktree and do "Resuming" from its plan file and pm/${w.who}/handoffs/${handoff ?? "<newest>"} (only that one); continue from its Next; don't redo finished work.`;
  }
  const ask = w.programme === null ? "ask the user" : "ask the PM";
  return `Fresh session for braid ${w.who}. Reread your skills (braid), run braid view ${w.who} and braid handoff ${w.who} (prints the newest hand-off, ${handoff ?? "the newest file"}, from wherever the braid lives, so it works on the main checkout; only that one, not the older ones); continue from its next step; don't redo finished work; ${ask} if anything is unclear.`;
}

/** The UTC time a hand-off's name starts with (`2026-12-03T1015Z-after-A.md`), in ms; null when it doesn't. */
export function handoffTime(name: string): number | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):?(\d{2})(?::?(\d{2}))?Z/.exec(name);
  if (m === null) {
    return null;
  }
  const t = Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4] ?? "00"}Z`);
  return Number.isNaN(t) ? null : t;
}

/** A hand-off written after the ask: another name than the newest at the ask, not dated before the ask's minute. */
export function isNewer(name: string | null, rec: ValveRecord): boolean {
  if (name === null || name === rec.handoff) {
    return false;
  }
  const t = handoffTime(name);
  return t === null || t >= Math.floor(Date.parse(rec.asked) / 60_000) * 60_000;
}

/** Where the valve finds the newest hand-off: a coordinator's as `braid handoff` does, a PM's on its plan ref. */
export interface Handoffs {
  coordinator(root: string, braid: string): Promise<string | null>;
  pm(root: string, ref: string, slug: string): Promise<string | null>;
}

export const repoHandoffs: Handoffs = {
  coordinator: (root, braid) => newestHandoff(root, braid),
  async pm(root, ref, slug) {
    const out = await gitAsync(root, ["ls-tree", "--name-only", `${ref}:pm/${slug}/handoffs`]);
    if (out.status !== 0) {
      return null;
    }
    return out.stdout.split(/\r?\n/).filter((n) => n.endsWith(".md")).sort().at(-1) ?? null;
  },
};

export interface ValveOptions {
  /** The `t3` command line runner, for the ask. */
  readonly t3: T3Runner;
  /** The signed-in MCP client, or null: the restart needs `t3_thread_send` with `freshContext`, which only MCP has. */
  readonly mcp: () => McpClient | null;
  /** The project's valve limits; throws on a bad `limits:` value (the limits view reports it). */
  readonly limits: (root: string) => ValveLimits;
  /** The usage source (T3's local database); null when it can't be read: no cache trigger then. */
  readonly usage: UsageSource;
  readonly handoffs?: Handoffs;
  /** The clock for `asked`, read just before the ask is sent; the wall clock when not given (tests pass one). */
  readonly clock?: () => Date;
}

/** No newer hand-off after this long since the ask, with the thread idle: the card says it is missing. */
const MISSING_AFTER_MS = 2 * 60_000;
/** How long the first reading of an ask is kept at most: the notice gate's delivery waits a window and is remembered 10 minutes after it. */
const ASK_MEMORY_MS = 30 * 60_000;

/** The board step: at each refresh of a running board (its pause on), asks for hand-offs and restarts threads fresh. */
export function valve(opts: ValveOptions): Waker {
  const handoffs = opts.handoffs ?? repoHandoffs;
  /**
   * The baseline and time of an ask the notice window (src/board/notices.ts) answered `queued`: the gate delivers it at the end of
   * that refresh, and the ask that is answered "sent" comes at a later refresh. Read again then, the baseline would be the hand-off
   * the thread wrote in between, and `asked` would postdate it, so no hand-off would ever count as newer. So the first reading of
   * an ask is kept until the ask is recorded (or no longer wanted), for as long as the gate can still answer "sent" (at most 30 minutes).
   */
  const asking = new Map<string, { trigger: Trigger; baseline: string | null; asked: Date; since: number }>();
  return async ({ root, good }, at, warn) => {
    let lim: ValveLimits;
    try {
      lim = opts.limits(root);
    } catch {
      return; // a BRAID.md limits error is shown by the limits view
    }
    const client = opts.mcp();
    const all = watched(good.board, good.t3, good.sig, opts.usage());
    for (const w of all) {
      // Right before acting, the file is read again: a second board of the project may have acted a moment ago.
      const rec = readValve(root)[w.thread];
      let found: string | null = null;
      let looked = false;
      const newer = async (): Promise<boolean> => {
        looked = true;
        found = w.kind === "pm" ? await handoffs.pm(root, w.ref ?? `pm/${w.who}`, w.who) : await handoffs.coordinator(root, w.who);
        return pending(rec) && isNewer(found, rec);
      };
      let step = await stepOf(w, rec, lim, at, client !== null, newer);
      // The ask the gate accepted (queued or delivered) is owed its record: its first reading is kept through every refresh, and
      // while the thread is at a safe moment the ask is made again, however the trigger stands (the thread answering the ask is what
      // turns the cache trigger off) so the gate's "sent" is consumed and the record written. It ends by the record, by a restart
      // or a fresh session seen, or by expiry.
      let owed = asking.get(w.thread);
      if (owed !== undefined && (pending(rec) || (step !== null && step.do !== "ask") || at.getTime() - owed.since >= ASK_MEMORY_MS)) {
        asking.delete(w.thread);
        owed = undefined;
      }
      if (step === null && owed !== undefined && !pending(rec) && w.unsafe[owed.trigger] === null) {
        step = { do: "ask", trigger: owed.trigger };
      }
      const who = w.kind === "pm" ? `the PM of ${w.who}` : `the ${w.who} coordinator`;
      try {
        if (step === null) {
          // Idle after the ask with no newer hand-off: the card says it is missing (once).
          if (pending(rec) && rec.missing === null && w.unsafe.restart === null && at.getTime() - Date.parse(rec.asked) >= MISSING_AFTER_MS && !(looked ? isNewer(found, rec) : await newer())) {
            writeValve(root, w.thread, { ...rec, missing: at.toISOString() });
          }
          continue;
        }
        if (step.do === "seen fresh") {
          writeValve(root, w.thread, { ...(rec as ValveRecord), fresh: new Date(step.at).toISOString(), items: w.items });
          continue;
        }
        if (step.do === "ask") {
          // The baseline and the time are taken before the send: a fast thread writes its hand-off during it, and that file must
          // count as newer than the baseline, not become it.
          let take = asking.get(w.thread);
          if (take === undefined || at.getTime() - take.since >= ASK_MEMORY_MS) {
            const first = w.kind === "pm" ? await handoffs.pm(root, w.ref ?? `pm/${w.who}`, w.who) : await handoffs.coordinator(root, w.who);
            take = { trigger: step.trigger, baseline: first, asked: (opts.clock ?? (() => new Date()))(), since: at.getTime() };
            asking.set(w.thread, take);
          }
          const { baseline, asked } = take;
          const out = await opts.t3(root, ["thread", "send", w.thread, handoffMessage(w, step.trigger, lim, client !== null)]);
          if (out.queued === true) {
            continue;
          }
          if (out.error !== undefined || out.status !== 0) {
            const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
            warn(`the hand-off ask to ${who} failed (${why}); retrying at each refresh`, `valve ${w.thread}`);
            continue;
          }
          asking.delete(w.thread);
          recordEventRow(() => ({ at: Date.now(), kind: "valve-ask", actorThread: w.thread, exitCode: 0 }));
          writeValve(root, w.thread, { kind: w.kind, who: w.who, trigger: step.trigger, asked: asked.toISOString(), items: w.items, context: w.usage?.context ?? null, handoff: baseline, fresh: null, missing: null, manual: client === null });
          continue;
        }
        // The usage read may be up to a minute old: read it again now, so a thread someone else (the PM) started fresh in that
        // minute is recorded as such and not started a second time.
        const now = freshElsewhere(rec, opts.usage(true)?.(w.thread) ?? null);
        if (now !== null) {
          writeValve(root, w.thread, { ...(rec as ValveRecord), fresh: new Date(now).toISOString(), items: w.items });
          continue;
        }
        try {
          await (client as McpClient).callTool("t3_thread_send", { threadId: w.thread, message: resumeMessage(w, found), freshContext: true, mode: "queue" });
        } catch (error) {
          const why = error instanceof McpError || error instanceof Error ? error.message : String(error);
          warn(`the fresh-session start of ${who} failed (${why}); retrying at each refresh`, `valve restart ${w.thread}`);
          continue;
        }
        recordEventRow(() => ({ at: Date.now(), kind: "fresh-session", actorThread: w.thread, exitCode: 0 }));
        writeValve(root, w.thread, { ...(rec as ValveRecord), items: w.items, fresh: at.toISOString() });
      } catch (error) {
        warn(`the size valve of ${who} couldn't be recorded (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record valve ${w.thread}`);
      }
    }
  };
}
