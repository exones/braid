// `execFile` for the running board, off its event loop (0097/D). Starting a process blocks the thread that starts it (on Windows 25 ms on a
// busy machine, up to a second), however asynchronous the rest is, and a board starts hundreds of them a minute. After `processesOffThread()`
// (a real `braid board` run) the start, the pipes and the timeout live in one worker thread and the result comes back as a message.
// Elsewhere `runProcess` is `execFile`. The callers keep their own caps on how many run at once.
import { execFile } from "node:child_process";
import { Worker } from "node:worker_threads";

/** The `execFile` options a caller may give; plain values only, as they cross to the worker. */
export interface ProcessOptions {
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly encoding: "utf8" | "buffer";
  readonly maxBuffer: number;
  readonly timeout: number;
  readonly windowsHide?: boolean;
  readonly windowsVerbatimArguments?: boolean;
}

/** What went wrong, as `execFile` says it: the exit code as a number, or the system's word (`ENOENT`), and whether the timeout killed it. */
export type ProcessError = Error & { code?: number | string | null; killed?: boolean; signal?: string | null };
type Done<T> = (error: ProcessError | null, stdout: T, stderr: string) => void;

/** One call as the worker gets it. */
export interface Asked {
  readonly id: number;
  readonly file: string;
  readonly args: readonly string[];
  readonly options: ProcessOptions;
  readonly input: string | undefined;
}

/** Its result; an error's own fields are named here, because a cloned Error loses them. */
export interface Answered {
  readonly id: number;
  readonly error: { readonly message: string; readonly code?: number | string | null; readonly killed?: boolean; readonly signal?: string | null } | null;
  readonly stdout: string | Uint8Array;
  readonly stderr: string;
}

/** Sent when the process has started: who to stop if the thread, which holds its timeout, stops. */
export interface Started {
  readonly id: number;
  readonly pid: number;
}

let away = false;
let worker: Worker | undefined;
let last = 0;
const waiting = new Map<number, (a: Omit<Answered, "id">) => void>();
/** The processes that run in the worker thread, by call. */
const pids = new Map<number, number>();

/** Starts processes from a worker thread from here on (`on` false: from this thread again, for tests). */
export function processesOffThread(on = true): void {
  away = on;
}

/** Whether processes start from the worker thread. */
export const offThread = (): boolean => away;

function theWorker(): Worker {
  if (worker !== undefined) {
    return worker;
  }
  const w = new Worker(new URL("./offthread-worker.js", import.meta.url));
  let answered = false;
  // A worker that stopped: what it ran fails (whether it ran isn't known, so nothing is started twice) and the next call starts another
  // one. The processes themselves would go on with nobody to read them and no timeout, so they are killed. One that never answered can't work here, so the processes start from this thread again.
  const gone = (why: string): void => {
    if (worker !== w) {
      return;
    }
    worker = undefined;
    away &&= answered;
    const lost = [...waiting.values()];
    waiting.clear();
    for (const pid of pids.values()) {
      try {
        process.kill(pid);
      } catch {
        // it has ended
      }
    }
    pids.clear();
    for (const done of lost) {
      done({ error: { message: `the board's process thread stopped (${why})` }, stdout: "", stderr: "" });
    }
  };
  w.on("message", (a: Answered | Started) => {
    if ("pid" in a) {
      pids.set(a.id, a.pid);
      return;
    }
    pids.delete(a.id);
    answered = true;
    const done = waiting.get(a.id);
    waiting.delete(a.id);
    // The thread keeps this process alive only while something runs, as a child process does.
    if (waiting.size === 0) {
      w.unref();
    }
    done?.(a);
  });
  w.on("error", (e: Error) => gone(e.message));
  w.on("exit", (code) => gone(`exit ${code}`));
  worker = w;
  return w;
}

/** Runs `file` as `execFile` does and calls `done` once, with its error, output and standard error. `input` goes to its standard input, which then ends. */
export function runProcess(file: string, args: readonly string[], options: ProcessOptions & { readonly encoding: "buffer" }, input: string | undefined, done: Done<Buffer>): void;
export function runProcess(file: string, args: readonly string[], options: ProcessOptions & { readonly encoding: "utf8" }, input: string | undefined, done: Done<string>): void;
export function runProcess(file: string, args: readonly string[], options: ProcessOptions, input: string | undefined, done: Done<string> | Done<Buffer>): void {
  const finish = done as (error: ProcessError | null, stdout: string | Buffer, stderr: string) => void;
  if (!away) {
    startProcess({ id: 0, file, args, options, input }, (error, stdout, stderr) => finish(error, stdout, stderr));
    return;
  }
  const w = theWorker();
  const id = ++last;
  waiting.set(id, ({ error, stdout, stderr }) =>
    finish(error === null ? null : Object.assign(new Error(error.message), error), typeof stdout === "string" && options.encoding === "utf8" ? stdout : Buffer.from(stdout as Uint8Array), stderr),
  );
  w.ref();
  // This thread's environment now: the worker's own is a copy from when it started.
  w.postMessage({ id, file, args: [...args], options: { ...options, env: { ...(options.env ?? process.env) } }, input } satisfies Asked);
}

/** `execFile` with its input; the one place both threads start a process. Its process id, when it started. */
export function startProcess({ file, args, options, input }: Asked, done: (error: ProcessError | null, stdout: string | Buffer, stderr: string) => void): number | undefined {
  const child = execFile(file, [...args], options as ProcessOptions & { encoding: "buffer" }, (error, stdout, stderr) => done(error as ProcessError | null, stdout, String(stderr)));
  if (input !== undefined) {
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
  }
  return child.pid;
}
