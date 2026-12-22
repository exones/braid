// The board's read of the subagents of deleted threads (src/board/orphans.ts) in a worker thread, so no request to the board waits
// for T3's database. This module and what imports it never load `node:sqlite`.
import { Worker } from "node:worker_threads";
import type { StoreRead } from "../t3/store.js";

/** A read that hasn't answered by then is given up: it usually takes under half a second. */
export const READ_LIMIT_MS = 10_000;

export interface OrphanRead {
  /** Never rejects: a worker that fails, stops or takes too long gives `{ unavailable: <why> }`. */
  readonly result: Promise<StoreRead<string[]>>;
  /** The worker is gone: only then may the next read start. */
  readonly ended: Promise<void>;
}

export interface OrphanReadOptions {
  /** T3's database; the worker's `t3StorePath()` when null. */
  readonly store: string | null;
  /** The worker's script (tests). */
  readonly worker?: URL | undefined;
  readonly limitMs?: number | undefined;
}

export function readOrphans(projectId: string, options: OrphanReadOptions): OrphanRead {
  const limit = options.limitMs ?? READ_LIMIT_MS;
  const failed = (why: unknown): StoreRead<string[]> => ({ unavailable: `the read of T3's database failed (${(why instanceof Error ? why.message : String(why)).split("\n")[0]})` });
  let worker: Worker;
  try {
    worker = new Worker(options.worker ?? new URL("./orphans-worker.js", import.meta.url), { workerData: { store: options.store, projectId } });
  } catch (error) {
    return { result: Promise.resolve(failed(error)), ended: Promise.resolve() };
  }
  let answer: (read: StoreRead<string[]>) => void = () => {};
  const result = new Promise<StoreRead<string[]>>((resolve) => (answer = resolve));
  const timer = setTimeout(() => {
    answer({ unavailable: `reading T3's database took longer than ${limit / 1000} s` });
    void worker.terminate();
  }, limit);
  const settle = (read: StoreRead<string[]>): void => {
    clearTimeout(timer);
    answer(read); // the first answer stands
  };
  worker.once("message", (read: StoreRead<string[]>) => settle(read));
  worker.once("error", (error: Error) => settle(failed(error)));
  const ended = new Promise<void>((resolve) =>
    worker.once("exit", () => {
      settle(failed("it stopped without an answer"));
      resolve();
    }),
  );
  return { result, ended };
}
