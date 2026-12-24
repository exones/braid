import "./support/git-pin.ts";
import assert from "node:assert/strict";
import fs, { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, repo, src } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// 0088/S: what only git's own record of a worktree holds: the commit, the index and the changes held aside of a folder that isn't at its place, or in the
// middle of a rebase or merge. Fixture repositories only.
/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview, loadReviews }: any = await load("../../dist/braids/reviews.js");
const { loadRecord }: any = await load("../../dist/braids/requests.js");
const { publicWhy, setRetryPauseForTest, worktreeKept }: any = await load("../../dist/braids/remove-worktree.js");
const { spyOnGit }: any = await load("../../dist/braids/gitio.js");
const { deleteBranchAt }: any = await load("../../dist/commands/clean.js");
setRetryPauseForTest(0);

const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const pr = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, statusCheckRollup: [], mergedAt: "2026-11-14T00:00:00Z" });
const BY_ID = ["0001/A"];
const WHOLE: string[] = [];
const TIP = "origin/braid/0001-alpha";

/** Strand A, merged, with its worktree `item` and its stopped reviewers' checkouts `kids`, detached at a pushed commit. */
function scene(kids: readonly string[] = ["kid"]) {
  const r = repo();
  const home = join(r.wt, "proj");
  mkdirSync(home, { recursive: true });
  const item = join(home, "0001-A");
  git(r.root, "worktree", "add", "-q", "-b", "braid/0001/A-first", item, TIP);
  const at = (name: string) => join(home, `t3-${name}`);
  for (const k of kids) {
    git(r.root, "worktree", "add", "-q", "--detach", at(k), TIP);
    recordReview(r.root, "0001/A", k, undefined, { folder: at(k), branch: null }, "review");
  }
  useStore([{ id: "coord", folder: r.root }, ...kids.map((id) => ({ id, folder: at(id), parent: "coord" }))]);
  return { ...r, home, item, at, kid: at("kid"), prs: [pr(5, "braid/0001/A-first"), pr(8, "plan/x")] };
}
type Scene = ReturnType<typeof scene>;

const run = (w: Scene, args: readonly string[], over: object = {}) => cleanCommand(w.root, [...args], { ...src(w.prs), ...over }, w.env);
const records = (w: Scene): string[] => loadReviews(w.root).map((r: { thread: string }) => r.thread);
const listed = (w: Scene, folder: string): boolean => git(w.root, "worktree", "list", "--porcelain").replaceAll("\\", "/").toLowerCase().includes(`/${folder.toLowerCase()}\n`);
const lineOf = (out: string, start: string): string => out.replaceAll("\\", "/").split("\n").find((l) => l.startsWith(start)) ?? "";
const commit = (dir: string): string => {
  git(dir, ...who, "commit", "-q", "--allow-empty", "-m", "only here");
  return git(dir, "rev-parse", "HEAD");
};
const KID = "0001/A: review thread kid: checkout ";
const stage = (dir: string): void => {
  writeFileSync(join(dir, "new.txt"), "only in the index");
  git(dir, "add", "new.txt");
};

test("a recorded checkout moved by hand keeps git's record, braid's record and its commit; `git worktree repair` ties it again", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    const head = commit(w.kid);
    const moved = join(dirname(w.wt), "moved");
    renameSync(w.kid, moved);
    for (const a of [args, [...args, "--yes"]]) {
      const out = await run(w, a);
      assert.deepEqual(records(w), ["kid"], out);
      assert.ok(listed(w, "t3-kid"), out);
      assert.match(lineOf(out, `skip ${KID}`), /: its folder is not at \S*t3-kid \(deleted, or moved by hand\), and git's record of it has commits on no branch and no remote: run `git worktree repair` in the folder/, out);
      assert.ok(lineOf(out, `skip ${KID}`).includes(`\`git worktree prune\` if nothing of it is needed; pruning leaves commit ${head.slice(0, 9)} on no branch`), out);
    }
    if (args === WHOLE) {
      const asked = loadRecord(w.root).requests.find((q: any) => q.key === "cleanup" && q.state === "open")?.context ?? "";
      assert.match(asked, /^- t3-kid \(0001\/A\): its folder is not at its place \(deleted, or moved by hand\), and git's record of it has commits on no branch and no remote/m);
      assert.ok(asked.includes(`pruning leaves commit ${head.slice(0, 9)} on no branch`), asked);
    }
    git(moved, "worktree", "repair");
    assert.equal(git(moved, "rev-parse", "HEAD"), head);
  }
});

test("a checkout moved by hand to beside its old place with only an unstaged change keeps git's record and braid's, and names the folder", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    writeFileSync(join(w.kid, "BRAID.md"), "work only here");
    const moved = join(w.home, "moved");
    renameSync(w.kid, moved);
    for (const a of [args, [...args, "--yes"]]) {
      const out = await run(w, a);
      assert.deepEqual(records(w), ["kid"], out);
      assert.ok(listed(w, "t3-kid"), out);
      assert.doesNotMatch(out, /orphan folder \S*moved/, "it is that worktree, not an orphan");
      assert.match(lineOf(out, `skip ${KID}`), /: its folder is not at \S*t3-kid, and the folder \S*\/moved beside it is linked to git's record of it, so it may have been moved or copied there: run `git worktree repair` in it/, out);
    }
    if (args === WHOLE) {
      const asked = loadRecord(w.root).requests.find((q: any) => q.key === "cleanup" && q.state === "open")?.context ?? "";
      assert.match(asked, /^- t3-kid \(0001\/A\): its folder is not at its place, and a folder beside it is linked to git's record of it/m);
    }
    git(moved, "worktree", "repair");
    assert.equal(readFileSync(join(moved, "BRAID.md"), "utf8"), "work only here");
    assert.match(git(moved, "status", "--porcelain"), /BRAID\.md/);
  }
});

test("a checkout moved to beside with work of its own is named with the reason, and prune isn't offered", async () => {
  const cases: [name: string, of: "kid" | "item", prepare: (w: Scene, dir: string) => void, why: string][] = [
    ["commit", "kid", (_w, dir) => void commit(dir), "has commits on no branch and no remote"],
    ["staged", "kid", (_w, dir) => stage(dir), "has staged changes that are not committed"],
    ["staged, on a branch", "item", (_w, dir) => stage(dir), "has staged changes that are not committed"],
    ["unfinished", "kid", (_w, dir) => void git(dir, "bisect", "start"), "has a bisect that isn't finished"],
    ["locked by hand", "kid", (w, dir) => void git(w.root, "worktree", "lock", "--reason", "mine", dir), "is locked"],
  ];
  for (const [name, of, prepare, why] of cases) {
    const w = scene();
    const dir = of === "kid" ? w.kid : w.item;
    prepare(w, dir);
    const moved = join(w.home, "moved");
    renameSync(dir, moved);
    const out = await run(w, [...BY_ID, "--yes"]);
    const line = lineOf(out, of === "kid" ? `skip ${KID}` : "skip 0001/A: worktree ");
    assert.match(line, new RegExp(`the folder \\S*/moved beside it is linked to git's record of it, so it may have been moved or copied there, and git's record of it ${why}: run \`git worktree repair\` in it`), `${name}\n${out}`);
    assert.doesNotMatch(line, /worktree prune/, name);
    assert.ok(listed(w, of === "kid" ? "t3-kid" : "0001-A") && existsSync(moved), `${name}\n${out}`);
    if (of === "kid") {
      assert.deepEqual(records(w), ["kid"], `${name}\n${out}`);
      // The cleanup request is public: it names the folder by no path.
      const whole = await run(w, ["--yes"]);
      const asked = loadRecord(w.root).requests.find((q: any) => q.key === "cleanup" && q.state === "open")?.context ?? "";
      const entry = asked.split("\n").find((l: string) => l.startsWith("- t3-kid (0001/A): ")) ?? "";
      assert.match(entry, /its folder is not at its place, and a folder beside it is linked to git's record of it/, `${name}\n${whole}\n${asked}`);
      assert.doesNotMatch(entry, /[\\/]moved|proj[\\/]/, name);
    } else {
      assert.ok(!gone(w.root, "braid/0001/A-first"), `${name}\n${out}`);
    }
    git(moved, "worktree", "repair");
    assert.equal(git(moved, "rev-parse", "--is-inside-work-tree"), "true", name);
  }
});

test("a moved checkout whose record names its folder through a link is found among git's, and keeps the records", async () => {
  const w = scene([]);
  const link = join(dirname(w.wt), "link");
  symlinkSync(w.home, link, "junction");
  git(w.root, "worktree", "add", "-q", "--detach", w.kid, TIP);
  recordReview(w.root, "0001/A", "kid", undefined, { folder: join(link, "t3-kid"), branch: null }, "review");
  useStore([{ id: "coord", folder: w.root }, { id: "kid", folder: w.kid, parent: "coord" }]);
  commit(w.kid);
  renameSync(w.kid, join(dirname(w.wt), "moved"));
  const out = await run(w, [...BY_ID, "--yes"]);
  assert.deepEqual(records(w), ["kid"], out);
  assert.match(lineOf(out, `skip ${KID}`), /git's record of it has commits on no branch and no remote/, out);
});

test("a checkout whose folder is gone and whose work is safe loses its records, and is not called removed", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const unlisted of [false, true]) {
      const w = scene();
      rmSync(w.kid, { recursive: true, force: true });
      if (unlisted) {
        // Git doesn't list it any more: only braid's record is left.
        git(w.root, "worktree", "prune");
      }
      assert.match(lineOf(await run(w, args), "would drop the record of 0001/A: review thread kid"), /: its checkout \S*t3-kid was already gone \(moved or deleted\) \(PR #5 merged\)$/);
      const out = await run(w, [...args, "--yes"]);
      assert.match(lineOf(out, "dropped the record of 0001/A: review thread kid"), /: its checkout \S*t3-kid was already gone \(moved or deleted\) \(PR #5 merged\)$/, out);
      assert.match(out, /^worktrees: 1 removed, 0 kept$/m, "the item's own worktree alone");
      assert.deepEqual(records(w), []);
      assert.equal(listed(w, "t3-kid"), false);
    }
  }
});

test("git's record of an item's gone worktree stays with its branch while its index, an unfinished operation or a submodule's git folder is in it", async () => {
  const cases: [string, (w: Scene) => void, RegExp][] = [
    ["staged", (w) => {
      writeFileSync(join(w.item, "new.txt"), "only in the index");
      git(w.item, "add", "new.txt");
    }, /has staged changes that are not committed/],
    ["bisect", (w) => void git(w.item, "bisect", "start"), /has a bisect that isn't finished/],
    ["submodule", (w) => void mkdirSync(join(w.root, ".git", "worktrees", "0001-A", "modules", "lib"), { recursive: true }), /holds the git folders of its submodules/],
    ["head", (w) => writeFileSync(join(w.root, ".git", "worktrees", "0001-A", "HEAD"), "ref: refs/heads/nope\n"), /names no commit that can be read/],
  ];
  for (const [name, prepare, why] of cases) {
    const w = scene([]);
    prepare(w);
    rmSync(w.item, { recursive: true, force: true });
    assert.match(worktreeKept(w.root, w.item) ?? "", why, name);
    if (name === "head") {
      continue; // git lists it on another branch now, so no item's line names it
    }
    const out = await run(w, [...BY_ID, "--yes"]);
    assert.match(lineOf(out, "skip 0001/A: worktree "), why, out);
    assert.ok(listed(w, "0001-A") && !gone(w.root, "braid/0001/A-first"), out);
    assert.doesNotMatch(publicWhy(worktreeKept(w.root, w.item)), /0001-A/);
  }
});

test("a gone checkout under T3's creation lock goes once a live check ruled out a thread, and stays without one, with work in its record or under another lock", async () => {
  const cases: [name: string, lock: string, live: object | ((kid: string) => object), work: boolean, why: RegExp | null][] = [
    ["ruled out", "t3-create-x", { threads: [] }, false, null],
    ["not ruled out", "t3-create-x", { why: "braid isn't signed in to T3" }, false, /: busy, retry later: locked by T3's creation \(t3-create-x\), and no live check ruled out a thread in it/],
    ["a thread names it", "t3-create-x", (kid) => ({ threads: [{ id: "new", folder: kid }] }), false, /: busy, retry later: locked by T3's creation \(t3-create-x\), and no live check ruled out a thread in it/],
    ["work", "t3-create-x", { threads: [] }, true, /git's record of it has commits on no branch and no remote/],
    ["another lock", "on a USB disk", { threads: [] }, false, /git's record of it is locked \(`git worktree unlock` first\)/],
  ];
  for (const args of [BY_ID, WHOLE]) {
    for (const [name, lock, live, work, why] of cases) {
      const w = scene();
      if (work) {
        commit(w.kid);
      }
      git(w.root, "worktree", "lock", "--reason", lock, w.kid);
      rmSync(w.kid, { recursive: true, force: true });
      for (const a of [args, [...args, "--yes"]]) {
        const out = await run(w, a, { live: () => Promise.resolve(typeof live === "function" ? live(w.kid) : live) });
        if (why === null) {
          assert.match(out, a === args ? /^would drop the record of 0001\/A: review thread kid: /m : /^dropped the record of 0001\/A: review thread kid: /m, `${name}\n${out}`);
        } else {
          assert.match(lineOf(out, `skip ${KID}`), why, `${name}\n${out}`);
        }
      }
      assert.deepEqual(records(w), why === null ? [] : ["kid"], name);
      assert.equal(listed(w, "t3-kid"), why !== null, name);
    }
  }
});

test("when git's list can't be read for the lock of a gone worktree, its records and branch stay", async () => {
  const w = scene();
  for (const f of [w.kid, w.item]) {
    git(w.root, "worktree", "lock", "--reason", "t3-create-x", f);
    rmSync(f, { recursive: true, force: true });
  }
  // Without its HEAD the repository is none to git: gone for the first list after a record's index was compared, back for the next call.
  const head = join(w.root, ".git", "HEAD");
  let armed = false;
  let failed = 0;
  const back = (): void => {
    if (existsSync(`${head}.aside`)) {
      renameSync(`${head}.aside`, head);
    }
  };
  spyOnGit((args: readonly string[]) => {
    back();
    if (armed && args[0] === "worktree" && args[1] === "list") {
      renameSync(head, `${head}.aside`);
      armed = false;
      failed += 1;
    } else if (args.includes("diff-index")) {
      armed = true;
    }
  });
  let out: string;
  try {
    out = await run(w, [...BY_ID, "--yes"], { live: () => Promise.resolve({ why: "braid isn't signed in to T3" }) });
  } finally {
    spyOnGit(undefined);
    back();
  }
  assert.equal(failed, 2, out);
  for (const line of [`skip ${KID}`, "skip 0001/A: worktree "]) {
    assert.match(lineOf(out, line), /: busy, retry later: git's list of worktrees can't be read \(.*\), so a lock on its record can't be ruled out$/, out);
  }
  assert.deepEqual(records(w), ["kid"], out);
  assert.ok(listed(w, "t3-kid") && listed(w, "0001-A") && !gone(w.root, "braid/0001/A-first"), out);
});

test("a branch stays while the file that names the branch of a rebase can't be read", () => {
  const w = scene([]);
  git(w.root, "worktree", "add", "-q", "--detach", w.kid, TIP);
  git(w.root, "branch", "done", TIP);
  const tip = git(w.root, "rev-parse", "done");
  // A folder in the file's place: there, and no file to read.
  const file = join(w.root, ".git", "worktrees", "t3-kid", "rebase-merge", "head-name");
  mkdirSync(file, { recursive: true });
  assert.match(deleteBranchAt(w.root, "done", tip).stderr, /can't be read, so it may be this one; kept$/);
  assert.equal(gone(w.root, "done"), false);
  rmSync(dirname(file), { recursive: true });
  assert.equal(deleteBranchAt(w.root, "done", tip).status, 0, "the control: no such file is no rebase");
});

test("a gone worktree in a rebase, or a bisect that moved HEAD, keeps its branch with git's record", async () => {
  const { spawnSync } = await import("node:child_process");
  for (const [name, stop] of [
    ["a rebase", (dir: string) => void spawnSync("git", [...who, "rebase", "--exec", "false", "HEAD~1"], { cwd: dir })],
    ["a bisect", (dir: string) => {
      git(dir, "bisect", "start");
      git(dir, "checkout", "-q", "--detach", "HEAD~1");
    }],
  ] as const) {
    const w = scene([]);
    stop(w.item);
    assert.equal(git(w.item, "branch", "--show-current"), "", `${name}: git lists it as detached`);
    rmSync(w.item, { recursive: true, force: true });
    for (const args of [BY_ID, [...BY_ID, "--yes"]]) {
      const out = await run(w, args);
      assert.match(lineOf(out, "skip 0001/A: worktree "), new RegExp(`git's record of it has ${name} that isn't finished`), out);
      assert.ok(listed(w, "0001-A") && !gone(w.root, "braid/0001/A-first"), out);
    }
  }
});

test("every other path drops the record of a gone, safe worktree too, and says that it was already gone", async () => {
  const w = scene([]);
  const review = join(w.home, "0001-A-review");
  const plan = join(w.home, "plan-x");
  git(w.root, "worktree", "add", "-q", "--detach", review, "origin/main");
  git(w.root, "worktree", "add", "-q", "-b", "plan/x", plan, "origin/main");
  for (const f of [w.item, review, plan]) {
    rmSync(f, { recursive: true, force: true });
  }
  const out = await run(w, ["--yes"]);
  assert.match(lineOf(out, "removed 0001/A: branch "), /^removed 0001\/A: branch braid\/0001\/A-first \(PR #5 merged\); its worktree \S*0001-A was already gone \(moved or deleted\), so only git's record of it was dropped$/, out);
  assert.match(lineOf(out, "dropped git's record of 0001/A: review checkout "), /0001-A-review \(PR #5 merged\): its folder was already gone/, out);
  assert.match(lineOf(out, "removed planning branch "), /^removed planning branch plan\/x \(PR #8 merged\); its worktree \S*plan-x was already gone/, out);
  assert.doesNotMatch(out, /^worktrees: /m, "none was removed or kept");
  assert.ok(gone(w.root, "braid/0001/A-first") && gone(w.root, "plan/x"));
  assert.equal(git(w.root, "worktree", "list").split("\n").length, 1);
});

test("a folder an earlier run's in-use check left at <name>.braid-probe is renamed back, then judged: with work it stays, without it goes", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const work of [true, false]) {
      const w = scene();
      if (work) {
        commit(w.kid);
        writeFileSync(join(w.kid, "UNSAVED.txt"), "work only here");
      }
      renameSync(w.kid, `${w.kid}.braid-probe`);
      const dry = await run(w, args);
      assert.ok(existsSync(`${w.kid}.braid-probe`) && !existsSync(w.kid), "a dry run renames nothing");
      const out = await run(w, [...args, "--yes"]);
      assert.equal(existsSync(w.kid), work, out);
      assert.deepEqual(records(w), work ? ["kid"] : [], out);
      assert.match(lineOf(out, "renamed "), /t3-kid\.braid-probe back to \S*t3-kid /, out);
      assert.match(lineOf(out, `${work ? "skip" : "removed"} ${KID}`), work ? /its worktree has uncommitted changes or untracked files/ : /\(PR #5 merged\)$/, out);
      if (work) {
        assert.equal(readFileSync(join(w.kid, "UNSAVED.txt"), "utf8"), "work only here");
        assert.equal(git(w.kid, "log", "-1", "--format=%s"), "only here");
      }
      assert.match(lineOf(dry, "would rename "), /t3-kid\.braid-probe back to \S*t3-kid /, dry);
      assert.match(lineOf(dry, `skip ${KID}`), /busy, retry later: braid's check whether it is in use renamed its folder to \S*t3-kid\.braid-probe/, dry);
    }
  }
});

test("a folder that can't be renamed back keeps every record and is named where it is, until a later run can", async () => {
  const w = scene();
  const head = commit(w.kid);
  const real = fs.renameSync;
  fs.renameSync = ((from: string, to: string) => {
    if (String(from).endsWith("t3-kid.braid-probe")) {
      throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
    }
    real(from, to);
  }) as typeof fs.renameSync;
  syncBuiltinESMExports();
  try {
    const first = await run(w, ["--yes"]);
    assert.match(lineOf(first, `skip ${KID}`), /still in use, retry later/, first);
    assert.ok(existsSync(`${w.kid}.braid-probe`));
    const second = await run(w, ["--yes"]);
    assert.deepEqual(records(w), ["kid"], second);
    assert.ok(listed(w, "t3-kid"), second);
    assert.match(lineOf(first, `skip ${KID}`), /its folder couldn't be renamed back and is now \S*t3-kid\.braid-probe$/, first);
    assert.match(lineOf(second, "keep "), /t3-kid\.braid-probe: it can't be renamed back to \S*t3-kid now, so the folder and every record of it stay$/, second);
    assert.match(lineOf(second, `skip ${KID}`), /busy, retry later: braid's check/, second);
    assert.doesNotMatch(second, /orphan folder/, "it is a listed worktree's");
  } finally {
    fs.renameSync = real;
    syncBuiltinESMExports();
  }
  const third = await run(w, ["--yes"]);
  assert.equal(git(w.kid, "rev-parse", "HEAD"), head, third);
  assert.match(lineOf(third, `skip ${KID}`), /commits on no branch and no remote/, third);
});

test("a folder another run is checking right now isn't taken as gone", async () => {
  const w = scene();
  // The other run renames it after this one has looked for leftover ones: while this one reads GitHub.
  const gh = () => {
    if (existsSync(w.kid)) {
      renameSync(w.kid, `${w.kid}.braid-probe`);
    }
    return src(w.prs).gh();
  };
  const out = await run(w, [...BY_ID, "--yes"], { gh });
  assert.deepEqual(records(w), ["kid"], out);
  assert.ok(listed(w, "t3-kid"), out);
  assert.match(lineOf(out, `skip ${KID}`), /busy, retry later/, out);
  renameSync(`${w.kid}.braid-probe`, w.kid);
  assert.match(await run(w, [...BY_ID, "--yes"]), /^removed 0001\/A: review thread kid: /m, "the control");
});

test("a .braid-probe folder that isn't the worktree's is left where it is, and keeps the records", async () => {
  const w = scene();
  rmSync(w.kid, { recursive: true, force: true });
  const other = `${w.kid}.braid-probe`;
  mkdirSync(other);
  writeFileSync(join(other, "mine.txt"), "someone's own");
  for (const args of [WHOLE, ["--yes"]]) {
    const out = await run(w, args);
    assert.match(lineOf(out, "keep "), /t3-kid\.braid-probe: it isn't known to be the folder of the worktree at \S*t3-kid, so it isn't renamed to that$/, out);
    assert.match(lineOf(out, `skip ${KID}`), /t3-kid\.braid-probe is there, and it isn't known to be this worktree's folder/, out);
    assert.ok(existsSync(join(other, "mine.txt")) && !existsSync(w.kid), out);
    assert.deepEqual(records(w), ["kid"], out);
  }
});

test("something else at the place of a folder left at .braid-probe goes in the cleanup request", async () => {
  const w = scene();
  renameSync(w.kid, `${w.kid}.braid-probe`);
  mkdirSync(w.kid);
  const out = await run(w, ["--yes"]);
  assert.match(lineOf(out, `skip ${KID}`), /renamed its folder to \S*t3-kid\.braid-probe, and something else is at \S*t3-kid now: move that away/, out);
  assert.ok(existsSync(`${w.kid}.braid-probe`) && existsSync(w.kid), out);
  assert.deepEqual(records(w), ["kid"], out);
  const asked = loadRecord(w.root).requests.find((q: any) => q.key === "cleanup" && q.state === "open")?.context ?? "";
  assert.match(asked, /^- t3-kid \(0001\/A\): braid's check whether it is in use renamed its folder to its name with \.braid-probe, and something else is at its place now/m, out);
});

test("a .braid-probe folder of no listed worktree is reported and never removed", async () => {
  const w = scene([]);
  const stray = join(w.home, "old.braid-probe");
  mkdirSync(stray);
  for (const args of [WHOLE, ["--yes"]]) {
    const out = await run(w, args);
    assert.match(lineOf(out, "keep orphan folder "), /old\.braid-probe \(.*\): not a worktree git lists; braid clean renamed it while it checked whether it is in use/, out);
    assert.ok(existsSync(stray));
  }
});

/** Each leaves `git status` empty and HEAD where it was. */
const OPERATIONS: [name: string, what: string, start: (dir: string, w: Scene) => string[]][] = [
  ["rebase", "a rebase that isn't finished", () => ["rebase", "--exec", "false", "HEAD~1"]],
  ["autostash", "a rebase that isn't finished, with changes git holds aside (an autostash)", (dir) => {
    writeFileSync(join(dir, "BRAID.md"), "work only here");
    return ["rebase", "--autostash", "--exec", "false", "HEAD~1"];
  }],
  ["am", "an am that isn't finished", (_dir, w) => {
    const patch = join(dirname(w.wt), "p.mbox");
    writeFileSync(patch, "From 0000000000000000000000000000000000000000 Mon Sep 17 00:00:00 2001\nFrom: t <t@example.com>\nDate: Thu, 24 Dec 2026 00:00:00 +0000\nSubject: [PATCH] x\n\n---\ndiff --git a/none.txt b/none.txt\n--- a/none.txt\n+++ b/none.txt\n@@ -1 +1 @@\n-a\n+b\n-- \n2.0\n");
    return ["am", patch];
  }],
  ["merge", "a merge that isn't finished", (_dir, w) => ["merge", "--no-ff", "--no-commit", side(w)]],
  ["merge-aside", "a merge that isn't finished, with changes git holds aside (an autostash)", (dir, w) => {
    writeFileSync(join(dir, "BRAID.md"), "work only here");
    return ["merge", "--autostash", "--no-ff", "--no-commit", side(w)];
  }],
  ["pick", "a cherry-pick that isn't finished", (_dir, w) => ["cherry-pick", side(w)]],
  ["revert", "a revert that isn't finished", (_dir, w) => ["revert", "--no-commit", side(w)]],
  ["bisect", "a bisect that isn't finished", () => ["bisect", "start"]],
];
/** An empty commit beside the braid branch's. */
const side = (w: Scene): string => git(w.root, ...who, "commit-tree", "-p", "origin/main", "-m", "side", "origin/main^{tree}");

test("a rebase, am, merge, cherry-pick, revert or bisect in progress, or an autostash, keeps the folder; one that is over doesn't", async () => {
  const { spawnSync } = await import("node:child_process");
  const w = scene([...OPERATIONS.map(([name]) => name), "over"]);
  const tip = git(w.root, "rev-parse", TIP);
  for (const [name, , start] of OPERATIONS) {
    const dir = w.at(name);
    // Some of them stop with an error: that is the point.
    spawnSync("git", [...who, ...start(dir, w)], { cwd: dir, encoding: "utf8" });
    assert.equal(git(dir, "status", "--porcelain"), "", `${name}: git status says nothing of it`);
    assert.equal(git(dir, "rev-parse", "HEAD"), tip, name);
  }
  // The control: a bisect that is over, with an ORIG_HEAD.
  git(w.at("over"), "bisect", "start");
  git(w.at("over"), "bisect", "reset");
  git(w.at("over"), "reset", "-q", "--hard", "HEAD");
  for (const args of [WHOLE, ["--yes"]]) {
    const out = await run(w, args);
    for (const [name, what] of OPERATIONS) {
      assert.ok(existsSync(w.at(name)), `${name}\n${out}`);
      // In a run of the whole project the line goes on with the request's handle.
      assert.match(lineOf(out, `skip 0001/A: review thread ${name}: checkout `), new RegExp(`: its worktree has ${what.replace(/[()]/g, "\\$&")}(?: \\((?:asked|would ask) you.*)?$`), `${name}\n${out}`);
    }
    assert.match(out, args === WHOLE ? /^would remove 0001\/A: review thread over: /m : /^removed 0001\/A: review thread over: /m, out);
  }
  assert.equal(existsSync(w.at("over")), false);
  git(w.at("autostash"), "rebase", "--abort");
  assert.equal(readFileSync(join(w.at("autostash"), "BRAID.md"), "utf8"), "work only here");
});

test("a half-deleted worktree, a submodule and a repository in an ignored folder with an operation in progress keep the folder", () => {
  const w = scene([]);
  const base = dirname(w.wt);
  git(base, "init", "-q", "-b", "main", "lib");
  git(join(base, "lib"), ...who, "commit", "-q", "--allow-empty", "-m", "lib");
  const kept = (): string => worktreeKept(w.root, w.item) ?? "";
  git(w.item, "-c", "protocol.file.allow=always", "submodule", "add", "-q", join(base, "lib"), "sub");
  git(w.item, ...who, "commit", "-q", "-m", "sub");
  writeFileSync(join(w.root, ".git", "info", "exclude"), "nested/\n");
  const inner = join(w.item, "nested", "lib");
  git(base, "clone", "-q", join(base, "lib"), inner);
  assert.equal(kept(), "", "the control");
  for (const [dir, why, published] of [
    [join(w.item, "sub"), "submodule sub has a bisect that isn't finished", "a submodule of it has a bisect that isn't finished"],
    [inner, "the repository nested/lib in an ignored folder has a bisect that isn't finished", "a repository in an ignored folder of it has a bisect that isn't finished"],
  ] as const) {
    git(dir, "bisect", "start");
    assert.equal(kept(), why);
    assert.equal(publicWhy(kept()), published);
    git(dir, "bisect", "reset");
  }
  const half = scene([]);
  git(half.item, "bisect", "start");
  rmSync(join(half.item, ".git"), { force: true });
  assert.equal(worktreeKept(half.root, half.item), "its folder is half deleted and it has a bisect that isn't finished");
  rmSync(join(half.root, ".git", "worktrees", "0001-A", "BISECT_LOG"));
  rmSync(join(half.root, ".git", "worktrees", "0001-A", "BISECT_START"));
  assert.equal(worktreeKept(half.root, half.item), null, "the control");
});
