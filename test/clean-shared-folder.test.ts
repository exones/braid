import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, ok, repo, src, startCommand } from "./support/start-fixtures.ts";

// `braid clean` and two recorded child threads on one folder (0187/H, w7fx): finished records stop holding it for each other. Fixture repositories only.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview, loadReviews }: any = await load("../../dist/braids/reviews.js");
const { LIVE_STATUSES }: any = await load("../../dist/board/t3-mcp.js");

const BRANCH = "braid/0001/A-first";
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });
const reviewsOf = (root: string) => (loadReviews(root) as { thread: string }[]).map((r) => r.thread).sort();

/** Strand A merged and its item worktree gone; T3's checkout `t3-worker` of it, recorded for each `[thread, role, item]`. */
async function shared(records: readonly (readonly [string, string, string?])[] = [["w1", "worker"], ["w2", "review"]]) {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  git(r.root, "worktree", "remove", join(r.wt, "proj", "0001-A"));
  const home = join(dirname(r.wt), "t3home");
  mkdirSync(home);
  const child = join(home, "t3-worker");
  git(r.root, "worktree", "add", "-q", child, BRANCH);
  for (const [thread, role, item] of records) {
    recordReview(r.root, item ?? "0001/A", thread, undefined, { folder: child, branch: BRANCH }, role);
  }
  return { ...r, child, prs: [merged(5, BRANCH)] };
}

/** A T3 whose `thread show` says `status[thread]` (else `completed`; null: an answer with no status), gives no answer for a thread in `silent`, says it doesn't have one in `forgotten`, and lists `list`. */
const t3Of = (child: string, root: string, { status = {}, silent = [], forgotten = [], list = [] }: { status?: Record<string, string | null>; silent?: readonly string[]; forgotten?: readonly string[]; list?: readonly object[] } = {}) => (_r: string, args: readonly string[]) => {
  const id = args[2] ?? "";
  if (args[1] === "list") {
    return Promise.resolve(ok(list));
  }
  if (silent.includes(id)) {
    return Promise.resolve({ status: 1, stdout: "", stderr: "connect ECONNREFUSED" });
  }
  if (forgotten.includes(id)) {
    return Promise.resolve({ status: 1, stdout: "", stderr: `thread ${id} is no longer available` });
  }
  const [worktreePath, branch] = id === "coord" ? [root, "main"] : [child, BRANCH];
  return Promise.resolve(ok({ thread: { status: id in status ? status[id] : "completed", worktreePath, branch, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }));
};

/** Runs `runs` (the dry run and `--yes`): each must leave the folder and every record, and `line` must say why. */
async function stays(f: Awaited<ReturnType<typeof shared>>, t3: ReturnType<typeof t3Of>, line: RegExp, runs: readonly string[][] = [[], ["--yes"]]): Promise<void> {
  const before = reviewsOf(f.root);
  for (const args of runs) {
    const out = await cleanCommand(f.root, args, { ...src(f.prs), t3 }, f.env);
    assert.match(out, line, out);
    assert.doesNotMatch(out, /(would remove|^removed) 0001(\/A)?: \w+ thread/m, out);
    assert.ok(existsSync(f.child), "the folder stays");
    assert.deepEqual(reviewsOf(f.root), before);
  }
}

test("two finished records on one folder no longer keep it: the folder and both records go", async () => {
  const { root, env, child, prs } = await shared();
  const t3 = t3Of(child, root);
  const dry = await cleanCommand(root, [], { ...src(prs), t3 }, env);
  assert.doesNotMatch(dry, /it is the checkout of/, dry);
  assert.match(dry, /would remove 0001\/A: worker thread w1: checkout /, dry);
  assert.match(dry, /would remove 0001\/A: review thread w2: checkout /, dry);
  assert.ok(existsSync(child), "a dry run removes nothing");
  const out = await cleanCommand(root, ["--yes"], { ...src(prs), t3 }, env);
  assert.equal(existsSync(child), false, out);
  assert.deepEqual(reviewsOf(root), [], out);
  assert.ok(gone(root, BRANCH), "the merged item branch goes in the same run");
});

test("two records whose threads T3 no longer has count as finished: the folder and both records go", async () => {
  const { root, env, child, prs } = await shared();
  const out = await cleanCommand(root, ["--yes"], { ...src(prs), t3: t3Of(child, root, { forgotten: ["w1", "w2"] }) }, env);
  assert.equal(existsSync(child), false, out);
  assert.deepEqual(reviewsOf(root), [], out);
});

test("stays: two forgotten threads, but the folder has uncommitted changes", async () => {
  const f = await shared();
  writeFileSync(join(f.child, "work.txt"), "unsaved\n");
  await stays(f, t3Of(f.child, f.root, { forgotten: ["w1", "w2"] }), /skip 0001\/A: worker thread w1: .*untracked/);
  assert.equal(readFileSync(join(f.child, "work.txt"), "utf8"), "unsaved\n");
});

test("stays: T3 answers about a thread with no status", async () => {
  const f = await shared();
  await stays(f, t3Of(f.child, f.root, { status: { w2: null } }), /skip 0001\/A: worker thread w1: .*it is the checkout of review thread w2/);
});

test("stays: the other record's item isn't finished", async () => {
  const f = await shared([["w1", "worker"], ["w2", "review", "0001/B"]]);
  await stays(f, t3Of(f.child, f.root), /skip 0001\/A: worker thread w1: .*it is the checkout of review thread w2 of 0001\/B/);
});

test("stays: a record's thread is live, in each live status", async () => {
  const f = await shared();
  for (const status of LIVE_STATUSES as readonly string[]) {
    // Either record's thread: the other's hold isn't lifted for a live thread's own record either.
    for (const live of ["w1", "w2"]) {
      const other = live === "w1" ? "w2" : "w1";
      const line = new RegExp(`thread ${other}: .*(it is the checkout of \\w+ thread ${live}|running thread ${live} uses)`);
      await stays(f, t3Of(f.child, f.root, { status: { [live]: status } }), line, status === "queued" ? [[], ["--yes"]] : [[]]);
    }
  }
});

test("stays: T3 doesn't answer about a record's thread", async () => {
  const f = await shared();
  await stays(f, t3Of(f.child, f.root, { silent: ["w2"] }), /skip 0001\/A: worker thread w1: .*it is the checkout of review thread w2/);
});

test("stays: a braid's early PR merged while the braid isn't Done", async () => {
  const f = await shared([["w1", "worker", "0001"], ["w2", "review", "0001"]]);
  f.prs.push(merged(6, "braid/0001-alpha"));
  await stays(f, t3Of(f.child, f.root), /skip 0001: worker thread w1: .*it is the checkout of review thread w2 of 0001/);
});

test("stays: the folder has uncommitted changes", async () => {
  const f = await shared();
  writeFileSync(join(f.child, "work.txt"), "unsaved\n");
  await stays(f, t3Of(f.child, f.root), /skip 0001\/A: worker thread w1: .*untracked/);
  assert.equal(readFileSync(join(f.child, "work.txt"), "utf8"), "unsaved\n");
});

test("stays: the folder has commits on no branch and no remote", async () => {
  const f = await shared();
  git(f.child, "checkout", "-q", "--detach");
  git(f.child, "commit", "-q", "--allow-empty", "-m", "unpushed");
  await stays(f, t3Of(f.child, f.root), /skip 0001\/A: worker thread w1: .*on no branch and no remote/);
});

test("unpushed commits on the folder's branch: the folder goes, the branch keeps them", async () => {
  const f = await shared();
  git(f.child, "commit", "-q", "--allow-empty", "-m", "unpushed");
  const tip = git(f.child, "rev-parse", "HEAD");
  const out = await cleanCommand(f.root, ["--yes"], { ...src(f.prs), t3: t3Of(f.child, f.root) }, f.env);
  assert.equal(existsSync(f.child), false, out);
  assert.equal(git(f.root, "rev-parse", BRANCH), tip, out);
});

test("stays: T3 lists the folder as another thread's checkout", async () => {
  const f = await shared();
  const listed = (...ids: string[]) => t3Of(f.child, f.root, { list: ids.map((threadId) => ({ threadId, status: "completed", title: "a listed thread", worktreePath: f.child })) });
  // A thread neither record is of, and T3 listing both records' own threads: each record is then held by the other's listing.
  await stays(f, listed("other"), /skip 0001\/A: worker thread w1: .*T3 lists it as the checkout of thread other/);
  await stays(f, listed("w1", "w2"), /skip 0001\/A: worker thread w1: .*T3 lists it as the checkout of thread w2/);
});

test("T3 lists the folder for one of the two finished records' own threads only: that record removes it, the other record stays", async () => {
  const f = await shared();
  const t3 = t3Of(f.child, f.root, { list: [{ threadId: "w2", status: "completed", title: "a listed thread", worktreePath: f.child }] });
  const out = await cleanCommand(f.root, ["--yes"], { ...src(f.prs), t3 }, f.env);
  assert.match(out, /skip 0001\/A: worker thread w1: .*T3 lists it as the checkout of thread w2/, out);
  assert.match(out, /^removed 0001\/A: review thread w2: checkout /m, out);
  assert.equal(existsSync(f.child), false, out);
  assert.deepEqual(reviewsOf(f.root), ["w1"]);
  // A later run: w1 is still held for as long as T3 lists w2 with that folder.
  const next = await cleanCommand(f.root, ["--yes"], { ...src(f.prs), t3 }, f.env);
  assert.match(next, /skip 0001\/A: worker thread w1: .*T3 lists it as the checkout of thread w2/, next);
  assert.deepEqual(reviewsOf(f.root), ["w1"], next);
});
