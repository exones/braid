// Hold all (0086/F, docs/board.md "Hold all"): which braids it would hold, and how far the one that is on got. Pure (no Node.js),
// so the page uses its types and sums. It reads the same records as every hold (0086/C) and sends nothing: the records are written
// by `holdAll` (src/braids/holds.ts) and the acting board's hold step sends and counts them (src/board/steerer.ts).
import { finished } from "../braids/brief.js";
import type { Pause } from "../braids/pauses.js";
import type { BraidCard } from "./model.js";
import { holderOf, holdingOf, type HoldingThread } from "./pause.js";
import type { T3 } from "./t3.js";

/** A look at T3's live list older than this wasn't renewed: the threads it saw may or may not still run. */
const LOOK_STALE_MS = 3 * 60_000;

/**
 * `held`: every hold text went out and T3 shows no running thread of those braids, delegated children included. `working`: some still
 * run. `sending`: a hold text isn't sent yet or its send failed. `unknown`: T3 wasn't read; or, signed in, a look at its live list
 * that saw threads wasn't renewed, or none was made since a stop.
 */
export type HoldAllState = "held" | "working" | "sending" | "unknown";

/** The Hold all that is on in a project: its braids that aren't Done and still carry its hold. */
export interface HoldAllOn {
  /** When it was pressed (ISO), the oldest when it was pressed more than once. */
  readonly since: string;
  readonly who: string;
  readonly words: string | null;
  readonly waitsFor: string | null;
  readonly braids: readonly string[];
  /** The braids Go all leaves paused for a limit (the pause kept under the hold). */
  readonly limited: readonly string[];
  /** Threads asked (a PM is told, not counted), and those that answered `Held:`. */
  readonly asked: number;
  readonly answered: number;
  /** The threads of those braids T3 shows running now, whether or not they were told or answered. */
  readonly still: readonly HoldingThread[];
  /** Threads whose send failed (tried again at each refresh). */
  readonly failed: readonly HoldingThread[];
  /** The braids a hold of their own keeps held after Go all. */
  readonly also: readonly string[];
  /** The braids their programme holds too: Go all sends them nothing (the programme's hold stays). */
  readonly planHeld: readonly string[];
  /** The threads a Go all would send a go text: those told of a hold it releases. */
  readonly told: number;
  readonly state: HoldAllState;
}

/** A project as Hold all sees it. */
export interface HoldAllView {
  /** The braids a Hold all would tell now: not Done, no hold, started or running. */
  readonly braids: readonly string[];
  /** The threads it would tell: their running threads and their coordinators, even idle. */
  readonly threads: number;
  /** The braids that already have a hold (any); they keep it. */
  readonly held: readonly string[];
  /** Of those, the ones a Hold all would also hold, as their second holder: eligible, a recorded hold and not under Hold all yet. */
  readonly under: readonly string[];
  /** Every braid that isn't Done: what Hold all holds (0180), started or not. Absent in a board from before it. */
  readonly open?: readonly string[];
  readonly on: HoldAllOn | null;
}

const done = (c: BraidCard): boolean => finished(c.status) || c.lane === "Done";

/** The threads of a braid and its strands that T3 shows running: its coordinator and every agent. */
export function runningOf(braid: string, t3: T3): HoldingThread[] {
  const out: HoldingThread[] = [];
  const add = (t: HoldingThread): void => {
    if (t3.states?.get(t.thread) !== "archived" && !out.some((o) => o.thread === t.thread)) {
      out.push(t);
    }
  };
  const c = t3.coordinators?.get(braid);
  if (c !== undefined) {
    add({ item: braid, kind: "coordinator", thread: c.id, link: c.link });
  }
  for (const [key, threads] of t3.threads) {
    if (key === braid || key.startsWith(`${braid}/`)) {
      for (const t of threads) {
        add({ item: key, kind: t.role, thread: t.id, link: t.link ?? t3.links?.get(t.id) ?? null });
      }
    }
  }
  return out;
}

/** The thread ids a hold of `braid` tells: the running ones and its coordinator even when idle (the PM aside). */
function toldBy(braid: string, t3: T3): string[] {
  const idle = t3.coordinators?.get(braid) === undefined ? t3.idleCoordinators?.get(braid) : undefined;
  return [...runningOf(braid, t3).map((t) => t.thread), ...(idle === undefined || t3.states?.get(idle.id) === "archived" ? [] : [idle.id])];
}

/** Why Start is off in a project (0086/F, frame 6): Hold all is on, or the hold file can't be read; null when neither. */
export function startOff(view: HoldAllView, unreadable: string | null): string | null {
  if (unreadable !== null) {
    return "the hold file is unreadable";
  }
  return view.on === null ? null : "Hold all is on; Go all releases it";
}

const unique = <T extends { readonly thread: string }>(xs: readonly T[]): T[] => xs.filter((x, i) => xs.findIndex((y) => y.thread === x.thread) === i);

/**
 * The Hold all view of one project. `cards` are the board's (a merged PR reads Done), `pauses` the records with every hold over them
 * (`withHolds`), `t3` the board's read.
 */
export function holdAllView(cards: readonly BraidCard[], pauses: ReadonlyMap<string, Pause>, t3: T3, now: Date): HoldAllView {
  const open = cards.filter((c) => !done(c));
  const holdOf = (c: BraidCard): Pause | undefined => {
    const p = pauses.get(c.id);
    return p?.reason === "hold" ? p : undefined;
  };
  const eligible = (c: BraidCard): boolean => c.status === "Working" || c.strands.some((s) => s.status === "Working") || runningOf(c.id, t3).length > 0;
  // A braid the board holds quietly (a plan's hand-written hold) is told too: Hold all tells its threads, and the plan's hold stays.
  const braids = open.filter((c) => (holdOf(c) === undefined || holdOf(c)?.fromPlan === true) && eligible(c)).map((c) => c.id);
  return {
    braids,
    open: open.map((c) => c.id),
    under: open.filter((c) => { const p = holdOf(c); return p !== undefined && p.fromPlan !== true && p.all === undefined && p.heldAll === undefined && eligible(c); }).map((c) => c.id),
    threads: new Set(braids.flatMap((b) => toldBy(b, t3))).size,
    held: open.filter((c) => holdOf(c) !== undefined).map((c) => c.id),
    on: onOf(open.flatMap((c) => { const p = holdOf(c); return p === undefined || (p.all === undefined && p.heldAll === undefined) ? [] : [p]; }), t3, now),
  };
}

function onOf(records: readonly Pause[], t3: T3, now: Date): HoldAllOn | null {
  // The Hold all hold of each record: itself, or the one a later hold keeps under it. Who is told and who answered is the record's.
  const allOf = (p: Pause): Pause => p.heldAll ?? p;
  const sorted = [...records].sort((a, b) => (allOf(a).all as string).localeCompare(allOf(b).all as string));
  const first = sorted[0] === undefined ? undefined : allOf(sorted[0]);
  if (first === undefined) {
    return null;
  }
  const holdings = sorted.map(holdingOf);
  const counted = unique(sorted.flatMap((p) => (p.targets ?? []).filter((t) => t.kind !== "pm")));
  const got = new Set(sorted.flatMap((p) => p.replies?.got ?? []));
  const failed = unique(holdings.flatMap((h) => h.untold));
  const unreached = new Set(failed.map((f) => f.thread));
  // Signed in to T3, the delegated children only T3's live list shows: the board's last look (`live`), however old its stop is.
  const stale = (p: Pause): boolean => p.live !== undefined && now.getTime() - Date.parse(p.live.at) > LOOK_STALE_MS;
  const seen = (p: Pause): HoldingThread[] =>
    (p.live?.still ?? []).map((s) => ({ item: s.item, kind: p.targets?.find((t) => t.thread === s.thread)?.kind ?? "child", thread: s.thread, link: t3.links?.get(s.thread) ?? null }));
  const running = unique([...sorted.flatMap((p) => runningOf(p.braid, t3)), ...sorted.filter((p) => !stale(p)).flatMap(seen)]);
  const still = unique([...running, ...sorted.flatMap(seen)]);
  // Unknown: a thread T3 wasn't asked about yet or that is left out for a remembered "no such thread", a look that saw threads and wasn't renewed, or the board stopped threads and hasn't looked since.
  const blind = sorted.some((p) => t3.unasked?.has(p.braid) === true || t3.remembered?.has(p.braid) === true || (stale(p) && seen(p).length > 0) || (p.stop !== undefined && p.live === undefined));
  const sending = sorted.some((p) => p.replies === undefined || p.replies.sending === true);
  const released = sorted.filter((p) => p.heldAll === undefined);
  const releasedThreads = unique(released.flatMap((p) => (p.targets ?? []).filter((t) => t.kind !== "pm")));
  return {
    since: first.all as string,
    who: holderOf(first),
    words: first.words ?? null,
    waitsFor: first.waitsFor ?? null,
    braids: sorted.map((p) => p.braid).sort(),
    limited: released.flatMap((p) => (p.limit === undefined ? [] : [p.braid])).sort(),
    also: sorted.flatMap((p) => (p.heldAll === undefined || p.via === "programme" ? [] : [p.braid])).sort(),
    asked: counted.length,
    answered: counted.filter((t) => got.has(t.thread)).length,
    still,
    failed,
    planHeld: sorted.flatMap((p) => (p.heldAll !== undefined && p.via === "programme" ? [p.braid] : [])).sort(),
    told: releasedThreads.filter((t) => !unreached.has(t.thread)).length,
    state: t3.status.state !== "ok" ? "unknown" : running.length > 0 ? "working" : blind ? "unknown" : sending || failed.length > 0 ? "sending" : "held",
  };
}
