import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, ok, repo, src, startCommand } from "./support/start-fixtures.ts";

// `braid clean` and a recorded child thread T3 doesn't answer about (lflg). Fixture repositories only.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview, loadReviews }: any = await load("../../dist/braids/reviews.js");

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });
const reviewsOf = (root: string) => (loadReviews(root) as { thread: string }[]).map((r) => r.thread).sort();

/** Strand A merged and its worktree gone; T3's checkout `t3-worker` of it, on the item branch, recorded for the threads `ids`. */
async function withChild(ids: readonly (readonly [string, string])[]) {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  git(r.root, "worktree", "remove", join(r.wt, "proj", "0001-A"));
  const home = join(dirname(r.wt), "t3home");
  mkdirSync(home);
  const child = join(home, "t3-worker");
  git(r.root, "worktree", "add", "-q", child, "braid/0001/A-first");
  for (const [thread, role] of ids) {
    recordReview(r.root, "0001/A", thread, undefined, { folder: child, branch: "braid/0001/A-first" }, role);
  }
  return { ...r, child, prs: [merged(5, "braid/0001/A-first")] };
}

/** A T3 with an empty list whose `thread show` says each thread of `child` completed, or nothing for a thread in `silent`. */
const t3Of = (child: string, root: string, silent: readonly string[] = []) => (_r: string, args: readonly string[]) => {
  const id = args[2] ?? "";
  if (args[1] === "list") {
    return Promise.resolve(ok([]));
  }
  if (silent.includes(id)) {
    return Promise.resolve({ status: 1, stdout: "", stderr: "connect ECONNREFUSED" });
  }
  const [worktreePath, branch] = id === "coord" ? [root, "main"] : [child, "braid/0001/A-first"];
  return Promise.resolve(ok({ thread: { status: "completed", worktreePath, branch, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }));
};

test("lflg: a record with a folder is kept, and the folder too, when T3 doesn't answer about its thread", async () => {
  const { root, env, child, prs } = await withChild([["w1", "worker"]]);
  const t3 = t3Of(child, root, ["w1"]);
  for (const args of [[], ["--yes"]]) {
    const out = await cleanCommand(root, args, { ...src(prs), t3 }, env);
    assert.match(out, /skip 0001\/A: worker thread w1: T3 didn't answer for the thread, so the record is kept/, out);
    assert.doesNotMatch(out, /would remove 0001\/A|^removed 0001\/A/m, out);
    assert.ok(existsSync(child), "a running agent's folder is not removed");
    assert.deepEqual(reviewsOf(root), ["w1"]);
  }
});
