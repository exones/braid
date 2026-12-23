import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { cleanCommand, git, gone, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// `braid clean` on worktrees with checked-out submodules: removed once nothing would be lost, kept with a line naming the submodule otherwise.
// Fixture repositories only, in the scratch folder; local submodules need protocol.file.allow=always.

const { spyOnGit } = (await load("../../dist/braids/gitio.js")) as { spyOnGit: (observer: ((args: readonly string[]) => void) | undefined) => void };
const { failRemovalForTest, removeWorktree, plainChange, worktreeKept } = (await load("../../dist/braids/remove-worktree.js")) as {
  worktreeKept: (root: string, path: string) => string | null;
  plainChange: (entry: string) => boolean;
  failRemovalForTest: (hook: ((path: string) => boolean) | undefined) => void;
  removeWorktree: (root: string, path: string) => { removed: boolean; why?: string };
};

const file = ["-c", "protocol.file.allow=always"];
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

/** A bare remote at `<base>/<name>.git` with one commit (a file `<name>.txt`), and optionally a submodule. */
function remote(base: string, name: string, sub?: { path: string; url: string }): string {
  const work = join(base, `${name}-work`);
  git(base, "init", "-q", "--bare", "-b", "main", `${name}.git`);
  git(base, "init", "-q", "-b", "main", work);
  git(work, "config", "user.email", "t@example.com");
  git(work, "config", "user.name", "t");
  writeFileSync(join(work, `${name}.txt`), name);
  if (sub !== undefined) {
    git(work, ...file, "submodule", "add", "-q", sub.url, sub.path);
  }
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", name);
  const url = pathToFileURL(join(base, `${name}.git`)).href;
  git(work, "push", "-q", url, "main");
  return url;
}

const init = (dir: string) => git(dir, ...file, "submodule", "update", "-q", "--init", "--recursive");

/**
 * Braid 0001 whose braid branch has a submodule `lib` with a nested submodule `nested`; the main checkout has them initialised.
 * Strand A (merged on GitHub) and, with `other`, strand C (not merged) are started, their submodules initialised.
 */
async function withSubmodules(other = false) {
  const r = repo();
  const base = dirname(r.root);
  const nested = remote(base, "nested");
  const lib = remote(base, "lib", { path: "nested", url: nested });
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  git(r.root, ...file, "submodule", "add", "-q", lib, "lib");
  init(r.root);
  git(r.root, "commit", "-q", "-m", "add lib");
  git(r.root, "push", "-q", "origin", "braid/0001-alpha");
  git(r.root, "checkout", "-q", "main");
  for (const l of other ? ["A", "C"] : ["A"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  init(r.root);
  const a = join(r.wt, "proj", "0001-A");
  init(a);
  const c = join(r.wt, "proj", "0001-C");
  if (other) {
    init(c);
  }
  return { ...r, a, c, prs: [merged(5, "braid/0001/A-first")] };
}

/** What must stay as it is in a checkout clean doesn't remove: its submodules' status and their files. */
const snapshot = (dir: string) => ({
  status: git(dir, "submodule", "status", "--recursive"),
  lib: readdirSync(join(dir, "lib")).sort(),
  nested: readdirSync(join(dir, "lib", "nested")).sort(),
});

/** Each way a worktree with submodules holds work, the line clean gives, and how the test undoes it for the next one. */
const kept: { name: string; make: (a: string) => () => void; line: RegExp }[] = [
  {
    name: "an uncommitted change in a submodule",
    make: (a) => {
      writeFileSync(join(a, "lib", "lib.txt"), "changed");
      return () => git(join(a, "lib"), "checkout", "--", "lib.txt");
    },
    line: /submodule lib has uncommitted changes or untracked files/,
  },
  {
    name: "an untracked file in a submodule",
    make: (a) => {
      writeFileSync(join(a, "lib", "new.txt"), "x");
      return () => rmSync(join(a, "lib", "new.txt"));
    },
    line: /submodule lib has uncommitted changes or untracked files/,
  },
  {
    name: "an untracked file in a submodule set not to show new files",
    make: (a) => {
      git(join(a, "lib"), "config", "status.showUntrackedFiles", "no");
      writeFileSync(join(a, "lib", "new.txt"), "x");
      return () => {
        rmSync(join(a, "lib", "new.txt"));
        git(join(a, "lib"), "config", "--unset", "status.showUntrackedFiles");
      };
    },
    line: /submodule lib has uncommitted changes or untracked files/,
  },
  {
    name: "a commit in a submodule that is on no remote",
    make: (a) => {
      git(join(a, "lib"), "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "local only");
      return () => git(join(a, "lib"), "reset", "-q", "--hard", "HEAD~1");
    },
    line: /submodule lib has commits that are on no remote/,
  },
  {
    name: "a change in a nested submodule",
    make: (a) => {
      writeFileSync(join(a, "lib", "nested", "nested.txt"), "changed");
      return () => git(join(a, "lib", "nested"), "checkout", "--", "nested.txt");
    },
    line: /submodule lib\/nested has uncommitted changes or untracked files/,
  },
  {
    name: "an untracked file in a nested submodule",
    make: (a) => {
      writeFileSync(join(a, "lib", "nested", "new.txt"), "x");
      return () => rmSync(join(a, "lib", "nested", "new.txt"));
    },
    line: /submodule lib\/nested has uncommitted changes or untracked files/,
  },
  {
    name: "a submodule that can't be read",
    make: (a) => {
      // Windows marks the .git file hidden, which refuses an overwrite: move it aside and put a broken one in its place.
      const dotGit = join(a, "lib", ".git");
      renameSync(dotGit, `${dotGit}-saved`);
      writeFileSync(dotGit, "gitdir: ../nowhere\n");
      return () => {
        rmSync(dotGit);
        renameSync(`${dotGit}-saved`, dotGit);
      };
    },
    line: /submodule lib can't be read/,
  },
  {
    name: "a submodule branch with a commit on no remote while HEAD is pushed",
    make: (a) => {
      const lib = join(a, "lib");
      git(lib, "checkout", "-q", "-b", "side");
      git(lib, ...who, "commit", "-q", "--allow-empty", "-m", "on side only");
      git(lib, "checkout", "-q", "--detach", "HEAD~1");
      return () => git(lib, "branch", "-q", "-D", "side");
    },
    line: /submodule lib has commits that are on no remote \(branch side\)/,
  },
  {
    name: "a nested submodule branch with a commit on no remote",
    make: (a) => {
      const nested = join(a, "lib", "nested");
      git(nested, "checkout", "-q", "-b", "deep");
      git(nested, ...who, "commit", "-q", "--allow-empty", "-m", "on deep only");
      git(nested, "checkout", "-q", "--detach", "HEAD~1");
      return () => git(nested, "branch", "-q", "-D", "deep");
    },
    line: /submodule lib\/nested has commits that are on no remote \(branch deep\)/,
  },
  {
    name: "a stash in a nested submodule",
    make: (a) => {
      const nested = join(a, "lib", "nested");
      writeFileSync(join(nested, "nested.txt"), "stashed");
      git(nested, ...who, "stash", "-q");
      return () => git(nested, "stash", "drop", "-q");
    },
    line: /submodule lib\/nested has a stash/,
  },
  {
    name: "a stash whose ref is packed (no loose refs/stash file to find)",
    make: (a) => {
      const lib = join(a, "lib");
      writeFileSync(join(lib, "lib.txt"), "stashed");
      git(lib, ...who, "stash", "-q");
      git(lib, "pack-refs", "--all");
      assert.ok(!existsSync(join(git(lib, "rev-parse", "--path-format=absolute", "--git-dir").trim(), "refs", "stash")), "the stash ref is packed");
      return () => git(lib, "stash", "drop", "-q");
    },
    line: /submodule lib has a stash/,
  },
  {
    name: "files in a submodule folder that is not initialised",
    make: (a) => {
      // The folder of an uninitialised submodule: git status says nothing of the files in it, and --force would delete them.
      const lib = join(a, "lib");
      renameSync(join(lib, ".git"), join(a, "..", "0001-A-lib-git-saved"));
      assert.equal(git(a, "status", "--porcelain", "--ignore-submodules=none"), "", "git status doesn't report them");
      return () => renameSync(join(a, "..", "0001-A-lib-git-saved"), join(lib, ".git"));
    },
    line: /submodule folder lib is not initialised but holds files/,
  },  {
    name: "an uncommitted change in the worktree itself",
    make: (a) => {
      writeFileSync(join(a, "scratch.txt"), "x");
      return () => rmSync(join(a, "scratch.txt"));
    },
    line: /its worktree has uncommitted changes or untracked files/,
  },
];

// One test per group of cases, each with its own fixture: together they are about a dozen `clean` runs over several git repositories, minutes on a loaded machine,
// which one test would have to fit into its single time limit.
for (const [part, cases] of [kept.slice(0, 6), kept.slice(6)].entries()) {
  test(`clean keeps a worktree with submodules while anything in it would be lost (${part + 1} of 2)`, async (t) => {
    const { root, env, a, prs } = await withSubmodules();
    for (const k of cases) {
      await t.test(`kept: ${k.name}`, async () => {
        const undo = k.make(a);
        try {
          const out = await cleanCommand(root, ["--yes"], src(prs), env);
          assert.match(out, new RegExp(`skip 0001/A: .*${k.line.source}`));
          assert.ok(existsSync(join(a, "lib", "nested", "nested.txt")), "nothing of it is removed");
          assert.equal(gone(root, "braid/0001/A-first"), false);
        } finally {
          undo();
        }
      });
    }
  });
}

test("clean then removes the worktree with submodules and leaves other checkouts' submodules alone", async (t) => {
  const { root, env, a, c, prs } = await withSubmodules(true);
  const mainBefore = snapshot(root);
  const otherBefore = snapshot(c);
  const admin = join(root, ".git", "worktrees", "0001-A");
  assert.ok(existsSync(join(admin, "modules")), "the worktree's submodules keep their git dirs under .git/worktrees/0001-A/modules");

  await t.test("the safe removal refuses the main checkout, the caller's checkout and a folder that is no worktree", () => {
    assert.deepEqual(removeWorktree(a, root), { removed: false, why: "it is the main checkout" });
    assert.deepEqual(removeWorktree(root, root), { removed: false, why: "it is this checkout" });
    assert.deepEqual(removeWorktree(root, join(root, "lib")), { removed: false, why: "it is not a worktree of this repository" });
  });

  await t.test("a pointer-only change (the submodule clean, its commit on a remote) doesn't keep the worktree", async () => {
    git(join(a, "lib"), "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "pushed");
    git(join(a, "lib"), "update-ref", "refs/remotes/origin/pushed", "HEAD");
    try {
      assert.match(git(a, "status", "--porcelain", "--ignore-submodules=none"), /M lib$/m, "git sees the moved pointer");
      const dry = await cleanCommand(root, [], src(prs), env);
      assert.match(dry, /would remove 0001\/A: worktree .*0001-A and branch braid\/0001\/A-first/);
      // Anything else in the submodule still keeps it.
      writeFileSync(join(a, "lib", "new.txt"), "x");
      assert.match(await cleanCommand(root, [], src(prs), env), /skip 0001\/A: .*submodule lib has uncommitted changes or untracked files/);
      rmSync(join(a, "lib", "new.txt"));
      // A stash inside the submodule keeps it too.
      writeFileSync(join(a, "lib", "lib.txt"), "stashed");
      git(join(a, "lib"), ...who, "stash", "-q");
      assert.match(await cleanCommand(root, [], src(prs), env), /skip 0001\/A: .*submodule lib has a stash/);
      git(join(a, "lib"), "stash", "drop", "-q");
    } finally {
      git(join(a, "lib"), "update-ref", "-d", "refs/remotes/origin/pushed");
      git(join(a, "lib"), "reset", "-q", "--hard", "HEAD~1");
    }
  });

  // The checks are not one instant: the submodules are read first, the worktree's own status after them. What lands in between must still keep the folder.
  const afterTheSubmoduleChecks = (land: () => void): string | null => {
    let landed = false;
    spyOnGit((args) => {
      if (!landed && args[0] === "status" && args.includes("-z")) {
        landed = true;
        land();
      }
    });
    try {
      return worktreeKept(root, a);
    } finally {
      spyOnGit(undefined);
      assert.ok(landed, "the worktree's own status was asked");
    }
  };
  const commitInLib = () => git(join(a, "lib"), ...who, "commit", "-q", "--allow-empty", "-m", "made during the check");

  await t.test("a submodule commit made after its check keeps the worktree", () => {
    try {
      assert.equal(afterTheSubmoduleChecks(commitInLib), "the submodule pointer of lib changed and is not committed");
    } finally {
      git(join(a, "lib"), "reset", "-q", "--hard", "HEAD~1");
    }
  });

  // Why the worktree's status walks the submodules once more (`--ignore-submodules=none`): with the new commit recorded here too, only the file shows.
  await t.test("a submodule commit recorded by the worktree and a new file, both after its check, keep it", () => {
    try {
      const why = afterTheSubmoduleChecks(() => {
        commitInLib();
        git(a, ...who, "commit", "-q", "-m", "record lib", "lib");
        writeFileSync(join(a, "lib", "new.txt"), "x");
      });
      assert.equal(why, "the submodule pointer of lib changed and is not committed");
    } finally {
      rmSync(join(a, "lib", "new.txt"), { force: true });
      git(a, "reset", "-q", "--soft", "HEAD~1");
      git(a, "reset", "-q", "HEAD", "--", "lib");
      git(join(a, "lib"), "reset", "-q", "--hard", "HEAD~1");
    }
  });

  await t.test("a dry run says would remove and changes nothing", async () => {
    const dry = await cleanCommand(root, [], src(prs), env);
    assert.match(dry, /would remove 0001\/A: worktree .*0001-A and branch braid\/0001\/A-first/);
    assert.ok(existsSync(join(a, "lib", "nested", "nested.txt")));
  });

  await t.test("a failed removal keeps it with a line, never reports it removed", async () => {
    failRemovalForTest(() => true);
    try {
      const out = await cleanCommand(root, ["--yes"], src(prs), env);
      assert.match(out, /skip 0001\/A: .*worktree not removed/);
      assert.doesNotMatch(out, /removed 0001\/A/);
      assert.ok(existsSync(a));
      assert.equal(gone(root, "braid/0001/A-first"), false);
    } finally {
      failRemovalForTest(undefined);
    }
  });

  await t.test("the next clean --yes removes it, its submodule data under .git/worktrees too", async () => {
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.match(out, /removed 0001\/A: worktree .*0001-A and branch/);
    assert.equal(existsSync(a), false);
    assert.equal(existsSync(admin), false);
    assert.ok(gone(root, "braid/0001/A-first"));
  });

  await t.test("the main checkout's and the kept worktree's submodules are untouched", () => {
    assert.deepEqual(snapshot(root), mainBefore);
    assert.ok(existsSync(join(root, "lib", "nested", "nested.txt")));
    assert.deepEqual(snapshot(c), otherBefore);
    assert.ok(existsSync(join(c, "lib", "lib.txt")));
  });
});
test("only a plain modified entry can be a harmless submodule pointer: a merge conflict never is", () => {
  for (const ok of [" M lib", "M  lib", "MM lib"]) {
    assert.equal(plainChange(ok), true, ok);
  }
  for (const no of ["UU lib", "AA lib", "DD lib", "AU lib", "UD lib", "DU lib", "UA lib", "A  lib", "D  lib", "?? lib"]) {
    assert.equal(plainChange(no), false, no);
  }
});

test("a changed submodule pointer is named also for a path git would quote (0159/C, u4a8)", async () => {
  const r = repo();
  const base = dirname(r.root);
  const lib = remote(base, "lib");
  git(r.root, "config", "core.quotePath", "true");
  git(r.root, ...file, "submodule", "add", "-q", lib, "my l\u00efb");
  git(r.root, "commit", "-q", "-m", "add lib");
  const tree = join(base, "side");
  git(r.root, "worktree", "add", "-q", "--detach", tree, "HEAD");
  init(tree);
  git(join(tree, "my l\u00efb"), ...who, "commit", "-q", "--allow-empty", "-m", "local");
  git(join(tree, "my l\u00efb"), "update-ref", "refs/remotes/origin/elsewhere", "HEAD~1");
  assert.match(worktreeKept(r.root, tree) ?? "", /my l\u00efb/);
});
