// Review threads: the T3 threads that review an item's PR (a coordinator's subagents), kept in one
// local file under `.braid/` of the main checkout, as the requests are. Only braid commands write it
// (`braid review` adds, `braid clean` drops); it is never committed.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { locked, mainCheckout } from "./requests.js";
import { renameRetry } from "./state.js";

/** What the recorded child does for the item; a record without one is a reviewer's. */
export type ChildRole = "worker" | "review" | "research" | "sprinter";

export interface ReviewRecord {
  /** The item: `0015` or `0015/C`. */
  readonly id: string;
  /** The T3 thread id, as T3 gave it (a child's holds `:` and `%`). */
  readonly thread: string;
  /** When it was recorded, ISO. */
  readonly at: string;
  /** The reviewer's checkout, as T3 gave it (`worktreePath`) when the thread was recorded; missing when T3 gave none, and in older records. */
  readonly folder?: string;
  /** That checkout's branch as T3 gave it (a child's `t3/<hex>`); null when T3 gave none. */
  readonly branch?: string | null;
  /** A checkout T3 gave that isn't the child's own: no folder or branch is recorded, and `braid clean` keeps it, saying why. */
  readonly kept?: { readonly folder: string; readonly why: string };
  /** The child's role; missing in older records, which read as `review`. */
  readonly role?: ChildRole;
  /** A sprinter's PM thread (`braid launch --role sprinter --thread <pm>`), which the cap of three fast-lane fixes in flight counts by. */
  readonly pm?: string;
}

/** The record's role, `review` when it has none. */
export const childRole = (r: ReviewRecord): ChildRole => r.role ?? "review";

export function reviewsFile(root: string): string {
  return join(mainCheckout(root), ".braid", "reviews.json");
}

function readFile(file: string): ReviewRecord[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed)
      ? (parsed as unknown[]).filter((r): r is ReviewRecord => typeof r === "object" && r !== null && typeof (r as ReviewRecord).id === "string" && typeof (r as ReviewRecord).thread === "string")
      : [];
  } catch {
    return [];
  }
}

/** For a decision a missed record would turn wrong: false while the file is there and can't be read (`loadReviews` gives none then). */
export function reviewsReadable(root: string): boolean {
  try {
    return Array.isArray(JSON.parse(readFileSync(reviewsFile(root), "utf8")));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

function update(file: string, change: (list: ReviewRecord[]) => ReviewRecord[] | null): void {
  locked(
    file,
    () => {
      const next = change(readFile(file));
      if (next !== null) {
        const tmp = `${file}.${process.pid}.tmp`;
        writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`);
        renameRetry(tmp, file);
      }
    },
    "the review record",
  );
}

/** The recorded review threads; none when the record or the repository can't be read. */
export function loadReviews(root: string): ReviewRecord[] {
  try {
    return readFile(reviewsFile(root));
  } catch {
    return [];
  }
}

/** Records a child thread of the item (a reviewer, worker or researcher); the same thread twice is kept once, at the time of the latest call, which makes the board ask T3 about a finished one again (a checker keeps its first time: its 24 h cap counts from it). A PM's checker (`pm/<slug>`) replaces the item's older record: the PM has one checker at a time (0071/E, ozjp). */
export function recordReview(root: string, id: string, thread: string, at: string = new Date().toISOString(), where: { folder: string; branch: string | null } | { kept: { folder: string; why: string } } | null = null, role: ChildRole = "review", pm: string | null = null): boolean {
  let added = false;
  update(reviewsFile(root), (list) => {
    const same = list.find((r) => r.thread === thread && r.id === id);
    added = same === undefined;
    if (same !== undefined) {
      return id.startsWith("pm/") ? null : list.map((r) => (r === same ? { ...r, at } : r));
    }
    const kept = id.startsWith("pm/") ? list.filter((r) => r.id !== id) : list;
    return [...kept, { id, thread, at, ...(role === "review" ? {} : { role }), ...(pm === null ? {} : { pm }), ...where }];
  });
  return added;
}

/** Drops the record of these threads of the item. */
export function dropReviews(root: string, id: string, threads: readonly string[]): void {
  if (threads.length === 0) {
    return;
  }
  update(reviewsFile(root), (list) => {
    const next = list.filter((r) => !(r.id === id && threads.includes(r.thread)));
    return next.length === list.length ? null : next;
  });
}

/** Drops the records of these threads of every `pm/<slug>` item (the board, once a PM's checker no longer runs). */
export function dropEndedChecks(root: string, threads: readonly string[]): void {
  update(reviewsFile(root), (list) => {
    const next = list.filter((r) => !(r.id.startsWith("pm/") && threads.includes(r.thread)));
    return next.length === list.length ? null : next;
  });
}
