// One project's snapshot cycle (docs/board.md, "Refresh" and "Several projects"): reads one at a time off the
// request path, at most one more queued, each whole read bounded by a timeout. A project keeps its last good
// snapshot, when it was read and what failed in the latest read, so a slow or broken project holds up no other.
import type { Braid } from "../braids/store.js";
import type { Sources } from "../commands/board.js";
import type { Github } from "./github.js";
import { deriveBoard, type BoardData, type StartContext } from "./model.js";
import { readInputs } from "./inputs.js";
import { withRanks } from "./rank.js";
import { markLong } from "./valve.js";
import { markSwamped } from "./sweep-queue.js";
import type { ReadSignals } from "./signals.js";
import type { T3 } from "./t3.js";

/** How long one project's whole read (GitHub, T3, braids, signals, inbox) may take before it counts as failed. */
export const READ_TIMEOUT_MS = 60_000;

/** Everything one complete read produced; the pages are answered from the latest good one. */
export interface Good {
  readonly braids: Braid[];
  readonly github: Github;
  readonly t3: T3;
  readonly sig: ReadSignals;
  readonly start: StartContext;
  readonly board: BoardData;
  /** When a read of the sources finished; absent on the stored read the feed starts from, whose age isn't known. */
  readonly at?: number;
  /** When that read began: what was recorded before it is in it. */
  readonly began?: number;
  /** The board of this read with other signals, for the clicks that aren't on the record yet (src/board/outgoing.ts). */
  readonly derive?: (sig: ReadSignals) => BoardData;
  /** The read itself, when this one has the clicks still on their way out taken as done. */
  readonly read?: Good;
}

export type Snapshot = ({ readonly ok: true } & Good) | { readonly ok: false; readonly error: unknown };

/** Reads every source of one project once. Every source call it starts settles before it returns. */
export async function readSnapshot(src: Sources, fetch: boolean): Promise<Snapshot> {
  const marks: string[] = [];
  const timed = async <T>(name: string, read: () => T | Promise<T>): Promise<T> => {
    const began = performance.now();
    try {
      return await read();
    } finally {
      marks.push(`${name} ${Math.round(performance.now() - began)} ms`);
    }
  };
  try {
    const { braids, github: gh, t3: threads, sig, start } = await readInputs(src, fetch, timed);
    const inbox = await timed("inbox", () => src.inbox(fetch));
    const problems = await timed("readiness", async () => (await src.readiness?.(gh)) ?? []);
    const { board, derive } = await timed("board", () => {
      const limits = src.limits?.(threads, sig.pauses ?? new Map(), gh.prs) ?? null;
      const warnings = src.warnings?.() ?? [];
      const launches = src.launches?.() ?? [];
      const boardOf = (s: ReadSignals, seen?: (alarms: ReturnType<typeof deriveBoard>["alarms"]) => void): BoardData => {
        const derived = deriveBoard(src.repo, braids, gh, threads, s, start, inbox, problems, limits, warnings);
        const b = withRanks(derived.board, braids, launches, s.lifecycle ?? new Map(), gh, threads);
        seen?.(derived.alarms);
        const valve = src.valve?.() ?? null;
        const marked = valve === null ? b : markLong(b, threads, s, valve.usage, valve.limits, valve.records, s.now);
        return src.swamped === undefined ? marked : markSwamped(marked, threads, s, src.swamped);
      };
      return { board: boardOf(sig, (alarms) => sig.commit(alarms)), derive: (s: ReadSignals) => boardOf(s) };
    });
    return { ok: true, braids, github: gh, t3: threads, sig, start, board, derive };
  } catch (error) {
    return { ok: false, error };
  } finally {
    if (process.env["BRAID_BOARD_TIMINGS"] === "1") {
      process.stderr.write(`board read${src.repo === "" ? "" : ` (${src.repo})`}: ${marks.join(", ")}\n`);
    }
  }
}

export interface FeedOptions {
  /** The whole-read timeout; READ_TIMEOUT_MS unless given. */
  readonly timeoutMs?: number;
  /** Called after each read that stored something (a good snapshot or a failure). */
  readonly changed: () => void;
}

export interface Feed {
  readonly src: Sources;
  /** The latest good read, with the saved clicks it doesn't have yet taken as done (0204/A), or undefined when none succeeded yet. */
  good(): Good | undefined;
  /** When the latest good read finished (ms since the epoch); null for none. */
  readAt(): number | null;
  /** Why the latest read failed (the snapshot shown is then older); null when it succeeded or none finished. */
  failure(): string | null;
  /** The error of the latest read when it failed and there is no good snapshot to show instead. */
  error(): unknown;
  /** Reads again: at once when idle, else once after the read that runs. Resolves when that read is done. */
  refresh(fetch?: boolean): Promise<void>;
  /** Resolves once the stored last-good read (`src.seed`) is taken; at once without one. */
  readonly seeded: Promise<void>;
  /** Resolves once there is something to answer with: after a fresh read when `fresh`, else after the first read; never later than the timeout. */
  ready(fresh: boolean): Promise<void>;
  /** Resolves once no read runs and none is queued (a read that timed out still runs until it ends, because its children do). */
  idle(): Promise<void>;
  /** Stops: a read still running stores nothing and sends no pushes. */
  close(): void;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function feed(src: Sources, options: FeedOptions): Feed {
  const timeoutMs = options.timeoutMs ?? READ_TIMEOUT_MS;
  let good: Good | undefined;
  let readAt: number | null = null;
  let failure: string | null = null;
  let error: unknown;
  // A stored last-good read (`src.seed`) is taken first; real reads queue behind it.
  let running: Promise<void> | undefined =
    src.seed === undefined
      ? undefined
      : readSnapshot(src.seed, false).then((snap) => {
          running = undefined;
          if (snap.ok && !closed) {
            good = snap;
            readAt = Date.now();
          }
        });
  const seeded = running ?? Promise.resolve();
  let firstDone = false;
  let queued: { fetch: boolean; done: Promise<void> } | undefined;
  let closed = false;
  const wait = (ms: number): Promise<void> =>
    new Promise((done) => {
      setTimeout(done, ms).unref();
    });
  /** Every reader's view of a read, the pushes to the phone included: what the user clicked counts at once. */
  const clicked = (read: Good): Good => src.outgoing?.over(read) ?? read;
  const begin = (fetch: boolean): Promise<void> => {
    let late = false;
    const began = Date.now();
    const timer = setTimeout(() => {
      late = true;
      if (!closed) {
        failure = `the read took longer than ${Math.round(timeoutMs / 1000)} s`;
        error = new Error(`${src.repo}: ${failure}`);
        options.changed();
      }
    }, timeoutMs);
    timer.unref();
    const read = readSnapshot(src, fetch).then((snap) => {
      clearTimeout(timer);
      running = undefined;
      // A read that timed out counts as failed: its late result is dropped, so it can't send pushes on its own.
      if (closed || late) {
        return;
      }
      if (snap.ok) {
        good = Object.assign(snap, { at: Date.now(), began });
        readAt = Date.now();
        failure = null;
        error = undefined;
        try {
          src.notify?.(clicked(good).board);
        } catch {
          // Notifications never stop the board.
        }
        try {
          // The plain read: no agent is woken, reminded or paused for a click the record doesn't have yet.
          src.act?.(good);
        } catch {
          // The limits pause never stops the board.
        }
      } else {
        failure = message(snap.error);
        error = snap.error;
      }
      options.changed();
    });
    running = read;
    return read;
  };
  const refresh = (fetch = false): Promise<void> => {
    if (running === undefined) {
      return begin(fetch);
    }
    if (queued === undefined) {
      const next = { fetch, done: Promise.resolve() };
      next.done = running.then(() => {
        queued = undefined;
        return closed ? undefined : begin(next.fetch);
      });
      queued = next;
    } else if (fetch) {
      queued.fetch = true;
    }
    return queued.done;
  };
  const first = refresh().then(() => {
    firstDone = true;
  });
  return {
    src,
    seeded,
    good: () => (good === undefined ? undefined : clicked(good)),
    readAt: () => readAt,
    failure: () => failure,
    error: () => (good === undefined ? (error ?? new Error(`${src.repo}: not read yet`)) : undefined),
    refresh,
    ready: (fresh) => Promise.race([fresh ? refresh(true) : firstDone || failure !== null ? Promise.resolve() : first, wait(timeoutMs)]),
    idle: async () => {
      while (running !== undefined || queued !== undefined) {
        await (queued?.done ?? running);
      }
    },
    close: () => {
      closed = true;
    },
  };
}
