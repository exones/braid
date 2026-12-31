import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, repo, scratch, src, startCommand } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";
import { canHide, hidden, ownGitConfig } from "./support/unopened.ts";

// 0154: `braid clean --yes` settles the usual leftovers itself: gate scratch (`temp/`), an empty file, a T3 creation lock, a folder still held.
/* eslint-disable @typescript-eslint/no-explicit-any */
const { loadRecord, unblocksOf, openRequest }: any = await load("../../dist/braids/requests.js");
const { recordReview }: any = await load("../../dist/braids/reviews.js");
const { failRemovalForTest, removeWorktree, setRetryPauseForTest, warnStatusForTest, worktreeKept, publicWhy }: any = await load("../../dist/braids/remove-worktree.js");
setRetryPauseForTest(0);

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

async function finished() {
  const r = repo();
  for (const l of ["A", "B"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
  return { ...r, prs, a: join(r.wt, "proj", "0001-A"), b: join(r.wt, "proj", "0001-B") };
}
const cleanups = (root: string): any[] => loadRecord(root).requests.filter((q: any) => q.key === "cleanup" && q.state === "open");

test("a checkout with only the gate's temp folder and an empty file is removed", async () => {
  const { root, env, prs, a, b } = await finished();
  mkdirSync(join(a, "temp"));
  writeFileSync(join(a, "temp", "gate.txt"), "gate output");
  writeFileSync(join(b, "{}"), "");
  assert.match(await cleanCommand(root, [], src(prs), env), /^files git ignores \(.*\) would go with each removed folder$/m);
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /^files git ignores \(.*\) went with each removed folder$/m);
  assert.match(out, /removed 0001\/A/);
  assert.match(out, /removed 0001\/B/);
  assert.equal(existsSync(a), false);
  assert.equal(existsSync(b), false);
  assert.deepEqual(cleanups(root), []);
});

test("a real untracked file still keeps the folder and asks", async () => {
  const { root, env, prs, a, b } = await finished();
  mkdirSync(join(a, "temp"));
  writeFileSync(join(a, "temp", "gate.txt"), "x");
  writeFileSync(join(a, "notes.md"), "keep me");
  writeFileSync(join(b, "temp.txt"), "also real");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/);
  assert.doesNotMatch(out, /files git ignores/, "nothing went");
  assert.ok(existsSync(a) && existsSync(b));
  const [q, ...rest] = cleanups(root);
  assert.equal(rest.length, 0);
  assert.match(q.context, /0001-A/);
});

test("a T3 creation lock is lifted; another lock reason stays", async () => {
  const { root, env, prs, a, b } = await finished();
  git(root, "worktree", "lock", "--reason", "t3-create-abc123", a);
  git(root, "worktree", "lock", "--reason", "someone else", b);
  assert.match(await cleanCommand(root, [], src(prs), env), /skip 0001\/B: .*its worktree is locked \(someone else\)/, "the dry run says so too (0088/S)");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /removed 0001\/A/);
  assert.equal(existsSync(a), false);
  assert.ok(existsSync(b));
  assert.match(out, /skip 0001\/B: .*locked/);
});

test("a busy folder is retried once, then listed as busy and not asked about", async () => {
  const { root, env, prs, a, b } = await finished();
  let tries = 0;
  failRemovalForTest((p: string) => (p.endsWith("0001-A") ? (++tries === 1 ? "Directory not empty" : false) : "Directory not empty"));
  try {
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.equal(tries, 2, "retried once");
    assert.match(out, /removed 0001\/A/);
    assert.match(out, /skip 0001\/B: .*busy, retry later/);
    assert.ok(existsSync(b));
    assert.deepEqual(cleanups(root), [], "busy goes to the run's output, not the user's request");
    assert.doesNotMatch(out, /cleanup request/);
  } finally {
    failRemovalForTest(undefined);
  }
  assert.equal(existsSync(a), false);
});

test("a file written or changed while a busy folder waits for its retry keeps it as busy; what the first try deleted doesn't (0088/P)", async () => {
  const tryOnce = async (first: (dir: string) => void, meanwhile: (dir: string) => void) => {
    const { root, a } = await finished();
    let tries = 0;
    let asked = 0;
    failRemovalForTest(() => {
      if (++tries > 1) {
        return false;
      }
      first(a);
      return "Directory not empty";
    });
    try {
      // `held` is asked before the first try and again after the pause.
      const r = removeWorktree(root, a, [], false, () => {
        if (++asked === 2) {
          meanwhile(a);
        }
        return null;
      });
      return { r, a, tries };
    } finally {
      failRemovalForTest(undefined);
    }
  };
  const half = (dir: string): void => {
    rmSync(join(dir, ".git"));
    rmSync(join(dir, "BRAID.md"));
  };
  const nothing = (): void => undefined;
  for (const first of [nothing, half]) {
    for (const meanwhile of [(dir: string) => writeFileSync(join(dir, "braids", "late.md"), "work"), (dir: string) => writeFileSync(join(dir, "braids", "0001-alpha", "brief.md"), "changed, and longer")]) {
      const { r, a, tries } = await tryOnce(first, meanwhile);
      assert.deepEqual(r, { removed: false, why: "busy, retry later: a file in it was written while it was being removed" });
      assert.equal(tries, 1);
      assert.ok(existsSync(join(a, "braids")));
    }
    const { r, a, tries } = await tryOnce(first, nothing);
    assert.deepEqual(r, { removed: true });
    assert.equal(tries, 2);
    assert.equal(existsSync(a), false);
  }
});

test("repeated runs keep one cleanup request, and it blocks nothing", async () => {
  const { root, env, prs, a, b } = await finished();
  writeFileSync(join(a, "notes.md"), "1");
  writeFileSync(join(b, "notes.md"), "2");
  await cleanCommand(root, ["--yes"], src(prs), env);
  assert.equal(cleanups(root).length, 1);
  rmSync(join(a, "notes.md"));
  await cleanCommand(root, ["--yes"], src(prs), env);
  await cleanCommand(root, ["--yes"], src(prs), env);
  const open = cleanups(root);
  assert.equal(open.length, 1);
  assert.doesNotMatch(open[0].context, /0001-A/, "updated to the folders left");
  const braid = { number: "0001", brief: { status: "In Progress", dependencies: [] }, strands: [{ letter: "A", brief: { status: "In Progress", dependencies: [] } }, { letter: "B", brief: { status: "In Progress", dependencies: [] } }] };
  assert.deepEqual(unblocksOf({ ...open[0], kind: "action", key: "cleanup", id: "0001" }, [braid], []), []);
  assert.deepEqual(unblocksOf({ code: "q-x", id: "0001/A", kind: "action" }, [braid], []), ["0001/A"]);
  rmSync(join(b, "notes.md"));
  await cleanCommand(root, ["--yes"], src(prs), env);
  assert.deepEqual(cleanups(root), [], "closed when nothing is left");
});

const locked = (root: string, path: string): string | null => {
  const block = git(root, "worktree", "list", "--porcelain").split(/\r?\n\r?\n/).find((b) => b.includes(path.replace(/\\/g, "/")));
  return block === undefined ? null : (/^locked(?: (.*))?$/m.exec(block)?.[1] ?? "");
};

test("a T3 creation lock is kept when a live thread owns the folder, or when T3's live list can't be read", async () => {
  const { root, env, prs, a, b } = await finished();
  git(root, "worktree", "lock", "--reason", "t3-create-aaa", a);
  git(root, "worktree", "lock", "--reason", "t3-create-bbb", b);
  const live = (l: unknown) => ({ ...src(prs), live: () => Promise.resolve(l) });
  let out = await cleanCommand(root, ["--yes"], live({ threads: [{ id: "thr-1", folder: a }] }), env);
  assert.match(out, /skip 0001\/A: .*locked by T3's creation/);
  assert.match(out, /removed 0001\/B/, "the other folder has no live thread");
  assert.ok(existsSync(a));
  assert.equal(locked(root, a), "t3-create-aaa");
  out = await cleanCommand(root, ["--yes"], live({ why: "signed out" }), env);
  assert.match(out, /skip 0001\/A: .*locked by T3's creation/);
  assert.ok(existsSync(a));
  out = await cleanCommand(root, ["--yes"], live({ threads: [] }), env);
  assert.match(out, /removed 0001\/A/);
  assert.equal(existsSync(a), false);
});

test("a failed removal puts the T3 creation lock back", async () => {
  const { root, env, prs, a } = await finished();
  git(root, "worktree", "lock", "--reason", "t3-create-ccc", a);
  failRemovalForTest(() => "Directory not empty");
  try {
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.match(out, /skip 0001\/A: .*busy, retry later/);
  } finally {
    failRemovalForTest(undefined);
  }
  assert.ok(existsSync(a));
  assert.equal(locked(root, a), "t3-create-ccc");
});

test("a changed list updates the open request in place; two open ones are cut to one", async () => {
  const { root, env, prs, a, b } = await finished();
  writeFileSync(join(a, "notes.md"), "1");
  writeFileSync(join(b, "notes.md"), "2");
  await cleanCommand(root, ["--yes"], src(prs), env);
  const [first] = cleanups(root);
  rmSync(join(a, "notes.md"));
  await cleanCommand(root, ["--yes"], src(prs), env);
  const [second, ...none] = cleanups(root);
  assert.equal(none.length, 0);
  assert.equal(second.code, first.code, "same request, same handle");
  assert.doesNotMatch(second.context, /0001-A/);
  // Two already open (a crashed or concurrent run): the next run keeps the newest, updated, and withdraws the other.
  openRequest(root, { id: "0001/B", kind: "action", text: "old", context: "x", key: "cleanup", at: "2026-01-01T00:00:00.000Z", thread: null });
  assert.equal(cleanups(root).length, 2);
  await cleanCommand(root, ["--yes"], src(prs), env);
  const left = cleanups(root);
  assert.equal(left.length, 1);
  assert.equal(left[0].code, first.code);
});

test("a dry run judges a T3 creation lock as --yes does; kept because T3 can't be read, it says retry later and asks nothing (0159/C, vui4)", async () => {
  const { root, env, prs, a } = await finished();
  git(root, "worktree", "lock", "--reason", "t3-create-ddd", a);
  for (const l of [{ why: "signed out" }, { threads: [{ id: "thr-1", folder: a }] }]) {
    const source = { ...src(prs), live: () => Promise.resolve(l) };
    const dry = await cleanCommand(root, [], source, env);
    assert.match(dry, /skip 0001\/A: .*retry later: locked by T3's creation/, dry);
    assert.doesNotMatch(dry, /would remove 0001\/A|would ask you|cleanup request/);
    const out = await cleanCommand(root, ["--yes"], source, env);
    assert.match(out, /skip 0001\/A: .*retry later: locked by T3's creation/, out);
    assert.deepEqual(cleanups(root), []);
  }
  assert.match(await cleanCommand(root, [], src(prs), env), /would remove 0001\/A/);
});

/** A reviewer's recorded checkout, a merged planning worktree and an unrecorded T3 checkout: the three other paths that lift the lock. */
async function otherPaths() {
  const r = await finished();
  const proj = join(r.wt, "proj");
  const review = join(proj, "rev-checkout");
  git(r.root, "worktree", "add", "-q", "--detach", review, "main");
  recordReview(r.root, "0001/A", "rev-1", undefined, { folder: review, branch: null }, "review");
  git(r.root, "branch", "plan/x", "main");
  git(r.root, "push", "-q", "origin", "plan/x");
  const plan = join(proj, "plan-x");
  git(r.root, "worktree", "add", "-q", plan, "plan/x");
  const t3 = join(proj, "t3-scratch");
  git(r.root, "worktree", "add", "-q", "--detach", t3, "main");
  useStore([{ id: "coord", folder: r.root }, { id: "rev-1", folder: review, parent: "coord" }]);
  const folders = [review, plan, t3];
  for (const f of folders) {
    git(r.root, "worktree", "lock", "--reason", "t3-create-eee", f);
  }
  return { ...r, folders, prs: [...r.prs, merged(7, "plan/x")] };
}

test("the plan, review and rest paths keep a locked folder a live thread owns or T3 can't vouch for, put the lock back when removal fails, and lift it (0159/C, vwss)", async () => {
  const { root, env, prs, folders } = await otherPaths();
  // The rest path judges the unrecorded checkout by T3's live list before it comes to the lock, and says that reason.
  const kept = async (live: unknown, args: string[], t3Line: RegExp) => {
    const out = await cleanCommand(root, args, { ...src(prs), live: () => Promise.resolve(live) }, env);
    for (const f of folders) {
      assert.ok(existsSync(f), `${f}\n${out}`);
      assert.equal(locked(root, f), "t3-create-eee");
    }
    assert.equal(out.match(/retry later: locked by T3's creation/g)?.length, 2, out);
    assert.match(out, t3Line);
    assert.doesNotMatch(out, /asked you|would ask you/);
  };
  for (const [live, t3Line] of [[{ why: "signed out" }, /t3-scratch: signed out/], [{ threads: folders.map((folder, i) => ({ id: `thr-${i}`, folder })) }, /t3-scratch: live thread thr-2 uses the checkout/]] as const) {
    await kept(live, [], t3Line);
    await kept(live, ["--yes"], t3Line);
  }
  failRemovalForTest((p: string) => (folders.some((f) => p.replace(/\\/g, "/").endsWith(f.split(/[\\/]/).at(-1) as string)) ? "Directory not empty" : false));
  try {
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    for (const f of folders) {
      assert.equal(locked(root, f), "t3-create-eee", out);
    }
  } finally {
    failRemovalForTest(undefined);
  }
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  for (const f of folders) {
    assert.equal(existsSync(f), false, out);
  }
});

// 0088/N: what git is set to never hides work from clean.
test("new files keep the folder where git is set not to show them, and so does a nested repository", async () => {
  const { root, env, prs, a, b } = await finished();
  git(root, "config", "status.showUntrackedFiles", "no");
  mkdirSync(join(a, "made"));
  writeFileSync(join(a, "made", "notes.md"), "keep me");
  git(b, "init", "-q", "nested");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/);
  assert.match(out, /skip 0001\/B: .*uncommitted changes or untracked files/);
  assert.ok(existsSync(join(a, "made", "notes.md")) && existsSync(join(b, "nested", ".git")));
});

test("a change git is set not to look at (core.ignoreStat) keeps the folder", async () => {
  const { root, env, prs, a } = await finished();
  git(root, "config", "core.ignoreStat", "true");
  const tracked = git(a, "ls-files").split("\n")[0] as string;
  rmSync(join(a, tracked));
  git(a, "checkout", "--", tracked);
  writeFileSync(join(a, tracked), "changed, and longer than it was");
  assert.equal(git(a, "status", "--porcelain").trim(), "", "git status doesn't see it");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*files git is told not to check for changes/);
  assert.ok(existsSync(join(a, tracked)));
});

test("a new file in a folder git can't open keeps the folder", { skip: !canHide }, async () => {
  const restore = ownGitConfig();
  try {
    const { root, env, prs, a } = await finished();
    const { file, undo } = hidden(root, a);
    try {
      const out = await cleanCommand(root, ["--yes"], src(prs), env);
      assert.match(out, /skip 0001\/A: .*git could not open a folder in it/);
    } finally {
      undo();
    }
    assert.ok(existsSync(file));
  } finally {
    restore();
  }
});

/** Why this system can't make a symbolic link, or false when it can. */
const noLinks = ((): string | false => {
  const dir = mkdtempSync(join(tmpdir(), "braid-link-"));
  try {
    symlinkSync(join(dir, "nothing"), join(dir, "link"), "file");
    return false;
  } catch (error) {
    return `this system can't make symbolic links (${(error as NodeJS.ErrnoException).code ?? "unknown"})`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();

test("a new folder holding only a link, to nothing or to an empty file, keeps the folder", { skip: noLinks }, async () => {
  const { root, env, prs, a, b } = await finished();
  const empty = join(root, "..", "empty-target");
  writeFileSync(empty, "");
  for (const [dir, target] of [[a, join(root, "..", "no-such-file")], [b, empty]] as const) {
    mkdirSync(join(dir, "made"));
    symlinkSync(target, join(dir, "made", "link"), "file");
  }
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/);
  assert.match(out, /skip 0001\/B: .*uncommitted changes or untracked files/);
  assert.ok(lstatSync(join(a, "made", "link")).isSymbolicLink() && lstatSync(join(b, "made", "link")).isSymbolicLink());
});

test("a changed skip-worktree file keeps the folder; a sparse checkout, whose skipped files aren't there, goes", async () => {
  const { root, env, prs, a, b } = await finished();
  const tracked = git(a, "ls-files").split("\n")[0] as string;
  git(a, "update-index", "--skip-worktree", tracked);
  writeFileSync(join(a, tracked), "changed, and longer than it was");
  assert.equal(git(a, "status", "--porcelain").trim(), "", "git status doesn't see it");
  git(b, "sparse-checkout", "set", "--no-cone", `/${tracked}`);
  assert.match(git(b, "ls-files", "-v"), /^S /m, "files are skipped");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /skip 0001\/A: .*files git is told not to check for changes/);
  assert.ok(existsSync(join(a, tracked)));
  assert.match(out, /removed 0001\/B/);
  assert.equal(existsSync(b), false);
});

// 0088/O. A junction needs no right on Windows; elsewhere the same call makes a symbolic link.
test("an ignored junction (a linked node_modules) goes with the folder; what it points to stays whole", async () => {
  const { root, env, prs, a, b } = await finished();
  writeFileSync(join(root, ".git", "info", "exclude"), "node_modules\n");
  const target = join(root, "..", "shared modules");
  mkdirSync(join(target, "pkg"), { recursive: true });
  writeFileSync(join(target, "pkg", "index.js"), "shared");
  symlinkSync(target, join(a, "node_modules"), "junction");
  mkdirSync(join(b, "packages", "x"), { recursive: true });
  symlinkSync(target, join(b, "packages", "x", "node_modules"), "junction");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.deepEqual(readdirSync(target), ["pkg"]);
  assert.equal(readFileSync(join(target, "pkg", "index.js"), "utf8"), "shared", "the target is intact");
  assert.match(out, /removed 0001\/A/, out);
  assert.match(out, /removed 0001\/B/, out);
  assert.ok(!existsSync(a) && !existsSync(b));
  assert.doesNotMatch(out, /orphan folder/);
  assert.match(out, /^worktrees: 2 removed, 0 kept$/m);
});

const linuxUser = process.platform !== "win32" && process.getuid?.() !== 0;

test("a skip-worktree file that can't be looked at keeps the folder", { skip: !linuxUser }, async () => {
  const { root, env, prs, a } = await finished();
  const tracked = git(a, "ls-files", "braids").split("\n");
  git(a, "update-index", "--skip-worktree", ...tracked);
  const closed = join(a, "braids");
  // Its names can be read, nothing in it can be looked at.
  chmodSync(closed, 0o444);
  try {
    assert.throws(() => lstatSync(join(a, tracked[0] as string)), { code: "EACCES" });
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.match(out, /skip 0001\/A: .*files git is told not to check for changes/, out);
  } finally {
    chmodSync(closed, 0o755);
  }
  assert.ok(existsSync(join(a, tracked[0] as string)));
});

test("a new file that can't be read by its name keeps the folder, also an empty one", { skip: process.platform !== "linux" }, async () => {
  const { root, env, prs, a } = await finished();
  // No UTF-8: the name git prints reads back as another one, so `lstat` finds nothing there.
  const file = Buffer.concat([Buffer.from(`${a}/new-`), Buffer.from([0xff])]);
  writeFileSync(file, "");
  try {
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/, out);
    assert.ok(existsSync(file));
  } finally {
    unlinkSync(file);
  }
});

test("a clean stopped part-way through a delete is finished by the next run; what is left holding work stays (0097/B)", async () => {
  const r = repo();
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  writeFileSync(join(r.root, ".gitignore"), "node_modules/\n");
  writeFileSync(join(r.root, "code.txt"), "committed");
  git(r.root, "add", ".gitignore", "code.txt");
  git(r.root, "commit", "-q", "-m", "files");
  git(r.root, "checkout", "-q", "main");
  for (const l of ["A", "B"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
  const a = join(r.wt, "proj", "0001-A");
  const b = join(r.wt, "proj", "0001-B");
  // Git was stopped after `.git`, the committed files and `.gitignore` had gone; the ignored files are still there.
  for (const dir of [a, b]) {
    mkdirSync(join(dir, "node_modules"), { recursive: true });
    writeFileSync(join(dir, "node_modules", "dep.js"), "dep");
    for (const gone of [".git", ".gitignore", "code.txt"]) {
      rmSync(join(dir, gone), { force: true });
    }
  }
  writeFileSync(join(b, "notes.md"), "keep me");
  const dry = await cleanCommand(r.root, ["0001"], src(prs), r.env);
  assert.match(dry, /would remove 0001\/A/);
  assert.ok(existsSync(a), "a dry run removes nothing");
  const out = await cleanCommand(r.root, ["0001", "--yes"], src(prs), r.env);
  assert.match(out, /removed 0001\/A/);
  assert.match(out, /skip 0001\/B: .*half deleted and holds uncommitted or untracked files/);
  assert.equal(existsSync(a), false);
  assert.ok(existsSync(join(b, "notes.md")));
  assert.doesNotMatch(git(r.root, "worktree", "list"), /0001-A/);
  assert.doesNotMatch(git(r.root, "branch", "--list"), /braid\/0001\/A-/);
  assert.match(git(r.root, "branch", "--list"), /braid\/0001\/B-/);
});

/** Two merged strands of a repository with `code.txt` committed, their worktrees `a` and `b`. */
async function twoMerged() {
  const r = repo();
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  writeFileSync(join(r.root, "code.txt"), "committed");
  git(r.root, "add", "code.txt");
  git(r.root, "commit", "-q", "-m", "files");
  git(r.root, "checkout", "-q", "main");
  for (const l of ["A", "B"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
  return { ...r, prs, a: join(r.wt, "proj", "0001-A"), b: join(r.wt, "proj", "0001-B") };
}

test("a half-deleted worktree under a lock other than T3's keeps its folder, record, lock and branch (0097/B)", async () => {
  const w = await twoMerged();
  git(w.root, "worktree", "lock", "--reason", "on a USB disk", w.a);
  rmSync(join(w.a, ".git"));
  const out = await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*its worktree is locked \(on a USB disk\)/);
  assert.ok(existsSync(join(w.a, "code.txt")));
  assert.match(git(w.root, "worktree", "list", "--porcelain"), /0001-A\r?\n[\s\S]*?locked on a USB disk/);
  assert.match(git(w.root, "branch", "--list", "braid/0001/A-first"), /A-first/);
});

/** `what` is done to a half-deleted worktree `a`; clean must keep it and name `named`. */
async function keeps(what: (w: Awaited<ReturnType<typeof twoMerged>>) => void, named: RegExp) {
  const w = await twoMerged();
  what(w);
  rmSync(join(w.a, ".git"));
  const out = await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
  assert.match(out, named);
  assert.ok(existsSync(w.a));
  assert.match(git(w.root, "worktree", "list"), /0001-A/);
  assert.match(git(w.root, "branch", "--list", "braid/0001/A-first"), /A-first/);
  return out;
}

const holds = (files: string) => new RegExp(`skip 0001/A: .*half deleted and holds uncommitted or untracked files: ${files}`);

test("a half-deleted folder keeps modified and staged files, whatever git's config or index flags hide (0097/B)", async () => {
  await keeps((w) => writeFileSync(join(w.a, "code.txt"), "changed"), holds("code\\.txt"));
  await keeps((w) => {
    writeFileSync(join(w.a, "code.txt"), "staged");
    git(w.a, "add", "code.txt");
  }, holds("code\\.txt"));
  for (const flag of ["--assume-unchanged", "--skip-worktree"]) {
    await keeps((w) => {
      git(w.a, "update-index", flag, "code.txt");
      writeFileSync(join(w.a, "code.txt"), "hidden change");
    }, holds("code\\.txt"));
  }
  await keeps((w) => {
    git(w.root, "config", "core.ignoreStat", "true");
    git(w.a, "update-index", "--really-refresh");
    writeFileSync(join(w.a, "code.txt"), "hidden by ignoreStat");
  }, holds("code\\.txt"));
});

test("a half-deleted folder keeps untracked files that are not ignored, though config hides them; temp/ and empty files too (0097/B)", async () => {
  const config = join(scratch, "global-gitconfig");
  const ignore = join(scratch, "global-ignore");
  writeFileSync(ignore, "notes.md\n");
  writeFileSync(config, `[core]\n\texcludesFile = ${ignore.replaceAll("\\", "/")}\n[status]\n\tshowUntrackedFiles = no\n`);
  const saved = process.env["GIT_CONFIG_GLOBAL"];
  process.env["GIT_CONFIG_GLOBAL"] = config;
  try {
    await keeps((w) => writeFileSync(join(w.a, "notes.md"), "keep me"), holds("notes\\.md"));
  } finally {
    if (saved === undefined) {
      delete process.env["GIT_CONFIG_GLOBAL"];
    } else {
      process.env["GIT_CONFIG_GLOBAL"] = saved;
    }
  }
  await keeps((w) => {
    mkdirSync(join(w.a, "temp"));
    writeFileSync(join(w.a, "temp", "gate.txt"), "x");
    writeFileSync(join(w.a, "empty"), "");
  }, holds("empty, temp/gate\\.txt"));
  const out = await keeps((w) => {
    for (let i = 1; i <= 7; i++) {
      writeFileSync(join(w.a, `f${i}.txt`), "x");
    }
  }, holds("f1\\.txt, f2\\.txt, f3\\.txt, f4\\.txt, f5\\.txt, … \\(7 in all\\)"));
  assert.doesNotMatch(out, /f6\.txt/);
});

test("untracked files are seen whatever status.showUntrackedFiles says, in a whole and in a half-deleted worktree (0097/B)", async () => {
  const w = await twoMerged();
  git(w.root, "config", "status.showUntrackedFiles", "no");
  for (const dir of [w.a, w.b]) {
    writeFileSync(join(dir, "notes.md"), "keep me");
  }
  rmSync(join(w.b, ".git"));
  const out = await cleanCommand(w.root, ["0001", "--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/);
  assert.match(out, /skip 0001\/B: .*holds uncommitted or untracked files/);
  assert.ok(existsSync(join(w.a, "notes.md")) && existsSync(join(w.b, "notes.md")));
});

test("the prune for a folder that is gone leaves a half-deleted folder its record (0097/B)", async () => {
  const w = await twoMerged();
  rmSync(w.a, { recursive: true, force: true });
  rmSync(join(w.b, ".git"));
  writeFileSync(join(w.b, "notes.md"), "keep me");
  const out = await cleanCommand(w.root, ["0001", "--yes"], src(w.prs), w.env);
  assert.match(out, /removed 0001\/A/);
  assert.match(out, /skip 0001\/B: .*half deleted and holds uncommitted or untracked files/);
  assert.match(git(w.root, "worktree", "list"), /0001-B/);
});

test("the public cleanup request counts the kept files and names none of them, nor a lock's words; clean's line does (0097/B)", async () => {
  const w = await twoMerged();
  writeFileSync(join(w.a, "acme-merger-plan.txt"), "x");
  writeFileSync(join(w.a, "other.txt"), "x");
  git(w.root, "worktree", "lock", "--reason", "for the acme audit", w.b);
  rmSync(join(w.a, ".git"));
  rmSync(join(w.b, ".git"));
  const out = await cleanCommand(w.root, ["--yes"], src(w.prs), w.env);
  assert.match(out, /holds uncommitted or untracked files: acme-merger-plan\.txt, other\.txt/);
  assert.match(out, /its worktree is locked \(for the acme audit\)/);
  const [q] = cleanups(w.root);
  const published = `${q.text}\n${q.context}`;
  assert.match(published, /holds 2 uncommitted or untracked files/);
  assert.match(published, /its worktree is locked/);
  assert.doesNotMatch(published, /acme|other\.txt/);
});

test("a whole locked worktree: the public cleanup request carries no lock's words, clean's line does (0097/B)", async () => {
  const w = await twoMerged();
  git(w.root, "worktree", "lock", "--reason", "for the acme audit", w.a);
  const out = await cleanCommand(w.root, ["--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*worktree not removed \(.*for the acme audit/);
  const [q] = cleanups(w.root);
  assert.match(q.context, /- 0001-A \(0001\/A\): worktree not removed \(git couldn't remove it\)/);
  assert.doesNotMatch(`${q.text}\n${q.context}`, /acme/);
});

test("a reason is published only once somebody gave it a public text (0097/B)", async () => {
  const { publicWhy, nameless }: any = await load("../../dist/braids/remove-worktree.js");
  assert.equal(publicWhy("a new reason about acme.txt"), "braid can't remove it (run `braid clean` for the reason)");
  assert.equal(publicWhy(nameless("it is this checkout")), "it is this checkout");
});

test("a worktree whose folder and the one above it are gone keeps its record and branch, as a drive that isn't there (0097/B)", async () => {
  const w = await twoMerged();
  const above = dirname(w.a);
  renameSync(above, `${above}-unplugged`);
  const out = await cleanCommand(w.root, ["0001", "--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*its folder and the one above it are gone/);
  assert.doesNotMatch(out, /removed 0001\/A/);
  assert.match(git(w.root, "worktree", "list"), /0001-A/);
  assert.match(git(w.root, "branch", "--list", "braid/0001/A-first"), /A-first/);
});

test("a locked worktree whose folder is gone keeps its record, lock and branch (0097/B)", async () => {
  const w = await twoMerged();
  git(w.root, "worktree", "lock", "--reason", "on a USB disk", w.a);
  rmSync(w.a, { recursive: true, force: true });
  await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
  assert.match(git(w.root, "worktree", "list", "--porcelain"), /0001-A\r?\n[\s\S]*?locked on a USB disk/);
  assert.match(git(w.root, "branch", "--list", "braid/0001/A-first"), /A-first/);
});

const gitVersion = Number(/(\d+\.\d+)/.exec(spawnSync("git", ["--version"], { encoding: "utf8" }).stdout)?.[1] ?? "0");

test("a half-deleted worktree whose record names it by a relative path is finished too (0097/B)", { skip: gitVersion < 2.48 }, async () => {
  const w = await twoMerged();
  const record = join(w.root, ".git", "worktrees", "0001-A");
  writeFileSync(join(record, "gitdir"), `${relative(record, join(w.a, ".git")).replace(/\\/g, "/")}\n`);
  rmSync(join(w.a, ".git"));
  const out = await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
  assert.match(out, /removed 0001\/A/);
  assert.equal(existsSync(w.a), false);
});

test("a half-deleted folder git can't open a folder of is kept, and the public reason names no folder (0097/B)", async () => {
  const w = await twoMerged();
  rmSync(join(w.a, ".git"));
  assert.equal(worktreeKept(w.root, w.a), null, "the control: nothing else keeps it");
  warnStatusForTest("warning: could not open directory 'acme-plans/': Permission denied\n");
  try {
    const why = worktreeKept(w.root, w.a);
    assert.match(why, /its folder is half deleted and can't be read \(warning: could not open directory 'acme-plans\/'/);
    assert.equal(publicWhy(why), "its folder is half deleted and can't be read");
  } finally {
    warnStatusForTest("");
  }
});

/** A new folder `nd/` that holds only a link: to nothing in worktree `a`, to an empty file in `b`. False where Windows gives no right to make one. */
function linked(w: Awaited<ReturnType<typeof twoMerged>>): boolean {
  const empty = join(dirname(w.a), "empty-target");
  writeFileSync(empty, "");
  try {
    for (const [tree, target] of [[w.a, join(dirname(w.a), "no-target")], [w.b, empty]] as const) {
      mkdirSync(join(tree, "nd"));
      symlinkSync(target, join(tree, "nd", "link"), "file");
    }
  } catch (error) {
    if (process.platform === "win32" && (error as NodeJS.ErrnoException).code === "EPERM") {
      return false;
    }
    throw error;
  }
  return true;
}

test("a link to nothing and a link to an empty file are work: the worktree stays (0097/B)", async (t) => {
  const w = await twoMerged();
  if (!linked(w)) {
    return t.skip("no right to create a link");
  }
  const out = await cleanCommand(w.root, ["0001", "--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/);
  assert.match(out, /skip 0001\/B: .*uncommitted changes or untracked files/);
  assert.ok(existsSync(w.a) && existsSync(w.b));
});

test("a link to nothing and a link to an empty file keep a half-deleted folder too (0097/B)", async (t) => {
  const w = await twoMerged();
  if (!linked(w)) {
    return t.skip("no right to create a link");
  }
  rmSync(join(w.a, ".git"));
  rmSync(join(w.b, ".git"));
  const out = await cleanCommand(w.root, ["0001", "--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*half deleted and holds uncommitted or untracked files: nd\/link/);
  assert.match(out, /skip 0001\/B: .*half deleted and holds uncommitted or untracked files: nd\/link/);
  assert.ok(existsSync(w.a) && existsSync(w.b));
});

test("a link to a folder inside a new folder is work, in a whole and in a half-deleted worktree (0097/B)", async (t) => {
  const w = await twoMerged();
  const target = join(dirname(w.a), "folder-target");
  mkdirSync(target);
  writeFileSync(join(target, "kept.txt"), "x");
  try {
    for (const tree of [w.a, w.b]) {
      mkdirSync(join(tree, "nd"));
      symlinkSync(target, join(tree, "nd", "link"), "dir");
    }
  } catch (error) {
    if (process.platform === "win32" && (error as NodeJS.ErrnoException).code === "EPERM") {
      return t.skip("no right to create a link");
    }
    throw error;
  }
  rmSync(join(w.b, ".git"));
  const out = await cleanCommand(w.root, ["0001", "--yes"], src(w.prs), w.env);
  assert.match(out, /skip 0001\/A: .*uncommitted changes or untracked files/);
  assert.match(out, /skip 0001\/B: .*half deleted and holds uncommitted or untracked files: nd\/link/);
  assert.ok(existsSync(w.a) && existsSync(w.b) && existsSync(join(target, "kept.txt")));
});
