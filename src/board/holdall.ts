// Hold all (0086/F, docs/board.md "Hold all"): which braids it would hold, and how far the one that is on got. Pure (no Node.js),
// so the page uses its types and sums. It reads the same records as every hold (0086/C) and sends nothing: the records are written
// by `holdAll` (src/braids/holds.ts) and the acting board's hold step sends and counts them (src/board/steerer.ts).
import type { Pause } from "../braids/pauses.js";
import type { BraidCard } from "./model.js";
import { holderOf, holdingOf, type HoldingThread } from "./pause.js";
import type { T3 } from "./t3.js";

/** How long after the board's stop (0080/E) the threads it still saw running count (the steerer refreshes them only that long). */
const STOP_SEEN_MS = 10 * 60_000;

/**
 * `held`: every hold went out and T3 shows no running thread of those braids. `working`: some still run. `sending`: a hold isn't
 * sent yet. `unknown`: T3 wasn't read, so who runs isn't known.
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
  /** The threads a Go all would send a go text: those told of a hold. */
  readonly told: number;
  readonly state: HoldAllState;
}

/** A project as Hold all sees it. */
export interface HoldAllView {
  /** The braids a Hold all would hold now: not Done, no hold, with a started item or a running thread. */
  readonly braids: readonly string[];
  /** The threads it would tell: their running threads and their coordinators, even idle. */
  readonly threads: number;
  /** The braids that already have a hold (any), left as they are. */
  readonly held: readonly string[];
  readonly on: HoldAllOn | null;
}

const done = (c: BraidCard): boolean => c.status === "Done" || c.lane === "Done";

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
  const braids = open.filter((c) => holdOf(c) === undefined && (c.status === "In Progress" || c.strands.some((s) => s.status === "In Progress") || runningOf(c.id, t3).length > 0)).map((c) => c.id);
  return {
    braids,
    threads: new Set(braids.flatMap((b) => toldBy(b, t3))).size,
    held: open.filter((c) => holdOf(c) !== undefined).map((c) => c.id),
    on: onOf(open.flatMap((c) => (holdOf(c)?.all === undefined ? [] : [holdOf(c) as Pause])), t3, now),
  };
}

function onOf(records: readonly Pause[], t3: T3, now: Date): HoldAllOn | null {
  const sorted = [...records].sort((a, b) => (a.all as string).localeCompare(b.all as string));
  const first = sorted[0];
  if (first === undefined) {
    return null;
  }
  const holdings = sorted.map(holdingOf);
  const counted = unique(sorted.flatMap((p) => (p.targets ?? []).filter((t) => t.kind !== "pm")));
  const got = new Set(sorted.flatMap((p) => p.replies?.got ?? []));
  const failed = unique(holdings.flatMap((h) => h.untold));
  const unreached = new Set(failed.map((f) => f.thread));
  // Signed in to T3, the board also saw the delegated children still running after its stop (0080/E).
  const children = sorted.flatMap((p) =>
    p.stop !== undefined && now.getTime() - Date.parse(p.stop.at) < STOP_SEEN_MS
      ? p.stop.still.map((s): HoldingThread => ({ item: s.item, kind: "child", thread: s.thread, link: t3.links?.get(s.thread) ?? null }))
      : [],
  );
  const still = unique([...sorted.flatMap((p) => runningOf(p.braid, t3)), ...children]);
  const sending = sorted.some((p) => p.replies === undefined);
  return {
    since: first.all as string,
    who: holderOf(first),
    words: first.words ?? null,
    waitsFor: first.waitsFor ?? null,
    braids: sorted.map((p) => p.braid).sort(),
    limited: sorted.flatMap((p) => (p.limit === undefined ? [] : [p.braid])).sort(),
    asked: counted.length,
    answered: counted.filter((t) => got.has(t.thread)).length,
    still,
    failed,
    told: counted.filter((t) => !unreached.has(t.thread)).length,
    state: t3.status.state !== "ok" ? "unknown" : still.length > 0 ? "working" : sending ? "sending" : "held",
  };
}
