// The CLI's T3 read over the stored sign-in (0097/A): the snapshot the board's signed-in read builds (`snapshotOf`), from T3's MCP tools
// instead of `t3 thread list` (50 s in this repository, 131 s in a big one) and one `t3 thread show` per thread. One live list, the project's
// own list, and a `t3_thread_read` only for a thread that works. Null when there is no sign-in (`access: cli`, signed out, expired), T3
// refuses or doesn't answer within its budget, or the read is cancelled: the caller then reads with the `t3` command line as before.
import { listLive, listProject, pendingQuestions, projectIdAt } from "../board/t3-mcp.js";
import { loadReviews } from "../braids/reviews.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { McpError, type McpClient } from "../t3mcp/client.js";
import { readT3, snapshotOf, statusOf, tallied, watchedPr, working, type Json, type PendingQuestion, type T3, type T3Options, type Where, type WorkingContext } from "../board/t3.js";
import { storedSignIn, type SignIn } from "./live.js";

/** The signed-in read as a whole may take this long; after it the CLI read gets the rest of the command's limit. */
export const SIGNED_BUDGET_MS = 20_000;

const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** The snapshot over `signIn`; null whenever it can't be had this way. Starts no call once `options.signal` (or its own budget) is aborted. */
export async function readSignedIn(root: string, options: T3Options, signIn: SignIn, budgetMs = SIGNED_BUDGET_MS): Promise<T3 | null> {
  const budget = AbortSignal.timeout(budgetMs);
  const signal = options.signal === undefined ? budget : AbortSignal.any([options.signal, budget]);
  const { tally, only, prs } = options;
  try {
    const raw = await signIn(signal);
    if (raw === null || signal.aborted) {
      return null;
    }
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
    const checks = asked === undefined ? null : await asked().catch(() => null);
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
          if (error instanceof McpError && error.kind === "error") {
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
  } catch {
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
 * The CLI's T3 read: over the sign-in first (`signIn`, the stored one by default; none when a test hands in its own `run`), then `readT3`
 * with the `t3` command line. A read that was cancelled starts no fallback.
 */
export async function readSnapshot(root: string, options: T3Options & { readonly signIn?: SignIn | null } = {}): Promise<T3> {
  const { signIn, ...rest } = options;
  const via = signIn === undefined ? (options.run === undefined ? storedSignIn() : null) : signIn;
  if (via !== null) {
    const out = await readSignedIn(root, rest, via);
    if (out !== null) {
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
  return readT3(root, rest);
}
