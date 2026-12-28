// The item facts the Metrics page reads (strands merged, launch and PR times): from the checkout and GitHub, which the page must neither
// hit on every refresh nor wait for. They are read in a worker thread, so the board's event loop is never blocked by `gh` and `git`
// (0141: that wait was 3 to 5 s of a cold open), kept 5 minutes, and served stale while a new read runs. Before the first read has
// finished the page gets `pending` facts: the tiles that need them say so, and the page asks again in a moment.
import { Worker } from "node:worker_threads";
import type { ItemFact } from "../trace/metrics.js";

export interface Facts {
  readonly items: readonly ItemFact[] | null;
  readonly itemsNote: string;
  /** Projects that couldn't be read and lists cut at their limit. */
  readonly notes?: readonly string[];
  /** True while the very first read is still running: `items` is null for that reason only, and the answer should be asked for again. */
  readonly pending?: boolean;
}

export const FACTS_TTL_MS = 300_000;
const PENDING: Facts = { items: null, itemsNote: "no data: reading the item records (briefs, lifecycle, GitHub PRs); they are ready in a moment", pending: true };

let cached: { at: number; facts: Facts } | null = null;
let loading = false;

type Loaded = { facts: ItemFact[]; notes: string[] } | { unavailable: string };

function start(cwd: string, at: number): void {
  loading = true;
  const done = (loaded: Loaded | Error): void => {
    loading = false;
    // The error's own text carries local paths, so the page gets a fixed one.
    const facts: Facts = loaded instanceof Error ? { items: null, itemsNote: "no data: the item records can't be read here (`braid stats --metric cost-per-strand` says why)" } : "facts" in loaded ? { items: loaded.facts, itemsNote: "", notes: loaded.notes } : { items: null, itemsNote: loaded.unavailable };
    cached = { at: Math.max(at, Date.now()), facts };
  };
  try {
    const worker = new Worker(new URL("./item-facts-worker.js", import.meta.url), { workerData: { cwd } });
    let settled = false;
    const once = (loaded: Loaded | Error): void => {
      if (!settled) {
        settled = true;
        done(loaded);
      }
    };
    worker.once("message", (m: Loaded) => once(m));
    worker.once("error", (e: Error) => once(e));
    worker.once("exit", () => once(new Error("the item records worker stopped without an answer")));
  } catch (error) {
    done(error instanceof Error ? error : new Error(String(error)));
  }
}

/** The item facts now: the kept ones (stale ones too, while a new read runs), else `pending`. Never blocks. */
export function itemFacts(now: number = Date.now(), cwd: string = process.cwd()): Facts {
  if (cached !== null && now - cached.at < FACTS_TTL_MS) {
    return cached.facts;
  }
  // Under the test runner nothing reaches GitHub or the checkout: a test that wants the facts passes them.
  if (process.env.NODE_TEST_CONTEXT !== undefined) {
    return { items: null, itemsNote: "no data: the item records are not read under the test runner" };
  }
  if (!loading) {
    start(cwd, now);
  }
  return cached?.facts ?? PENDING;
}
