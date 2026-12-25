// Asynchronous Git for the board's reads: the server keeps answering requests while `git` runs. The
// synchronous readers stay for the CLI commands.
import { execFile, spawn, spawnSync, type SpawnSyncReturns } from "node:child_process";
import { traceEnd, traceProcess } from "./processtrace.js";

export interface GitOut {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  /** Killed at its time limit. */
  readonly timedOut?: boolean;
}

/**
 * Given to every `git` braid starts: it never starts an fsmonitor daemon, even where a repository sets
 * `core.fsmonitor=true` (one daemon per worktree otherwise).
 */
const NO_FSMONITOR = ["-c", "core.fsmonitor=false"] as const;
/**
 * The settings every `git` command of braid runs with: paths unquoted, no fsmonitor daemon (0088/A), and no automatic maintenance (a fetch or
 * push otherwise starts `maintenance run --auto` and `commit-graph write`, 0097/C). The user's own `git` commands still maintain the repository.
 */
const FLAGS = ["-c", "core.quotePath=false", ...NO_FSMONITOR, "-c", "maintenance.auto=false"] as const;
const CAT_BATCH: readonly string[] = ["git", ...NO_FSMONITOR, "cat-file", "--batch"];

/**
 * `env` plus `core.fsmonitor=false` for the `git` run by a command braid starts (a gate, `gh`), appended after
 * the `GIT_CONFIG_*` entries already there. A count Git itself would reject is left as it is.
 */
export function noFsmonitorEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const count = Number(env["GIT_CONFIG_COUNT"] ?? "");
  if (!Number.isInteger(count) || count < 0) {
    return { ...env };
  }
  return { ...env, GIT_CONFIG_COUNT: String(count + 1), [`GIT_CONFIG_KEY_${count}`]: "core.fsmonitor", [`GIT_CONFIG_VALUE_${count}`]: "false" };
}

type Spy = (args: readonly string[], sync?: boolean, argv?: readonly string[]) => void;

/** Told of every `git` process started here (its arguments, and as `argv` all that `git` gets), for tests. */
let spy: Spy | undefined;

/** Sets or clears the observer of the processes started here, for tests. */
export function spyOnGit(observer: Spy | undefined): void {
  spy = observer;
}

/** Held before every asynchronous `git` process starts, for tests: a slow git without a slow machine. */
let before: ((args: readonly string[]) => Promise<void> | void) | undefined;

/** Sets or clears the test hook awaited before each asynchronous `git` process starts. */
export function delayGit(hook: ((args: readonly string[]) => Promise<void> | void) | undefined): void {
  before = hook;
}

/** The `git` commands that change no ref and no file a reader of refs or trees would see. Any other command counts as a write. */
const READ_ONLY = new Set(["rev-parse", "for-each-ref", "ls-tree", "cat-file", "diff-tree", "log", "show", "merge-base", "rev-list", "diff", "status", "ls-files", "check-ignore", "ls-remote", "hash-object", "config"]);
let writes = 0;

/** How many `git` commands that may change refs or trees this process has started: a value read between two equal counts is still current (0152/I). */
export const gitWrites = (): number => writes;

let readRun = false;
/** Set once by the program's entry for a command that only reads: a ref read stays valid until a command that may write runs (see `gitWrites`). Tests and the board never set it. */
export function setReadRun(on = true): void {
  readRun = on;
}
export const isReadRun = (): boolean => readRun;

/** Tells the observer a synchronous `git` process starts (the synchronous readers call this), for tests. */
export function noteSyncGit(args: readonly string[], argv: readonly string[]): void {
  if (!READ_ONLY.has(args[0] ?? "")) {
    writes += 1;
  }
  traceProcess("git", args);
  spy?.(args, true, argv);
}

/** The output limit of every git reader: Node's 1 MB default fails on a large repository's listings (0147): `gitSync` uses this unless a caller passes its own `maxBuffer`. */
export const GIT_MAX_BUFFER = 256 * 1024 * 1024;

/** Options of `gitSync`; the rest (`FLAGS`, `windowsHide`, UTF-8 text) is the same for every caller. */
export interface GitSyncOptions {
  readonly input?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly timeout?: number;
  readonly maxBuffer?: number;
}

/** The time limit `withGitLimit` gives the synchronous git calls made inside it, and the first of them that ran out of it. */
let limit: { readonly ms: number; late: string | null } | null = null;

/**
 * Runs `fn` with a time limit on every synchronous git call in it, those of the readers it uses too (a call's own limit wins). `late` names the
 * first call that ran out of time: many readers take a failed git for "not there", which a caller that deletes must not (the artifact prune, 0088/H).
 */
export function withGitLimit<T>(ms: number, fn: (late: () => string | null) => T): T {
  const outer = limit;
  const own: NonNullable<typeof limit> = { ms, late: null };
  limit = own;
  try {
    return fn(() => own.late);
  } finally {
    limit = outer;
  }
}

/** `withGitLimit` for an async `fn`: the limit holds until it settles (`braid clean`, 0097/G). One run at a time in a process. */
export async function withGitLimitAsync<T>(ms: number, fn: () => Promise<T>): Promise<T> {
  const outer = limit;
  limit = { ms, late: null };
  try {
    return await fn();
  } finally {
    limit = outer;
  }
}

/** The limit of the synchronous git calls made now; undefined without one. */
export const gitLimitMs = (): number | undefined => limit?.ms;

/** How many git calls have run out of a limit in this process, and what to say of the latest. */
let lates = 0;
let latest = "";

/** Notes the count of calls that ran out of time; the function says of the latest one since then, or null. */
export function gitLateMark(): () => string | null {
  const from = lates;
  return () => (lates === from ? null : latest);
}

const timedOut = (error: Error | undefined): boolean => (error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT";

/** The git command of these arguments, past `-c <x>` and other options. */
const commandOf = (args: readonly string[]): string => args.find((a, i) => !a.startsWith("-") && args[i - 1] !== "-c") ?? "";

/** For tests: how long a process that stands in for this git call sleeps, so a call can be slow or hang without a slow machine. Undefined: the real git. */
let fake: ((args: readonly string[]) => number | undefined) | undefined;

/** Sets or clears the test hook that replaces synchronous git calls with a sleeping process. */
export function fakeGitForTest(hook: ((args: readonly string[]) => number | undefined) | undefined): void {
  fake = hook;
}

const noteLate = (args: readonly string[], r: SpawnSyncReturns<unknown>, own: number | undefined): void => {
  if (limit === null || !timedOut(r.error)) {
    return;
  }
  limit.late ??= `git ${args[0] ?? ""}`;
  // A call with a limit of its own names it where it is made.
  if (own === undefined) {
    lates += 1;
    latest = `git ${commandOf(args)} didn't finish within ${limit.ms / 1000} s`;
    (r.error as Error).message = latest;
    r.stderr = latest;
  }
};

/** The one synchronous `git` runner: runs `git` in `root`, reports it to `spyOnGit`, never throws (a failed start is `status` null). */
export function gitSync(root: string, args: readonly string[], options: GitSyncOptions = {}): SpawnSyncReturns<string> {
  const argv = [...FLAGS, ...args];
  const timeout = options.timeout ?? limit?.ms;
  noteSyncGit(args, argv);
  const sleep = fake?.(args);
  const [file, run] = sleep === undefined ? ["git", argv] : [process.execPath, ["-e", `setTimeout(() => {}, ${sleep})`]];
  const r = spawnSync(file as string, run as string[], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: options.maxBuffer ?? GIT_MAX_BUFFER,
    ...(timeout === undefined ? {} : { timeout }),
    ...(options.input === undefined ? {} : { input: options.input }),
    ...(options.env === undefined ? {} : { env: { ...process.env, ...options.env } }),
  });
  traceEnd("git", args);
  noteLate(args, r, options.timeout);
  return r;
}

/** How long `git cat-file --batch` may run before it is killed. */
export const BATCH_TIMEOUT_MS = 60_000;

/** How many `git` processes this file runs at once. Starting a process blocks the event loop for the call itself (on Windows a CreateProcess of 100 to 300 ms on a busy machine), so a read that starts a hundred at once, as the board's refresh does, stops the whole board for the sum of them: 15 s in one stall measured on a loaded machine (0141). A few at a time lets the loop answer requests in between. */
export const MAX_GIT_AT_ONCE = 4;
let gitRunning = 0;
const gitWaiting: (() => void)[] = [];

/** How many `git` processes this file has running now (tests). */
export const gitInFlight = (): number => gitRunning;

async function inTurn<T>(run: () => Promise<T>): Promise<T> {
  if (gitRunning >= MAX_GIT_AT_ONCE) {
    await new Promise<void>((resume) => gitWaiting.push(resume));
  }
  gitRunning += 1;
  try {
    return await run();
  } finally {
    gitRunning -= 1;
    gitWaiting.shift()?.();
  }
}

/** Runs `git` in `root` without blocking; never rejects. `input` goes to its standard input. */
export function gitAsync(root: string, args: readonly string[], env?: NodeJS.ProcessEnv, input?: string, timeout = 60_000): Promise<GitOut> {
  if (!READ_ONLY.has(args[0] ?? "")) {
    writes += 1;
  }
  traceProcess("git", args);
  const argv = [...FLAGS, ...args];
  spy?.(args, false, argv);
  return Promise.resolve(before?.(args)).then(() =>
    inTurn(
      () =>
        new Promise<GitOut>((done) => {
          const child = execFile(
            "git",
            argv,
            { cwd: root, encoding: "utf8", maxBuffer: GIT_MAX_BUFFER, timeout, windowsHide: true, ...(env === undefined ? {} : { env: { ...process.env, ...env } }) },
            (error, stdout, stderr) => {
              const code = error === null ? 0 : typeof (error as { code?: unknown }).code === "number" ? (error as { code: number }).code : null;
              done({ status: code, stdout, stderr, ...(error?.killed === true ? { timedOut: true } : {}) });
            },
          );
          if (input !== undefined) {
            child.stdin?.on("error", () => {});
            child.stdin?.end(input);
          }
        }),
    ),
  );
}

/**
 * The texts of these objects (`<commit>:<path>` or a blob id), read through one `git cat-file --batch`
 * process; null for one that is missing or when git can't start. After `timeoutMs` a hung git is killed and the
 * promise rejects, so the board read that waited for it ends with an error.
 */
export function catBatch(root: string, specs: readonly string[], timeoutMs: number = BATCH_TIMEOUT_MS, command: readonly string[] = CAT_BATCH): Promise<(string | null)[]> {
  return catBatchChecked(root, specs, timeoutMs, command).then((texts) => texts ?? specs.map(() => null));
}

/** `catBatch` that tells a git that failed (spawn error, non-zero exit) from a missing object: null for the whole read then. */
export function catBatchChecked(root: string, specs: readonly string[], timeoutMs: number = BATCH_TIMEOUT_MS, command: readonly string[] = CAT_BATCH): Promise<(string | null)[] | null> {
  if (specs.length === 0) {
    return Promise.resolve([]);
  }
  traceProcess("git", ["cat-file", "--batch"]);
  spy?.(["cat-file", "--batch"], false, command.slice(1));
  return Promise.resolve(before?.(["cat-file", "--batch"])).then(() => catBatchRun(root, specs, timeoutMs, command));
}

function catBatchRun(root: string, specs: readonly string[], timeoutMs: number, command: readonly string[]): Promise<(string | null)[] | null> {
  return new Promise((done, reject) => {
    let failed = false;
    const child = spawn(command[0] ?? "git", command.slice(1), { cwd: root, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    // A hung git ends the read with an error (the board shows it) instead of waiting forever.
    const timer = setTimeout(() => {
      failed = true;
      child.kill();
      reject(new Error(`git cat-file --batch timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.stdin.on("error", () => {});
    child.on("error", () => {
      clearTimeout(timer);
      done(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!failed) {
        done(code === 0 ? parseBatch(Buffer.concat(chunks), specs.length) : null);
      }
    });
    child.stdin.end(`${specs.join("\n")}\n`);
  });
}

/** The `git cat-file --batch` output for `count` requests: each object's text when it is a blob, else null. */
function parseBatch(all: Buffer, count: number): (string | null)[] {
  const out: (string | null)[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    const eol = all.indexOf(0x0a, at);
    if (eol < 0) {
      out.push(null);
      continue;
    }
    const header = all.toString("utf8", at, eol);
    const m = /^\w+ (\w+) (\d+)$/.exec(header);
    if (m === null) {
      out.push(null);
      at = eol + 1;
      continue;
    }
    const size = Number(m[2]);
    out.push(m[1] === "blob" ? all.toString("utf8", eol + 1, eol + 1 + size) : null);
    at = eol + 1 + size + 1;
  }
  return out;
}

/**
 * `catBatch` for the synchronous readers of the CLI commands: the same texts through one `git cat-file --batch`
 * process, null for each when git fails or times out.
 */
export function catBatchSync(root: string, specs: readonly string[], timeoutMs: number = BATCH_TIMEOUT_MS, command: readonly string[] = CAT_BATCH): (string | null)[] {
  return catBatchSyncChecked(root, specs, timeoutMs, command) ?? specs.map(() => null);
}

/** `catBatchSync` that tells a git that failed or timed out from a missing object: null for the whole read then. */
export function catBatchSyncChecked(root: string, specs: readonly string[], timeoutMs: number = BATCH_TIMEOUT_MS, command: readonly string[] = CAT_BATCH): (string | null)[] | null {
  if (specs.length === 0) {
    return [];
  }
  noteSyncGit(["cat-file", "--batch"], command.slice(1));
  const r = spawnSync(command[0] ?? "git", command.slice(1), {
    cwd: root,
    input: `${specs.join("\n")}\n`,
    maxBuffer: GIT_MAX_BUFFER,
    timeout: timeoutMs,
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  noteLate(["cat-file"], r, timeoutMs);
  return r.status !== 0 || r.stdout === null ? null : parseBatch(r.stdout, specs.length);
}
