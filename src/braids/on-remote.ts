// What `braid clean` asks of a reported reviewer's checkout beyond the checks of every worktree (0088/V): that its commit is on origin, on a branch or
// at or behind a pull request's head, and that no stash may be its work. When git can't say, the answer is a reason to keep the folder.
import { gitSync } from "./gitio.js";
import { halfDeleted } from "./remove-worktree.js";

/** Origin's branch tips and pull request heads: those this repository holds, and how many it doesn't; or why they can't be read. */
export type RemoteTips = { readonly held: readonly string[]; readonly missing: number } | { readonly why: string };

/** Neither a password prompt nor a fetch of a missing commit (a partial clone) while clean only looks. */
const QUIET = { GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1" };

/** Reads them from origin itself: the local `refs/remotes/` may still name a branch that is gone there, and holds no pull request. */
export function remoteTips(root: string): RemoteTips {
  const listed = gitSync(root, ["ls-remote", "origin", "refs/heads/*", "refs/pull/*/head"], { env: QUIET });
  if (listed.status !== 0) {
    return { why: "origin can't be read, so whether its commit is there can't be told" };
  }
  const tips = [...new Set([...listed.stdout.matchAll(/^([0-9a-f]{40,64})\trefs\/(?:heads\/.+|pull\/\d+\/head)$/gm)].map((m) => m[1] as string))];
  const found = gitSync(root, ["cat-file", "--batch-check=%(objectname) %(objecttype)"], { env: QUIET, input: tips.map((t) => `${t}\n`).join("") });
  if (found.status !== 0) {
    return { why: "git can't say which of origin's commits are here" };
  }
  const held = [...found.stdout.matchAll(/^([0-9a-f]+) commit$/gm)].map((m) => m[1] as string);
  return { held, missing: tips.length - held.length };
}

/** Why the commit isn't known to be on origin, or null when it is at or behind one of the tips. */
export function notOnRemote(root: string, commit: string, tips: RemoteTips): string | null {
  if (commit === "") {
    return "its HEAD can't be read";
  }
  if ("why" in tips) {
    return tips.why;
  }
  if (tips.held.includes(commit)) {
    return null;
  }
  const r = gitSync(root, ["rev-list", "-n", "1", "--stdin"], { env: QUIET, input: [commit, ...tips.held.map((t) => `^${t}`), ""].join("\n") });
  if (r.status !== 0) {
    return `whether its commit ${commit.slice(0, 9)} is on origin can't be told`;
  }
  if (r.stdout.trim() === "") {
    return null;
  }
  return tips.missing === 0
    ? `its commit ${commit.slice(0, 9)} is on no branch of origin, nor at or behind a pull request's head`
    : `its commit ${commit.slice(0, 9)} is on no branch or pull request of origin that is known here, and ${tips.missing} of origin's heads are not in this repository, so it can't be told whether it is behind one of those (git fetch)`;
}

/**
 * Why a stash may be work of the worktree at `path`, or null (0088/V). Git keeps one stash list for all worktrees and doesn't say where an entry was made: one counts
 * when it was made on a commit this checkout has been on, since it has been there. The entry itself stays in the list whatever becomes of the folder.
 */
export function mayHaveStashed(root: string, path: string): string | null {
  const why = "a stash was made on a commit it has been on, and may be its work";
  const list = gitSync(root, ["for-each-ref", "refs/stash"]);
  if (list.status === 0 && list.stdout.trim() === "") {
    return null;
  }
  const stashes = gitSync(root, ["log", "-g", "--format=%ct %P", "refs/stash", "--"]);
  // `%gd` with a date gives when HEAD came to each commit.
  const log = ["log", "-g", "--date=unix", "--format=%H %gd", "HEAD", "--"];
  // Git run in a half-deleted folder doesn't answer for it (0088/I).
  const record = halfDeleted(root, path);
  const been = record === null ? gitSync(path, log) : gitSync(root, [`--git-dir=${record}`, ...log]);
  if (list.status !== 0 || stashes.status !== 0 || been.status !== 0) {
    return "whether a stash was made in it can't be told";
  }
  const steps = [...been.stdout.matchAll(/^([0-9a-f]+) .*\{(\d+)\}$/gm)].map((m) => ({ commit: m[1] as string, at: Number(m[2]) }));
  if (steps.length === 0) {
    return "whether a stash was made in it can't be told";
  }
  const since = Math.min(...steps.map((s) => s.at));
  const commits = new Set(steps.map((s) => s.commit));
  return [...stashes.stdout.matchAll(/^(\d+) ([0-9a-f]+)/gm)].some((m) => Number(m[1]) >= since && commits.has(m[2] as string)) ? why : null;
}
