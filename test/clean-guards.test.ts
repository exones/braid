import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { cleanCommand, git, gone, load, ok, repo, src, startCommand } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// 0159/B: the branch and folder guards of `braid clean`: a branch a worktree has checked out is kept (xv4b), an unpushed submodule tag keeps its
// folder (qaam), a recorded worker child's item branch goes with its checkout (7uiu), `braid clean <id>` says what it skips (hnu4), a real git
// failure shows its reason (zdvr), and an idle thread's checkout is never swept (0159/A's follow-up). Fixture repositories only.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { deleteBranchAt }: any = await load("../../dist/commands/clean.js");
const { worktreeUnsafe, failureReason }: any = await load("../../dist/braids/remove-worktree.js");
const { recordReview, loadReviews }: any = await load("../../dist/braids/reviews.js");

const file = ["-c", "protocol.file.allow=always"];
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

async function started(letters = ["A"]) {
  const r = repo();
  for (const l of letters) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  return { ...r, a: join(r.wt, "proj", "0001-A"), prs: [merged(5, "braid/0001/A-first")] };
}

test("xv4b: deleteBranchAt keeps a branch a worktree has checked out and says where; a free branch goes", async () => {
  const { root, a } = await started();
  const tip = git(root, "rev-parse", "braid/0001/A-first");
  const kept = deleteBranchAt(root, "braid/0001/A-first", tip);
  assert.notEqual(kept.status, 0);
  assert.match(kept.stderr, /checked out in worktree .*0001-A, kept/);
  assert.equal(gone(root, "braid/0001/A-first"), false);
  git(root, "worktree", "remove", "--force", a);
  assert.equal(deleteBranchAt(root, "braid/0001/A-first", tip).status, 0);
  assert.equal(gone(root, "braid/0001/A-first"), true);
  // When in doubt, keep: a worktree list that can't be read (here, a repository that isn't there) rules nothing out.
  const blind = deleteBranchAt(join(root, "missing"), "braid/0001/A-first", tip);
  assert.notEqual(blind.status, 0);
  assert.match(blind.stderr, /worktree list can't be read .* kept$/);
});

// zdvr: a real git failure through worktreeUnsafe, shown end to end.
test("zdvr: a worktree git can't run in keeps its reason, which never says exit 0", async () => {
  const { root, wt } = await started();
  const missing = join(wt, "proj", "not-there");
  const why = worktreeUnsafe(root, missing) as string;
  assert.match(why, /^its worktree can't be read \(.+\)$/);
  assert.doesNotMatch(why, /exit 0/);
  assert.equal(failureReason({ stderr: "", status: 0 }), "no message from git");
  assert.equal(failureReason({ stderr: "", status: 128 }), "exit 128");
  assert.equal(failureReason({ stderr: "fatal: x\nmore", status: 128 }), "fatal: x");
});

/** Braid 0001's worktree A with a submodule `lib` (initialised), whose own repository gets `tag` on a commit no remote has. */
async function withTag(push: boolean) {
  const r = await started();
  const base = dirname(r.root);
  const work = join(base, "lib-work");
  git(base, "init", "-q", "--bare", "-b", "main", "lib.git");
  git(base, "init", "-q", "-b", "main", work);
  writeFileSync(join(work, "lib.txt"), "lib");
  git(work, "add", "-A");
  git(work, ...who, "commit", "-q", "-m", "lib");
  const url = pathToFileURL(join(base, "lib.git")).href;
  git(work, "push", "-q", url, "main");
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  git(r.root, ...file, "submodule", "add", "-q", url, "lib");
  git(r.root, "commit", "-q", "-m", "add lib");
  git(r.root, "push", "-q", "origin", "braid/0001-alpha");
  git(r.root, "checkout", "-q", "main");
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid again", "braid/0001-alpha");
  git(r.a, "merge", "-q", "braid/0001-alpha");
  git(r.a, ...file, "submodule", "update", "-q", "--init");
  const lib = join(r.a, "lib");
  git(lib, ...who, "commit", "-q", "--allow-empty", "-m", "tagged work");
  git(lib, ...who, "tag", "-a", "-m", "release", "v1");
  if (push) {
    git(lib, "push", "-q", "origin", "HEAD:refs/heads/work");
    git(lib, "fetch", "-q", "origin");
  }
  // The submodule's own HEAD stays on the remote's main commit, so no branch or pointer change shows.
  git(lib, "checkout", "-q", "--detach", "origin/main");
  return r;
}

test("qaam: a submodule tag on a commit no remote has keeps the worktree, naming the tag; a pushed one doesn't", async () => {
  const kept = await withTag(false);
  const why = worktreeUnsafe(kept.root, kept.a) as string | null;
  assert.match(why ?? "", /submodule lib has a tag on a commit that is on no remote \(tag v1\)/);
  const out = await cleanCommand(kept.root, ["--yes"], src(kept.prs), kept.env);
  assert.match(out, /skip 0001\/A: .*tag v1/);
  assert.ok(existsSync(kept.a));
  const pushed = await withTag(true);
  assert.equal(worktreeUnsafe(pushed.root, pushed.a), null);
});

test("7uiu: a recorded worker child's item branch goes with its checkout, with no 'name the strand' line", async () => {
  const { root, env, wt, a, prs } = await started();
  // T3 made the worker's checkout outside the braid worktree folder and the worker switched it to the item branch.
  git(root, "worktree", "remove", a);
  const home = join(dirname(wt), "t3home");
  mkdirSync(home);
  const child = join(home, "t3-worker");
  git(root, "worktree", "add", "-q", "--detach", child, "braid/0001/A-first");
  git(child, "switch", "-q", "braid/0001/A-first");
  recordReview(root, "0001/A", "w1", undefined, { folder: child, branch: "braid/0001/A-first" }, "worker");
  useStore([{ id: "coord", folder: root }, { id: "w1", folder: child, parent: "coord" }]);
  const t3 = (_r: string, args: readonly string[]) =>
    Promise.resolve(
      args[1] === "list"
        ? ok([])
        : args[2] === "coord"
          ? ok({ thread: { status: "completed", worktreePath: root, branch: "main", pendingRequestCount: 0 } })
          : ok({ thread: { status: "completed", worktreePath: child, branch: "braid/0001/A-first", relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }),
    );
  const dry = await cleanCommand(root, [], { ...src(prs), t3 }, env);
  assert.doesNotMatch(dry, /name the strand/);
  assert.match(dry, /would remove .*branch braid\/0001\/A-first/);
  const out = await cleanCommand(root, ["0001", "--yes"], { ...src(prs), t3 }, env);
  assert.doesNotMatch(out, /name the strand/);
  assert.equal(existsSync(child), false, "its checkout is removed");
  assert.equal(gone(root, "braid/0001/A-first"), true, "and its item branch");
});

test("hnu4: braid clean <number> and <id> print the skip line for an unreadable folder of their own braid, not another's", async () => {
  const { root, env, prs } = await started();
  mkdirSync(join(root, "braids", "0001-alpha", "D-bare"));
  writeFileSync(join(root, "braids", "0001-alpha", "D-bare", "report.md"), "x\n");
  mkdirSync(join(root, "braids", "0003-broken"));
  writeFileSync(join(root, "braids", "0003-broken", "brief.md"), "no front matter\n");
  for (const arg of ["0001", "0001/A"]) {
    const out = await cleanCommand(root, [arg], src(prs), env);
    assert.match(out, /skip braids\/0001-alpha\/D-bare: can't read braids\/0001-alpha\/D-bare\/brief\.md/, arg);
    assert.doesNotMatch(out, /0003-broken/, arg);
  }
});

// The sweep of unrecorded `t3-*` checkouts holds every folder a T3 thread has, running or not (0159/A's follow-up, leftover zq6u).
test("an idle coordinator's merged t3-* checkout is not swept as unrecorded", async () => {
  const { root, env, wt } = await started();
  const home = join(wt, "proj");
  const idle = join(home, "t3-idle");
  git(root, "worktree", "add", "-q", "--detach", idle, "origin/main");
  const t3 = (_r: string, args: readonly string[]) =>
    Promise.resolve(args[1] === "list" ? ok([{ threadId: "coord-idle", status: "completed", title: "an idle coordinator" }]) : ok({ thread: { status: "completed", worktreePath: idle, branch: null, pendingRequestCount: 0 } }));
  useStore([{ id: "coord-idle", folder: idle }]);
  const live = () => Promise.resolve({ threads: [] });
  const dry = await cleanCommand(root, [], { gh: () => ok([]), t3, live }, env);
  assert.match(dry, /keep .*t3-idle: T3's database has it as the checkout of thread coord-idle/);
  assert.doesNotMatch(dry, /would remove unrecorded T3 checkout .*t3-idle/);
  await cleanCommand(root, ["--yes"], { gh: () => ok([]), t3, live }, env);
  assert.ok(existsSync(idle), "the idle thread's checkout stays");
});

const silent = { status: 1, stdout: "", stderr: "connect ECONNREFUSED" };
const noThread = { status: 1, stdout: "", stderr: "Thread w1 is no longer available. Thread ids belong to one environment." };
const reviewsOf = (root: string) => (loadReviews(root) as { thread: string }[]).map((r) => r.thread).sort();

test("v0sg: a record with no folder is kept when T3 doesn't answer about its thread, and dropped when T3 says it has none", async () => {
  const { root, env, prs } = await started();
  recordReview(root, "0001/A", "w1", undefined, null, "review");
  recordReview(root, "0001/A", "w2", undefined, null, "research");
  const t3 = (answer: typeof silent) => (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? ok([]) : answer);
  // `pool: 2` is the command line's dry run: two passes, the second on the first's answers. Unparsable output is no answer either.
  const garbled = { status: 0, stdout: "<html>", stderr: "" };
  const absent = { status: 127, stdout: "", stderr: "sh: t3: command not found" };
  for (const [args, more, answer] of [[[], {}, silent], [[], { pool: 2 }, silent], [["--yes"], {}, silent], [[], { pool: 2 }, garbled], [["--yes"], {}, garbled], [["--yes"], {}, absent]] as const) {
    const out = await cleanCommand(root, [...args], { ...src(prs), ...more, t3: t3(answer) }, env);
    assert.match(out, /skip 0001\/A: review thread w1: T3 didn't answer for the thread, so the record is kept/, out);
    assert.match(out, /skip 0001\/A: research thread w2: T3 didn't answer for the thread/, out);
    assert.doesNotMatch(out, /drop(ped)? the record|T3 doesn't know/, out);
    assert.deepEqual(reviewsOf(root), ["w1", "w2"]);
  }
  const out = await cleanCommand(root, ["--yes"], { ...src(prs), t3: t3(noThread) }, env);
  assert.match(out, /dropped the record of 0001\/A: review thread w1: T3 doesn't know the thread/, out);
  assert.deepEqual(reviewsOf(root), []);
});

test("5y6e: a research record with no folder says why nothing is removed", async () => {
  const { root, env, prs } = await started();
  recordReview(root, "0001/A", "w3", undefined, null, "research");
  const t3 = (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? ok([]) : ok({ thread: { status: "completed", worktreePath: null, branch: null, pendingRequestCount: 0 } }));
  const out = await cleanCommand(root, [], { ...src(prs), t3 }, env);
  assert.match(out, /would remove 0001\/A: research thread w3: record only, no checkout: a research child shares its parent's checkout, and T3 names no folder for it/, out);
});

// 0097/J: a read that is missing one thread's answer reaches clean as "T3 could not be read", never as a whole list in which nothing else runs.
test("one thread T3 gives no answer for keeps every folder that rests on no thread being there, and says why; with its answer they go", async () => {
  const { root, env, wt, prs } = await started();
  const loose = join(wt, "proj", "t3-loose");
  const two = join(wt, "proj", "t3-two");
  for (const folder of [loose, two]) {
    git(root, "worktree", "add", "-q", "--detach", folder, "origin/main");
  }
  recordReview(root, "0001/A", "w1", undefined, null, "review");
  recordReview(root, "0001/A", "w2", undefined, { folder: two, branch: null }, "worker");
  // What T3 holds: w2, at rest in its checkout. Of w1 there is nothing, in the database either.
  useStore([{ id: "coord", folder: root }, { id: "w2", folder: two, parent: "coord" }]);
  const live = () => Promise.resolve({ threads: [] });
  const t3 = (w1: object) => (_r: string, args: readonly string[]) =>
    Promise.resolve(args[1] === "list" ? ok([]) : args[2] === "w1" ? w1 : args[2] === "w2" ? ok({ thread: { status: "completed", worktreePath: two, branch: null, relationshipToParent: "subagent", pendingRequestCount: 0 } }) : noThread);
  for (const args of [[], ["--yes"]]) {
    const out = await cleanCommand(root, args, { ...src(prs), live, t3: t3(silent) }, env);
    assert.match(out, /skip 0001\/A: worker thread w2: T3 could not be read, so its checkout is kept/, out);
    assert.match(out, /keep unrecorded T3 checkout .*t3-loose: T3 could not be read/, out);
    assert.match(out, /note: T3 could not be read \(it gave no answer for thread w1\)/, out);
    assert.ok(existsSync(loose) && existsSync(two), "both checkouts stay");
    assert.deepEqual(reviewsOf(root), ["w1", "w2"]);
  }
  // T3 says it has no thread w1, whose record names no folder. The database can't show that it stopped, so it may be in any folder of its item: they stay in this
  // run, and only w1's record goes (0088/K). An unrecorded checkout isn't the item's.
  const out = await cleanCommand(root, ["--yes"], { ...src(prs), live, t3: t3(noThread) }, env);
  assert.equal(existsSync(loose), false, out);
  assert.match(out, /skip 0001\/A: worker thread w2: .*T3's database can't rule out a thread in it \(it has no thread w1, which is recorded for the item\)/, out);
  assert.ok(existsSync(two), out);
  assert.deepEqual(reviewsOf(root), ["w2"]);
  assert.doesNotMatch(out, /could not be read/, out);
  const next = await cleanCommand(root, ["--yes"], { ...src(prs), live, t3: t3(noThread) }, env);
  assert.equal(existsSync(two), false, next);
  assert.deepEqual(reviewsOf(root), []);
});
