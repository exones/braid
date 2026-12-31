// Which T3 thread of a folder is a reviewer or a PM's checker, and whether it has reported (0088/V): `braid clean` lets such a thread's folder go
// while its item still runs. Asked of T3's database beside `readStoredThreads`, in a read of its own: the board shares that one and needs none of
// this. The rule is keep: whatever the database doesn't say plainly counts as "hasn't reported".
import { childRole, type ReviewRecord } from "../braids/reviews.js";
import { readT3Store, t3StorePath } from "./store.js";
import type { StoredThread } from "./thread-folders.js";

const RUNS = "orchestration_v2_projection_runs";
const SUBAGENTS = "orchestration_v2_projection_subagents";
const TABLES = {
  [RUNS]: ["thread_id", "ordinal!", "status", "completed_at"],
  [SUBAGENTS]: ["thread_id", "child_thread_id", "status", "started_at", "completed_at", "completion_delivery_state"],
};

/** The titles braid gives a reviewer (`threadTitle`) and braid-pm a live checker, by their start: T3 cuts a long title off. The repository may have had another name. */
const TITLES = [/^👀 \S+ \d{4}(?:\/[A-Z]{1,2})? review: /u, /^🧭 \S+ pm check: \d{4}(?:\/[A-Z]{1,2})? /u];

/** A PM's live checker's title: the item it checks, and the rest. */
export const CHECKER = /^🧭 \S+ pm check: (\d{4}(?:\/[A-Z]{1,2})?) (.*)$/su;

/**
 * The braid or strand a PM's checker checks, when its title names exactly one (0088/I), and it has no record or only programmes' ones; else null. Any other number that
 * may be a braid's makes it several, and so does one T3 cut off with the title's end.
 */
export function checkedItem(thread: StoredThread, records: readonly ReviewRecord[]): string | null {
  const [, id, rest] = CHECKER.exec(thread.title) ?? [];
  if (id === undefined || rest === undefined || !reviews(thread, records) || records.some((r) => r.thread === thread.id && !r.id.startsWith("pm/"))) {
    return null;
  }
  const others = [...rest.matchAll(/(?<![0-9A-Za-z])\d{4}(?![0-9A-Za-z])(?:\/[A-Z]{1,2})?/g)].filter((m) => m[0] !== id);
  return others.length > 0 || /(?<!\d)\d{1,3}(?:\.\.\.|…)$/.test(rest) ? null : id;
}

/** Whether the thread is a subagent that reviews or checks: by its records, all of them a reviewer's, or by its title when it has none. */
export function reviews(thread: StoredThread, records: readonly ReviewRecord[]): boolean {
  const its = records.filter((r) => r.thread === thread.id);
  return thread.parent !== null && (its.length > 0 ? its.every((r) => childRole(r) === "review") : TITLES.some((t) => t.test(thread.title)));
}

/**
 * The reviewer or checker T3 gives `folder` as its checkout; an open one before an archived or deleted one; null when there is none. Asked for every checkout over
 * thousands of threads, so `norm` is a `normPath` that remembers.
 */
export function reviewerIn(threads: ReadonlyMap<string, StoredThread>, folder: string, records: readonly ReviewRecord[], norm: (path: string) => string): StoredThread | null {
  const f = norm(folder);
  const found = [...threads.values()].filter((t) => t.folder !== null && t.parent !== null && norm(t.folder) === f && reviews(t, records));
  return found.find((t) => t.open) ?? found[0] ?? null;
}

const time = (v: unknown): number => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : Number.NaN);

/**
 * Why the thread hasn't reported to `parent`, or null when it has: its last run completed, and T3 handed the result of that run to the parent. T3 keeps a
 * row per task a parent gave the thread, and ends it once the run that answers it has ended (some milliseconds later, on the real database); a run that
 * ended after the newest result was somebody else's, or its own result isn't there yet. Its time of asking says less: a message may wait in the queue while the thread reports.
 */
export function notReported(id: string, parent: string, path: string = t3StorePath()): string | null {
  const read = readT3Store(path, TABLES, (select) => ({
    run: select(`SELECT status, completed_at AS ended FROM ${RUNS} WHERE thread_id = ? ORDER BY ordinal DESC LIMIT 1`, id)[0],
    results: select(`SELECT thread_id AS parent, status, started_at AS began, completed_at AS ended, completion_delivery_state AS state FROM ${SUBAGENTS} WHERE child_thread_id = ?`, id),
  }));
  if ("unavailable" in read) {
    return `whether it has reported can't be told (${read.unavailable})`;
  }
  const { run, results } = read.value;
  if (run?.["status"] !== "completed") {
    return run === undefined ? "it has not run yet" : `its last run is ${String(run["status"])}, not completed`;
  }
  const last = [...results].sort((a, b) => time(b["began"]) - time(a["began"]))[0];
  if (last === undefined || results.some((r) => Number.isNaN(time(r["began"])))) {
    return "T3's database doesn't say what became of its result";
  }
  if (last["parent"] !== parent || last["status"] !== "completed" || !["delivered", "acknowledged"].includes(String(last["state"]))) {
    return "its result is not known to have reached the thread that asked for it";
  }
  return time(run["ended"]) <= time(last["ended"]) ? null : "it ran again after its report";
}
