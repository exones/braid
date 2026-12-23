import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { cleanCommand, git, load, repo, src } from "./support/start-fixtures.ts";

// 0088/Q: a worktree or a clone inside a folder git ignores. `git status` of the checkout around it says nothing of it, and `git worktree remove --force`
// deletes it. Real repositories in the scratch folder; `nested/`, `linked` and `node_modules` are ignored in every one of them.

const { worktreeKept, publicWhy } = (await load("../../dist/braids/remove-worktree.js")) as { worktreeKept: (root: string, path: string) => string | null; publicWhy: (why: string) => string };
const { spyOnGit } = (await load("../../dist/braids/gitio.js")) as { spyOnGit: (observer: ((args: readonly string[]) => void) | undefined) => void };

const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const prs = [{ number: 5, url: "https://github.com/o/r/pull/5", state: "MERGED", headRefName: "braid/0001/A-first", statusCheckRollup: [], mergedAt: "2026-11-14T00:00:00Z" }];
const BY_ID = ["0001/A"];
const WHOLE: string[] = [];
const IGNORE = "nested/\nlinked\nnode_modules\n";

/** Strand A (merged) with its worktree `item`, the unrecorded checkout `loose`, and `lib`, the URL of another repository's remote with one commit. */
function scene() {
  const r = repo();
  const base = dirname(r.root);
  const home = join(r.wt, "proj");
  mkdirSync(home, { recursive: true });
  const item = join(home, "0001-A");
  const loose = join(home, "t3-loose");
  git(r.root, "worktree", "add", "-q", "-b", "braid/0001/A-first", item, "origin/braid/0001-alpha");
  git(r.root, "worktree", "add", "-q", "--detach", loose, "origin/main");
  writeFileSync(join(r.root, ".git", "info", "exclude"), IGNORE);
  const work = join(base, "lib-work");
  git(base, "init", "-q", "--bare", "-b", "main", "lib.git");
  git(base, "init", "-q", "-b", "main", work);
  writeFileSync(join(work, "lib.txt"), "lib");
  git(work, "add", "-A");
  git(work, ...who, "commit", "-q", "-m", "lib");
  const lib = pathToFileURL(join(base, "lib.git")).href;
  git(work, "push", "-q", lib, "main");
  return { ...r, base, item, loose, lib };
}
type Scene = ReturnType<typeof scene>;

const ignore = (gitDir: string): void => {
  mkdirSync(join(gitDir, "info"), { recursive: true });
  writeFileSync(join(gitDir, "info", "exclude"), IGNORE);
};

/** A clone of `lib` at `at`, everything in it on its remote. */
function clone(w: Scene, ...at: string[]): string {
  const path = join(...at);
  mkdirSync(dirname(path), { recursive: true });
  git(w.base, "clone", "-q", w.lib, path);
  ignore(join(path, ".git"));
  return path;
}
const commit = (dir: string) => git(dir, ...who, "commit", "-q", "--allow-empty", "-m", "only here");
const dirty = (dir: string) => writeFileSync(join(dir, "UNSAVED.txt"), "work only here");
const run = (w: Scene, args: string[]) => cleanCommand(w.root, args, src(prs), w.env);

/** The dry run and the `--yes` run keep the item's worktree, with a line that says why. */
async function stays(w: Scene, args: string[], why: RegExp): Promise<void> {
  assert.equal(git(w.item, "status", "--porcelain"), "", "git status says nothing of it");
  for (const a of [args, [...args, "--yes"]]) {
    const out = await run(w, a);
    const line = out.replaceAll("\\", "/").split("\n").find((l) => l.startsWith("skip 0001/A: ")) ?? "";
    assert.match(line, why, `${a.join(" ")}\n${out}`);
    assert.ok(existsSync(join(w.item, "BRAID.md")), out);
  }
}
async function goes(w: Scene, args: string[]): Promise<void> {
  const out = await run(w, [...args, "--yes"]);
  assert.match(out, /^removed 0001\/A: worktree /m, out);
  assert.equal(existsSync(w.item), false, out);
}

test("a worktree of the repository in an ignored folder keeps the finished worktree around it, clean or not; once it is gone the outer one goes", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const work of [true, false]) {
      const w = scene();
      const inner = join(w.item, "nested", "deep", "inner");
      git(w.root, "worktree", "add", "-q", "--detach", inner, "origin/main");
      if (work) {
        dirty(inner);
      }
      await stays(w, args, /the worktree \S*nested\/deep\/inner is inside it/i);
      assert.equal(existsSync(join(inner, "UNSAVED.txt")), work);
      assert.equal(publicWhy(worktreeKept(w.root, w.item) ?? ""), "another worktree of this repository is inside it");
      git(w.root, "worktree", "remove", "--force", inner);
      await goes(w, args);
    }
  }
});

test("a clone in an ignored folder keeps the worktree while it holds an uncommitted file", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    const inner = clone(w, w.item, "nested", "deep", "lib");
    dirty(inner);
    await stays(w, args, /the repository nested\/deep\/lib in an ignored folder has uncommitted changes or untracked files/);
    assert.equal(readFileSync(join(inner, "UNSAVED.txt"), "utf8"), "work only here");
    assert.equal(publicWhy(worktreeKept(w.root, w.item) ?? ""), "a repository in an ignored folder of it has uncommitted changes or untracked files");
  }
});

test("a clone in an ignored folder keeps the worktree while it holds a commit on no remote", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    commit(clone(w, w.item, "nested", "lib"));
    await stays(w, args, /the repository nested\/lib in an ignored folder has commits that are on no remote \(branch main\)/);
  }
});

test("a clone in an ignored folder with everything on its remote goes with the worktree", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    clone(w, w.item, "nested", "deep", "lib");
    clone(w, w.item, "nested", "other");
    await goes(w, args);
  }
});

test("a repository in an ignored folder that has no remote or can't be read keeps the worktree", () => {
  const w = scene();
  const kept = () => worktreeKept(w.root, w.item) ?? "";
  const at = join(w.item, "nested", "r");
  mkdirSync(at, { recursive: true });
  git(at, "init", "-q", "-b", "main");
  writeFileSync(join(at, "a.txt"), "a");
  git(at, "add", "-A");
  commit(at);
  assert.match(kept(), /the repository nested\/r in an ignored folder has commits that are on no remote/);
  rmSync(at, { recursive: true, force: true });

  // A `.git` that names no git folder: what a pruned worktree leaves.
  mkdirSync(at);
  writeFileSync(join(at, ".git"), "gitdir: ../nowhere\n");
  assert.match(kept(), /the repository nested\/r in an ignored folder can't be read \(/);
  assert.equal(publicWhy(kept()), "a repository in an ignored folder of it can't be read");
  rmSync(at, { recursive: true, force: true });

  // A `.git` folder without a repository in it: git run there answers for the worktree around it, which is clean.
  mkdirSync(join(at, ".git"), { recursive: true });
  writeFileSync(join(at, "a.txt"), "a");
  assert.match(kept(), /the repository nested\/r in an ignored folder can't be read \(git there answers for another checkout\)/);
  rmSync(at, { recursive: true, force: true });
  assert.equal(kept(), "", "without it nothing keeps the worktree");
});

test("a clone with work in an ignored folder of a clone or of a submodule keeps the worktree too", () => {
  const w = scene();
  const kept = () => worktreeKept(w.root, w.item) ?? "";
  const outer = clone(w, w.item, "nested", "lib");
  const inner = clone(w, outer, "nested", "again");
  assert.equal(kept(), "", "both are on their remote");
  dirty(inner);
  assert.match(kept(), /the repository nested\/lib\/nested\/again in an ignored folder has uncommitted changes/);
  rmSync(outer, { recursive: true, force: true });

  git(w.item, "-c", "protocol.file.allow=always", "submodule", "add", "-q", w.lib, "sub");
  git(w.item, ...who, "commit", "-q", "-m", "sub");
  ignore(git(join(w.item, "sub"), "rev-parse", "--path-format=absolute", "--git-dir"));
  assert.equal(kept(), "", "the submodule alone");
  commit(clone(w, w.item, "sub", "nested", "again"));
  assert.match(kept(), /the repository sub\/nested\/again in an ignored folder has commits that are on no remote/);
});

test("a submodule in an ignored folder is judged once, as a submodule; a clone next to it is found", () => {
  const w = scene();
  git(w.item, "-c", "protocol.file.allow=always", "submodule", "add", "-q", "-f", w.lib, "nested/sub");
  git(w.item, ...who, "commit", "-q", "-m", "sub");
  let statuses = 0;
  spyOnGit((args) => {
    statuses += args[0] === "status" ? 1 : 0;
  });
  try {
    assert.equal(worktreeKept(w.root, w.item), null);
  } finally {
    spyOnGit(undefined);
  }
  assert.equal(statuses, 2, "the submodule's and the worktree's");
  dirty(clone(w, w.item, "nested", "lib"));
  assert.match(worktreeKept(w.root, w.item) ?? "", /the repository nested\/lib in an ignored folder has uncommitted changes/);
  dirty(join(w.item, "nested", "sub"));
  assert.match(worktreeKept(w.root, w.item) ?? "", /^submodule nested\/sub has uncommitted changes/);
});

test("an ignored link and a node_modules are not looked into: the worktree goes, and what the link points to stays whole", async () => {
  const w = scene();
  const outside = clone(w, w.base, "outside", "lib");
  dirty(outside);
  mkdirSync(join(w.item, "nested"));
  // To the repository itself, and to the folder it is in; at the top, and inside an ignored folder.
  symlinkSync(outside, join(w.item, "linked"), "junction");
  symlinkSync(dirname(outside), join(w.item, "nested", "link"), "junction");
  dirty(clone(w, w.item, "node_modules", "lib"));
  dirty(clone(w, w.item, "nested", "node_modules", "lib"));
  assert.equal(worktreeKept(w.root, w.item), null);
  await goes(w, BY_ID);
  assert.equal(readFileSync(join(outside, "UNSAVED.txt"), "utf8"), "work only here");
  assert.equal(git(outside, "status", "--porcelain"), "?? UNSAVED.txt");
});

test("a half-deleted worktree and a folder git no longer lists stay for a clone with work in an ignored folder, and go without the work", async () => {
  const w = scene();
  const inHalf = clone(w, w.item, "nested", "lib");
  const inOrphan = clone(w, w.loose, "nested", "deep", "lib");
  dirty(inHalf);
  dirty(inOrphan);
  // Windows marks a worktree's .git file hidden; moving it away works on every system.
  renameSync(join(w.item, ".git"), join(w.base, "item-git"));
  rmSync(join(w.root, ".git", "worktrees", "t3-loose"), { recursive: true, force: true });
  for (const args of [WHOLE, ["--yes"]]) {
    const out = await run(w, args);
    assert.match(out, /^skip 0001\/A: .*the repository nested\/lib in an ignored folder has uncommitted changes/m, out);
    assert.match(out, /^keep orphan folder .*t3-loose \(.*\): not a worktree git lists, and the repository nested\/deep\/lib in an ignored folder has uncommitted changes/m, out);
    assert.ok(existsSync(join(inHalf, "UNSAVED.txt")) && existsSync(join(inOrphan, "UNSAVED.txt")), out);
  }
  rmSync(join(inHalf, "UNSAVED.txt"));
  rmSync(join(inOrphan, "UNSAVED.txt"));
  const out = await run(w, ["--yes"]);
  assert.match(out, /^removed orphan folder .*t3-loose /m, out);
  assert.ok(!existsSync(w.item) && !existsSync(w.loose), out);
});
