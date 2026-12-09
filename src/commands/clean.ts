// `braid clean [<number>|<id>] [--yes]`: removes the worktrees and local branches of items whose
// PR is merged, and of merged planning branches (`plan/<slug>`). A dry run unless `--yes`. It keeps anything whose commits aren't in this checkout's HEAD: a worktree that is in use or has
// changes is kept, a branch is deleted with `git branch -d` only, and remote branches stay. A worktree goes through `removeWorktree`: with submodules too, once
// neither it nor any submodule has uncommitted, untracked or unpushed work (`worktreeKept`, which a dry run also asks). The one exception is a recorded subagent's `t3/…` branch whose tip is the merged PR's head or on `origin`: nothing is lost, so it is forced.
import { gitSync } from "../braids/gitio.js";
import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { loadLiveBraids } from "../braids/branches.js";
import { UsageError } from "./braids.js";
import { readGithub, runGh, type Github } from "../board/github.js";
import { read, type Sources } from "./coordinate.js";
import { normPath as norm, reviewFolder } from "../braids/worktrees.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { childRole, dropReviews, loadReviews } from "../braids/reviews.js";
import { parentsCheckout, runT3, showThread, type T3, type T3Runner } from "../board/t3.js";
import { repoName } from "./start.js";
import { removeWorktree, worktreeKept } from "../braids/remove-worktree.js";

interface Worktree {
  readonly path: string;
  readonly branch: string | null;
}

function git(root: string, args: readonly string[]) {
  return gitSync(root, args);
}

function worktrees(root: string): Worktree[] {
  const r = git(root, ["worktree", "list", "--porcelain"]);
  const out: Worktree[] = [];
  for (const block of r.stdout.split(/\r?\n\r?\n/)) {
    const path = /^worktree (.+)$/m.exec(block)?.[1];
    if (path !== undefined) {
      out.push({ path, branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null });
    }
  }
  return out;
}


/** Whether the folder can be renamed and back: on Windows a process using it as working directory prevents that. */
function free(folder: string): boolean {
  const probe = `${folder}.braid-probe`;
  try {
    renameSync(folder, probe);
  } catch {
    return false;
  }
  try {
    renameSync(probe, folder);
  } catch {
    return false;
  }
  return true;
}

/** Why a folder or branch must stay, whatever a record or its name says; null when nothing holds it. `own` is the thread whose record is being cleaned. */
type Held = (folder: string | null, branch: string | null, own?: string) => string | null;

/** The main checkout, the caller's own checkout and every other running thread's checkout and branch are held. */
function holder(listed: readonly Worktree[], here: string, t3: T3 | undefined): Held {
  const main = listed[0];
  const mine = listed.find((t) => norm(t.path) === here);
  return (folder, branch, own) => {
    const others = (t3?.occupied ?? []).filter((o) => o.id !== own);
    if (folder !== null) {
      const f = norm(folder);
      if (main !== undefined && norm(main.path) === f) {
        return "it is the main checkout";
      }
      if (f === here) {
        return "checked out in this checkout";
      }
      const user = others.find((o) => o.folder !== null && norm(o.folder) === f);
      if (user !== undefined) {
        return `running thread ${user.id} uses the checkout`;
      }
    }
    if (branch !== null) {
      if (branch === main?.branch) {
        return "the main checkout is on the branch";
      }
      if (branch === mine?.branch) {
        return "this checkout is on the branch";
      }
      const user = others.find((o) => o.branch === branch);
      if (user !== undefined) {
        return `running thread ${user.id} uses the branch`;
      }
    }
    return null;
  };
}

/** Merged `plan/<slug>` branches (the PR that planned a goal) and their worktrees, kept when the worktree is dirty or in use. */
function plans(root: string, yes: boolean, src: Sources, github: Github | undefined, listed: readonly Worktree[], here: string, held: Held, lines: string[]): void {
  const merged = (github ?? readGithub(root, src.gh ?? runGh, 0)).plans ?? new Map<string, number>();
  for (const branch of git(root, ["branch", "--list", "--format=%(refname:short)", "plan/*"]).stdout.split("\n").map((l) => l.trim()).filter((l) => l !== "")) {
    const pr = merged.get(branch);
    if (pr === undefined) {
      continue;
    }
    const tree = listed.find((t) => t.branch === branch);
    const what = `planning branch ${branch}${tree === undefined ? "" : ` and worktree ${tree.path}`} (PR #${pr} merged)`;
    const why = held(tree?.path ?? null, branch);
    let skip: string | null = null;
    if (tree !== undefined && norm(tree.path) === here) {
      skip = "checked out in this checkout";
    } else if (why !== null) {
      skip = why;
    } else if (git(root, ["merge-base", "--is-ancestor", branch, "HEAD"]).status !== 0) {
      skip = "merged on GitHub, but its commits are not in this checkout's HEAD: pull first, or delete it by hand";
    } else if (tree !== undefined && existsSync(tree.path) && !yes && (skip = worktreeKept(root, tree.path)) !== null) {
      // set in the condition: a dry run names what --yes would keep
    } else if (tree !== undefined && existsSync(tree.path) && yes && !free(tree.path)) {
      skip = "still in use, retry later";
    }
    if (skip !== null) {
      lines.push(`skip ${what}: ${skip}`);
    } else if (!yes) {
      lines.push(`would remove ${what}`);
    } else {
      if (tree !== undefined && existsSync(tree.path)) {
        const r = removeWorktree(root, tree.path);
        if (!r.removed) {
          lines.push(`skip ${what}: ${r.why}`);
          continue;
        }
      } else if (tree !== undefined) {
        git(root, ["worktree", "prune"]);
      }
      const b = git(root, ["branch", "-d", branch]);
      lines.push(b.status === 0 ? `removed ${what}` : `kept ${branch}: not fully merged here (${(b.stderr || b.stdout).trim().split("\n")[0] ?? ""})`);
    }
  }
}

/**
 * The recorded review threads of a merged item (`braid review`). A record holds the folder and branch T3 gave for the reviewer's checkout
 * when it was recorded; they are removed when the folder is a registered worktree of this repository that nothing holds (`holder`)
 * and T3 doesn't say the thread runs (a thread T3 doesn't know counts as not running); then the record goes. A branch is deleted
 * only when it is a `t3/…` branch: forced when its tip is the merged PR's head or is on a remote-tracking ref of `origin` (no commit is lost), else with `git branch -d`, which keeps one with commits found nowhere else. A record without a folder (T3 gave none when it was recorded, or an older record) falls
 * back to T3: its `worktreePath` and `branch`, only for a subagent's thread; one T3 doesn't know loses its record. When T3 can't be
 * read, everything is kept. A research child ran in its parent's checkout, as did a child whose checkout was recorded as not its own
 * (`kept`) or is its parent thread's: nothing of it is removed, only its record, and the line names the folder kept and why.
 */
async function reviewThreads(root: string, yes: boolean, id: string, pr: number, head: string | undefined, mergedAt: string | undefined, now: Date, t3Ok: boolean, run: T3Runner, listed: readonly Worktree[], held: Held, lines: string[]): Promise<void> {
  const records = loadReviews(root).filter((r) => r.id === id);
  // The merged PR's head is in the repository's history: a checkout sitting there loses nothing.
  const safeHeads = head === undefined ? [] : [head];
  const drop: string[] = [];
  for (const r of records) {
    const label = `${id}: ${childRole(r)} thread ${r.thread}`;
    // A sprinter's record ties its item to the PM's programme, whose Sprinters section shows it "done today" (0134): kept until the day after the merge.
    if (childRole(r) === "sprinter" && mergedToday(mergedAt, now)) {
      lines.push(`keep the record of ${label}: PR #${pr} merged today, and the programme's Sprinters section shows it until tomorrow`);
      continue;
    }
    if (!t3Ok) {
      lines.push(`skip ${label}: T3 could not be read, so its checkout is kept`);
      continue;
    }
    const where = await showThread(run, root, r.thread);
    let folder: string | null;
    let rawBranch: string | null;
    let skip: string | null = null;
    let kept = r.kept ?? null;
    if (childRole(r) === "research" || childRole(r) === "sprinter" || kept !== null) {
      // Older research records hold the parent's checkout and branch: ignore them.
      const shared = r.folder ?? where?.worktreePath;
      if (kept === null && shared != null) {
        kept = { folder: shared, why: `${childRole(r) === "sprinter" ? "a sprinter" : "a research child"} shares its parent's checkout` };
      }
      folder = null;
      rawBranch = null;
    } else if (r.folder !== undefined) {
      folder = r.folder;
      rawBranch = r.branch ?? null;
    } else {
      if (where === null) {
        lines.push(`${yes ? "dropped" : "would drop"} the record of ${label}: T3 doesn't know the thread`);
        drop.push(r.thread);
        continue;
      }
      folder = where.worktreePath;
      rawBranch = where.branch;
      if (where.relationshipToParent === null) {
        skip = "T3 says it is not a subagent's thread";
      }
    }
    // A record made before this was checked, or without a folder, may still give the parent's checkout.
    const parents = folder === null ? null : await parentsCheckout(run, root, where?.parent ?? null, folder, rawBranch);
    if (folder !== null && parents !== null) {
      kept = { folder, why: parents };
      folder = null;
      rawBranch = null;
      skip = null;
    }
    const tree = folder === null ? undefined : listed.find((t) => norm(t.path) === norm(folder as string));
    const branch = rawBranch !== null && rawBranch.startsWith("t3/") ? rawBranch : null;
    const none = kept === null ? "no checkout" : `record only, kept checkout ${kept.folder}: ${kept.why}`;
    const what = `${label}: ${folder === null ? none : `checkout ${folder}`}${branch === null ? "" : ` and branch ${branch}`} (PR #${pr} merged)`;
    if (skip !== null) {
      // set above
    } else if (where?.status === "running") {
      skip = "still running";
    } else if (folder !== null && tree === undefined && existsSync(folder)) {
      skip = "the folder is not a worktree of this repository";
    } else if (held(folder, null, r.thread) !== null) {
      skip = held(folder, null, r.thread);
    } else if (tree !== undefined && !yes && existsSync(tree.path) && (skip = worktreeKept(root, tree.path, safeHeads)) !== null) {
      // set in the condition: a dry run names what --yes would keep
    } else if (tree !== undefined && yes && existsSync(tree.path) && !free(tree.path)) {
      skip = "still in use, retry later";
    }
    if (skip !== null) {
      lines.push(`skip ${what}: ${skip}`);
      continue;
    }
    const branchHeld = branch === null ? null : held(null, branch, r.thread);
    let note = branchHeld === null ? "" : `; kept branch ${branch}: ${branchHeld}`;
    if (!yes) {
      lines.push(`would remove ${what}${note}`);
      continue;
    }
    if (tree !== undefined && existsSync(tree.path)) {
      const rm = removeWorktree(root, tree.path, safeHeads);
      if (!rm.removed) {
        lines.push(`skip ${what}: ${rm.why}`);
        continue;
      }
    } else if (tree !== undefined) {
      git(root, ["worktree", "prune"]);
    }
    if (branch !== null && branchHeld === null && git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]).status === 0) {
      // `git branch -d` checks this checkout's HEAD, but the reviewer sits at the PR head or a commit HEAD lacks. Nothing is lost when the tip is the merged PR's head or on origin.
      const tip = git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]).stdout.trim();
      const safe = (head !== undefined && head === tip) || git(root, ["branch", "-r", "--contains", tip, "--list", "origin/*"]).stdout.trim() !== "";
      const b = git(root, ["branch", safe ? "-D" : "-d", branch]);
      note = b.status === 0 ? "" : `; kept branch ${branch}: not fully merged here (${(b.stderr || b.stdout).trim().split("\n")[0] ?? ""})`;
    }
    lines.push(`removed ${what}${note}`);
    drop.push(r.thread);
  }
  if (yes) {
    dropReviews(root, id, drop);
  }
}

/** Whether a PR merged on the clock's local day (or later); false when GitHub gave no merge time. */
export function mergedToday(mergedAt: string | undefined, now: Date): boolean {
  const at = mergedAt === undefined ? Number.NaN : Date.parse(mergedAt);
  if (Number.isNaN(at)) {
    return false;
  }
  const day = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return day(new Date(at)) >= day(now);
}

export async function cleanCommand(root: string, args: readonly string[], src: Sources = {}, env: NodeJS.ProcessEnv = process.env, now: () => Date = () => new Date()): Promise<string> {
  const yes = args.includes("--yes");
  const ids = args.filter((a) => a !== "--yes");
  const m = ids.length <= 1 ? /^(\d{1,4})(?:\/([A-Z]))?$/.exec(ids[0] ?? "0") : null;
  if (m === null || ids.some((a) => a.startsWith("--"))) {
    throw new UsageError("usage: braid clean [<number>|<id>] [--yes]  (a dry run unless --yes)");
  }
  const only = ids.length === 0 ? null : { number: (m[1] ?? "").padStart(4, "0"), letter: m[2] ?? null };
  const numbers = only === null ? loadLiveBraids(root).map((b) => b.number) : [only.number];

  repoName(root);
  const worktreesRoot = norm(agentsDir(root, env));
  const listed = worktrees(root);
  const here = norm(root);
  const lines: string[] = [];
  let notes = "";
  let first: Awaited<ReturnType<typeof read>> | undefined;
  for (const number of numbers) {
    const w = await read(root, number, "clean", src, first);
    first ??= w;
    const held = holder(listed, here, w.t3);
    if (w.github.status.state !== "ok") {
      throw new UsageError(`GitHub could not be read (${w.github.status.reason}); merged PRs can't be told, nothing was cleaned`);
    }
    const items = [
      { id: number, letter: null as string | null, card: w.card },
      ...w.card.strands.map((s) => ({ id: s.id, letter: s.id.slice(5), card: s })),
    ].filter((i) => only === null || only.letter === null || i.letter === only.letter);
    for (const item of items) {
      if (item.card.pr?.state !== "merged") {
        continue;
      }
      await reviewThreads(root, yes, item.id, item.card.pr.number, item.card.pr.head, item.card.pr.mergedAt, now(), w.t3.status.state === "ok", src.t3 ?? runT3, listed, held, lines);
      // A leftover reviewer checkout from before 0039 (`braid start <id> --review`, detached at the PR head) goes with the merged item.
      const revPath = norm(join(worktreesRoot, reviewFolder(number, item.letter)));
      const rev = listed.find((t) => norm(t.path) === revPath);
      if (rev !== undefined) {
        const what = `${item.id}: review checkout ${rev.path} (PR #${item.card.pr.number} merged)`;
        const safeHeads = item.card.pr.head === undefined ? [] : [item.card.pr.head];
        const why = held(rev.path, null) ?? (!yes && existsSync(rev.path) ? worktreeKept(root, rev.path, safeHeads) : null);
        if (why !== null) {
          lines.push(`skip ${what}: ${why}`);
        } else if (!yes) {
          lines.push(`would remove ${what}`);
        } else if (existsSync(rev.path) && !free(rev.path)) {
          lines.push(`skip ${what}: still in use, retry later`);
        } else if (!existsSync(rev.path)) {
          git(root, ["worktree", "prune"]);
          lines.push(`removed ${what}`);
        } else {
          const r = removeWorktree(root, rev.path, safeHeads);
          lines.push(r.removed ? `removed ${what}` : `skip ${what}: ${r.why}`);
        }
      }
      for (const ref of w.refs.filter((r) => r.local && r.number === number && r.letter === item.letter)) {
        const tree = listed.find((t) => t.branch === ref.branch);
        const named = only?.letter !== null && only?.letter !== undefined;
        let skip: string | null = null;
        // A braid branch is live until its braid is Done (its PR merged after its strands), whatever earlier PR from it merged (an early PR into main).
        const live = item.letter === null && w.card.status !== "Done" ? `its braid is not Done (${w.card.status})` : null;
        if (live !== null) {
          skip = `${live}; the braid goes on`;
        } else if (tree !== undefined && norm(tree.path) === here) {
          skip = "checked out in this checkout";
        } else if (held(tree?.path ?? null, ref.branch) !== null) {
          skip = held(tree?.path ?? null, ref.branch);
        } else if (git(root, ["merge-base", "--is-ancestor", ref.branch, "HEAD"]).status !== 0) {
          // `git branch -d` also accepts a branch merged into its upstream; that is not enough here.
          skip = "merged on GitHub, but its commits are not in this checkout's HEAD: pull first, or if it was squash-merged, delete it by hand";
        } else if (tree !== undefined && !named && !norm(tree.path).startsWith(`${worktreesRoot}/`)) {
          skip = `its worktree ${tree.path} is not in the braid worktree folder (name the strand to clean it)`;
        } else if (tree !== undefined && !yes && existsSync(tree.path) && (skip = worktreeKept(root, tree.path)) !== null) {
          // set in the condition: a dry run names what --yes would keep
        } else if (tree !== undefined && yes && !free(tree.path)) {
          skip = "still in use, retry later";
        }
        const what = `${item.id}: ${tree === undefined ? "" : `worktree ${tree.path} and `}branch ${ref.branch} (PR #${item.card.pr.number} merged)`;
        if (skip !== null) {
          lines.push(`skip ${what}: ${skip}`);
          continue;
        }
        if (!yes) {
          lines.push(`would remove ${what}`);
          continue;
        }
        if (tree !== undefined && existsSync(tree.path)) {
          const r = removeWorktree(root, tree.path);
          if (!r.removed) {
            lines.push(`skip ${what}: ${r.why}`);
            continue;
          }
        } else if (tree !== undefined) {
          git(root, ["worktree", "prune"]);
        }
        const b = git(root, ["branch", "-d", ref.branch]);
        lines.push(b.status === 0 ? `removed ${what}` : `kept branch ${ref.branch} of ${item.id}: not fully merged here (${(b.stderr || b.stdout).trim().split("\n")[0] ?? ""})`);
      }
    }
    if (w.t3.status.state !== "ok") {
      notes = `note: T3 could not be read (${w.t3.status.reason}); a running agent in a merged item's worktree can't be ruled out\n`;
    }
  }
  if (only === null) {
    plans(root, yes, src, first?.github, listed, here, holder(listed, here, first?.t3), lines);
  }
  const head = lines.length === 0 ? "nothing to clean\n" : `${lines.join("\n")}\n`;
  return `${head}${yes || lines.length === 0 ? "" : "dry run: run again with --yes to do it\n"}${notes}`;
}
