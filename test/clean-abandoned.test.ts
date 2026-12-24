import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, ok, repo, src } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";
import { canHide, hidden, ownGitConfig } from "./support/unopened.ts";

const { recordDone } = (await load("../../dist/braids/lifecycle.js")) as { recordDone: (root: string, id: string, pr: number) => unknown };
const { recordReview, loadReviews } = (await load("../../dist/braids/reviews.js")) as {
  recordReview: (root: string, id: string, thread: string, now: undefined, at: object, role: string) => void;
  loadReviews: (root: string) => unknown[];
};
const { dropCommand } = (await load("../../dist/commands/moves.js")) as { dropCommand: (root: string, args: string[], src: object) => Promise<unknown> };

// 0088/G: the whole-project `braid clean` finds what was left behind. Dropped items' checkouts and branches go when the branch tip is on origin
// and the checkout holds no work, and so do a closed PR's once its item is Done or Dropped (0088/O); orphan folders git no longer lists go when they are empty or every file matches a
// commit on origin; T3 is read once more before a checkout is kept for it. Each keep case names its guard. Temp repositories, faked GitHub and T3.

const pr = (n: number, branch: string, state: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state, headRefName: branch, statusCheckRollup: [] });
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];

type Row = Record<string, unknown>;
/** A T3 call killed at its time limit, as the runner reports it. */
const timeout = () => ({ status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync t3 ETIMEDOUT"), { code: "ETIMEDOUT" }) });
/** A fake T3 whose `thread list` gives `rows`; `show` gives a listed thread's row, with no folder, and says of any other that it doesn't know it. */
const t3 = (rows: Row[]) => (_root: string, args: readonly string[]) => {
  const thread = rows.find((r) => r["threadId"] === args[2]);
  return Promise.resolve(args[1] === "list" ? ok(rows) : thread !== undefined ? ok({ thread: { ...thread, worktreePath: null, branch: null, pendingRequestCount: 0 } }) : { status: 1, stdout: "", stderr: `thread ${args[2] ?? ""} not found` });
};

/** Drops an item as `braid drop` does: its event on braid-records. */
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

test("a Dropped strand's pushed, clean checkout and branch go", async () => {
  const { root, env, tree, gh } = await abandoned();
  const dry = await cleanCommand(root, [], { ...src(), gh }, env);
  assert.match(dry, /would remove 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one \(dropped\)/);
  assert.ok(existsSync(tree("B")), "a dry run removes nothing");
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh }, env);
  assert.match(out, /removed 0001\/B: worktree .*0001-B and branch braid\/0001\/B-second-one \(dropped\)/);
  assert.ok(!existsSync(tree("B")) && gone(root, "braid/0001/B-second-one"));
  assert.match(git(root, "branch", "-r"), /origin\/braid\/0001\/B-second-one/, "remote branches stay");
});

for (const [end, label] of [["Dropped", "dropped"], ["Done", "PR #7 closed without a merge"]] as const) {
  test(`an item whose PR closed without a merge keeps its worktree, branch and child's checkout until it is ${end} (0088/O)`, async () => {
    const { root, env, folder, tree, gh } = await abandoned();
    const child = join(folder, "t3-kid");
    git(root, "worktree", "add", "-q", "--detach", child, "origin/main");
    recordReview(root, "0001/C", "kid", undefined, { folder: child, branch: null }, "worker");
    useStore([{ id: "coord", folder: root }, { id: "kid", folder: child, parent: "coord" }]);
    const why = /skip 0001\/C: worktree .*0001-C and branch braid\/0001\/C-third \(PR #7 closed without a merge\): its item isn't Done or Dropped \(.+\), so its worktree, its branch and its children's checkouts stay/;
    for (const args of [[], ["--yes"], ["0001/C", "--yes"]]) {
      const out = await cleanCommand(root, args, { ...src(), gh }, env);
      assert.match(out, why);
      assert.doesNotMatch(out, /ask(ed)? you/);
      assert.ok(existsSync(tree("C")) && existsSync(child) && !gone(root, "braid/0001/C-third"), out);
      assert.equal(loadReviews(root).length, 1);
    }
    if (end === "Dropped") {
      await drop(root, "0001/C", gh);
    } else {
      recordDone(root, "0001/C", 7);
    }
    const out = await cleanCommand(root, ["--yes"], { ...src(), gh }, env);
    assert.ok(out.includes(`and branch braid/0001/C-third (${label})`), out);
    assert.ok(!existsSync(tree("C")) && !existsSync(child) && gone(root, "braid/0001/C-third"), out);
  });
}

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
  const running = [{ threadId: "w-c", status: "running", title: "worker" }];
  useStore([{ id: "w-c", folder: tree("C"), run: "running" }]);
  await drop(root, "0001/C", gh);
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh, t3: t3(running) }, env);
  assert.match(out, /skip 0001\/B: .*\(dropped\): worktree not removed/);
  assert.match(out, /skip 0001\/C: .*\(dropped\): T3's database has it as the checkout of thread w-c/);
  assert.ok(existsSync(tree("B")) && existsSync(tree("C")));
  assert.ok(!gone(root, "braid/0001/B-second-one") && !gone(root, "braid/0001/C-third"));
});

test("keep: a closed PR's checkout that an idle thread has, though its item is Done", async () => {
  const { root, env, tree, gh } = await abandoned();
  recordDone(root, "0001/C", 7);
  const idle = [{ threadId: "w-c", status: "idle", title: "worker" }];
  useStore([{ id: "w-c", folder: tree("C") }]);
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh, t3: t3(idle) }, env);
  assert.match(out, /skip 0001\/C: .*\(PR #7 closed without a merge\): T3's database has it as the checkout of thread w-c/);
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
  // Empty for an hour: old enough to go. One made just now stays (T3 or git may be filling it).
  const hourAgo = new Date(Date.now() - 3_600_000);
  for (const d of [join(o("orph-empty"), "code", "deep"), join(o("orph-empty"), "code"), o("orph-empty")]) {
    utimesSync(d, hourAgo, hourAgo);
  }
  mkdirSync(o("orph-new"));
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
  assert.match(dry, /keep orphan folder .*orph-new: busy, retry later: empty, but changed in the last 10 minutes/);
  assert.doesNotMatch(dry, /foreign/);
  assert.match(dry, /orphan folders: 2 would be removed, 4 kept/);
  assert.ok(existsSync(o("orph-ok")) && existsSync(o("orph-empty")), "a dry run removes nothing");
  const out = await cleanCommand(root, ["--yes"], { ...src(), live }, env);
  assert.match(out, /removed orphan folder .*orph-ok /);
  assert.match(out, /orphan folders: 2 removed, 4 kept/);
  assert.ok(!existsSync(o("orph-ok")) && !existsSync(o("orph-empty")));
  for (const f of ["orph-extra", "orph-plain", "t3-live", "orph-new", "foreign"]) {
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
    return Promise.resolve(timeout());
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
      return Promise.resolve(timeout());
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
  /** T3 lists nothing; `thread show rev-1` times out for the first read, which then counts as not whole; the second read and clean's own question hear that it has no such thread. */
  const slow = (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    shows.push(args[2] ?? "");
    return Promise.resolve(shows.filter((s) => s === "rev-1").length <= 1 ? { status: 1, stdout: "", stderr: "timed out" } : { status: 1, stdout: "", stderr: "thread rev-1 not found" });
  };
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh: () => ok(merged), t3: slow }, env);
  assert.match(out, /dropped the record of 0001\/A: review thread rev-1: T3 doesn't know the thread/);
  assert.equal(shows.filter((s) => s === "rev-1").length, 3);
});

test("a T3 that isn't installed is read once: a second read would only cost the read's git calls again", async () => {
  const { root, env } = repo();
  let lists = 0;
  const absent = (_root: string, args: readonly string[]) => {
    lists += args[1] === "list" ? 1 : 0;
    return Promise.resolve({ status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawn t3 ENOENT"), { code: "ENOENT" }) });
  };
  const out = await cleanCommand(root, [], { ...src(), t3: absent }, env);
  assert.match(out, /note: T3 could not be read \(T3 Code isn't installed, or `t3` isn't on PATH/);
  assert.equal(lists, 1);
});

test("keep: an orphan whose submodule holds a file found nowhere else, though its own files match a commit on origin", async () => {
  const { root, env, wt } = repo();
  const base = dirname(root);
  const file = ["-c", "protocol.file.allow=always"];
  const work = join(base, "lib-work");
  git(base, "init", "-q", "--bare", "-b", "main", "lib.git");
  git(base, "init", "-q", "-b", "main", work);
  writeFileSync(join(work, "lib.txt"), "lib");
  git(work, "add", "-A");
  git(work, ...who, "commit", "-q", "-m", "lib");
  const lib = pathToFileURL(join(base, "lib.git")).href;
  git(work, "push", "-q", lib, "main");
  git(root, ...file, "submodule", "add", "-q", lib, "lib");
  git(root, ...who, "commit", "-q", "-m", "add lib");
  git(root, "push", "-q", "origin", "main");
  const path = join(wt, "proj", "orph-sub");
  mkdirSync(dirname(path), { recursive: true });
  git(root, "worktree", "add", "-q", "--detach", path, "origin/main");
  git(path, ...file, "submodule", "update", "-q", "--init");
  writeFileSync(join(path, "lib", "UNSAVED.txt"), "work only here");
  rmSync(join(root, ".git", "worktrees", "orph-sub"), { recursive: true, force: true });
  // The submodule keeps a git folder of its own (as a clone or an absorbed one does): \`git add\` records it as one pointer, at the commit's.
  rmSync(join(path, "lib", ".git"), { force: true });
  git(base, "clone", "-q", lib, "lib-clone");
  cpSync(join(base, "lib-clone", ".git"), join(path, "lib", ".git"), { recursive: true });
  const out = await cleanCommand(root, ["--yes"], { ...src() }, env);
  assert.match(out, /keep orphan folder .*orph-sub \(.*\): not a worktree git lists, and it holds a submodule or nested repository \(lib\)/);
  assert.equal(readFileSync(join(path, "lib", "UNSAVED.txt"), "utf8"), "work only here");
});

test("keep: a Dropped strand's checkout while T3 can't be read", async () => {
  const { root, env, tree, gh } = await abandoned();
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  const out = await cleanCommand(root, ["--yes"], { ...src(), gh, t3: down }, env);
  assert.match(out, /skip 0001\/B: .*\(dropped\): T3 could not be read, so a thread in it can't be ruled out/);
  assert.ok(existsSync(tree("B")) && !gone(root, "braid/0001/B-second-one"));
});

test("keep: an orphan with a new file in a folder git can't open, though the files it can read match a commit on origin", { skip: !canHide }, async () => {
  const restore = ownGitConfig();
  try {
    const { root, env, wt } = repo();
    const path = join(wt, "proj", "orph-hidden");
    mkdirSync(dirname(path), { recursive: true });
    // `hidden` asks git about the checkout, so its record goes only after that.
    git(root, "worktree", "add", "-q", "--detach", path, "origin/main");
    const { file, undo } = hidden(root, path);
    try {
      rmSync(join(root, ".git", "worktrees", "orph-hidden"), { recursive: true, force: true });
      const out = await cleanCommand(root, ["--yes"], { ...src() }, env);
      assert.match(out, /keep orphan folder .*orph-hidden \(.*\): not a worktree git lists, and git could not open a folder in it/);
    } finally {
      undo();
    }
    assert.ok(existsSync(file));
  } finally {
    restore();
  }
});
