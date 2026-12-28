// The never-lose-work checks of many worktrees at once (0159/E). `worktreeKept` is synchronous and every caller relies on that, so the
// pool runs that same function in a few worker threads (each blocks on its own git processes): one source of truth for the decisions,
// the wait spread over the workers. A dry run hands the pool each worktree as it learns the run will judge it, goes on with its other
// reads meanwhile, and reads the answers back in its usual order.
import { Worker } from "node:worker_threads";
import { gitLimitMs } from "./gitio.js";
import { notePublic } from "./remove-worktree.js";

/** What a worker is asked and answers. */
export interface CheckJob {
  readonly id: number;
  readonly root: string;
  readonly path: string;
  /** The time limit of the git calls of the check (`withGitLimit`), as the run that asks has it. */
  readonly limitMs?: number;
}
export interface CheckAnswer {
  readonly id: number;
  /** `worktreeKept(root, path)`: why the worktree stays, or null. */
  readonly why: string | null;
  /** What of `why` may be published (the worker's own registry isn't seen here). */
  readonly publicWhy?: string;
  /** Set when the check itself threw: the caller asks in its own thread instead. */
  readonly error?: string;
}

/** Workers in the pool: the checks wait on git and the disk, so a few workers help, but not a process per worktree. */
export const POOL_SIZE = 6;
/** Workers for `braid clean <id>` (0159/H): its few checks run all at once. */
export const ITEM_POOL_SIZE = 12;

export class CheckPool {
  private readonly queue: CheckJob[] = [];
  private readonly workers: { worker: Worker; job: CheckJob | undefined; dead: boolean }[] = [];
  private readonly seen = new Set<string>();
  private readonly answers = new Map<string, string | null>();
  private waiting: (() => void) | undefined;

  constructor(
    private readonly root: string,
    private readonly size: number = POOL_SIZE,
    private readonly done: (path: string, why: string | null) => void = () => undefined,
    /** The worker's module; a test hands in one that fails. */
    private readonly script: URL = new URL("./worktree-checks-worker.js", import.meta.url),
  ) {}

  /** Has the worktree at `path` checked (once; a path asked again is ignored). */
  add(path: string): void {
    if (this.seen.has(path)) {
      return;
    }
    this.seen.add(path);
    const limitMs = gitLimitMs();
    this.queue.push({ id: this.seen.size, root: this.root, path, ...(limitMs === undefined ? {} : { limitMs }) });
    this.pump();
  }

  private pump(): void {
    // A free worker takes the next job; a new worker starts while there are fewer than `size`.
    for (const w of this.workers) {
      if (!w.dead && w.job === undefined) {
        this.give(w);
      }
    }
    while (this.queue.length > 0 && this.workers.filter((w) => !w.dead).length < this.size) {
      let worker: Worker;
      try {
        worker = new Worker(this.script);
      } catch {
        break;
      }
      const w = { worker, job: undefined as CheckJob | undefined, dead: false };
      this.workers.push(w);
      worker.on("message", (a: CheckAnswer) => {
        if (w.job !== undefined && a.error === undefined) {
          if (a.why !== null && a.publicWhy !== undefined) {
            notePublic(a.why, a.publicWhy);
          }
          this.answers.set(w.job.path, a.why);
          this.done(w.job.path, a.why);
        }
        w.job = undefined;
        this.pump();
      });
      // A worker that died leaves its path unanswered (the caller asks for it itself); the others carry on.
      const dead = (): void => {
        w.dead = true;
        w.job = undefined;
        this.pump();
      };
      worker.on("error", dead);
      worker.on("exit", dead);
      this.give(w);
    }
    this.settle();
  }

  private give(w: { worker: Worker; job: CheckJob | undefined }): void {
    const job = this.queue.shift();
    if (job !== undefined) {
      w.job = job;
      w.worker.postMessage(job);
    }
  }

  private settle(): void {
    const idle = this.queue.length === 0 && this.workers.every((w) => w.job === undefined);
    const none = this.workers.every((w) => w.dead);
    if (this.waiting !== undefined && (idle || none)) {
      const wake = this.waiting;
      this.waiting = undefined;
      wake();
    }
  }

  /** Waits for every path handed in, stops the workers and returns the answers (a path the pool couldn't answer is missing). */
  async finish(): Promise<ReadonlyMap<string, string | null>> {
    if (this.queue.length > 0 || this.workers.some((w) => w.job !== undefined)) {
      await new Promise<void>((resolve) => {
        this.waiting = resolve;
        this.settle();
      });
    }
    await this.stop();
    return this.answers;
  }

  /** Stops the workers; a run that failed calls it too. */
  async stop(): Promise<void> {
    this.queue.length = 0;
    await Promise.all(this.workers.map((w) => w.worker.terminate().catch(() => 0)));
  }
}
