// What T3 knows about the agents: one `t3 thread list --json` per refresh, plus `show --json` for
// each running thread and each recorded review thread not seen finished lately; an idle thread is placed by its worker title. An agent of an item is a
// running thread whose worktree braid created for it (`braid start`, the worker), or a running thread recorded with `braid review`
// (the reviewer, a coordinator's subagent, which `thread list` doesn't show); any other thread, a coordinator's included, is not an
// agent of any item.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { childRole, dropEndedChecks, loadReviews, type ReviewRecord } from "../braids/reviews.js";
import type { NoticeCheck } from "./notices.js";
import { callFailure, CALL_TIMEOUT_MS, notInstalled, SLOW_CALL_TIMEOUT_MS, T3_MISSING } from "./timeout.js";
import { onPath } from "../onpath.js";
import { mainCheckout as baseMainCheckout } from "../braids/repo.js";
import { parseSteeringTitle, parseThreadTitle, titleRepoName } from "../braids/title.js";
import { itemOfFolder, normPath, repoNameOf } from "../braids/worktrees.js";
import { agentsDir } from "../braids/worktree-folders.js";

export interface T3Thread {
  readonly id: string;
  /** `worker` in the item's own worktree or a running worker child recorded by `braid launch`, `researcher` for a recorded research child, `reviewer` for any other running thread recorded with `braid review`. */
  readonly role: "worker" | "reviewer" | "researcher";
  /** Questions and approvals the agent waits on. */
  readonly pending: number;
  /** The T3 link to open (T3's own `link`, also for a recorded subagent); null when T3 gave none. */
  readonly link: string | null;
  /** The thread's title, when T3 lists one. */
  readonly title?: string | undefined;
  /** The provider instance it runs on (`Claude_Everix`), as T3 lists it; null or absent when T3 doesn't say. The limits view and the steering targets read it. */
  readonly provider?: string | null | undefined;
}

/** A thread's turn under way: T3's active run, when the read says when it began, and what it waits on. */
export interface Turn {
  readonly run: string;
  /** When the run began (ISO); only the signed-in MCP read says it. */
  readonly startedAt: string | null;
  readonly pending: number;
  readonly link: string | null;
  /** When the thread last did something T3 shows: a message, or a call begun or ended (ISO). Absent: T3 doesn't say. */
  readonly activeAt?: string;
}

/** One question a thread waits on, as T3's `t3_pending_request` gives it (signed in only). */
export interface PendingQuestion {
  readonly id: string;
  readonly text: string;
}

/** A thread of an item or braid that waits on the user in T3 (0086/K): a permission prompt or a question. */
export interface T3Waiting {
  readonly thread: string;
  /** The item (`0086/K`), or the braid number for its coordinator. */
  readonly item: string;
  readonly role: "worker" | "reviewer" | "researcher" | "coordinator";
  /** T3's `pendingRequestCount`: approvals and questions together. */
  readonly pending: number;
  /** Signed in: the questions T3 lists (it lists no approvals, so the rest of `pending` are approvals). Null signed out: the two can't be told apart. */
  readonly questions: readonly PendingQuestion[] | null;
  readonly link: string | null;
}

export type T3State =
  | { readonly state: "ok" }
  | { readonly state: "unavailable"; readonly reason: string };

/** A coordinator thread of a braid: its title reads `<emoji> <repo> <number> coordinator: <title>`. */
export interface T3Coordinator {
  readonly id: string;
  readonly link: string | null;
  /** The provider instance and model the thread runs on, as T3 lists them. */
  readonly provider: string | null;
  readonly model: string | null;
}

/** A recorded thread as T3 answered for it by id while its thread list didn't finish (0097/K); `status` null: no answer. */
export interface T3AskedById {
  readonly id: string;
  readonly role: T3Thread["role"];
  readonly status: string | null;
}

export interface T3 {
  readonly status: T3State;
  /** With `status` unavailable: the recorded threads asked by id, by item key. No lane reads them. */
  readonly byId?: ReadonlyMap<string, readonly T3AskedById[]>;
  /** Running coordinator threads per braid number (`0006`). */
  readonly coordinators?: ReadonlyMap<string, T3Coordinator>;
  /** Running agents per item key (`0006` or `0006/A`). */
  readonly threads: ReadonlyMap<string, readonly T3Thread[]>;
  /**
   * Worker threads of an item that are not running and not archived (a worker waiting for CI), newest
   * first, per item key. They are no agents (no lane reads them); the board only opens them.
   */
  readonly idle?: ReadonlyMap<string, readonly T3Thread[]>;
  /** The newest coordinator thread per braid number that is not running and not archived. */
  readonly idleCoordinators?: ReadonlyMap<string, T3Coordinator>;
  /** Running threads on a branch `coordinator/idea-<idea id>` (or its `-2`, `-3`), by branch: coordinators planning an idea. */
  readonly ideaThreads?: ReadonlyMap<string, T3Coordinator>;
  /** The status of every thread `thread list` named, by id exactly as T3 gives it (ids are case-sensitive; `archived` for an archived one, `running` for one that works in the background: `working`). A thread absent from it is unknown to T3. */
  readonly states?: ReadonlyMap<string, string>;
  /** The T3 link of every thread `thread list` named, by id: where a request addressed by a thread id (the PM's) opens. */
  readonly links?: ReadonlyMap<string, string>;
  /** The provider instance of every thread `thread list` named that says one, by id: the steering targets read a PM thread's here (0064). */
  readonly providers?: ReadonlyMap<string, string>;
  /** T3's item count (`itemCount`) of every listed thread that gives one, by id: the size valve reads the coordinator and PM threads' here (src/board/valve.ts). */
  readonly sizes?: ReadonlyMap<string, number>;
  /** When T3 last changed each thread it said a time for (ms), by id: about when its last run ended (src/pace/taken.ts). An archived thread is left out. Absent: none known. */
  readonly lastRuns?: ReadonlyMap<string, number>;
  /** What each running PM checker thread of this repository checks: the text after `🧭 <repo> pm check: `. A programme whose checker runs is running. */
  readonly pmChecks?: readonly string[];
  /** The turns under way by thread id: every running thread read that T3 names an active run for. Absent: none known. */
  readonly turns?: ReadonlyMap<string, Turn>;
  /** The threads of items and coordinators that wait on the user in T3 (`pending` above 0), by thread id (0086/K). Absent: T3 wasn't read so. */
  readonly waiting?: ReadonlyMap<string, T3Waiting>;
  /**
   * Threads whose read failed in this snapshot (`thread show` or `t3_thread_read` failed, or, signed in, their pending
   * questions couldn't be read): what they wait on is unknown, so their T3 requests stay as they are (0086/K). Absent when none.
   */
  readonly unread?: ReadonlySet<string>;
  /** The braids with a recorded thread this process hasn't asked T3 about yet (`firstShows`): what runs of them isn't known, so read them through `t3For`. Absent when none. */
  readonly unasked?: ReadonlySet<string>;
  /**
   * The braids with a recorded thread this read didn't ask T3 about because T3 said lately that it doesn't have it. Cards go by that; a hold, a limit
   * pause, a release or a Go doesn't (`sureOf`). Absent when none, and in every read but the running board's.
   */
  readonly remembered?: ReadonlySet<string>;
  /**
   * Threads this read needed T3's word on and got none (`thread show` refused, killed or unreadable): whether an agent runs there, or where, isn't
   * known, so a command says so (`t3Note`) and never reads them as "nothing runs" (0097/J). T3 saying it has no such thread is an answer, unless its own list
   * says that the thread is live (`disputed`). Absent when none.
   */
  readonly unanswered?: readonly string[];
  /** The threads of `unanswered` this command didn't ask about, its limit on `t3` processes being used up (0097/P). Absent when none. */
  readonly notAsked?: readonly string[];
  /** For `braid clean` (0097/G): the threads of `unanswered` the signed-in read's budget ran out before, and what its `t3_thread_read`s answered. */
  readonly notReached?: readonly string[];
  readonly answers?: ReadonlyMap<string, Where | null>;
  /** Those of `unanswered` whose list row says they work or are live, while T3's own read says it has no such thread: one of the two is wrong (0088/R). Absent when none. */
  readonly disputed?: ReadonlySet<string>;
  /**
   * The checkout and branch of every running thread read, braid's or not: `braid clean` leaves them alone. For a listed thread that T3 didn't show
   * they are its list row's, and `titled` is the item its title names, in any role (absent: none), so `braid drop` can tell where it may belong.
   */
  readonly occupied?: readonly { readonly id: string; readonly folder: string | null; readonly branch: string | null; readonly titled?: string }[];
}

export const IDEA_BRANCH = "coordinator/idea-";

/** The running coordinator planning this idea (a thread on `coordinator/idea-<id>` or its `-2`, `-3`), or null. */
export function ideaPlanning(t3: T3, ideaId: string): T3Coordinator | null {
  const base = `${IDEA_BRANCH}${ideaId}`;
  for (const [branch, c] of t3.ideaThreads ?? []) {
    if (branch === base || (branch.startsWith(`${base}-`) && /^\d+$/.test(branch.slice(base.length + 1)))) {
      return c;
    }
  }
  return null;
}

/** `t3` as it stands for braid `number`: unread while one of its recorded threads hasn't been asked about, so nothing takes that thread for one that doesn't run. */
export const t3For = (t3: T3, number: string): T3 => (t3.unasked?.has(number) === true && t3.status.state === "ok" ? { ...t3, status: { state: "unavailable", reason: `T3 hasn't been asked about every thread of ${number} yet` } } : t3);

export const NO_T3: T3 = { status: { state: "unavailable", reason: "T3 was not read" }, threads: new Map() };

export interface T3Result {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly error?: Error | undefined;
  /** Set by the notice gate (src/board/notices.ts): the send waits for its thread's window and is asked for again; not a failure. */
  readonly queued?: boolean;
}

/** What a call may be told besides its arguments, each by name (0097/I): none can be passed for another. */
export interface T3CallOptions {
  /** Aborting it stops the call. */
  readonly signal?: AbortSignal | undefined;
  /** The notice gate (src/board/notices.ts) calls it right after a queued send went out; a runner that sends at once ignores it. */
  readonly sent?: (() => Promise<void>) | undefined;
  /** What a notice is about (a request's code): in a waiting message of the notice gate, a newer one replaces it (0196/A). */
  readonly about?: string | undefined;
  /** What the notice gate asks right before it sends (0194/B); a runner that sends at once ignores it. */
  readonly check?: NoticeCheck | undefined;
}

/** Runs `t3` with these arguments in `root`, with `input` on its standard input when given; replaced in tests. */
export type T3Runner = (root: string, args: readonly string[], input?: string, options?: T3CallOptions) => Promise<T3Result>;

/** What a call that was cancelled, or that never started because its read was, gives back: no answer. */
export const CANCELLED: T3Result = { status: null, stdout: "", stderr: "", error: Object.assign(new Error("cancelled"), { code: "ABORT_ERR" }) };

function t3Command(): string {
  const home = join(homedir(), ".t3", "bin", process.platform === "win32" ? "t3.cmd" : "t3");
  return existsSync(home) ? home : "t3";
}

/** Whether there is a `t3` to run: the one in `~/.t3/bin`, else one on PATH. */
export const t3Installed = (env: NodeJS.ProcessEnv = process.env): boolean => t3Command() !== "t3" || onPath("t3", env);

/** How to start `t3` with these arguments. A .cmd file can only run through cmd.exe on Windows; the arguments are fixed words and ids. */
export function t3Invocation(args: readonly string[]): { file: string; args: string[]; verbatim: boolean } {
  const command = t3Command();
  if (process.platform !== "win32") {
    return { file: command, args: [...args], verbatim: false };
  }
  const quote = (s: string) => (/[^\w./:=@\\-]/.test(s) ? `"${s}"` : s);
  return { file: "cmd.exe", args: ["/d", "/s", "/c", `"${[command, ...args].map(quote).join(" ")}"`], verbatim: true };
}

/** `t3` run with a call timeout of `timeoutMs`. */
export const t3RunnerWith = (timeoutMs: number): T3Runner => (root, args, input, options) =>
  new Promise((done) => {
    const signal = options?.signal;
    if (signal?.aborted === true) {
      done(CANCELLED);
      return;
    }
    const call = t3Invocation(args);
    const child = execFile(
      call.file,
      call.args,
      { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs, windowsHide: true, windowsVerbatimArguments: call.verbatim, ...(signal === undefined ? {} : { signal }) },
      (error, stdout, stderr) => {
        const code = error !== null && typeof (error as { code?: unknown }).code === "number" ? (error as { code: number }).code : error === null ? 0 : null;
        // cmd.exe ran and found no `t3`: the same as a command that could not start elsewhere.
        const absent = process.platform === "win32" && code !== 0 && code !== null && !t3Installed();
        const failed = absent ? Object.assign(new Error("spawn t3 ENOENT"), { code: "ENOENT" }) : error !== null && code === null ? error : undefined;
        done({ status: absent ? null : code, stdout, stderr, error: failed });
      },
    );
    child.stdin?.on("error", () => {});
    child.stdin?.end(input ?? "");
  });

export const runT3: T3Runner = t3RunnerWith(CALL_TIMEOUT_MS);

/** For the commands that decide on a running agent (`accept`, `next`, `start`): `thread list` of a project with many threads can take a minute or more. */
export const runT3Slow: T3Runner = t3RunnerWith(SLOW_CALL_TIMEOUT_MS);

/** The `t3` processes a command starts at most once its signed-in read has failed (0097/P): a burst of them can set off virus protection. */
export const T3_PROCESSES = 20;

/** How many `t3` processes may still start; `left` is null, no limit, until a signed-in read failed (`readSnapshot` sets it). */
export interface T3Budget {
  left: number | null;
}

/** What a read past the limit gives back: no process started, so no answer. */
export const NOT_ASKED: T3Result = { status: null, stdout: "", stderr: "", error: new Error("not asked: the limit on t3 processes") };

/** `run` with the `thread list` and `thread show` calls counted against `budget`. It goes where the process starts: under a cache, not over it. */
export const budgetedT3 = (run: T3Runner, budget: T3Budget): T3Runner => (root, args, input, options) => {
  if (budget.left !== null && input === undefined && args[0] === "thread") {
    if (budget.left <= 0) {
      return Promise.resolve(NOT_ASKED);
    }
    budget.left -= 1;
  }
  return run(root, args, input, options);
};

/** `n` threads left unasked, and why. */
export const notAskedWords = (n: number): string => `T3 wasn't asked about ${n === 1 ? "1 thread" : `${n} threads`} (after a failed signed-in read a command starts at most ${T3_PROCESSES} t3 processes)`;

export type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

const norm = (p: string): string => resolve(p).replaceAll("\\", "/").toLowerCase();

/** The main checkout, which T3 knows as the project; `root` itself when it is not in a repository. Cached per root. */
export function mainCheckout(root: string): string {
  try {
    return baseMainCheckout(root);
  } catch {
    return root;
  }
}

/** What `t3 thread show <id> --json` says of a thread. */
export interface Where {
  readonly status: string | null;
  readonly worktreePath: string | null;
  readonly branch: string | null;
  readonly pending: number;
  /** `subagent` for a delegated task's child thread; null for a top-level thread. */
  readonly relationshipToParent: string | null;
  /** The thread that delegated a child; null when T3 gives none. */
  readonly parent: string | null;
  /** The provider instance the thread runs on. */
  readonly provider: string | null;
  /** The model the thread runs on, when T3 says. */
  readonly model?: string | null;
  /** T3's link to the thread (`<base>/<env>/<thread>`). */
  readonly link: string | null;
  /** The latest run's error once it ended without completing; null otherwise. */
  readonly error: string | null;
  /** The run of the turn under way (`activeRunId`); null or absent between turns. */
  readonly activeRun?: string | null;
  /** When that run began (ISO), when the read says it. */
  readonly runStartedAt?: string | null;
  /** When the thread last changed (ISO), when T3 says. */
  readonly updatedAt?: string | null;
  /** The pending questions, signed in (`t3_pending_request`); null or absent signed out or when T3 didn't give them. */
  readonly questions?: readonly PendingQuestion[] | null;
  /** True when this thread's read failed (signed in: `t3_thread_read` or its pending questions); what it waits on is unknown. */
  readonly unread?: boolean;
}

/** How long after its record a recorded PM checker is read for: each run of it is a separate task the PM starts, and between runs T3 shows it `completed`, so the record stays until the thread is archived or this passes (bounds the `thread show` reads). Docs: board.md. */
export const CHECKER_CAP_MS = 24 * 60 * 60_000;

/** What a recorded PM checker's record becomes: it counts while T3 says it runs; it is dropped once T3 shows it archived or the cap since its record passed; otherwise (idle, completed between runs) it is kept, uncounted. */
export function checkerRecord(where: Where, recordedAt: string, now: Date): "counts" | "kept" | "drop" {
  if (where.status === "running") {
    return "counts";
  }
  const at = Date.parse(recordedAt);
  return where.status === "archived" || (!Number.isNaN(at) && now.getTime() - at >= CHECKER_CAP_MS) ? "drop" : "kept";
}

/** Whether a failed `t3 thread show` says T3 has no such thread ("Thread <id> is no longer available", "… was not found"): an answer, unlike any other failure. */
const NO_THREAD = /(?<!\bcalling )\bthread( \S+)? (was )?(not found|is no longer available)/i;

/** Whether T3 answered a `thread show`: it showed the thread, or said it has none. */
export function showAnswered(r: T3Result): boolean {
  if (r.error !== undefined || r.status !== 0) {
    return r.error === undefined && NO_THREAD.test(`${r.stderr} ${r.stdout}`);
  }
  try {
    JSON.parse(r.stdout);
    return true;
  } catch {
    return false;
  }
}

/** One thread as T3 shows it; null when T3 doesn't know it or can't be asked. The id reaches the runner as given. */
export async function showThread(run: T3Runner, root: string, id: string): Promise<Where | null> {
  const r = await run(root, ["thread", "show", id, "--json"]);
  if (r.error !== undefined || r.status !== 0) {
    return null;
  }
  try {
    const top = obj(JSON.parse(r.stdout));
    const t = obj(top?.["thread"]) ?? top ?? {};
    const pending = t["pendingRequestCount"];
    return {
      status: statusOf(t),
      worktreePath: str(t["worktreePath"]),
      branch: str(t["branch"]),
      pending: typeof pending === "number" ? pending : 0,
      relationshipToParent: str(t["relationshipToParent"]),
      parent: str(t["parentThreadId"]),
      provider: str(t["providerInstanceId"]),
      model: str(t["model"]),
      link: str(t["link"]),
      error: str(top?.["error"]),
      activeRun: str(t["activeRunId"]),
      runStartedAt: null,
      updatedAt: str(t["updatedAt"]),
    };
  } catch {
    return null;
  }
}

/** How often a recorded subagent seen finished is asked again. Under the board's ten-minute stall clock: a child messaged without a new record shows running before its item reads stalled. Docs: board.md. */
export const FINISHED_RECHECK_MS = 5 * 60_000;
/** The most finished records one read asks again for age alone, the longest unasked first: those seen finished together don't all come due in one read. */
export const FINISHED_RECHECKS = 6;
const FINISHED = new Set(["done", "completed", "failed", "archived"]);
/** The recorded threads seen finished, by thread id: the record's time then, when T3 was last asked and when the thread last changed (`T3.lastRuns`). Kept by the process only. */
const finished = new Map<string, { readonly at: string; readonly asked: number; readonly ran?: number }>();

/** The most records never asked about one board read asks about, newest first (d1zk): a board's first read doesn't show every record of the project at once. */
export const FIRST_SHOWS = 12;
/** The recorded threads this process asked T3 about. */
const everAsked = new Set<string>();
/** The braids `askNext` named, as `<root>\0<number>`, and until when the reads ask about their unasked and missing threads; null before the first such read. */
const wanted = new Map<string, number | null>();

/**
 * Asks T3 in the next read about every thread of this braid it wasn't asked about yet (whatever `FIRST_SHOWS` says) or said it doesn't have,
 * and in the reads of the five minutes after it. One seen finished waits for its re-check as ever: many braids are named at once (Hold all, a
 * limit pause), and a read that asked about all of their old records could take longer than a read may (`READ_TIMEOUT_MS`), each time. A hold or a limit pause waits for it, and a Go pressed again some refreshes later still finds it asked.
 */
export function askNext(root: string, number: string): void {
  wanted.set(`${root}\0${number}`, null);
}

/** The braids `askNext` named in this thread that no read has taken yet: an action run in a thread hands them to the board's (src/board/action-thread.ts). */
export function askedBraids(): string[] {
  return [...wanted].filter(([, until]) => until === null).map(([key]) => key.split("\0")[1] ?? "");
}

/** The braids of `root` that `askNext` named for this read. */
function wantedNow(root: string, now: number): ReadonlySet<string> {
  const out = new Set<string>();
  for (const [key, until] of wanted) {
    const [at, number] = key.split("\0") as [string, string];
    if (at !== root) {
      continue;
    }
    if (until !== null && until <= now) {
      wanted.delete(key);
      continue;
    }
    wanted.set(key, until ?? now + FINISHED_RECHECK_MS);
    out.add(number);
  }
  return out;
}

/**
 * Whether `t3` can say what runs of a braid to a step that stops or releases it: T3 was asked about each of its recorded threads, and none
 * is left out for a remembered "no such thread". When not, the next read asks about those, and the step waits for it.
 */
export function sureOf(t3: T3, root: string, number: string): boolean {
  if (t3.unasked?.has(number) !== true && t3.remembered?.has(number) !== true) {
    return true;
  }
  askNext(root, number);
  return false;
}

/** The threads T3 said it doesn't have, and when: asked again as the finished ones are (d1zk). Kept by the process only. */
const missing = new Map<string, number>();

/** Whether T3 said lately that it doesn't have this thread; a record written since then asks again. */
function knownMissing(id: string, records: readonly ReviewRecord[], now: number): boolean {
  const at = missing.get(id);
  return at !== undefined && now - at < FINISHED_RECHECK_MS && !records.some((r) => r.thread === id && Date.parse(r.at) > at);
}

/** `records` without the never asked ones past `most`, the oldest left for the next reads (none of a braid in `full`); `put` hears of each one left. */
function spread(records: readonly ReviewRecord[], most: number, full: ReadonlySet<string>, put: (r: ReviewRecord) => void): ReviewRecord[] {
  const fresh = records.filter((r) => !everAsked.has(r.thread)).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const later = new Set(fresh.slice(most).filter((r) => !full.has(r.id.slice(0, 4))));
  later.forEach(put);
  return records.filter((r) => !later.has(r));
}

/**
 * The records to ask T3 about now: all but those seen finished, unless the record's time moved, `thread list` shows the thread running
 * again, the re-check is due, or `always` says so.
 */
function toShow(records: readonly ReviewRecord[], states: ReadonlyMap<string, string>, now: number, always: (r: ReviewRecord) => boolean): ReviewRecord[] {
  const changed: ReviewRecord[] = [];
  const due: { readonly r: ReviewRecord; readonly asked: number }[] = [];
  for (const r of records) {
    const seen = finished.get(r.thread);
    if (seen === undefined || seen.at !== r.at || states.get(r.thread) === "running" || always(r)) {
      changed.push(r);
    } else if (now - seen.asked >= FINISHED_RECHECK_MS) {
      due.push({ r, asked: seen.asked });
    }
  }
  return [...changed, ...due.sort((a, b) => a.asked - b.asked).slice(0, FINISHED_RECHECKS).map((d) => d.r)];
}

/** When a thread as shown last changed (ms); null for an archived one, or when T3 didn't say. */
function ranAt(where: Pick<Where, "status" | "updatedAt">): number | null {
  const at = Date.parse(where.updatedAt ?? "");
  return Number.isNaN(at) || where.status?.toLowerCase() === "archived" ? null : at;
}

/**
 * Keeps or forgets what T3 said of a record. A thread T3 doesn't have is kept as a finished one. No answer (`answered` false) says nothing new:
 * a remembered one waits for its next re-check, and what was said of an older record never stands for a newer one.
 */
function remember(r: ReviewRecord, where: Where | null, now: number, answered: boolean): void {
  const seen = finished.get(r.thread);
  if (!answered) {
    if (seen !== undefined) {
      finished.set(r.thread, { ...seen, asked: now });
    }
  } else if (where === null) {
    finished.set(r.thread, { at: r.at, asked: now });
  } else if (FINISHED.has(where.status?.toLowerCase() ?? "")) {
    const ran = ranAt(where);
    finished.set(r.thread, { at: r.at, asked: now, ...(ran === null ? {} : { ran }) });
  } else {
    finished.delete(r.thread);
  }
}

/**
 * Why a checkout isn't a child's own: T3 gives its folder or branch to the thread that delegated the child too (a `shared` child).
 * Null when it doesn't, when the child has no parent, or when T3 can't show the parent.
 */
export async function parentsCheckout(run: T3Runner, root: string, parent: string | null, folder: string, branch: string | null, show: typeof showThread = showThread): Promise<string | null> {
  const p = parent === null ? null : await show(run, root, parent);
  const same = (p?.worktreePath != null && normPath(p.worktreePath) === normPath(folder)) || (branch !== null && p?.branch === branch);
  return same ? `its parent thread ${parent} has the same checkout or branch` : null;
}

/** Runs `work` over `items`, a few at a time. */
export async function pool<T, R>(items: readonly T[], work: (item: T) => Promise<R>, size = 6): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i] as T);
      }
    }),
  );
  return out;
}

export interface T3Options {
  readonly run?: T3Runner;
  /** The folder holding the worktrees braid created (`<worktrees>/<repo>`); derived from the repository when not given. */
  readonly agents?: string;
  /** The T3 project folder; the main checkout when not given. */
  readonly project?: string;
  /** The recorded review threads; read from `.braid/reviews.json` of the main checkout when not given. A promise is awaited beside T3's thread list. */
  readonly reviews?: readonly ReviewRecord[] | Promise<readonly ReviewRecord[]>;
  /** The clock for the checker cap; now when not given. */
  readonly now?: Date;
  /** The checks of the PRs the board reads (true: pending), for a thread's PR watch (0136). */
  readonly prs?: PrChecks;
  /** Read only what says whether an agent of this item runs (`SnapshotReads.only`). */
  readonly only?: Scope;
  /**
   * The item or braid the command is about, where `only` doesn't say it: the signed-in read asks by id about a recorded thread no list
   * names only when it is its own (0097/O).
   */
  readonly own?: Scope;
  /** Cancels the read: no `t3` process or MCP call starts after it aborts, and one under way is stopped. */
  readonly signal?: AbortSignal;
  /** The timeout the runner gave each call (`runT3Slow`'s), for the reason when one was killed; the default call timeout when absent. */
  readonly callMs?: number;
  /** The running board's read: at most this many records never asked about are asked in one read (`FIRST_SHOWS`), the rest in the next ones. A command asks all: it decides on what it read. */
  readonly firstShows?: number;
  /** Filled as the read goes, so a caller can name the part that didn't finish. */
  readonly tally?: T3Tally;
  /** The command's limit on `t3` processes, the one its `run` counts against (`budgetedT3`). */
  readonly budget?: T3Budget;
}

/** How far a read got: the thread list answered, and of the `thread show`s it needs how many answered (null until the list is read). */
export interface T3Tally {
  listed: boolean;
  shows: number | null;
  answered: number;
  /** The PR checks a thread's watch needs: "asking" until they are read, then "done"; absent when they were not needed. */
  checks?: "asking" | "done";
}

/** The part of a read that didn't finish, in words (the list, the PR checks, or some of the shows). */
export function unfinished(tally: T3Tally): string | null {
  if (!tally.listed) {
    return "the thread list";
  }
  if (tally.checks === "asking") {
    return "the PR checks";
  }
  const missing = (tally.shows ?? 0) - tally.answered;
  return missing > 0 ? `${missing} of ${tally.shows} thread shows` : null;
}

/** `prs` that says in `tally` when it is asked and when it has answered. */
export function tallied(prs: PrChecks | undefined, tally: T3Tally | undefined): PrChecks | undefined {
  if (prs === undefined || tally === undefined) {
    return prs;
  }
  return async () => {
    tally.checks = "asking";
    const out = await prs();
    tally.checks = "done";
    return out;
  };
}

/**
 * Reads the threads of running agents, and the idle (not running, not archived) ones the board only opens. Any failure, including T3 not running, gives
 * `unavailable` with the reason, never an error.
 */
export function readT3(root: string, options: T3Options = {}): Promise<T3> {
  return readFresh(root, options.run ?? runT3, options.agents ?? agentsDir(root), options.project ?? mainCheckout(root), options.reviews ?? loadReviews(root), options.now ?? new Date(), options);
}

/** T3's live statuses: a list filtered to these costs by the live threads only (0083). */
export const LIVE_STATUSES = ["queued", "preparing", "starting", "running", "waiting"] as const;
const LIVE: ReadonlySet<string> = new Set(LIVE_STATUSES);

/** Whether a list row says that its thread works or is about to: then "no such thread" from T3's own read is no answer (0088/R). */
export const listedLive = (t: Json): boolean => !archived(t) && (LIVE.has(str(t["status"])?.toLowerCase() ?? "") || working(t));

/** T3's statuses of a thread whose turn is under way: `running`, or `waiting` (its turn waits on a background task it awaits). */
const BUSY = new Set(["running", "waiting"]);

/** Asks for the checks of the PRs the board reads (PR number to whether its checks are pending); null when not known. */
export type PrChecks = () => Promise<ReadonlyMap<number, boolean> | null>;
/** How deep a subagent's child is followed (a child's own subagent tasks, and so on). */
const CHILD_DEPTH = 3;

/** What `working` may look up: the threads read (by id) for a subagent's child, and the checks of the PRs read (true: pending). */
export interface WorkingContext {
  readonly threads?: ReadonlyMap<string, Json>;
  /** PR number to whether its checks are pending; a PR absent from it isn't read by the board. */
  readonly prs?: ReadonlyMap<number, boolean>;
}

/** The PR number a monitor task watches ("Watching pull request #1851"), else null. */
export function watchedPr(task: Json): number | null {
  const m = task["kind"] === "monitor" ? /pull request #(\d+)/i.exec(str(task["description"]) ?? "") : null;
  return m === null ? null : Number(m[1]);
}

/** Whether a thread's pending background tasks keep it working (0136): a subagent's by its child, a PR watch by its PR's checks, any other task, or one nothing can check, always. */
function tasksWork(t: Json, ctx: WorkingContext, depth: number): boolean {
  const tasks = t["pendingBackgroundTasks"];
  if (!Array.isArray(tasks)) {
    return false;
  }
  return tasks.some((x) => {
    const task = obj(x) ?? {};
    const child = task["kind"] === "subagent" ? str(task["childThreadId"]) : null;
    const known = child === null ? undefined : ctx.threads?.get(child);
    if (known !== undefined) {
      return depth < CHILD_DEPTH && workingAt(known, ctx, depth + 1);
    }
    const pr = watchedPr(task);
    const pending = pr === null ? undefined : ctx.prs?.get(pr);
    return pending === undefined ? true : pending;
  });
}

function workingAt(t: Json, ctx: WorkingContext, depth: number): boolean {
  return BUSY.has(str(t["status"])?.toLowerCase() ?? "") || t["blockedOnThreadWait"] === true || tasksWork(t, ctx, depth);
}

/**
 * Whether a thread works: T3 says `running` or `waiting`, or it is blocked on a thread wait (`blockedOnThreadWait`), or it has background work pending
 * (`pendingBackgroundTasks`) that lives (0075/G, 0136): a subagent whose child thread works, a PR watch while that PR's checks are pending, any other task
 * (or a child or PR the board can't read) always. T3 shows such a thread `completed` or `waiting` between turns,
 * yet it is working. The one rule for "running" wherever the board decides it.
 */
export function working(t: Json, ctx: WorkingContext = {}): boolean {
  return workingAt(t, ctx, 0);
}

/** A thread's status as the board reads it: `archived` for an archived one, `running` for one that works (`working`), else T3's status. */
export function statusOf(t: Json, ctx: WorkingContext = {}): string | null {
  return archived(t) ? "archived" : working(t, ctx) ? "running" : str(t["status"]);
}

/** A thread T3 marks archived (`archived: true`, an `archivedAt` time, or the status `archived`): it gets no button. */
function archived(t: Json): boolean {
  return t["archived"] === true || (t["archivedAt"] !== undefined && t["archivedAt"] !== null) || t["status"] === "archived";
}

/** A list row as `thread show` would answer for it: for a thread that doesn't work. */
function rowWhere(t: Json): Where {
  return {
    status: statusOf(t),
    worktreePath: str(t["worktreePath"]),
    branch: str(t["branch"]),
    pending: typeof t["pendingRequestCount"] === "number" ? t["pendingRequestCount"] : 0,
    relationshipToParent: str(t["relationshipToParent"]),
    parent: str(t["parentThreadId"]),
    provider: str(t["providerInstanceId"]),
    model: str(t["model"]),
    link: str(t["link"]),
    error: null,
  };
}

async function readFresh(root: string, run: T3Runner, agents: string, project: string, records: readonly ReviewRecord[] | Promise<readonly ReviewRecord[]>, now: Date, { prs, only, own, tally, callMs, signal, firstShows, budget }: T3Options = {}): Promise<T3> {
  const call: T3Runner = (r, a, i) => (signal?.aborted === true ? Promise.resolve(CANCELLED) : run(r, a, i, { signal }));
  const down = (reason: string): T3 => ({ status: { state: "unavailable", reason }, threads: new Map() });
  const [listed, reviews] = await Promise.all([call(root, ["thread", "list", "--project", project, "--json"]), records]);
  if (listed === NOT_ASKED) {
    return down(`T3 wasn't asked again: after a failed signed-in read a command starts at most ${T3_PROCESSES} t3 processes`);
  }
  if (listed.error !== undefined) {
    return down(notInstalled(listed.error) ? T3_MISSING : callFailure("T3", "t3", listed.error, callMs));
  }
  if (listed.status !== 0) {
    const first = listed.stderr.trim().split("\n")[0] ?? "";
    return down(first === "" ? "T3 is not running" : `T3 is not running (${first})`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(listed.stdout);
  } catch {
    return down("t3 gave unreadable output");
  }
  const all = Array.isArray(raw) ? raw : (obj(raw)?.["threads"] ?? []);
  const named = (Array.isArray(all) ? all : []).map(obj).filter((t): t is Json => t !== null);
  if (tally !== undefined) {
    tally.listed = true;
  }
  const rows = new Map(named.map((t) => [str(t["threadId"]) ?? str(t["id"]), t]));
  // Under a limit (0097/P) a listed thread that neither works nor is about to is answered by its row; a row that doesn't name its pending tasks can't say so.
  const limited = budget !== undefined && budget.left !== null;
  const notAsked = new Set<string>();
  const later = new Map<string, string>();
  const unanswered = new Set<string>();
  const full = wantedNow(root, now.getTime());
  const remembered = new Set<string>();
  // Only the running board's own read goes by a remembered "no such thread"; a command decides on what it read.
  const again = (r: ReviewRecord): boolean => missing.has(r.thread) && (firstShows === undefined || full.has(r.id.slice(0, 4)));
  const live = new Set(named.filter(listedLive).map((t) => str(t["threadId"]) ?? str(t["id"])));
  const disputed = new Set<string>();
  const read = await snapshotOf({
    root,
    named,
    unanswered,
    disputed,
    show: (id) => {
      const its = reviews.filter((r) => r.thread === id);
      const row = rows.get(id);
      // A queued or starting one is asked too: T3 may say that it has no such thread (0088/R).
      if (limited && row !== undefined && Array.isArray(row["pendingBackgroundTasks"]) && !working(row) && !listedLive(row)) {
        if (tally !== undefined) {
          tally.answered += 1;
        }
        return Promise.resolve(rowWhere(row));
      }
      if (!rows.has(id) && !its.some(again) && knownMissing(id, reviews, now.getTime())) {
        its.forEach((r) => remembered.add(r.id.slice(0, 4)));
        if (tally !== undefined) {
          tally.answered += 1;
        }
        return Promise.resolve(null);
      }
      return showThread(
        async (...shown) => {
          const r = await call(...shown);
          if (r === NOT_ASKED) {
            notAsked.add(id);
          }
          if (!showAnswered(r)) {
            unanswered.add(id);
            return r;
          }
          if (r.status === 0) {
            missing.delete(id);
          } else {
            missing.set(id, now.getTime());
          }
          if (r.status !== 0 && live.has(id)) {
            disputed.add(id);
          }
          if (tally !== undefined) {
            tally.answered += 1;
          }
          return r;
        },
        root,
        id,
      );
    },
    ...(only === undefined ? {} : { only }),
    ...(limited ? { rationed: { mine: only ?? own } } : {}),
    ...(tally === undefined
      ? {}
      : {
          planned: (shows: number) => {
            tally.shows = shows;
          },
        }),
    ask: (records, states) => {
      const asked = toShow(records, states, now.getTime(), again);
      const showing = new Set(asked);
      records.filter((r) => !showing.has(r) && missing.has(r.thread)).forEach((r) => remembered.add(r.id.slice(0, 4)));
      const chosen = firstShows === undefined ? asked : spread(asked, firstShows, full, (r) => void later.set(r.thread, r.id.slice(0, 4)));
      chosen.forEach((r) => everAsked.add(r.thread));
      return chosen;
    },
    seen: (r, where) => remember(r, where, now.getTime(), !unanswered.has(r.thread)),
    agents,
    reviews,
    now,
    ...(prs === undefined ? {} : { prs: tallied(prs, tally) as PrChecks }),
  });
  // A record left for a later read is unknown, not gone: what its thread waits on stays as it is (`unread`), and what runs of its braid isn't known (`unasked`).
  // One seen finished isn't asked again in each read: what it last said of its time stays.
  const kept = reviews.flatMap((r) => {
    const ran = finished.get(r.thread)?.ran;
    return ran === undefined ? [] : [[r.thread, ran] as const];
  });
  const lastRuns = kept.length === 0 ? {} : { lastRuns: new Map([...kept, ...(read.lastRuns ?? [])]) };
  const said = { ...read, ...lastRuns, ...(remembered.size === 0 ? {} : { remembered }) };
  if (notAsked.size > 0) {
    // What runs of a braid isn't known while one of its threads wasn't asked about: its records', and a running row's by its title or folder.
    const braids = new Set(reviews.filter((r) => notAsked.has(r.thread)).map((r) => r.id.slice(0, 4)));
    const mine = only ?? own;
    for (const id of notAsked) {
      const row = rows.get(id);
      const key = row === undefined ? undefined : (itemAt(agents, str(row["worktreePath"]))?.key ?? parseThreadTitle(str(row["title"]) ?? "")?.id);
      if (key !== undefined) {
        braids.add(key.slice(0, 4));
      } else if (row !== undefined && mine !== undefined && working(row) && !reviews.some((r) => r.thread === id)) {
        // A running thread nothing places may be the command's own item's.
        braids.add((typeof mine === "string" ? mine : mine.braid).slice(0, 4));
      }
    }
    return { ...said, unasked: braids, notAsked: [...notAsked].sort() };
  }
  return later.size === 0 ? said : { ...said, unread: new Set([...(read.unread ?? []), ...later.keys()]), unasked: new Set(later.values()) };
}

/** What a read (the CLI's or the MCP one, src/board/t3-mcp.ts) gives the one assembly of the snapshot. */
export interface SnapshotReads {
  readonly root: string;
  /** The threads of the project, newest first, as `thread list` gives them (subagents left out). */
  readonly named: readonly Json[];
  /** One thread as `thread show` gives it; null when it isn't known. */
  show(id: string): Promise<Where | null>;
  /** The threads `show` got no answer for, filled as it goes (`T3.unanswered`); absent when the reader has none (it fails as a whole). */
  readonly unanswered?: ReadonlySet<string>;
  /** The threads a list row says are live (`listedLive`) and `show` said T3 doesn't have, filled as it goes (`T3.disputed`). */
  readonly disputed?: ReadonlySet<string>;
  /** The recorded reviewers to ask about now. */
  ask(records: readonly ReviewRecord[], states: ReadonlyMap<string, string>): readonly ReviewRecord[];
  /** What was said of a record asked about. */
  seen(record: ReviewRecord, where: Where | null): void;
  readonly agents: string;
  readonly reviews: readonly ReviewRecord[];
  readonly now: Date;
  /** The checks of the PRs the board reads (true: pending), asked only when a thread has a PR watch pending; absent or null: none known. */
  readonly prs?: PrChecks;
  /**
   * Only what says whether an agent of this item runs: `thread show` for the running threads not titled for another item or as a steering thread
   * (a list row has no checkout, so any other may work in the item's) and for the item's own records. For a braid and its strands a running thread
   * titled for another braid is shown too, unless its row says it works elsewhere: it may be in their checkout (0097/J). The rest of the snapshot is partial.
   */
  readonly only?: Scope;
  /**
   * The reader may not be able to ask about every thread (0097/P): the threads of `mine` are asked first, then the running ones, then the
   * newest records, and each thread once.
   */
  readonly rationed?: { readonly mine: Scope | undefined };
  /** Told how many `thread show`s the read needs, once the list is read. */
  planned?(shows: number): void;
  /** Other threads T3 shows live (a subagent's child isn't in `named`), by id, for a subagent task's child. */
  readonly known?: ReadonlyMap<string, Json>;
}

/** What a read is limited to: one item's key (`0006`, `0006/A`), or a braid and all its strands. */
export type Scope = string | { readonly braid: string };

/** Whether the item `id` is inside `scope`. */
export function inScope(scope: Scope, id: string): boolean {
  return typeof scope === "string" ? id === scope : id === scope.braid || id.startsWith(`${scope.braid}/`);
}

/** The item whose worker's worktree `path` is: a folder directly inside `agents` (the braid worktree folder) named for the item; null for any other, a leftover `-review` checkout included. */
export function itemAt(agents: string, path: string | null): { readonly key: string } | null {
  const mine = norm(agents);
  const folder = path === null ? null : norm(path);
  return path !== null && folder !== null && folder.startsWith(`${mine}/`) && !folder.slice(mine.length + 1).includes("/") ? itemOfFolder(basename(resolve(path))) : null;
}

/** The snapshot the lanes read, from the listed threads and what each is asked. */
export async function snapshotOf(reads: SnapshotReads): Promise<T3> {
  const { root, named, agents, reviews, now } = reads;
  const byId = new Map<string, Json>(reads.known ?? []);
  for (const t of named) {
    const id = str(t["threadId"]) ?? str(t["id"]);
    if (id !== null) {
      byId.set(id, t);
    }
  }
  const watching = named.some((t) => Array.isArray(t["pendingBackgroundTasks"]) && t["pendingBackgroundTasks"].some((x) => obj(x) !== null && watchedPr(obj(x) as Json) !== null));
  const checks = watching && reads.prs !== undefined ? await reads.prs().catch(() => null) : null;
  const ctx: WorkingContext = { threads: byId, ...(checks === null ? {} : { prs: checks }) };
  const states = new Map<string, string>();
  const links = new Map<string, string>();
  const providers = new Map<string, string>();
  const sizes = new Map<string, number>();
  for (const t of named) {
    const id = str(t["threadId"]) ?? str(t["id"]);
    if (id !== null) {
      const items = t["itemCount"];
      if (typeof items === "number" && Number.isFinite(items)) {
        sizes.set(id, items);
      }
      const link = str(t["link"]);
      if (link !== null) {
        links.set(id, link);
      }
      states.set(id, (statusOf(t, ctx) ?? "unknown").toLowerCase());
      const provider = str(t["providerInstanceId"]);
      if (provider !== null) {
        providers.set(id, provider);
      }
    }
  }
  const wanted = named
    .filter((t) => !archived(t))
    .map((t) => ({ t, id: str(t["threadId"]) ?? str(t["id"]) }))
    .filter((x): x is { t: Json; id: string } => x.id !== null)
    .map((x) => ({ ...x, running: working(x.t, ctx) }));

  const turns = new Map<string, Turn>();
  const turnOf = (id: string, where: Where | null, link: string | null): void => {
    if (where?.activeRun != null) {
      turns.set(id, { run: where.activeRun, startedAt: where.runStartedAt ?? null, pending: where.pending, link: where.link ?? link, ...(where.updatedAt == null ? {} : { activeAt: where.updatedAt }) });
    }
  };
  const ownerOf = (path: string | null) => itemAt(agents, path);
  const repos = new Set([titleRepoName(root), repoNameOf(root) ?? basename(root)]);
  // The title of a braid thread of this repository (`<emoji> <repo> <id> <role>: <title>`); other titles are no braid thread's.
  const titled = (t: Json) => {
    const p = parseThreadTitle(str(t["title"]) ?? "");
    return p !== null && repos.has(p.repo) ? p : null;
  };
  const ideaThreads = new Map<string, T3Coordinator>();
  /** What `show` said of each thread shown, for the threads that wait on the user. */
  const shown = new Map<string, Where>();
  /** The threads whose read failed (a failed `show`, or one that says so): their T3 requests are kept as they are. */
  const unread = new Set<string>();
  const note = (id: string, where: Where | null): void => {
    if (where === null || where.unread === true) {
      unread.add(id);
    }
  };
  const occupied: { id: string; folder: string | null; branch: string | null; titled?: string }[] = [];
  const { only } = reads;
  const elsewhere = (t: Json, running: boolean): boolean => {
    if (only === undefined) {
      return false;
    }
    const p = titled(t);
    if (parseSteeringTitle(str(t["title"]) ?? "") !== null) {
      return true;
    }
    if (p === null || inScope(only, p.id)) {
      return false;
    }
    // `accept` (one item) goes by the title alone (D0175.1); a braid's read looks where the thread works.
    const folder = str(t["worktreePath"]);
    return typeof only === "string" || !running || (folder !== null && !inScope(only, ownerOf(folder)?.key ?? ""));
  };
  const listedRows = wanted.filter(({ t, running }) => !elsewhere(t, running));
  // A braid's sprinter is its coordinator, which `braid drop` asks for; no agent of an item, so `accept` leaves it out.
  const records = only === undefined ? reviews : reviews.filter((r) => inScope(only, r.id) && (typeof only !== "string" || childRole(r) !== "sprinter"));
  const recorded = records.filter((r) => !r.id.startsWith("pm/"));
  const asked = [...reads.ask(recorded.filter((r) => childRole(r) !== "sprinter"), states), ...recorded.filter((r) => childRole(r) === "sprinter")];
  const checkers = records.filter((r) => r.id.startsWith("pm/"));
  const due = [...listedRows.filter((x) => x.running).map((x) => x.id), ...[...asked, ...checkers].map((r) => r.thread)];
  // Under a limit each thread is asked once, so each is planned once.
  reads.planned?.(reads.rationed === undefined ? due.length : new Set(due).size);
  const shows = new Map<string, Promise<Where | null>>();
  const show = (id: string): Promise<Where | null> => {
    if (reads.rationed === undefined) {
      return reads.show(id);
    }
    const known = shows.get(id) ?? reads.show(id);
    shows.set(id, known);
    return known;
  };
  if (reads.rationed !== undefined) {
    const { mine } = reads.rationed;
    const own = (id: string | undefined): boolean => mine !== undefined && id !== undefined && inScope(mine, id);
    const all = [...asked, ...checkers].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    const running = listedRows.filter((x) => x.running);
    const mineRows = running.filter((x) => own(titled(x.t)?.id ?? ownerOf(str(x.t["worktreePath"]))?.key));
    await pool([...new Set([...all.filter((r) => own(r.id)).map((r) => r.thread), ...mineRows.map((x) => x.id), ...running.map((x) => x.id), ...all.map((r) => r.thread)])], show);
  }
  // Running threads are shown (`t3 thread show`: worktree and pending questions). An idle thread is placed by its worker title alone.
  const found = await pool(listedRows, async ({ t, id, running }) => {
    let where: Where | null = null;
    let key: string | null = null;
    if (running) {
      where = await show(id);
      note(id, where);
      if (where !== null) {
        shown.set(id, where);
      }
      turnOf(id, where, str(t["link"]));
      // A steering thread (0064) belongs to no item, wherever it runs.
      // Outside this checkout's agents folder (another clone, or a folder named unlike the repository) a worker is known by its title (0172).
      const p = titled(t);
      key = parseSteeringTitle(str(t["title"]) ?? "") !== null ? null : (ownerOf(where?.worktreePath ?? null)?.key ?? (p?.role === "worker" ? p.id : null));
    } else {
      const p = titled(t);
      key = p !== null && p.role === "worker" ? p.id : null;
    }
    if (running) {
      const branch = where?.branch ?? null;
      const p = where === null ? titled(t) : null;
      occupied.push({ id, folder: where?.worktreePath ?? str(t["worktreePath"]), branch: branch ?? str(t["branch"]), ...(p === null ? {} : { titled: p.id }) });
      if (branch !== null && branch.startsWith(IDEA_BRANCH) && !ideaThreads.has(branch)) {
        ideaThreads.set(branch, { id, link: str(t["link"]), provider: str(t["providerInstanceId"]), model: str(t["model"]) });
      }
    }
    return key === null ? null : { key, running, thread: { id, role: "worker", pending: where?.pending ?? 0, link: str(t["link"]), title: str(t["title"]) ?? undefined, provider: str(t["providerInstanceId"]) ?? where?.provider ?? null } satisfies T3Thread };
  });
  // A recorded child thread is its item's reviewer (or its worker or researcher, by the record's role) while T3 says it runs; one that has ended, or that T3 doesn't know, counts for nothing.
  // One seen finished is skipped (`toShow`): a read's calls don't grow with the records a project has gathered.
  // A sprinter (a fast-lane item's, a subagent of the PM) is read each refresh and is the item's coordinator, running or idle, not an agent of it.
  const fixCoordinators: { number: string; running: boolean; coordinator: T3Coordinator }[] = [];
  const reviewing = await pool(asked, async (r) => {
    const where = await show(r.thread);
    note(r.thread, where);
    if (where !== null) {
      shown.set(r.thread, where);
    }
    if (childRole(r) === "sprinter") {
      const status = where?.status?.toLowerCase() ?? null;
      if (where !== null && status !== "archived" && !r.id.includes("/")) {
        fixCoordinators.push({ number: r.id, running: status === "running", coordinator: { id: r.thread, link: where.link, provider: where.provider, model: where.model ?? null } });
      }
      return null;
    }
    reads.seen(r, where);
    if (where?.status !== "running") {
      return null;
    }
    occupied.push({ id: r.thread, folder: where.worktreePath, branch: where.branch });
    turnOf(r.thread, where, null);
    const role = ({ worker: "worker", review: "reviewer", research: "researcher" } as const)[childRole(r) as "worker" | "review" | "research"];
    return { key: r.id, running: true, thread: { id: r.thread, role, pending: where.pending, link: where.link, provider: where.provider } satisfies T3Thread };
  });
  const coordinators = new Map<string, T3Coordinator>();
  const idleCoordinators = new Map<string, T3Coordinator>();
  for (const { t, id, running } of wanted) {
    const p = titled(t);
    const number = p?.role === "coordinator" && !p.id.includes("/") ? p.id : undefined;
    const into = running ? coordinators : idleCoordinators;
    if (number !== undefined && !into.has(number)) {
      into.set(number, { id, link: str(t["link"]), provider: str(t["providerInstanceId"]), model: str(t["model"]) });
    }
  }
  for (const f of fixCoordinators) {
    const into = f.running ? coordinators : idleCoordinators;
    if (!into.has(f.number)) {
      into.set(f.number, f.coordinator);
    }
  }
  const threads = new Map<string, T3Thread[]>();
  const idle = new Map<string, T3Thread[]>();
  for (const f of [...found, ...reviewing]) {
    if (f !== null) {
      const into = f.running ? threads : idle;
      into.set(f.key, [...(into.get(f.key) ?? []), f.thread]);
    }
  }
  const listedChecks = wanted.flatMap(({ t, running }) => {
    const m = /^(?:[^\x00-\x7F]+\s+)?(\S+) pm check: (.*)$/.exec(str(t["title"]) ?? "");
    return running && m !== null && repos.has(m[1] ?? "") ? [m[2] ?? ""] : [];
  });
  // A PM's checker is a subagent, which `thread list` leaves out: the PM records it (`braid review pm/<slug> --thread <id>`), and it checks while T3 says it runs (0071/C, 2h98).
  // Each run of it is a task the PM starts and T3 shows it `completed` between runs, so the record is kept (uncounted) until the thread is archived or 24 h pass since the record (0075/A, fwoa).
  const ended: string[] = [];
  const recordedChecks = await pool(checkers, async (r) => {
    const where = await show(r.thread);
    const what = where === null ? "kept" : checkerRecord(where, r.at, now);
    if (what === "counts") {
      return [r.id];
    }
    if (what === "drop" && where !== null) {
      ended.push(r.thread);
    }
    return [];
  });
  if (ended.length > 0) {
    try {
      dropEndedChecks(root, ended);
    } catch {
      // A record that can't be rewritten now is dropped at a later refresh.
    }
  }
  const pmChecks = [...listedChecks, ...recordedChecks.flat()];
  const disputed = reads.disputed ?? new Set<string>();
  const lastRuns = new Map<string, number>();
  for (const [id, where] of [...wanted.map(({ t, id }) => [id, { status: null, updatedAt: str(t["updatedAt"]) }] as const), ...shown]) {
    const ran = ranAt(where);
    if (ran !== null) {
      lastRuns.set(id, ran);
    }
  }
  const unanswered = [...new Set([...(reads.unanswered ?? []), ...disputed])].sort();
  return { status: { state: "ok" }, threads, coordinators, idle, idleCoordinators, ideaThreads, states, links, providers, sizes, pmChecks, turns, occupied, waiting: waitingOf(threads, coordinators, shown, links), ...(lastRuns.size === 0 ? {} : { lastRuns }), ...(unread.size === 0 ? {} : { unread }), ...(unanswered.length === 0 ? {} : { unanswered }), ...(disputed.size === 0 ? {} : { disputed }) };
}

/** Threads in words: `thread a`, or `5 threads: a, b, c and 2 more`. */
export function threadsNamed(ids: readonly string[]): string {
  return `${ids.length === 1 ? "thread" : `${ids.length} threads:`} ${ids.slice(0, 3).join(", ")}${ids.length > 3 ? ` and ${ids.length - 3} more` : ""}`;
}

/** What a T3 read leaves open, as a command that goes on says it: T3 unread, or threads T3 gave no answer for; empty when nothing is. */
export function t3Note(t3: T3): string {
  if (t3.status.state !== "ok") {
    return `note: T3 could not be read (${t3.status.reason}); a running agent can't be ruled out\n`;
  }
  const not = new Set(t3.notAsked);
  const ids = (t3.unanswered ?? []).filter((id) => !not.has(id));
  const unasked = not.size === 0 ? "" : `note: ${notAskedWords(not.size)}; an agent running there can't be ruled out\n`;
  return ids.length === 0 ? unasked : `note: T3 could not read ${threadsNamed(ids)}; an agent running there can't be ruled out\n${unasked}`;
}

/** The running agents and coordinators that wait on the user in T3, by thread id (0086/K). */
export function waitingOf(threads: ReadonlyMap<string, readonly T3Thread[]>, coordinators: ReadonlyMap<string, T3Coordinator>, shown: ReadonlyMap<string, Where>, links: ReadonlyMap<string, string>): Map<string, T3Waiting> {
  const out = new Map<string, T3Waiting>();
  const add = (thread: string, item: string, role: T3Waiting["role"], link: string | null): void => {
    const where = shown.get(thread);
    if (where !== undefined && where.pending > 0 && !out.has(thread)) {
      out.set(thread, { thread, item, role, pending: where.pending, questions: where.questions ?? null, link: link ?? where.link ?? links.get(thread) ?? null });
    }
  };
  for (const [item, list] of threads) {
    for (const t of list) {
      add(t.id, item, t.role, t.link);
    }
  }
  for (const [number, c] of coordinators) {
    add(c.id, number, "coordinator", c.link);
  }
  return out;
}
