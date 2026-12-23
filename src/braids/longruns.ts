// Declared long runs (0086/J, docs/board.md "Long turn"): a thread about to start a long job says how long it will take, so
// the board marks no Long turn before then. One record per thread in `.braid/long-runs.json` of the main checkout, naming the
// turn it was declared in, so it ends with that turn. Only `braid long` writes it.
import { renameRetry } from "./state.js";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ensureStateDir, locked, mainCheckout } from "./requests.js";

export interface LongRun {
  /** The item (`0086/J`) or programme (`pm/<slug>`) the job belongs to. */
  readonly id: string;
  /** The T3 thread id, as T3 gives it. */
  readonly thread: string;
  /** The run of the turn it was declared in: another turn ignores it. */
  readonly run: string;
  /** Until when the job is expected, its margin included (ISO). */
  readonly until: string;
  /** What runs, in the thread's words; empty when it said nothing. */
  readonly what: string;
  readonly at: string;
}

/** A record this old is of a turn long over. */
const KEEP_MS = 7 * 24 * 60 * 60_000;

export function longRunsFile(root: string): string {
  return join(mainCheckout(root), ".braid", "long-runs.json");
}

function readFile(file: string): LongRun[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed)
      ? (parsed as unknown[]).filter((r): r is LongRun => {
          const o = r as Partial<LongRun> | null;
          return typeof o?.thread === "string" && typeof o.run === "string" && typeof o.until === "string";
        })
      : [];
  } catch {
    return [];
  }
}

/** The declared runs by thread; none when the record or the repository can't be read. */
export function loadLongRuns(root: string): ReadonlyMap<string, LongRun> {
  try {
    return new Map(readFile(longRunsFile(root)).map((r) => [r.thread, r]));
  } catch {
    return new Map();
  }
}

/** Records a declared run, in place of the thread's earlier one. */
export function recordLongRun(root: string, run: LongRun): void {
  const file = longRunsFile(root);
  ensureStateDir(dirname(file));
  locked(
    file,
    () => {
      const kept = readFile(file).filter((r) => r.thread !== run.thread && Date.parse(run.at) - Date.parse(r.until) < KEEP_MS);
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify([...kept, run], null, 2)}\n`);
      renameRetry(tmp, file);
    },
    "the long run record",
  );
}
