import assert from "node:assert/strict";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// 0088/H: a removal stopped midway leaves a worktree's folder without its `.git` while git still lists it. The folder always stays, with its size
// and a plain reason; its stale record is pruned unless it is locked or the only thing that points at its commit.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { loadRecord }: any = await load("../../dist/braids/requests.js");
const merged = { number: 5, url: "https://github.com/o/r/pull/5", state: "MERGED", headRefName: "braid/0001/A-first", mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] };
const requests = (root: string): any[] => loadRecord(root).requests.filter((q: any) => q.key === "cleanup" && q.state === "open");

async function half() {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  const a = join(r.wt, "proj", "0001-A");
  rmSync(join(a, ".git"));
  writeFileSync(join(a, "left.bin"), "x".repeat(3000));
  return { ...r, a, clean: (...args: string[]) => cleanCommand(r.root, args, src([merged]), r.env) };
}

test("a merged item's half-deleted worktree: the folder stays with its size and reason, its record and merged branch go, and a second run changes nothing", async () => {
  const { root, a, clean } = await half();
  const dry = await clean();
  assert.match(dry, /would prune the stale worktree record of .*0001-A/);
  assert.match(dry, /would remove 0001\/A: branch braid\/0001\/A-first/);
  assert.match(git(root, "worktree", "list", "--porcelain"), /0001-A/, "a dry run changes nothing");
  assert.equal(gone(root, "braid/0001/A-first"), false);

  const out = await clean("--yes");
  assert.match(out, /pruned the stale worktree record of .*0001-A/);
  assert.match(out, /keep orphan folder .*0001-A \(\d.* KB\): a half-deleted worktree/);
  assert.ok(existsSync(join(a, "left.bin")), "the folder is never removed");
  assert.doesNotMatch(git(root, "worktree", "list", "--porcelain"), /0001-A/);
  assert.equal(gone(root, "braid/0001/A-first"), true);
  const [q] = requests(root);
  assert.match(q.context, /^- 0001-A \(0001\/A\) \[\d.* KB\]: a half-deleted worktree or a stray folder: it has no \.git link/m);

  const again = await clean("--yes");
  assert.match(again, /cleanup request \S+ unchanged: 1 folder/);
  assert.deepEqual(requests(root).map((x) => [x.handle, x.context]), [[q.handle, q.context]]);
  assert.ok(existsSync(join(a, "left.bin")));
});

test("a run of one braid prunes the record and names the folder; a locked record stays, and its branch with it", async () => {
  const w = await half();
  git(w.root, "worktree", "lock", "--reason", "mine", w.a);
  const locked = await w.clean("0001", "--yes");
  assert.match(locked, /keep .*0001-A \(.* KB\): a half-deleted worktree.*its worktree record stays: it is locked \(mine\)/);
  assert.equal(gone(w.root, "braid/0001/A-first"), false);
  git(w.root, "worktree", "unlock", w.a);
  const out = await w.clean("0001", "--yes");
  assert.match(out, /pruned the stale worktree record.*\nkeep .*0001-A \(.* KB\): a half-deleted worktree/);
  assert.equal(gone(w.root, "braid/0001/A-first"), true);
  assert.ok(existsSync(w.a));
});

test("a record that alone points at a commit stays, its folder there or gone, while another's is pruned", async () => {
  const w = await half();
  const trees = ["0001-B", "0001-C"].map((n) => join(w.wt, "proj", n));
  const heads = trees.map((t) => {
    git(w.root, "worktree", "add", "-q", "--detach", t);
    git(t, "commit", "-q", "--allow-empty", "-m", `only here ${t}`);
    return git(t, "rev-parse", "HEAD").trim();
  });
  rmSync(join(trees[0] as string, ".git"));
  rmSync(trees[1] as string, { recursive: true });
  const out = await w.clean("--yes");
  assert.match(out, /pruned the stale worktree record of .*0001-A/);
  assert.match(out, /keep .*0001-B \(.*\): a half-deleted worktree.*its worktree record stays: its HEAD is a commit on no branch and no remote/);
  const list = git(w.root, "worktree", "list", "--porcelain");
  assert.doesNotMatch(list, /0001-A/);
  assert.ok(heads.every((h) => list.includes(h)), list);
  assert.doesNotMatch(list, /^locked/m, "the lock that held them back is lifted");
});
