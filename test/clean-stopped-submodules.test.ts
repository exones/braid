import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join, parse, relative } from "node:path";
import { afterEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { cleanCommand, git, gone, load, repo, src } from "./support/start-fixtures.ts";
import { init, who, withSubmodules } from "./support/submodules.ts";

// 0088/I: a removal of a worktree with submodules that was stopped at any point is finished by the next one, or the folder is named as half deleted with what
// keeps it. Scratch repositories with a submodule `lib` and `nested` in it; a stop is the delete's own, after 2 s without progress.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { removeWorktree, worktreeKept, publicWhy, setDeleteForTest, setRetryPauseForTest, recordLeft }: any = await load("../../dist/braids/remove-worktree.js");
const { spyOnGit }: any = await load("../../dist/braids/gitio.js");
const { mayHaveStashed }: any = await load("../../dist/braids/on-remote.js");

const ASIDE = "modules.braid-deleting";
const STALL = { stallMs: 2000 };

afterEach(() => {
  setDeleteForTest();
  setRetryPauseForTest(1500);
  spyOnGit(undefined);
});

type World = Awaited<ReturnType<typeof withSubmodules>>;
/** A detached worktree with its submodules, and git's record of it. */
function add(w: World, name: string) {
  const path = join(dirname(w.root), "trees", name);
  mkdirSync(dirname(path), { recursive: true });
  git(w.root, "worktree", "add", "-q", "--detach", path, "main");
  init(path);
  return { path, record: join(w.root, ".git", "worktrees", name) };
}
const stop = (w: World, path: string, how: object): void => {
  setDeleteForTest({ ...STALL, ...how });
  const r = removeWorktree(w.root, path);
  setDeleteForTest();
  assert.equal(r.removed, false);
  assert.match(r.why, /^busy, retry later: nothing more of its folder was deleted for 2 s, so braid stopped/);
};

test("a removal stopped at any point is finished by the next one: no folder, no record, no submodule git folder; another worktree's submodules stay (0088/I)", async (t) => {
  const w = await withSubmodules();
  const other = git(w.a, "submodule", "status", "--recursive");
  const stops: Record<string, { how: object; left: (path: string, record: string) => void }> = {
    "before-git": { how: { stuckAt: "before-git" }, left: (p) => assert.ok(existsSync(join(p, ".git"))) },
    "after-git": { how: { stuckAt: "after-git" }, left: (p) => assert.ok(!existsSync(join(p, ".git")) && existsSync(join(p, "lib", ".git"))) },
    "in-submodule": { how: { stuckBefore: join("lib", "lib.txt") }, left: (p) => assert.ok(!existsSync(join(p, "lib", ".git")) && existsSync(join(p, "lib", "nested", "nested.txt"))) },
    "in-nested": { how: { stuckBefore: join("lib", "nested", "nested.txt") }, left: (p) => assert.ok(!existsSync(join(p, "lib", "lib.txt")) && existsSync(join(p, "lib", "nested", "nested.txt"))) },
    "before-modules": { how: { stuckAt: "before-modules" }, left: (p, r) => assert.ok(existsSync(p) && existsSync(join(r, "modules", "lib", "HEAD"))) },
    "after-modules": { how: { stuckAt: "after-modules" }, left: (p, r) => assert.ok(existsSync(p) && !existsSync(join(r, "modules")) && existsSync(join(r, ASIDE))) },
    "in-modules": { how: { stuckBefore: join("lib", "config") }, left: (p, r) => assert.ok(!existsSync(p) && !existsSync(join(r, ASIDE, "lib", "HEAD")) && existsSync(join(r, ASIDE, "lib", "config"))) },
  };
  for (const [name, { how, left }] of Object.entries(stops)) {
    await t.test(name, () => {
      const { path, record } = add(w, name);
      stop(w, path, how);
      left(path, record);
      assert.ok(existsSync(record), "git's record goes last");
      assert.equal(recordLeft(w.root, path), name === "in-modules");
      assert.equal(worktreeKept(w.root, path), null);
      assert.equal(removeWorktree(w.root, path).removed, true);
      assert.ok(!existsSync(path) && !existsSync(record));
    });
  }
  assert.equal(git(w.a, "submodule", "status", "--recursive"), other);
});

test("work in a submodule, or anything else that can't be told, keeps a half-deleted folder: the line says half deleted and why, the public one names nothing (0088/I)", async (t) => {
  const w = await withSubmodules();
  const { path, record } = add(w, "half");
  // The submodule's own `.git` is gone, its files are there; `nested` is whole.
  stop(w, path, { stuckBefore: join("lib", "lib.txt") });
  const G = join(record, "modules", "lib");
  const N = join(G, "modules", "nested");
  const inLib = (...args: string[]): string => git(w.root, `--git-dir=${G}`, `--work-tree=${join(path, "lib")}`, ...who, ...args);
  const written = (file: string, text: string) => (): (() => void) => {
    const before = existsSync(file) ? readFileSync(file) : null;
    writeFileSync(file, text);
    return () => (before === null ? rmSync(file) : writeFileSync(file, before));
  };
  const renamed = (from: string) => (): (() => void) => {
    renameSync(from, `${from}-aside`);
    return () => renameSync(`${from}-aside`, from);
  };
  const outside = join(dirname(w.root), "outside");
  const head = inLib("rev-parse", "HEAD").trim();
  const local = inLib("commit-tree", `${head}^{tree}`, "-p", head, "-m", "local only").trim();
  const cases: Record<string, { make: () => () => void; why: RegExp }> = {
    "a changed file": { make: written(join(path, "lib", "lib.txt"), "changed"), why: /and submodule lib holds uncommitted or untracked files: lib\.txt$/ },
    "a new file": { make: written(join(path, "lib", "new.txt"), "x"), why: /and submodule lib holds uncommitted or untracked files: new\.txt$/ },
    "a new file in the nested one": { make: written(join(path, "lib", "nested", "new.txt"), "x"), why: /and submodule lib\/nested holds uncommitted or untracked files: new\.txt$/ },
    "a new file beside it": { make: written(join(path, "new.txt"), "x"), why: /half deleted and holds uncommitted or untracked files: new\.txt$/ },
    "an unpushed commit": { make: () => (inLib("update-ref", "--no-deref", "HEAD", local), () => void inLib("update-ref", "--no-deref", "HEAD", head)), why: /and submodule lib has commits that are on no remote$/ },
    "an unpushed branch": { make: () => (inLib("update-ref", "refs/heads/side", local), () => void inLib("update-ref", "-d", "refs/heads/side")), why: /and submodule lib has commits that are on no remote \(branch side\)$/ },
    "an unpushed tag": { make: () => (inLib("update-ref", "refs/tags/v1", local), () => void inLib("update-ref", "-d", "refs/tags/v1")), why: /and submodule lib has a tag on a commit that is on no remote \(tag v1\)$/ },
    "a stash": { make: () => (inLib("update-ref", "refs/stash", local), () => void inLib("update-ref", "-d", "refs/stash")), why: /and submodule lib has a stash$/ },
    "a merge": { make: written(join(G, "MERGE_HEAD"), head), why: /and submodule lib has a merge that isn't finished$/ },
    "a worktree of its own": { make: () => (inLib("worktree", "add", "-q", "--detach", outside), () => void inLib("worktree", "remove", "--force", outside)), why: /and submodule lib has a worktree of its own outside the folder/ },
    "no git folder for its files": { make: renamed(N), why: /and submodule lib\/nested(?:-aside)? (?:holds files, but git's record of the worktree has no git folder for them|has a git folder)/ },
    "a broken git folder": { make: renamed(join(G, "HEAD")), why: /and submodule lib has a git folder that can't be read$/ },
    "a lock": { make: written(join(record, "locked"), "mine"), why: /half deleted: its worktree is locked \(mine\)$/ },
    "a commit of the worktree on no branch": {
      make: () => {
        const was = readFileSync(join(record, "HEAD"));
        const tip = git(w.root, "rev-parse", "main").trim();
        writeFileSync(join(record, "HEAD"), git(w.root, ...who, "commit-tree", `${tip}^{tree}`, "-p", tip, "-m", "lost"));
        return () => writeFileSync(join(record, "HEAD"), was);
      },
      why: /half deleted: its worktree has commits on no branch and no remote$/,
    },
  };
  for (const [name, { make, why }] of Object.entries(cases)) {
    await t.test(name, () => {
      const undo = make();
      try {
        const kept = worktreeKept(w.root, path) ?? "";
        assert.match(kept, /^its folder is half deleted/);
        assert.match(kept, why);
        assert.match(publicWhy(kept), /^its folder is half deleted/);
        assert.doesNotMatch(publicWhy(kept), /lib|nested|\.txt|\bside\b|v1|mine\b|outside\)/);
        assert.deepEqual(removeWorktree(w.root, path), { removed: false, why: kept });
        assert.ok(existsSync(join(path, "lib", "lib.txt")) && existsSync(join(record, "HEAD")));
      } finally {
        undo();
      }
      assert.equal(worktreeKept(w.root, path), null, "the control: without it nothing keeps the folder");
    });
  }
});

test("a file put in a submodule's folder after its git folder was set aside keeps the half-deleted folder (0088/I)", async () => {
  const w = await withSubmodules();
  const { path, record } = add(w, "emptied");
  stop(w, path, { stuckAt: "after-modules" });
  mkdirSync(join(path, "lib"), { recursive: true });
  writeFileSync(join(path, "lib", "late.txt"), "x");
  assert.match(worktreeKept(w.root, path) ?? "", /^its folder is half deleted and submodule lib holds files, but git's record of the worktree has no git folder for them/);
  rmSync(join(path, "lib", "late.txt"));
  assert.equal(removeWorktree(w.root, path).removed, true);
  assert.ok(!existsSync(path) && !existsSync(record));
});

test("braid clean finishes a stopped removal with submodules, counts the folders it had to stop, and drops the branch (0088/I)", async () => {
  for (const [stuckBefore, folder] of [[join("lib", "lib.txt"), true], [join("lib", "config"), false]] as const) {
    const w = await withSubmodules();
    const record = join(w.root, ".git", "worktrees", "0001-A");
    setDeleteForTest({ ...STALL, stuckBefore });
    const out = await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
    assert.match(out, /^1 folder not fully deleted: the delete made no progress and was stopped; run the same command again to finish$/m);
    assert.match(out, /skip 0001\/A: .*nothing more of its folder was deleted for 2 s/);
    assert.equal(existsSync(w.a), folder, out);
    assert.ok(existsSync(record) && !gone(w.root, "braid/0001/A-first"), out);
    setDeleteForTest();
    const dry = await cleanCommand(w.root, ["0001/A"], src(w.prs), w.env);
    assert.match(dry, folder ? /would remove 0001\/A: worktree/ : /would remove what a stopped removal of .*0001-A left/, dry);
    assert.doesNotMatch(dry, /uncommitted/);
    const again = await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
    assert.match(again, folder ? /^removed 0001\/A: worktree/m : /^removed what a stopped removal of .*0001-A left/m, again);
    assert.doesNotMatch(again, /not fully deleted/);
    assert.ok(!existsSync(w.a) && !existsSync(record) && gone(w.root, "braid/0001/A-first"), again);
  }
});

test("a link in a submodule goes as a link, and a submodule with its own `.git` folder is still left to git (0088/I)", async () => {
  const w = await withSubmodules();
  const outside = join(dirname(w.root), "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "keep.txt"), "keep");
  const asked: string[] = [];
  const remove = (path: string): void => {
    asked.length = 0;
    spyOnGit((args: readonly string[]) => void (args[0] === "worktree" && args[1] === "remove" && asked.push(args.join(" "))));
    assert.deepEqual(removeWorktree(w.root, path), { removed: true });
    spyOnGit(undefined);
  };
  const one = add(w, "linked");
  mkdirSync(join(one.record, "modules", "lib", "info"), { recursive: true });
  writeFileSync(join(one.record, "modules", "lib", "info", "exclude"), "out\n");
  symlinkSync(outside, join(one.path, "lib", "out"), "junction");
  remove(one.path);
  assert.deepEqual(asked, [], "braid deletes it itself");
  assert.ok(existsSync(join(outside, "keep.txt")) && !existsSync(one.path) && !existsSync(one.record));

  const two = add(w, "own-git");
  const nested = join(two.path, "lib", "nested");
  rmSync(join(nested, ".git"), { force: true });
  renameSync(join(two.record, "modules", "lib", "modules", "nested"), join(nested, ".git"));
  git(w.root, "config", "--file", join(nested, ".git", "config"), "--unset", "core.worktree");
  remove(two.path);
  assert.equal(asked.length, 1, "git removes it");
  assert.ok(!existsSync(two.path) && !existsSync(two.record));
});

test("Windows: a folder of the submodule, or of its git folder, that a process holds stops the removal; the next one finishes it (0088/I)", { skip: process.platform !== "win32" }, async () => {
  const w = await withSubmodules();
  setRetryPauseForTest(0);
  for (const [name, held] of [["held-files", (path: string) => join(path, "lib", "nested")], ["held-git", (_p: string, record: string) => join(record, "modules", "lib")]] as const) {
    const { path, record } = add(w, name);
    const user = spawn(process.execPath, ["-e", "console.log('in'); setInterval(() => {}, 1000)"], { cwd: held(path, record), stdio: ["ignore", "pipe", "ignore"] });
    try {
      await new Promise((up) => user.stdout.once("data", up));
      const r = removeWorktree(w.root, path);
      assert.equal(r.removed, false);
      assert.match(r.why, /^busy, retry later/);
      assert.ok(existsSync(record));
    } finally {
      const ended = new Promise((done) => user.once("exit", done));
      user.kill();
      await ended;
      await wait(200);
    }
    assert.equal(worktreeKept(w.root, path), null);
    assert.equal(removeWorktree(w.root, path).removed, true);
    assert.ok(!existsSync(path) && !existsSync(record));
  }
});

test("whether a stash may be of a half-deleted checkout is told by its record (0088/I)", async () => {
  const w = await withSubmodules();
  const { path } = add(w, "stash");
  git(w.root, ...who, "commit", "-q", "--allow-empty", "-m", "later");
  git(w.root, ...who, "update-ref", "--create-reflog", "-m", "x", "refs/stash", git(w.root, ...who, "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "elsewhere").trim());
  assert.equal(mayHaveStashed(w.root, path), null);
  stop(w, path, { stuckAt: "after-git" });
  assert.equal(mayHaveStashed(w.root, path), null);
});

// 0088/Y. A junction that names its target by volume: `lstat` and `readlink` call it a folder, only the parent's listing calls it a link. Every target
// here is a scratch folder of the test's own, and each junction is removed with `rmdir`, which never goes through it, before anything else is cleaned up.
const deleteScript = fileURLToPath(new URL("../dist/braids/delete-folder.js", import.meta.url));
const runScript = (job: object, ...node: string[]) => spawnSync(process.execPath, [...node, deleteScript, JSON.stringify({ first: [], stallMs: 60_000, ...job })], { encoding: "utf8" });

/** Makes `link` a junction to `target` by its volume name; why it can't be, or null. */
function byVolume(link: string, target: string): string | null {
  if (process.platform !== "win32") {
    return "junctions are Windows' own";
  }
  const drive = parse(target).root;
  const volume = spawnSync("mountvol", [drive, "/L"], { encoding: "utf8" });
  if (volume.status !== 0) {
    return "mountvol doesn't name the drive's volume";
  }
  const made = spawnSync("cmd", ["/c", "mklink", "/J", link, `${volume.stdout.trim()}${relative(drive, target)}`], { encoding: "utf8" });
  return made.status === 0 && existsSync(link) ? null : "this system makes no junction by volume name";
}

test("a junction that names its target by volume goes as a link and the files behind it stay, with and without submodules (0088/Y)", async (t) => {
  const w = await withSubmodules();
  const outside = join(dirname(w.root), "outside-volume");
  const kept = join(outside, "sub", "keep.txt");
  mkdirSync(dirname(kept), { recursive: true });
  writeFileSync(kept, "keep");
  writeFileSync(join(w.root, ".git", "info", "exclude"), "node_modules/\n");
  const links: string[] = [];
  const link = (at: string): string | null => {
    mkdirSync(dirname(at), { recursive: true });
    links.push(at);
    return byVolume(at, outside);
  };
  t.after(() => links.filter((l) => existsSync(l)).forEach((l) => rmdirSync(l)));

  const withLib = add(w, "with-submodules");
  const no = link(join(withLib.path, "node_modules", "pkg"));
  if (no !== null) {
    t.skip(no);
    return;
  }
  const without = join(dirname(w.root), "trees", "without-submodules");
  git(w.root, "worktree", "add", "-q", "--detach", without, "main^1");
  assert.equal(link(join(without, "node_modules", "pkg")), null);
  for (const path of [withLib.path, without]) {
    assert.deepEqual(removeWorktree(w.root, path), { removed: true });
    assert.ok(!existsSync(path), path);
    assert.equal(readFileSync(kept, "utf8"), "keep");
  }

  // On the way to one of `first`, and in the folder's own place.
  const on = join(dirname(w.root), "on-the-way");
  assert.equal(link(join(on, "pkg")), null);
  const first = runScript({ path: on, first: ["pkg/sub/keep.txt"] });
  assert.equal(first.status, 0, first.stderr);
  assert.ok(!existsSync(on));
  const own = join(dirname(w.root), "own-place");
  assert.equal(link(own), null);
  const self = runScript({ path: own, first: ["sub/keep.txt"] });
  assert.equal(self.status, 0, self.stderr);
  assert.ok(!existsSync(own));
  assert.equal(readFileSync(kept, "utf8"), "keep");
});

/** Deletes a scratch folder whose folder `sealed` answers `readlink` with `code`, by a module loaded before the delete. */
function unreadable(code: string) {
  const dir = join(dirname(repo().root), "unsure");
  const inside = join(dir, "sealed", "inside.txt");
  mkdirSync(dirname(inside), { recursive: true });
  writeFileSync(inside, "x");
  const preload = `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const real = fs.promises.readlink;
fs.promises.readlink = async (p, ...rest) => {
  if (String(p).endsWith("sealed")) throw Object.assign(new Error("${code}: injected"), { code: "${code}" });
  return real(p, ...rest);
};
syncBuiltinESMExports();`;
  return { dir, inside, r: runScript({ path: dir }, "--import", `data:text/javascript,${encodeURIComponent(preload)}`) };
}
const keptUnsure = ({ inside, r }: ReturnType<typeof unreadable>, code: string): void => {
  assert.equal(r.status, 1);
  assert.match(r.stderr, new RegExp(`can't tell whether .*sealed is a folder or a link, so it stays \\(${code}: injected\\)`));
  assert.ok(existsSync(inside));
};

test("what can't be told to be a folder or a link is not gone into and keeps the folder, with the reason (0088/Y)", () => {
  keptUnsure(unreadable("EIO"), "EIO");
});

test("EISDIR from `readlink`, as on a Windows volume without reparse points, is no link there; elsewhere it keeps the folder (0088/Y)", () => {
  const got = unreadable("EISDIR");
  if (process.platform !== "win32") {
    keptUnsure(got, "EISDIR");
    return;
  }
  assert.equal(got.r.status, 0, got.r.stderr);
  assert.ok(!existsSync(got.dir));
});
