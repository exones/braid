// The queue (0162/B): one ordered list, `queue:` in a programme's plan file on `pm/<slug>`. Every change to it (`braid queue`,
// `unqueue`, `--order`, `--take`, a start, the board's drag and drop) is one commit to `pm/<slug>` that changes only the `queue:`
// lines, pushed at once through `writeBranch` (commit on the tip last seen, push, fetch and redo on a moved tip). The PM keeps `pm/<slug>`
// checked out in its own worktree, so the write goes on `origin/pm/<slug>` and leaves that branch and worktree alone; the plan
// readers take the newer of the two (src/board/plans.ts), and the PM pulls before its next plan edit.
import { gitAsync, gitSync } from "./gitio.js";
import { GitError } from "./numbers.js";
import { lockedBranchAsync, onClick, writeBranch, writeBranchUnlockedAsync, type BranchChange, type BranchSpec, type BranchView, type WriteResult } from "./gitbranch.js";
import { addChangeLog, autonomyText, entryId, parsePlan, planPath, setAutonomy, setHold, setQueue, type Hold, type Plan, type PlanAutonomy, type QueueEntry } from "./plan.js";

/** What the commit subject of a queue change the PM made itself ends with: the board wakes nobody for it (0162/H). */
export const BY_PM = " (by the PM)";

/** What the commit subject of a braid's own coordinator joining the line ends with (`braid wait <n> --for pm`, 0171): its coordinator is not told (D0162.6). */
export const BY_COORDINATOR = " (by the coordinator)";

/** What the commit subject of a Go putting braids back in the line ends with (0171): the Go texts already tell the PM and the coordinator, so the board sends nothing for it. */
export const BY_GO = " (by a Go)";

/** What the commit subject of a programme's hold or release ends with (0180): its own texts tell everyone, so the line it changes wakes nobody. */
export const BY_HOLD = " (by a hold)";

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
    // A click of the board waits until its change can reach origin (0204/C); a command keeps it here and says so.
    { checkedOut: "remote", ...(onClick() ? { mustPush: hasOrigin(root) } : {}) },
  );
  if (plan === null) {
    throw new GitError(`pm/${slug}: the queue change was not made`);
  }
  return { ...result, plan, before };
}

const hasOrigin = (root: string): boolean => gitSync(root, ["remote", "get-url", "origin"]).status === 0;

export interface AutonomyWrite extends WriteResult {
  /** The value before the change and after it; null: no `autonomy:` key. */
  readonly before: PlanAutonomy | null;
  readonly after: PlanAutonomy | null;
}

/**
 * The commit of an autonomy change (0173/A), as `editQueue` writes the queue: on the plan as it is on the tip of `pm/<slug>` (made
 * again on a moved tip, so a concurrent queue write is kept), changing the `autonomy:` line and adding one change-log line
 * (`<day> autonomy: <old> → <new>, by <who>`). A value equal to the stored one writes nothing. `by` is `user` or `pm`; the PM's commit
 * subject ends with `BY_PM`, as its queue changes do, and so does the user's word that the PM's own thread records (`pmKnows`): the board
 * tells the PM of every other change. Exported apart from the write so the board can use the same change.
 */
export function autonomyChange(slug: string, next: PlanAutonomy | null, by: "user" | "pm", now: Date, pmKnows = false): (text: string) => { readonly text: string | null; readonly message: string; readonly before: PlanAutonomy | null } {
  const path = planPath(slug);
  return (text) => {
    const before = parsePlan(text, path).autonomy;
    const shown = (a: PlanAutonomy | null): string => (a === null ? "none" : autonomyText(a));
    if (shown(before) === shown(next)) {
      return { text: null, message: "", before };
    }
    const entry = `autonomy: ${shown(before)} → ${shown(next)}, by ${by === "pm" ? "the PM" : "the user"}`;
    const written = addChangeLog(setAutonomy(text, next), now.toISOString().slice(0, 10), entry);
    parsePlan(written, path);
    return { text: written, message: `docs(pm): ${slug} autonomy ${shown(next)}${by === "pm" ? BY_PM : pmKnows ? `, the user's word${BY_PM}` : ""}`, before };
  };
}

/** The one commit of an autonomy change as `writeBranch` takes it, and the value it replaced. */
function autonomyWrite(slug: string, next: PlanAutonomy | null, by: "user" | "pm", now: Date, pmKnows = false) {
  const path = planPath(slug);
  const change = autonomyChange(slug, next, by, now, pmKnows);
  let before: PlanAutonomy | null = null;
  return {
    spec: { ...planBranch(slug), what: `the autonomy of pm/${slug}`, noun: "autonomy change" },
    apply(view: BranchView): BranchChange {
      const text = view.readMany([path])[0] ?? null;
      if (text === null) {
        throw new GitError(`pm/${slug} has no ${path}; nothing was changed`);
      }
      const out = change(text);
      before = out.before;
      return out.text === null ? { files: new Map(), message: "" } : { files: new Map([[path, out.text]]), message: out.message };
    },
    result: (w: WriteResult): AutonomyWrite => ({ ...w, before, after: next }),
  };
}

/** Sets the programme's autonomy on `pm/<slug>` as one pushed commit (`autonomyChange`), leaving a worktree that has the branch checked out alone. */
export function editAutonomy(root: string, slug: string, next: PlanAutonomy | null, by: "user" | "pm", now: Date, pmKnows = false): AutonomyWrite {
  const w = autonomyWrite(slug, next, by, now, pmKnows);
  return w.result(writeBranch(root, w.spec, w.apply, { checkedOut: "remote" }));
}

/** The stored autonomy of `pm/<slug>` as origin has it (its text, `none` without the line), as last fetched or pushed; null when that can't be read. */
export async function autonomyOnOrigin(root: string, slug: string): Promise<string | null> {
  const out = await gitAsync(root, ["show", `refs/remotes/origin/pm/${slug}:${planPath(slug)}`]);
  if (out.status !== 0) {
    return null;
  }
  try {
    const a = parsePlan(out.stdout, planPath(slug)).autonomy;
    return a === null ? "none" : autonomyText(a);
  } catch {
    return null;
  }
}

/** `editAutonomy` without blocking the process, for the board's action: the change reaches origin or nothing is written. */
export function editAutonomyAsync(root: string, slug: string, next: PlanAutonomy | null, by: "user" | "pm", now: Date): Promise<AutonomyWrite> {
  const w = autonomyWrite(slug, next, by, now);
  return lockedBranchAsync(root, w.spec, async () => w.result(await writeBranchUnlockedAsync(root, w.spec, w.apply, { checkedOut: "remote", mustPush: true })));
}

export interface HoldWrite extends WriteResult {
  /** The plan before the change and after it. */
  readonly before: Plan;
  readonly plan: Plan;
}

/** One change of a programme's hold and its line together: what the plan becomes, and the commit's subject; `hold` undefined leaves the line as it is. */
export type HoldOp = (plan: Plan) => { readonly hold?: Hold | null; readonly queue: readonly QueueEntry[]; readonly message: string };

/**
 * Holds or releases a programme (0180): the `hold:` line and the `queue:` in one commit on the tip of `pm/<slug>`, made again on a moved
 * tip, so a reorder of the line at the same time is kept. With an `origin` the commit must reach it or nothing is written: a hold only
 * this machine knows would hold nobody elsewhere. A change that leaves the plan as it was writes nothing.
 */
export function editHold(root: string, slug: string, op: HoldOp): HoldWrite {
  const path = planPath(slug);
  let plans: { readonly before: Plan; readonly plan: Plan } | null = null;
  const result = writeBranch(
    root,
    { ...planBranch(slug), what: `the hold of pm/${slug}`, noun: "hold" },
    (view) => {
      const text = view.readMany([path])[0] ?? null;
      if (text === null) {
        throw new GitError(`pm/${slug} has no ${path}; nothing was changed`);
      }
      const before = parsePlan(text, path);
      const next = op(before);
      const same = next.queue.length === before.queue.length && next.queue.every((e, i) => entryId(e) === entryId(before.queue[i] as QueueEntry) && e.since === before.queue[i]?.since);
      const held = next.hold === undefined ? text : setHold(text, next.hold);
      const written = same ? held : setQueue(held, next.queue);
      const plan = parsePlan(written, path);
      if (next.hold != null && (plan.hold?.since !== next.hold.since || plan.hold.words !== next.hold.words)) {
        throw new GitError(`pm/${slug}: the words of the hold can't be kept in the plan's one line; nothing was changed`);
      }
      plans = { before, plan };
      return written === text ? { files: new Map(), message: "" } : { files: new Map([[path, written]]), message: `docs(pm): ${slug} ${next.message}${BY_HOLD}` };
    },
    { checkedOut: "remote", mustPush: hasOrigin(root) },
  );
  if (plans === null) {
    throw new GitError(`pm/${slug}: the hold was not changed`);
  }
  return { ...result, ...(plans as { readonly before: Plan; readonly plan: Plan }) };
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
