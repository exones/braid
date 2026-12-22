// Stale worktree records (0088/H): git's `.git/worktrees/<name>` of a checkout whose `.git` file is gone. Either the folder is gone too, or a
// removal stopped midway and left files (a half-deleted worktree). `git worktree prune` drops every stale record at once, and a record can be the
// only thing that points at a commit, so braid prunes only through `pruneRecords`, which holds back the ones that must stay.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gitSync } from "./gitio.js";
import { normPath as norm } from "./worktrees.js";

/** Why such a folder stays. The same words while git lists it and after its record is pruned, so the cleanup request doesn't change between runs. */
export const HALF_DELETED = "a half-deleted worktree or a stray folder: it has no .git link, so braid can't tell whether its files hold work; delete the folder if you don't need it";

const unlinked = (path: string): boolean => !existsSync(join(path, ".git"));
/** Whether a listed worktree's folder is there without its `.git`. */
export const halfDeleted = (path: string): boolean => existsSync(path) && unlinked(path);

/** Why the record of the worktree at `path` must stay, or null when dropping it loses no commit: nothing else may point at a detached HEAD or hold its submodules. */
export function recordNeeded(root: string, path: string, branch: string | null, head: string): string | null {
  if (branch === null) {
    const r = gitSync(root, ["rev-list", "-n", "1", head, "--not", "--branches", "--remotes"]);
    if (r.status !== 0 || r.stdout.trim() !== "") {
      return "its HEAD is a commit on no branch and no remote, and only the record points at it";
    }
  }
  const admins = join(gitSync(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).stdout.trim(), "worktrees");
  try {
    const own = readdirSync(admins).find((n) => existsSync(join(admins, n, "gitdir")) && norm(dirname(readFileSync(join(admins, n, "gitdir"), "utf8").trim())) === norm(path));
    return own === undefined ? "its record can't be found" : existsSync(join(admins, own, "modules")) ? "it holds the git folders of its submodules" : null;
  } catch {
    return "its record can't be read";
  }
}

/**
 * `git worktree prune`, for the records at `judged` (the caller checked them) and those whose folder is gone and that nothing needs. The others
 * are locked while it runs, as git has no prune of one record; when one can't be locked, nothing is pruned.
 */
export function pruneRecords(root: string, judged: readonly string[] = []): void {
  const wanted = new Set(judged.map(norm));
  const held: string[] = [];
  try {
    for (const block of gitSync(root, ["worktree", "list", "--porcelain"]).stdout.split(/\r?\n\r?\n/).slice(1)) {
      const path = /^worktree (.+)$/m.exec(block)?.[1];
      if (path === undefined || !unlinked(path) || /^locked/m.test(block) || wanted.has(norm(path))) {
        continue;
      }
      if (existsSync(path) || recordNeeded(root, path, /^branch (.+)$/m.exec(block)?.[1] ?? null, /^HEAD (.+)$/m.exec(block)?.[1] ?? "") !== null) {
        if (gitSync(root, ["worktree", "lock", "--reason", "braid: kept while pruning", path]).status !== 0) {
          return;
        }
        held.push(path);
      }
    }
    gitSync(root, ["worktree", "prune"]);
  } finally {
    held.forEach((p) => gitSync(root, ["worktree", "unlock", p]));
  }
}
