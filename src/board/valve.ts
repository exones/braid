// The size valve (docs/board.md, "Long threads"): a coordinator or PM thread that runs for days grows without limit, and a
// thread of thousands of items wakes slowly and spends the provider's window on every wake. The board reads each such thread's
// size (T3's `itemCount`, from the read it makes anyway) and marks the card of a thread past `limits.thread-items` in BRAID.md
// (default 3000). At a safe moment (the thread idle, none of its children running, no open request from it, its braid or
// programme not held or paused) it sends the thread one message: write your handover now. Once the thread has written it and is
// idle again, the board starts it again in a fresh context through T3's MCP (`t3_thread_send` with `freshContext`, like /clear)
// with one message: read your handover and go on. Signed out of T3 (no MCP) the board only marks and asks; the user restarts.
// The memory is `.braid/threads.json` of the main checkout: per thread, when the handover was asked and at what size, and when it
// was restarted. A thread is asked again only after it grew another `thread-items` since. As the nudge: send first, record after.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { askerOf, ensureStateDir, handleOf, mainCheckout, type Request } from "../braids/requests.js";
import { McpError, type McpClient } from "../t3mcp/client.js";
import type { BoardData, BraidCard, Signals } from "./model.js";
import type { Programme } from "./programme.js";
import { checkerOf } from "./programme.js";
import type { T3, T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";

/** One thread's valve record: when the handover was asked and at what size; `fresh` when the board restarted it in a fresh context. */
export interface ValveRecord {
  readonly kind: "coordinator" | "pm";
  /** The braid number or the programme slug. */
  readonly who: string;
  readonly asked: string;
  /** The item count when it was asked (after a restart: when it was restarted), the base the next cycle counts from. */
  readonly items: number;
  readonly fresh: string | null;
}

export type ValveRecords = Readonly<Record<string, ValveRecord>>;

/** A coordinator or PM thread past the limit, and whether now is a safe moment to act on it. */
export interface LongThread {
  readonly kind: "coordinator" | "pm";
  readonly who: string;
  readonly thread: string;
  readonly items: number;
  /** Why now isn't a safe moment; null when it is. */
  readonly unsafe: string | null;
}

/** What the valve does for a long thread now: ask it for its handover, restart it in a fresh context, or nothing. */
export type Step = "ask" | "restart" | null;

/** The size a thread counts from: the size at its last restart, unless T3's count went down since (a count that restarts). */
export function baseOf(rec: ValveRecord | undefined, items: number): number {
  return rec !== undefined && rec.fresh !== null && items >= rec.items ? rec.items : 0;
}

/** Whether a thread is past the limit now, counted from its last restart. */
export const isLong = (rec: ValveRecord | undefined, items: number, limit: number): boolean => items - baseOf(rec, items) >= limit;

/**
 * The step for a long thread. Asked and not yet restarted: restart it once it ran after the ask (its count grew: the handover
 * turn) and is at a safe moment again, when the board can (`canRestart`: signed in to T3); without that, ask again only after it
 * grew another `limit` since the ask. Restarted: a new cycle once it grew `limit` since.
 */
export function stepOf(t: LongThread, rec: ValveRecord | undefined, limit: number, canRestart: boolean): Step {
  if (t.unsafe !== null) {
    return null;
  }
  if (rec === undefined || t.items < rec.items) {
    return t.items >= limit ? "ask" : null;
  }
  if (rec.fresh === null && canRestart && t.items > rec.items) {
    return "restart";
  }
  return t.items - rec.items >= limit ? "ask" : null;
}

/** Why a braid's coordinator thread isn't at a safe moment; null when it is. */
function coordinatorUnsafe(card: BraidCard, thread: string, t3: T3, sig: Signals): string | null {
  if (t3.coordinators?.get(card.id)?.id === thread || t3.states?.get(thread) === "running") {
    return "the thread is working";
  }
  const agents = [...(t3.threads ?? new Map())].filter(([key, list]) => (key === card.id || key.startsWith(`${card.id}/`)) && list.length > 0);
  if (agents.length > 0) {
    return `an agent of ${agents.map(([key]) => key).join(", ")} runs`;
  }
  if (card.pause !== null) {
    return "the braid is paused or held";
  }
  if (sig.failures?.get(thread)?.kind === "limit") {
    return "its last run stopped on a usage limit";
  }
  const mine = (r: Request): boolean => r.id.slice(0, 4) === card.id && askerOf(r) === "coordinator";
  const open = [...(sig.open ?? [...sig.requests.values()]), ...(sig.waits ?? [])].filter(mine);
  return open.length > 0 ? `its request ${handleOf(open[0] as Request)} is open` : null;
}

/** Why a PM thread isn't at a safe moment; null when it is. `only`: the project has one live programme (the checker rule). */
function pmUnsafe(p: Programme, thread: string, t3: T3, only: boolean): string | null {
  if (p.pmState === "running" || t3.states?.get(thread) === "running") {
    return "the thread is working";
  }
  if (checkerOf(t3.pmChecks ?? [], p.slug, p.braids, only)) {
    return "its live checker runs";
  }
  if (p.hold !== null) {
    return "the programme is held";
  }
  if (p.asks.length > 0 || p.forwards.length > 0) {
    return "its request to the user is open";
  }
  if (p.handling.length > 0) {
    return `it is handling ${p.handling.join(", ")}`;
  }
  return null;
}

/** A coordinator or PM thread past the limit, with the card or programme it belongs to. */
type Sized = { readonly kind: "coordinator"; readonly card: BraidCard; readonly thread: string; readonly items: number } | { readonly kind: "pm"; readonly programme: Programme; readonly thread: string; readonly items: number };

/** The coordinator threads of the cards not Done and the PM threads of the live programmes that are past the limit, counted from each one's last restart. */
function sized(board: BoardData, t3: T3, limit: number, records: ValveRecords): Sized[] {
  if (t3.status.state !== "ok") {
    return [];
  }
  const size = (thread: string): number | null => {
    const items = t3.sizes?.get(thread);
    return items === undefined || t3.states?.get(thread) === "archived" || !isLong(records[thread], items, limit) ? null : items;
  };
  const out: Sized[] = [];
  for (const card of board.braids) {
    const c = card.lane === "Done" ? undefined : (t3.coordinators?.get(card.id) ?? t3.idleCoordinators?.get(card.id));
    const items = c === undefined ? null : size(c.id);
    if (c !== undefined && items !== null) {
      out.push({ kind: "coordinator", card, thread: c.id, items });
    }
  }
  for (const p of board.programmes) {
    const items = p.section === null || p.thread === null ? null : size(p.thread);
    if (p.thread !== null && items !== null) {
      out.push({ kind: "pm", programme: p, thread: p.thread, items });
    }
  }
  return out;
}

/** The coordinator and PM threads of a project past the limit (counted from each one's last restart), with whether now is safe. */
export function longThreads(board: BoardData, t3: T3, sig: Signals, limit: number, records: ValveRecords = {}): LongThread[] {
  const only = board.programmes.filter((p) => p.section !== null).length === 1;
  return sized(board, t3, limit, records).map((s) =>
    s.kind === "coordinator"
      ? { kind: s.kind, who: s.card.id, thread: s.thread, items: s.items, unsafe: coordinatorUnsafe(s.card, s.thread, t3, sig) }
      : { kind: s.kind, who: s.programme.slug, thread: s.thread, items: s.items, unsafe: pmUnsafe(s.programme, s.thread, t3, only) },
  );
}

const thousands = (n: number): string => n.toLocaleString("en-US");
const hhmm = (iso: string): string => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** The card's mark for a long thread: its size, the limit and what the valve did. */
export function markOf(items: number, limit: number, rec: ValveRecord | undefined): string {
  const asked = rec !== undefined && rec.fresh === null && items >= rec.items ? ` · handover asked ${hhmm(rec.asked)}` : "";
  return `Long thread: ${thousands(items)} items (limit ${thousands(limit)})${asked}`;
}

/** The board with each long coordinator's card and each long PM's programme marked (`long`). */
export function markLong(board: BoardData, t3: T3, limit: number, records: ValveRecords): BoardData {
  const marks = new Map<string, string>();
  for (const s of sized(board, t3, limit, records)) {
    marks.set(s.kind === "coordinator" ? `coordinator ${s.card.id}` : `pm ${s.programme.slug}`, markOf(s.items, limit, records[s.thread]));
  }
  if (marks.size === 0) {
    return board;
  }
  return {
    ...board,
    braids: board.braids.map((b) => (marks.has(`coordinator ${b.id}`) ? { ...b, long: marks.get(`coordinator ${b.id}`) ?? null } : b)),
    programmes: board.programmes.map((p) => (marks.has(`pm ${p.slug}`) ? { ...p, long: marks.get(`pm ${p.slug}`) ?? null } : p)),
  };
}

/** The message that asks for the handover. No quote or shell character: it may go through `t3 thread send` (cmd.exe on Windows). */
export function handoverMessage(t: LongThread, limit: number, canRestart: boolean): string {
  const what =
    t.kind === "pm"
      ? `the plan file pm/${t.who}.md true and pushed, with a Resuming note in its change log: what runs, what waits on whom, your open decisions, and the next step`
      : `a checkpoint log entry on braid ${t.who} (braid log ${t.who} --checkpoint), committed and pushed: what is done, what runs (children, PRs and their heads), what waits on whom, and the next step`;
  const then = canRestart
    ? "Then end your turn. The board then starts you again in a fresh context, with one message pointing to your handover."
    : "Then end your turn and say so. The board cannot restart you here: the user may start your thread again in a fresh context, from your handover.";
  return `From the board: your thread is long (${thousands(t.items)} items, limit ${thousands(limit)}), so each wake is slow and costly. Write your handover now: ${what}. ${then}`;
}

/** The first message of the fresh context. */
export function freshMessage(t: LongThread): string {
  return t.kind === "pm"
    ? `From the board: you start in a fresh context. You are the PM of programme ${t.who}: use the braid-pm skill and do its Resuming from the plan file pm/${t.who}.md and its Resuming note, then go on. Your thread id is unchanged.`
    : `From the board: you start in a fresh context. You are the coordinator of braid ${t.who}: use the braid skill, read references/resuming.md, start from your newest checkpoint log entry (braid view ${t.who}), then go on. Your thread id is unchanged.`;
}

function valveFile(root: string): string {
  return join(mainCheckout(root), ".braid", "threads.json");
}

/** The valve's records of a project; none when the file is missing or unreadable. */
export function readValve(root: string): ValveRecords {
  try {
    const parsed: unknown = JSON.parse(readFileSync(valveFile(root), "utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, ValveRecord> = {};
    for (const [thread, v] of Object.entries(parsed as Record<string, unknown>)) {
      const r = v as Partial<ValveRecord> | null;
      if (r !== null && typeof r === "object" && (r.kind === "coordinator" || r.kind === "pm") && typeof r.who === "string" && typeof r.asked === "string" && typeof r.items === "number") {
        out[thread] = { kind: r.kind, who: r.who, asked: r.asked, items: r.items, fresh: typeof r.fresh === "string" ? r.fresh : null };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Writes one thread's record, read-modify-write, so a second board of the project sees it before its own send. */
export function writeValve(root: string, thread: string, rec: ValveRecord): void {
  const file = valveFile(root);
  const next = { ...readValve(root), [thread]: rec };
  ensureStateDir(dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(tmp, file);
}

export interface ValveOptions {
  /** The `t3` command line runner, for the handover ask. */
  readonly t3: T3Runner;
  /** The signed-in MCP client, or null: the restart needs `t3_thread_send` with `freshContext`, which only MCP has. */
  readonly mcp: () => McpClient | null;
  /** `limits.thread-items` of the project. */
  readonly limit: (root: string) => number;
}

/** The board step: at each refresh of a running board (with its pause on), asks long threads for their handover and restarts them. */
export function valve(opts: ValveOptions): Waker {
  return async ({ root, good }, at, warn) => {
    let limit: number;
    try {
      limit = opts.limit(root);
    } catch {
      return; // a BRAID.md limits error is reported by the limits view
    }
    const records = readValve(root);
    const client = opts.mcp();
    for (const t of longThreads(good.board, good.t3, good.sig, limit, records)) {
      // Right before the send, the file is read again: a second board of the project may have acted a moment ago.
      const rec = readValve(root)[t.thread];
      const step = stepOf(t, rec, limit, client !== null);
      if (step === null) {
        continue;
      }
      const who = t.kind === "pm" ? `the PM of ${t.who}` : `the ${t.who} coordinator`;
      if (step === "ask") {
        const out = await opts.t3(root, ["thread", "send", t.thread, handoverMessage(t, limit, client !== null)]);
        if (out.error !== undefined || out.status !== 0) {
          const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
          warn(`the handover ask to ${who} failed (${why}); retrying at each refresh`, `valve ${t.thread}`);
          continue;
        }
        writeValve(root, t.thread, { kind: t.kind, who: t.who, asked: at.toISOString(), items: t.items, fresh: null });
        continue;
      }
      try {
        await (client as McpClient).callTool("t3_thread_send", { threadId: t.thread, message: freshMessage(t), freshContext: true, mode: "queue" });
      } catch (error) {
        const why = error instanceof McpError || error instanceof Error ? error.message : String(error);
        warn(`the fresh-context restart of ${who} failed (${why}); retrying at each refresh`, `valve restart ${t.thread}`);
        continue;
      }
      writeValve(root, t.thread, { ...(rec as ValveRecord), items: t.items, fresh: at.toISOString() });
    }
  };
}
