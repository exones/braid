// The CLI's T3 read over the stored sign-in (0097/A): the snapshot the board's signed-in read builds (`snapshotOf`), from T3's MCP tools
// instead of `t3 thread list` (50 s in this repository, 131 s in a big one) and one `t3 thread show` per thread. The lists a command needs
// (`listAsked`, 0097/O), and a `t3_thread_read` only for a thread that works, or one no list names that is a sprinter's or of the command's
// own item or braid.
// It finds what the command line finds (0097/J); a list cut short or a refused read is no answer. Null when there is no sign-in (`access: cli`, signed out, expired), T3
// refuses or doesn't answer within its budget, or the read is cancelled: the caller then reads with the `t3` command line as before.
import { listAsked, pendingQuestions, projectIdAt, type ListTally } from "../board/t3-mcp.js";
import { childRole, loadReviews } from "../braids/reviews.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { McpError, type McpClient } from "../t3mcp/client.js";
import { CANCELLED, inScope, listedLive, readT3, snapshotOf, statusOf, T3_PROCESSES, tallied, type Json, type PendingQuestion, type T3, type T3Options, type T3Runner, type Where } from "../board/t3.js";
import { storedSignIn, type SignIn } from "./live.js";

/** The signed-in read as a whole may take this long; after it the CLI read gets the rest of the command's limit. */
export const SIGNED_BUDGET_MS = 20_000;

const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** What `braid clean` asks of the read (0097/G). */
interface CleanAsk {
  /** A budget that runs out after the lists gives what was answered, with the rest in `notReached`, instead of nothing. */
  readonly partial?: boolean;
}

/** The snapshot over `signIn`; null whenever it can't be had this way. Starts no call once `options.signal` (or its own budget) is aborted. */
export async function readSignedIn(root: string, options: T3Options & CleanAsk, signIn: SignIn, budgetMs = SIGNED_BUDGET_MS, failed: (why: string) => void = () => {}): Promise<T3 | null> {
  const budget = AbortSignal.timeout(budgetMs);
  const signal = options.signal === undefined ? budget : AbortSignal.any([options.signal, budget]);
  const { tally, only, prs } = options;
  let signedIn = false;
  const far: ListTally = { pages: 0, lists: [] };
  // Aborted when the read ends, so that a list still being paged beside one that failed asks nothing more.
  const over = new AbortController();
  try {
    const raw = await signIn(signal);
    if (raw === null || signal.aborted) {
      return null;
    }
    signedIn = true;
    // Every call checks the signal first: a read that hit its limit starts nothing more, whatever the client does.
    const stopped = AbortSignal.any([signal, over.signal]);
    const client: McpClient = {
      call: (m, p) => (stopped.aborted ? Promise.reject(new McpError("unreachable", "T3 read cancelled")) : raw.call(m, p)),
      callTool: (n, a) => (stopped.aborted ? Promise.reject(new McpError("unreachable", "T3 read cancelled")) : raw.callTool(n, a)),
    };
    const id = await projectIdAt(client, root);
    if (id === null) {
      return null;
    }
    const [rows, reviews] = await Promise.all([listAsked(client, id, far), Promise.resolve(options.reviews ?? loadReviews(root))]);
    if (tally !== undefined) {
      tally.listed = true;
    }
    const listed = new Map(rows.flatMap((t) => (str(t["threadId"]) === null ? [] : [[str(t["threadId"]) as string, t] as const])));
    const newest = (t: Json): string => `${str(t["updatedAt"]) ?? ""} ${str(t["threadId"]) ?? ""}`;
    // The same rows as this project's `t3 thread list` gives. The subagents stay out, so a pending subagent task counts as work here exactly when it does there.
    const named = [...listed.values()].filter((t) => t["projectId"] === id && t["relationshipToParent"] !== "subagent").sort((a, b) => (newest(a) < newest(b) ? 1 : newest(a) > newest(b) ? -1 : 0));
    // A recorded thread no list names, wherever it runs, is settled and not live, so it doesn't work; one of the command's own item or braid is
    // read by its id all the same, and so is a sprinter's: idle it is still its braid's coordinator, archived or unknown it is none.
    const mine = only ?? options.own;
    const own = new Set(mine === undefined ? [] : reviews.filter((r) => inScope(mine, r.id)).map((r) => r.thread));
    const sprinters = new Set(reviews.filter((r) => childRole(r) === "sprinter").map((r) => r.thread));
    const asked = tallied(prs, tally);
    // The checks are GitHub's: a read that hit its limit stops waiting for them.
    const cancelled = new Promise<null>((done) => signal.addEventListener("abort", () => done(null), { once: true }));
    const answered = (): void => {
      if (tally !== undefined) {
        tally.answered += 1;
      }
    };
    const disputed = new Set<string>();
    // With `partial`: each thread is read once, and what `t3_thread_read` answered is kept for the caller.
    const answers = new Map<string, Where | null>();
    const notReached = new Set<string>();
    const cut = (): boolean => options.partial === true && budget.aborted && options.signal?.aborted !== true;
    const read = await snapshotOf({
      root,
      named,
      disputed,
      ...(asked === undefined ? {} : { prs: () => Promise.race([asked().catch(() => null), cancelled]) }),
      ...(only === undefined ? {} : { only }),
      ...(tally === undefined ? {} : { planned: (shows: number) => void (tally.shows = shows) }),
      unanswered: notReached,
      show: once(options.partial === true, async (thread): Promise<Where | null> => {
        const row = listed.get(thread);
        if (row === undefined && !own.has(thread) && !sprinters.has(thread)) {
          answered();
          return where({ status: "idle" }, null, null);
        }
        // A thread its row shows idle or finished needs no read (reading a child's result marks it delivered); a row that doesn't name its pending tasks can't say so.
        // One that is queued or starting is read: T3 may say that it has no such thread (0088/R).
        if (row !== undefined && Array.isArray(row["pendingBackgroundTasks"]) && !listedLive(row)) {
          answered();
          return where(row, null, null);
        }
        let out: Json | null;
        try {
          out = obj(await client.callTool("t3_thread_read", { threadId: thread, limit: 1, runLimit: 5, maxCharsPerItem: 1 }));
        } catch (error) {
          if (cut()) {
            notReached.add(thread);
            return null;
          }
          if (error instanceof McpError && error.code === "thread_not_found") {
            answered();
            answers.set(thread, null);
            if (row !== undefined && listedLive(row)) {
              disputed.add(thread);
            }
            return null; // T3 has no such thread: an answer, unless its own list says the thread is live
          }
          throw error; // T3 has it but didn't give it: the command line is asked instead
        }
        const detail = obj(out?.["thread"]);
        if (detail === null) {
          throw new McpError("error", "T3 MCP tool t3_thread_read: no thread");
        }
        answered();
        const count = detail["pendingRequestCount"];
        const questions = typeof count === "number" && count > 0 ? await pendingQuestions(client, thread).catch((error: unknown) => (cut() ? null : Promise.reject(error))) : [];
        const active = str(detail["activeRunId"]);
        const run = (Array.isArray(out?.["recentRuns"]) ? (out["recentRuns"] as unknown[]) : []).map(obj).find((r) => active !== null && str(r?.["runId"]) === active);
        const found = where({ ...row, ...detail }, detail, { questions, startedAt: str(run?.["startedAt"]) });
        answers.set(thread, found);
        return found;
      }),
      ask: (records) => records,
      seen: () => {},
      agents: options.agents ?? agentsDir(root),
      reviews,
      now: options.now ?? new Date(),
    });
    return options.partial === true ? { ...read, answers, ...(notReached.size === 0 ? {} : { notReached: [...notReached].sort() }) } : read;
  } catch (error) {
    if (signedIn && !signal.aborted) {
      failed(error instanceof Error ? error.message.split("\n")[0] ?? "failed" : "failed");
    } else if (signedIn && options.signal?.aborted !== true) {
      const sum = (f: "rows" | "total"): number => far.lists.reduce((n, l) => n + l[f], 0);
      failed(`no answer within ${budgetMs / 1000} s; got ${far.pages} list pages, ${sum("rows")} of ${sum("total")} rows`);
    }
    return null;
  } finally {
    over.abort();
  }
}

/** `show`, with `shared` asked once a thread. */
function once(shared: boolean, show: (thread: string) => Promise<Where | null>): (thread: string) => Promise<Where | null> {
  if (!shared) {
    return show;
  }
  const asked = new Map<string, Promise<Where | null>>();
  return (thread) => {
    const known = asked.get(thread) ?? show(thread);
    asked.set(thread, known);
    return known;
  };
}

/** One thread's `Where`: `state` is its list row, with its detail over it when it was read. Its status is judged alone, as `thread show`'s answer is. */
function where(state: Json, detail: Json | null, extra: { questions: readonly PendingQuestion[] | null; startedAt: string | null } | null): Where {
  const pending = detail?.["pendingRequestCount"];
  return {
    status: statusOf(state),
    worktreePath: str(detail?.["worktreePath"]),
    branch: str(detail?.["branch"]),
    pending: typeof pending === "number" ? pending : 0,
    relationshipToParent: str(detail?.["relationshipToParent"]) ?? str(state["relationshipToParent"]),
    parent: str(detail?.["parentThreadId"]) ?? str(state["parentThreadId"]),
    provider: str(state["providerInstanceId"]),
    model: str(state["model"]) ?? str(detail?.["model"]),
    link: str(state["link"]) ?? str(detail?.["link"]),
    error: null,
    activeRun: str(detail?.["activeRunId"]),
    runStartedAt: extra?.startedAt ?? null,
    questions: extra === null ? null : extra.questions,
    unread: typeof pending === "number" && pending > 0 && extra?.questions === null,
  };
}

/**
 * The sign-in a command tries first: the one it was given, else (a command that runs the real `t3`, no runner of a test) the stored one.
 * A test that hands in its own runner has none, unless it passes a `signIn` too.
 */
export const defaultSignIn = (signIn: SignIn | null | undefined, run: unknown, store?: Parameters<typeof storedSignIn>[0]): SignIn | null => (signIn !== undefined ? signIn : run === undefined ? storedSignIn(store) : null);

/**
 * The CLI's T3 read: over the sign-in first (`signIn`, none when absent or null), then `readT3` with the `t3` command line. A read that was
 * cancelled starts no fallback. `BRAID_T3_TIMING=1` prints how long the read took and by which way; a sign-in that failed says why, once.
 */
export async function readSnapshot(root: string, options: T3Options & CleanAsk & { readonly signedBudgetMs?: number; readonly signIn?: SignIn | null; readonly fallbackReviews?: () => NonNullable<T3Options["reviews"]> } = {}): Promise<T3> {
  const { signIn, fallbackReviews, signedBudgetMs, ...rest } = options;
  const began = performance.now();
  const timing = process.env["BRAID_T3_TIMING"] === "1";
  const say = (way: string): void => {
    if (timing) {
      process.stderr.write(`T3 read: ${((performance.now() - began) / 1000).toFixed(2)} s via ${way}\n`);
    }
  };
  if (signIn !== undefined && signIn !== null) {
    let broke = false;
    const out = await readSignedIn(root, rest, signIn, signedBudgetMs ?? SIGNED_BUDGET_MS, (why) => {
      broke = true;
      process.stderr.write(`note: T3's sign-in read failed (${why}); reading with the t3 command line\n`);
    });
    if (out !== null) {
      say("the sign-in");
      return out;
    }
    if (options.signal?.aborted === true) {
      return { status: { state: "unavailable", reason: "T3 read cancelled" }, threads: new Map() };
    }
    // A failed signed-in read: what the command line is asked from here on is limited (0097/P). A second read of the command keeps what is left.
    // T3 not listing the project is no failure.
    if (broke && options.budget !== undefined) {
      options.budget.left ??= T3_PROCESSES;
    }
    if (options.tally !== undefined) {
      Object.assign(options.tally, { listed: false, shows: null, answered: 0 });
      delete options.tally.checks;
    }
  }
  // The records the t3 command line asks about may be fewer than the signed read takes along (it needs no `show` for an idle one).
  const out = await readT3(root, fallbackReviews === undefined ? rest : { ...rest, reviews: fallbackReviews() });
  say("the t3 command line");
  return out;
}

/**
 * A `T3Runner` that answers `thread show <id> --json` over the stored sign-in (`t3_thread_read`, milliseconds) and every other call with `fallback`
 * (`braid clean`, 0097/B). T3 not knowing a thread answers as the command line's "thread … not found"; with no sign-in every call goes to `fallback`.
 * A call after `signal` aborted starts nothing and gives no answer. The sign-in is asked once, however many threads are shown.
 */
export function signedShowRunner(signIn: SignIn | null, fallback: T3Runner, signal?: AbortSignal): T3Runner {
  if (signIn === null) {
    return fallback;
  }
  // A client is cancelled with the signal it was made for: one for each, the sign-in asked once for all calls with the same.
  const never = new AbortController().signal;
  const clients = new Map<AbortSignal, Promise<McpClient | null>>();
  return async (root, args, input, options) => {
    if (input !== undefined || args[0] !== "thread" || args[1] !== "show" || args[2] === undefined) {
      return fallback(root, args, input, options);
    }
    const stop = signal ?? options?.signal ?? never;
    if (stop.aborted) {
      return CANCELLED;
    }
    let client = clients.get(stop);
    if (client === undefined) {
      client = signIn(stop).catch(() => null);
      clients.set(stop, client);
    }
    const c = await client;
    if (c === null) {
      return fallback(root, args, input, options);
    }
    if (stop.aborted) {
      return CANCELLED;
    }
    try {
      const out = obj(await c.callTool("t3_thread_read", { threadId: args[2], limit: 1, runLimit: 1, maxCharsPerItem: 1 }));
      const thread = obj(out?.["thread"]);
      if (thread === null) {
        // Only `thread_not_found` says there is no such thread; an answer without one is no answer.
        return { status: null, stdout: "", stderr: "", error: new Error("T3 MCP tool t3_thread_read: no thread") };
      }
      return { status: 0, stdout: JSON.stringify({ thread }), stderr: "" };
    } catch (error) {
      if (error instanceof McpError && error.code === "thread_not_found") {
        return { status: 1, stdout: "", stderr: `thread ${args[2]} not found` };
      }
      return { status: null, stdout: "", stderr: "", error: error instanceof Error ? error : new Error(String(error)) };
    }
  };
}
