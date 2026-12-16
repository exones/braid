// The queue (0162/B): one ordered list, `queue:` in a programme's plan file on `pm/<slug>`. Every change to it (`braid queue`,
// `unqueue`, `--order`, `--take`, a start, the board's drag and drop) is one commit to `pm/<slug>` that changes only the `queue:`
// lines, pushed at once through `writeBranch` (fetch, commit on the tip, push, redo on a moved tip). The PM keeps `pm/<slug>`
// checked out in its own worktree, so the write goes on `origin/pm/<slug>` and leaves that branch and worktree alone; the plan
// readers take the newer of the two (src/board/plans.ts), and the PM pulls before its next plan edit.
import { GitError } from "./numbers.js";
import { writeBranch, type BranchSpec, type WriteResult } from "./gitbranch.js";
import { entryId, parsePlan, planPath, setQueue, type Plan, type QueueEntry } from "./plan.js";

/** What the commit subject of a queue change the PM made itself ends with: the board wakes nobody for it (0162/H). */
export const BY_PM = " (by the PM)";

/** What the commit subject of a braid's own coordinator joining the line ends with (`braid wait <n> --for pm`, 0171): its coordinator is not told (D0162.6). */
export const BY_COORDINATOR = " (by the coordinator)";

/** What the commit subject of a Go putting braids back in the line ends with (0171): the Go texts already tell the PM and the coordinator, so the board sends nothing for it. */
export const BY_GO = " (by a Go)";

/** The record-branch spec of a programme's plan branch: the plan file and its hand-offs live under `pm/`. */
export function planBranch(slug: string): BranchSpec {
  return { branch: `pm/${slug}`, folders: ["pm"], lock: `pm-${slug}.lock`, what: `the queue of pm/${slug}`, noun: "queue change" };
}

/** A queue change: the new line from the plan as it is on the tip, and the commit's subject; a refusal throws QueueRefusal. */
export type QueueOp = (plan: Plan) => { readonly queue: readonly QueueEntry[]; readonly message: string };

/** A change the plan as it is on the tip doesn't allow (the braid left the line meanwhile, say): nothing was written. */
export class QueueRefusal extends Error {}

export interface QueueWrite extends WriteResult {
  /** The plan as the change left it. */
  readonly plan: Plan;
  /** The line before the change. */
  readonly before: readonly QueueEntry[];
}

/**
 * Applies `op` to the queue of `pm/<slug>` as one commit, pushed at once; on a moved tip the change is made again on the new tip, so
 * a concurrent write is kept, never lost. Only the `queue:` lines of the plan file change. A line `op` leaves as it was writes nothing.
 */
export function editQueue(root: string, slug: string, op: QueueOp): QueueWrite {
  const path = planPath(slug);
  let plan: Plan | null = null;
  let before: readonly QueueEntry[] = [];
  const result = writeBranch(
    root,
    planBranch(slug),
    (view) => {
      // `readMany` gives the blob as it is; `read` trims it, which would drop the file's last line ending.
      const text = view.readMany([path])[0] ?? null;
      if (text === null) {
        throw new GitError(`pm/${slug} has no ${path}; nothing was changed`);
      }
      const now = parsePlan(text, path);
      const next = op(now);
      before = now.queue;
      // A line the change leaves as it was writes nothing, also in a plan that has no `queue:` key yet (setQueue would add it).
      const same = next.queue.length === now.queue.length && next.queue.every((e, i) => {
        const was = now.queue[i];
        return was !== undefined && entryId(e) === entryId(was) && e.since === was.since;
      });
      if (same) {
        plan = now;
        return { files: new Map(), message: "" };
      }
      const written = setQueue(text, next.queue);
      plan = parsePlan(written, path);
      return { files: new Map([[path, written]]), message: `docs(pm): ${slug} ${next.message}` };
    },
    { checkedOut: "remote" },
  );
  if (plan === null) {
    throw new GitError(`pm/${slug}: the queue change was not made`);
  }
  return { ...result, plan, before };
}

/** The line moved to put `entry` at place `at` (1-based; past the end or undefined: last). */
export function insertAt(queue: readonly QueueEntry[], entry: QueueEntry, at: number | undefined): QueueEntry[] {
  const rest = queue.filter((e) => entryId(e) !== entryId(entry));
  const i = at === undefined ? rest.length : Math.min(Math.max(at, 1), rest.length + 1) - 1;
  return [...rest.slice(0, i), entry, ...rest.slice(i)];
}

/** The line after a write that left the local branch behind, as one line for standard error; empty when the write moved it. */
export function behindNote(w: Pick<WriteResult, "worktree" | "warning">, slug: string): string {
  const warn = w.warning === null ? "" : `warning: ${w.warning}\n`;
  return w.worktree === undefined ? warn : `${warn}note: pm/${slug} is checked out in ${w.worktree}; the change is on origin/pm/${slug}: pull there before the next plan edit (git pull --ff-only)\n`;
}
