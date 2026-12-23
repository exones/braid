import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, listed, load, repo, resetGithubMemory, src, startCommand } from "./support/start-fixtures.ts";

// `braid clean`: removing merged items' worktrees and branches. The `braid start` tests are in start.test.ts.

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

/** Braid 0001 with A and B started (A, B Done and merged on GitHub), and C started but unmerged. */
async function started() {
  const r = repo();
  for (const l of ["A", "B", "C"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  // The braid branch merges into main with a merge commit: A, B and C are then in this checkout's HEAD.
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
  return { ...r, prs };
}


test("clean is a dry run: it lists merged items' worktrees and branches and changes nothing", async () => {
  const { root, env, wt, prs } = await started();
  const out = await cleanCommand(root, [], src(prs), env);
  assert.match(out, /would remove 0001\/A: worktree .*0001-A and branch braid\/0001\/A-first \(PR #5 merged\)/);
  assert.doesNotMatch(out, /would remove .*0001-C/);
  assert.match(out, /keep .*0001-C: its item 0001\/C isn't finished/);
  assert.match(out, /worktrees: 2 would be removed, 1 kept/);
  assert.match(out, /dry run: run again with --yes/);
  assert.ok(existsSync(join(wt, "proj", "0001-A")));
  assert.equal(gone(root, "braid/0001/A-first"), false);
});

test("clean --yes removes merged worktrees and local branches, not unmerged items or remote branches", async () => {
  const { root, env, wt, prs } = await started();
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /removed 0001\/A:/);
  assert.equal(existsSync(join(wt, "proj", "0001-A")), false);
  assert.ok(gone(root, "braid/0001/A-first"));
  assert.ok(existsSync(join(wt, "proj", "0001-C")));
  assert.equal(gone(root, "braid/0001/C-third"), false);
  assert.notEqual(git(root, "ls-remote", "--heads", "origin", "braid/0001/A-first"), "");
  const again = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.doesNotMatch(again, /^removed/m);
  assert.match(again, /worktrees: 0 removed, 1 kept/);
});

test("clean keeps a worktree with changes and a branch with commits that are not in HEAD", async () => {
  const { root, env, wt, prs } = await started();
  const a = join(wt, "proj", "0001-A");
  writeFileSync(join(a, "scratch.txt"), "x");
  git(join(wt, "proj", "0001-B"), "commit", "-q", "--allow-empty", "-m", "unpushed work");
  const out = await cleanCommand(root, ["0001", "--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*its worktree has uncommitted changes or untracked files/);
  assert.ok(existsSync(a));
  assert.match(out, /skip 0001\/B: .*merged on GitHub, but its commits are not in origin\/braid\/0001-alpha or origin\/main and its tip is not the merged PR's head/);
  assert.equal(gone(root, "braid/0001/B-second-one"), false);
});

test("clean removes a squash-merged branch whose tip is the merged PR's head, and keeps one with commits after it", async () => {
  const { root, env, wt, prs } = await started();
  const b = join(wt, "proj", "0001-B");
  writeFileSync(join(b, "work.txt"), "work");
  git(b, "add", "work.txt");
  git(b, "commit", "-q", "-m", "work");
  git(b, "push", "-q");
  // GitHub squash-merged it: the base holds the change in a new commit, the branch's commits are in no base.
  git(root, "merge", "-q", "--squash", "braid/0001/B-second-one");
  git(root, "commit", "-q", "-m", "squash B");
  const head = git(b, "rev-parse", "HEAD");
  const squashed = [merged(5, "braid/0001/A-first"), { ...merged(6, "braid/0001/B-second-one"), headRefOid: head }];
  // Without the PR's head the merge can't be told: kept.
  assert.match(await cleanCommand(root, [], src(prs), env), /skip 0001\/B: .*its tip is not the merged PR's head: fetch first, or delete it by hand/);
  const dry = await cleanCommand(root, [], src(squashed), env);
  assert.match(dry, /would remove 0001\/A:/);
  assert.match(dry, /would remove 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one/);
  // A commit after the PR's head is work the merge doesn't hold.
  git(b, "commit", "-q", "--allow-empty", "-m", "after the PR");
  const out = await cleanCommand(root, ["--yes"], src(squashed), env);
  assert.match(out, /removed 0001\/A:/);
  assert.match(out, /skip 0001\/B: .*its tip is not the merged PR's head/);
  assert.ok(existsSync(b));
  git(b, "reset", "-q", "--hard", "HEAD~1");
  assert.match(await cleanCommand(root, ["--yes"], src(squashed), env), /removed 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one/);
  assert.ok(gone(root, "braid/0001/B-second-one"));
  assert.equal(existsSync(b), false);
});

test("clean leaves a worktree outside the worktree folder unless the strand is named", async () => {
  const { root, env, wt, prs } = await started();
  git(root, "worktree", "remove", join(wt, "proj", "0001-A"));
  const elsewhere = join(wt, "mine");
  git(root, "worktree", "add", "-q", elsewhere, "braid/0001/A-first");
  const out = await cleanCommand(root, ["0001", "--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*not in the braid worktree folder/);
  assert.ok(existsSync(elsewhere));
  await cleanCommand(root, ["0001/A", "--yes"], src(prs), env);
  assert.equal(existsSync(elsewhere), false);
  assert.ok(gone(root, "braid/0001/A-first"));
});

test("clean never removes the checked-out branch, and refuses when GitHub can't be read or the ids are bad", async () => {
  const { root, env, wt, prs } = await started();
  git(root, "worktree", "remove", join(wt, "proj", "0001-A"));
  git(root, "checkout", "-q", "braid/0001/A-first");
  assert.match(await cleanCommand(root, ["--yes"], src(prs), env), /skip 0001\/A: .*checked out in this checkout/);
  assert.equal(gone(root, "braid/0001/A-first"), false);
  const down = { ...src(), gh: () => ({ status: 1, stdout: "", stderr: "gh auth login needed" }) };
  await assert.rejects(cleanCommand(root, ["--yes"], down, env), /GitHub could not be read/);
  await assert.rejects(cleanCommand(root, ["--nope"], src(prs), env), /usage: braid clean/);
});

test("clean says a worktree is still in use and keeps it (Windows holds a working directory)", { skip: process.platform !== "win32" }, async () => {
  const { root, env, wt, prs } = await started();
  const a = join(wt, "proj", "0001-A");
  // Holds the folder until the test ends (stdin closes, or the test kills it), not for a fixed time a loaded machine could outlast.
  const holder = spawn(process.execPath, ["-e", "process.stdin.resume()"], { cwd: a, stdio: ["pipe", "ignore", "ignore"] });
  try {
    await new Promise((r) => setTimeout(r, 500));
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.match(out, /skip 0001\/A: .*still in use, retry later/);
    assert.ok(existsSync(join(a, "BRAID.md")));
    assert.equal(gone(root, "braid/0001/A-first"), false);
  } finally {
    holder.kill();
    await new Promise((r) => setTimeout(r, 300));
  }
});

test("clean still removes a leftover -review checkout of a merged item (made before reviewers were subagents)", async () => {
  const { root, env, wt } = repo();
  await startCommand(root, ["0001/B"], src(), env);
  const worker = join(wt, "proj", "0001-B");
  git(worker, "commit", "-q", "--allow-empty", "-m", "work");
  git(worker, "push", "-q");
  const head = git(worker, "rev-parse", "HEAD");
  // What `braid start 0001/B --review` used to make: a detached checkout of the PR head, and one of the braid's final PR.
  const folder = join(wt, "proj", "0001-B-review");
  git(root, "worktree", "add", "-q", "--detach", folder, head);
  const braidFolder = join(wt, "proj", "0001-review");
  git(root, "worktree", "add", "-q", "--detach", braidFolder, "braid/0001-alpha");
  // Without the PR's head nothing shows that the commit is merged, though a branch on origin holds it (0088/O).
  const kept = await cleanCommand(root, ["--yes"], src([merged(9, "braid/0001/B-second-one")]), env);
  assert.match(kept, /skip 0001\/B: review checkout .*0001-B-review \(PR #9 merged\): .*its commits are not in/);
  assert.ok(existsSync(folder) && existsSync(worker), "unmerged commits keep both");
  resetGithubMemory();
  const done = { ...merged(9, "braid/0001/B-second-one"), headRefOid: head };
  const dry = await cleanCommand(root, [], src([done]), env);
  assert.match(dry, /would remove 0001\/B: review checkout .*0001-B-review \(PR #9 merged\)/);
  assert.ok(existsSync(folder));
  const cleaned = await cleanCommand(root, ["--yes"], src([done]), env);
  assert.match(cleaned, /removed 0001\/B: review checkout/);
  assert.equal(existsSync(folder), false);
  assert.equal(existsSync(worker), false, "its tip is the merged PR's head");
  resetGithubMemory();
  const finalDone = { ...merged(12, "braid/0001-alpha"), headRefOid: git(root, "rev-parse", "braid/0001-alpha") };
  const cleanedBraid = await cleanCommand(root, ["0001", "--yes"], src([done, finalDone]), env);
  assert.match(cleanedBraid, /removed 0001: review checkout .*0001-review/);
  assert.equal(existsSync(braidFolder), false);
});

test("clean removes a merged plan/ branch and its clean worktree, and skips a dirty one and one without a merged PR", async () => {
  const { root, env, wt } = await started();
  for (const slug of ["gone", "dirty", "open"]) {
    git(root, "branch", `plan/${slug}`);
  }
  git(root, "worktree", "add", "-q", join(wt, "plan-gone"), "plan/gone");
  git(root, "worktree", "add", "-q", join(wt, "plan-dirty"), "plan/dirty");
  writeFileSync(join(wt, "plan-dirty", "scratch.txt"), "x");
  const prs = [merged(30, "plan/gone"), merged(31, "plan/dirty"), { ...merged(32, "plan/open"), state: "OPEN", mergedAt: null }];
  const dry = await cleanCommand(root, [], src(prs), env);
  assert.match(dry, /would remove planning branch plan\/gone and worktree .*plan-gone \(PR #30 merged\)/);
  assert.match(dry, /skip planning branch plan\/dirty .*: its worktree has uncommitted changes or untracked files/);
  assert.doesNotMatch(dry, /plan\/open/);
  assert.ok(existsSync(join(wt, "plan-gone")));
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /removed planning branch plan\/gone/);
  assert.equal(existsSync(join(wt, "plan-gone")), false);
  assert.ok(gone(root, "plan/gone"));
  assert.ok(existsSync(join(wt, "plan-dirty")));
  assert.equal(gone(root, "plan/dirty"), false);
  assert.equal(gone(root, "plan/open"), false);
});

test("a new item of a listed project goes to the project's folder, and clean removes it there", async () => {
  const { root, env, wt } = repo();
  await listed([{ name: "renamed", path: root }], async () => {
    await startCommand(root, ["0001/B"], src(), env);
    const folder = join(wt, "renamed", "0001-B");
    assert.ok(existsSync(folder));
    git(root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
    const out = await cleanCommand(root, ["--yes"], src([merged(6, "braid/0001/B-second-one")]), env);
    assert.match(out, /removed 0001\/B:/);
    assert.equal(existsSync(folder), false);
  });
});

test("clean keeps a braid branch whose braid is not Done, even after a merged PR from it, and names why", async () => {
  const { root, env, prs } = await started();
  // An early PR from the braid branch into main merged while the braid went on.
  git(root, "worktree", "prune");
  const early = [...prs, merged(279, "braid/0001-alpha")];
  const out = await cleanCommand(root, ["--yes"], src(early), env);
  assert.match(out, /skip 0001: .*branch braid\/0001-alpha \(PR #279 merged\): its braid is not Done \(Working\); the braid goes on/);
  assert.equal(gone(root, "braid/0001-alpha"), false);
  assert.match(out, /removed 0001\/A:/);
});

test("a dropped braid is finished for clean: its merged branch goes, with no 'its braid is not Done' (0162/A)", async () => {
  const { root, env, prs } = await started();
  git(root, "worktree", "prune");
  const life = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, e: object) => unknown };
  life.recordEvent(root, "0001", { kind: "dropped", at: new Date().toISOString(), why: "replaced", thread: null });
  const out = await cleanCommand(root, ["--yes"], src([...prs, merged(279, "braid/0001-alpha")]), env);
  assert.doesNotMatch(out, /its braid is not Done/);
  assert.equal(gone(root, "braid/0001-alpha"), true, out);
});

/** Stamps Done on the brief at `folder` in the checkout at `cwd` and commits it. */
function stampDone(cwd: string, folder: string): void {
  const file = join(cwd, folder, "brief.md");
  writeFileSync(file, readFileSync(file, "utf8").replace(/^status: .*$/m, "status: Done"));
  git(cwd, "commit", "-q", "-am", "done");
}

test("clean removes a braid's branch when Done is only on origin/<branch>, as an older braid accept left it", async () => {
  const { root, env, prs } = await started();
  // An older braid accept stamped Done on origin/<branch> only; the local branch stays one commit behind.
  git(root, "checkout", "-q", "braid/0001-alpha");
  const behind = git(root, "rev-parse", "HEAD");
  stampDone(root, "braids/0001-alpha");
  // The newest commit's copy wins and a local branch wins a tie: date the stamp a minute later, so a fast run can't tie.
  const later = `${Number(git(root, "log", "-1", "--format=%ct", behind)) + 60} +0000`;
  assert.equal(spawnSync("git", ["commit", "-q", "--amend", "--no-edit"], { cwd: root, env: { ...process.env, GIT_COMMITTER_DATE: later } }).status, 0);
  git(root, "push", "-q", "origin", "braid/0001-alpha");
  git(root, "reset", "-q", "--hard", behind);
  git(root, "checkout", "-q", "main");
  git(root, "worktree", "prune");
  const out = await cleanCommand(root, ["--yes"], src([...prs, merged(279, "braid/0001-alpha")]), env);
  assert.doesNotMatch(out, /skip 0001:/);
  assert.ok(gone(root, "braid/0001-alpha"));
});

test("clean removes a story's branch when Done is only on origin/<branch>", async () => {
  const { root, env } = repo(false);
  await startCommand(root, ["0002", "--force"], src(), env);
  const branch = git(root, "branch", "--list", "braid/0002-*", "--format=%(refname:short)");
  assert.ok(branch !== "");
  const work = join(root, "..", "story-stamp");
  git(root, "worktree", "add", "-q", "--detach", work, `origin/${branch}`);
  stampDone(work, "braids/0002-story");
  git(work, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
  git(root, "worktree", "remove", "--force", work);
  git(root, "fetch", "-q", "origin");
  git(root, "merge", "-q", "--no-ff", "-m", "merge story", branch);
  const out = await cleanCommand(root, ["--yes"], src([merged(8, branch)]), env);
  assert.doesNotMatch(out, /skip 0002:/);
  assert.ok(gone(root, branch));
});

test("clean removes a braid's branch when Done is only on main", async () => {
  const { root, env, prs } = await started();
  stampDone(root, "braids/0001-alpha");
  git(root, "worktree", "prune");
  const out = await cleanCommand(root, ["--yes"], src([...prs, merged(279, "braid/0001-alpha")]), env);
  assert.doesNotMatch(out, /skip 0001:/);
  assert.ok(gone(root, "braid/0001-alpha"));
});
