// The CLI's T3 read over the stored sign-in (0097/A): the snapshot the board's signed-in read builds (`snapshotOf`), from T3's MCP tools
// instead of `t3 thread list` (50 s in this repository, 131 s in a big one) and one `t3 thread show` per thread. One live list, the project's
// own list, and a `t3_thread_read` only for a thread that works. Null when there is no sign-in (`access: cli`, signed out, expired), T3
// refuses or doesn't answer within its budget, or the read is cancelled: the caller then reads with the `t3` command line as before.
import { listLive, listProject, pendingQuestions, projectIdAt } from "../board/t3-mcp.js";
import { loadReviews } from "../braids/reviews.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { McpError, type McpClient } from "../t3mcp/client.js";
import { CANCELLED, readT3, snapshotOf, statusOf, tallied, watchedPr, working, type Json, type PendingQuestion, type T3, type T3Options, type T3Runner, type Where, type WorkingContext } from "../board/t3.js";
import { storedSignIn, type SignIn } from "./live.js";

/** The signed-in read as a whole may take this long; after it the CLI read gets the rest of the command's limit. */
export const SIGNED_BUDGET_MS = 20_000;

const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** The snapshot over `signIn`; null whenever it can't be had this way. Starts no call once `options.signal` (or its own budget) is aborted. */
export async function readSignedIn(root: string, options: T3Options, signIn: SignIn, budgetMs = SIGNED_BUDGET_MS, failed: (why: string) => void = () => {}): Promise<T3 | null> {
  const budget = AbortSignal.timeout(budgetMs);
  const signal = options.signal === undefined ? budget : AbortSignal.any([options.signal, budget]);
  const { tally, only, prs } = options;
  let signedIn = false;
  try {
    const raw = await signIn(signal);
    if (raw === null || signal.aborted) {
      return null;
    }
    signedIn = true;
    // Every call checks the signal first: a read that hit its limit starts nothing more, whatever the client does.
    const client: McpClient = {
      call: (m, p) => (signal.aborted ? Promise.reject(new McpError("unreachable", "T3 read cancelled")) : raw.call(m, p)),
      callTool: (n, a) => (signal.aborted ? Promise.reject(new McpError("unreachable", "T3 read cancelled")) : raw.callTool(n, a)),
    };
    const id = await projectIdAt(client, root);
    if (id === null) {
      return null;
    }
    const [live, unsettled, settled, reviews] = await Promise.all([
      listLive(client),
      listProject(client, id, false),
      // What a scoped read decides on is live or recorded; the settled threads only name idle coordinators and items.
      only === undefined ? listProject(client, id, true) : Promise.resolve([] as Json[]),
      Promise.resolve(options.reviews ?? loadReviews(root)),
    ]);
    if (tally !== undefined) {
      tally.listed = true;
    }
    const all = new Map(live.flatMap((t) => (str(t["threadId"]) === null ? [] : [[str(t["threadId"]) as string, t] as const])));
    const items = new Map<string, Json>();
    for (const t of [...settled, ...unsettled]) {
      const thread = str(t["threadId"]);
      if (thread !== null && t["relationshipToParent"] !== "subagent") {
        items.set(thread, t);
      }
    }
    for (const [thread, t] of all) {
      if (t["projectId"] === id && t["relationshipToParent"] !== "subagent") {
        items.set(thread, { ...items.get(thread), ...t });
      }
    }
    const newest = (t: Json): string => `${str(t["updatedAt"]) ?? ""} ${str(t["threadId"]) ?? ""}`;
    const named = [...items.values()].sort((a, b) => (newest(a) < newest(b) ? 1 : newest(a) > newest(b) ? -1 : 0));
    const watching = [...all.values()].some((t) => Array.isArray(t["pendingBackgroundTasks"]) && t["pendingBackgroundTasks"].some((x) => obj(x) !== null && watchedPr(obj(x) as Json) !== null));
    const asked = watching ? tallied(prs, tally) : undefined;
    // The checks are GitHub's: a read that hit its limit stops waiting for them.
    const cancelled = new Promise<null>((done) => signal.addEventListener("abort", () => done(null), { once: true }));
    const checks = asked === undefined ? null : await Promise.race([asked().catch(() => null), cancelled]);
    const ctx: WorkingContext = { threads: all, ...(checks === null ? {} : { prs: checks }) };
    const stateOf = (thread: string): Json | undefined => all.get(thread) ?? items.get(thread);
    return await snapshotOf({
      root,
      named,
      known: all,
      ...(checks === null ? {} : { prs: () => Promise.resolve(checks) }),
      ...(only === undefined ? {} : { only }),
      ...(tally === undefined ? {} : { planned: (shows: number) => void (tally.shows = shows) }),
      show: async (thread): Promise<Where | null> => {
        const state = stateOf(thread);
        // A thread T3 doesn't list as working is placed by the list alone: the read says nothing more the lanes use.
        if (state === undefined || !working(state, ctx)) {
          return where(state, null, ctx, null);
        }
        let out: Json | null;
        try {
          out = obj(await client.callTool("t3_thread_read", { threadId: thread, limit: 1, runLimit: 5, maxCharsPerItem: 1 }));
        } catch (error) {
          if (error instanceof McpError && error.code === "thread_not_found") {
            return null; // T3 doesn't know the thread
          }
          throw error;
        }
        const detail = obj(out?.["thread"]);
        if (detail === null) {
          return null;
        }
        if (tally !== undefined) {
          tally.answered += 1;
        }
        const count = detail["pendingRequestCount"];
        const questions = typeof count === "number" && count > 0 ? await pendingQuestions(client, thread) : [];
        const active = str(detail["activeRunId"]);
        const run = (Array.isArray(out?.["recentRuns"]) ? (out["recentRuns"] as unknown[]) : []).map(obj).find((r) => active !== null && str(r?.["runId"]) === active);
        return where(state, detail, ctx, { questions, startedAt: str(run?.["startedAt"]) });
      },
      ask: (records) => records,
      seen: () => {},
      agents: options.agents ?? agentsDir(root),
      reviews,
      now: options.now ?? new Date(),
    });
  } catch (error) {
    if (signedIn && !signal.aborted) {
      failed(error instanceof Error ? error.message.split("\n")[0] ?? "failed" : "failed");
    }
    return null;
  }
}

/** One thread's `Where`, from its list row and, when it was read, its detail. */
function where(state: Json | undefined, detail: Json | null, ctx: WorkingContext, extra: { questions: readonly PendingQuestion[] | null; startedAt: string | null } | null): Where {
  const pending = detail?.["pendingRequestCount"];
  return {
    status: state === undefined ? "idle" : statusOf(state, ctx),
    worktreePath: str(detail?.["worktreePath"]),
    branch: str(detail?.["branch"]),
    pending: typeof pending === "number" ? pending : 0,
    relationshipToParent: str(detail?.["relationshipToParent"]) ?? str(state?.["relationshipToParent"]),
    parent: str(detail?.["parentThreadId"]) ?? str(state?.["parentThreadId"]),
    provider: str(state?.["providerInstanceId"]),
    model: str(state?.["model"]) ?? str(detail?.["model"]),
    link: str(state?.["link"]) ?? str(detail?.["link"]),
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
export async function readSnapshot(root: string, options: T3Options & { readonly signIn?: SignIn | null; readonly fallbackReviews?: () => NonNullable<T3Options["reviews"]> } = {}): Promise<T3> {
  const { signIn, fallbackReviews, ...rest } = options;
  const began = performance.now();
  const timing = process.env["BRAID_T3_TIMING"] === "1";
  const say = (way: string): void => {
    if (timing) {
      process.stderr.write(`T3 read: ${((performance.now() - began) / 1000).toFixed(2)} s via ${way}\n`);
    }
  };
  if (signIn !== undefined && signIn !== null) {
    const out = await readSignedIn(root, rest, signIn, SIGNED_BUDGET_MS, (why) => process.stderr.write(`note: T3's sign-in read failed (${why}); reading with the t3 command line\n`));
    if (out !== null) {
      say("the sign-in");
      return out;
    }
    if (options.signal?.aborted === true) {
      return { status: { state: "unavailable", reason: "T3 read cancelled" }, threads: new Map() };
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
  let client: Promise<McpClient | null> | undefined;
  return async (root, args, input, callSignal) => {
    if (input !== undefined || args[0] !== "thread" || args[1] !== "show" || args[2] === undefined) {
      return fallback(root, args, input, callSignal);
    }
    const stop = signal ?? callSignal ?? new AbortController().signal;
    if (stop.aborted) {
      return CANCELLED;
    }
    client ??= signIn(stop).catch(() => null);
    const c = await client;
    if (c === null) {
      return fallback(root, args, input, callSignal);
    }
    if (stop.aborted) {
      return CANCELLED;
    }
    try {
      const out = obj(await c.callTool("t3_thread_read", { threadId: args[2], limit: 1, runLimit: 1, maxCharsPerItem: 1 }));
      const thread = obj(out?.["thread"]);
      if (thread === null) {
        return { status: 1, stdout: "", stderr: `thread ${args[2]} not found` };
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
