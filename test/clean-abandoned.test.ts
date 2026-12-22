import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, ok, repo, src } from "./support/start-fixtures.ts";

const { dropCommand } = (await load("../../dist/commands/moves.js")) as { dropCommand: (root: string, args: string[], src: object) => Promise<unknown> };

// 0088/G: the whole-project `braid clean` finds what was left behind. Dropped items' and closed PRs' checkouts and branches go when the
// branch tip is on origin and the checkout holds no work; orphan folders git no longer lists go when they are empty or every file matches a
// commit on origin; T3 is read once more before a checkout is kept for it. Each keep case names its guard. Temp repositories, faked GitHub and T3.

const pr = (n: number, branch: string, state: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state, headRefName: branch, statusCheckRollup: [] });
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];

type Row = Record<string, unknown>;
/** A fake T3 whose `thread list` gives `rows`; `show` of an unknown thread says it doesn't know it. */
const t3 = (rows: Row[]) => (_root: string, args: readonly string[]) =>
  Promise.resolve(args[1] === "list" ? ok(rows) : { status: 1, stdout: "", stderr: `thread ${args[2] ?? ""} not found` });

/** Drops an item as `braid drop` does: its event on braid-requests. */
const drop = (root: string, id: string, gh: () => unknown) => dropCommand(root, [id, "--why", "not needed", "--force"], { ...src(), gh });

/**
 * Braid 0001 with strand B Dropped and strand C's PR #7 closed without a merge; each has its worktree in the braid worktree folder with a
 * commit pushed to its branch on origin.
 */
async function abandoned() {
  const r = repo();
  const folder = join(r.wt, "proj");
  const tree = (l: string) => join(folder, `0001-${l}`);
  // As `braid start` makes them (without its records, which take seconds each): the item branch from the braid branch, in the braid worktree folder.
  for (const [l, branch] of [["B", "braid/0001/B-second-one"], ["C", "braid/0001/C-third"]] as const) {
    git(r.root, "worktree", "add", "-q", "-b", branch, tree(l), "origin/braid/0001-alpha");
  }
  for (const l of ["B", "C"]) {
    writeFileSync(join(tree(l), `${l}.txt`), l);
    git(tree(l), "add", "-A");
    git(tree(l), ...who, "commit", "-q", "-m", `work of ${l}`);
    git(tree(l), "push", "-q", "origin", "HEAD");
  }
  const prs = [pr(7, "braid/0001/C-third", "CLOSED")];
  const gh = () => ok(prs);
  await drop(r.root, "0001/B", gh);
  return { ...r, folder, tree, prs, gh };
}

test("a Dropped strand's and a closed PR's pushed, clean checkouts and branches go", async () => {
  const { root, env, tree, gh } = await abandoned();
  const dry = await cleanCommand(root, [], { ...src(), gh }, env);
  assert.match(dry, /would remove 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one \(dropped\)/);
  assert.match(dry, /would remove 0001\/C: worktree .*0001-C and branch braid\/0001\/C-third \(PR #7 closed without a merge\)/);
  assert.ok(existsSync(tree("B")) && existsSync(tree("C")), "a dry run removes nothing");
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh }, env);
  assert.match(out, /removed 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one \(dropped\)/);
  assert.match(out, /removed 0001\/C: worktree .*0001-C and branch braid\/0001\/C-third \(PR #7 closed without a merge\)/);
  assert.ok(!existsSync(tree("B")) && !existsSync(tree("C")));
  assert.ok(gone(root, "braid/0001/B-second-one") && gone(root, "braid/0001/C-third"));
  assert.match(git(root, "branch", "-r"), /origin\/braid\/0001\/B-second-one/, "remote branches stay");
});

test("keep: a Dropped strand whose branch has a commit on no branch of origin", async () => {
  const { root, env, tree, gh } = await abandoned();
  git(tree("B"), ...who, "commit", "-q", "--allow-empty", "-m", "not pushed");
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh }, env);
  assert.match(out, /skip 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one \(dropped\): its tip is on no branch of origin/);
  assert.ok(existsSync(tree("B")) && !gone(root, "braid/0001/B-second-one"));
});

test("keep: a Dropped strand's checkout with uncommitted work", async () => {
  const { root, env, tree, gh } = await abandoned();
  writeFileSync(join(tree("B"), "B.txt"), "changed");
  const dry = await cleanCommand(root, [], { ...src(), gh }, env);
  assert.match(dry, /skip 0001\/B: .*\(dropped\): its worktree has uncommitted changes or untracked files/);
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh }, env);
  assert.match(out, /skip 0001\/B: .*\(dropped\): its worktree has uncommitted changes or untracked files/);
  assert.ok(existsSync(join(tree("B"), "B.txt")));
});

test("keep: a Dropped strand's locked checkout, and one a running thread uses", async () => {
  const { root, env, tree, gh } = await abandoned();
  git(root, "worktree", "lock", "--reason", "someone's", tree("B"));
  const running = [{ threadId: "w-c", status: "running", title: "worker", worktreePath: tree("C"), branch: "braid/0001/C-third" }];
  await drop(root, "0001/C", gh);
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh, t3: t3(running) }, env);
  assert.match(out, /skip 0001\/B: .*\(dropped\): worktree not removed/);
  assert.match(out, /skip 0001\/C: .*\(dropped\): running thread w-c uses the checkout/);
  assert.ok(existsSync(tree("B")) && existsSync(tree("C")));
  assert.ok(!gone(root, "braid/0001/B-second-one") && !gone(root, "braid/0001/C-third"));
});

test("keep: a closed PR's checkout that T3 lists for an idle thread, while its item goes on", async () => {
  const { root, env, tree, gh } = await abandoned();
  const idle = [{ threadId: "w-c", status: "idle", title: "worker", worktreePath: tree("C"), branch: "braid/0001/C-third" }];
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh, t3: t3(idle) }, env);
  assert.match(out, /skip 0001\/C: .*\(PR #7 closed without a merge\): T3 lists it as the checkout of thread w-c/);
  assert.ok(existsSync(tree("C")));
});

/** A worktree of the repository at origin/main in `path` whose admin folder is then deleted: git no longer lists it, its files stay. */
function orphan(root: string, path: string): void {
  git(root, "worktree", "add", "-q", "--detach", path, "origin/main");
  rmSync(join(root, ".git", "worktrees", git(path, "rev-parse", "--git-dir").split(/[\\/]/).at(-1) as string), { recursive: true, force: true });
}

test("orphan folders: empty or matching a commit on origin go; extra files, no .git link or a live thread keep them; another repository's are not named", async () => {
  const { root, env, wt } = repo();
  const folder = join(wt, "proj");
  mkdirSync(folder, { recursive: true });
  const o = (name: string) => join(folder, name);
  orphan(root, o("orph-ok"));
  orphan(root, o("orph-extra"));
  writeFileSync(join(o("orph-extra"), "notes.txt"), "work only here");
  orphan(root, o("t3-live"));
  mkdirSync(join(o("orph-empty"), "code", "deep"), { recursive: true });
  mkdirSync(o("orph-plain"));
  writeFileSync(join(o("orph-plain"), "file.txt"), "who knows");
  // Another repository's worktree in the same folder: not this project's.
  const other = join(dirname(root), "other");
  git(dirname(root), "init", "-q", "-b", "main", other);
  git(other, ...who, "commit", "-q", "--allow-empty", "-m", "x");
  git(other, "worktree", "add", "-q", "--detach", o("foreign"));
  rmSync(join(other, ".git", "worktrees"), { recursive: true, force: true });
  const live = () => Promise.resolve({ threads: [{ id: "gc-1", folder: o("t3-live") }] });
  for (const f of ["orph-ok", "orph-extra", "t3-live"]) {
    assert.ok(!git(root, "worktree", "list").includes(f), `${f} is not listed`);
  }
  const dry = await cleanCommand(root, [], { ...src(), live }, env);
  assert.match(dry, /would remove orphan folder .*orph-ok \(not a worktree git lists; its files match a commit on origin\)/);
  assert.match(dry, /would remove orphan folder .*orph-empty \(empty\)/);
  assert.match(dry, /keep orphan folder .*orph-extra \(\d[\d.]* [KMG]?B\): not a worktree git lists, and its files match no commit on origin/);
  assert.match(dry, /keep orphan folder .*orph-plain \(\d[\d.]* [KMG]?B\): not a worktree git lists, and it has no \.git link/);
  assert.match(dry, /keep orphan folder .*t3-live: live thread gc-1 uses the folder/);
  assert.doesNotMatch(dry, /foreign/);
  assert.match(dry, /orphan folders: 2 would be removed, 3 kept/);
  assert.ok(existsSync(o("orph-ok")) && existsSync(o("orph-empty")), "a dry run removes nothing");
  const out = await cleanCommand(root, ["--yes"], { ...src(), live }, env);
  assert.match(out, /removed orphan folder .*orph-ok /);
  assert.match(out, /orphan folders: 2 removed, 3 kept/);
  assert.ok(!existsSync(o("orph-ok")) && !existsSync(o("orph-empty")));
  for (const f of ["orph-extra", "orph-plain", "t3-live", "foreign"]) {
    assert.ok(existsSync(o(f)), `${f} stays`);
  }
  assert.equal(readFileSync(join(o("orph-extra"), "notes.txt"), "utf8"), "work only here");
});

test("keep: an orphan folder when T3 can't be read, even after the second read", async () => {
  const { root, env, wt } = repo();
  const path = join(wt, "proj", "orph-ok");
  mkdirSync(dirname(path), { recursive: true });
  orphan(root, path);
  let lists = 0;
  const down = (_root: string, args: readonly string[]) => {
    lists += args[1] === "list" ? 1 : 0;
    return Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  };
  const out = await cleanCommand(root, ["--yes"], { ...src(), t3: down }, env);
  assert.match(out, /keep orphan folder .*orph-ok: T3 could not be read/);
  assert.ok(lists >= 2, `T3's list was asked ${lists} times`);
  assert.ok(existsSync(path));
});

test("a T3 that fails the first read and answers the second: the whole-project run reads it again before keeping", async () => {
  const { root, env, wt } = repo();
  const folder = join(wt, "proj");
  mkdirSync(folder, { recursive: true });
  const path = join(folder, "t3-ok");
  git(root, "worktree", "add", "-q", "--detach", path, "origin/main");
  let lists = 0;
  const flaky = (_root: string, args: readonly string[]) => {
    if (args[1] === "list" && ++lists === 1) {
      return Promise.resolve({ status: 1, stdout: "", stderr: "timed out" });
    }
    return Promise.resolve(args[1] === "list" ? ok([]) : { status: 1, stdout: "", stderr: "not found" });
  };
  const out = await cleanCommand(root, ["--yes"], { ...src(), t3: flaky }, env);
  assert.match(out, /removed unrecorded T3 checkout .*t3-ok /);
  assert.doesNotMatch(out, /T3 could not be read/);
  assert.ok(!existsSync(path));
});

test("a recorded thread T3 didn't answer for is asked once more before its record is kept", async () => {
  const { root, env } = repo();
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "reviews.json"), JSON.stringify([{ id: "0001/A", thread: "rev-1", at: "2026-12-01T00:00:00Z" }]));
  const merged = [{ ...pr(5, "braid/0001/A-first", "MERGED"), mergedAt: "2026-12-01T00:00:00Z" }];
  const shows: string[] = [];
  /** T3 lists nothing; `thread show rev-1` times out for the read's question and clean's first, then says it has no such thread. */
  const slow = (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    shows.push(args[2] ?? "");
    return Promise.resolve(shows.filter((s) => s === "rev-1").length <= 2 ? { status: 1, stdout: "", stderr: "timed out" } : { status: 1, stdout: "", stderr: "thread rev-1 not found" });
  };
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh: () => ok(merged), t3: slow }, env);
  assert.match(out, /dropped the record of 0001\/A: review thread rev-1: T3 doesn't know the thread/);
  assert.equal(shows.filter((s) => s === "rev-1").length, 3);
});
