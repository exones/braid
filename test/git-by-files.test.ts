// 0152/I: HEAD, a remote ref, the main checkout and origin's URL are read from the files Git keeps, with no process. Each answer
// must be the one `git` gives, in a plain checkout, a linked worktree, after `git pack-refs`, with a detached HEAD, and an odd
// layout must ask Git instead (null from the file reader).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-byfiles-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const home = join(scratch, "home");
mkdirSync(home);
for (const key of ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"]) {
  process.env[key] = home;
}
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const repo: any = await load("../dist/braids/repo.js");

const git = (cwd: string, ...args: string[]): string => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

function setup(name: string) {
  const main = join(scratch, name);
  mkdirSync(main);
  git(main, "init", "-q", "-b", "main");
  git(main, "commit", "-q", "--allow-empty", "-m", "one");
  git(main, "remote", "add", "origin", "https://example.com/owner/the-repo.git");
  git(main, "update-ref", "refs/remotes/origin/main", "HEAD");
  const wt = join(scratch, `${name}-wt`);
  git(main, "worktree", "add", "-q", wt, "-b", "side");
  git(wt, "commit", "-q", "--allow-empty", "-m", "two");
  return { main, wt };
}

test("HEAD and a remote ref from the files equal what git rev-parse says, loose and packed, in a worktree", () => {
  const { main, wt } = setup("a");
  for (const dir of [main, wt]) {
    assert.equal(repo.commitByFiles(dir, "HEAD"), git(dir, "rev-parse", "HEAD"));
    assert.equal(repo.commitByFiles(dir, "origin/main"), git(dir, "rev-parse", "refs/remotes/origin/main"));
    assert.equal(repo.commitByFiles(dir, "refs/heads/side"), git(dir, "rev-parse", "refs/heads/side"));
  }
  assert.notEqual(repo.commitByFiles(main, "HEAD"), repo.commitByFiles(wt, "HEAD"), "the worktree has its own HEAD");
  git(main, "pack-refs", "--all");
  for (const dir of [main, wt]) {
    assert.equal(repo.commitByFiles(dir, "HEAD"), git(dir, "rev-parse", "HEAD"), "packed");
    assert.equal(repo.commitByFiles(dir, "origin/main"), git(dir, "rev-parse", "refs/remotes/origin/main"), "packed");
  }
  git(wt, "checkout", "-q", "--detach");
  assert.equal(repo.commitByFiles(wt, "HEAD"), git(wt, "rev-parse", "HEAD"), "detached");
});

test("a ref it can't say is null, so the caller asks git: missing, odd names, not a repository", () => {
  const { main } = setup("b");
  assert.equal(repo.commitByFiles(main, "origin/nope"), null);
  assert.equal(repo.commitByFiles(main, "origin/../main"), null);
  assert.equal(repo.commitByFiles(join(scratch, "home"), "HEAD"), null);
});

test("the main checkout from the files is the one git gives, from the main checkout and from a worktree", () => {
  const { main, wt } = setup("c");
  repo.resetRepoCache();
  const fromGit = (dir: string) => resolve(dir, git(dir, "rev-parse", "--git-common-dir")).replace(/[\\/]\.git$/, "");
  assert.equal(repo.mainCheckoutOf(main)?.toLowerCase(), fromGit(main).toLowerCase());
  assert.equal(repo.mainCheckoutOf(wt)?.toLowerCase(), fromGit(wt).toLowerCase());
});

test("origin's URL from the config file is git's; a rewrite or an included file asks git instead", () => {
  const { main, wt } = setup("d");
  assert.equal(repo.originUrlByFiles(main), git(main, "remote", "get-url", "origin"));
  assert.equal(repo.originUrlByFiles(wt), git(wt, "remote", "get-url", "origin"));
  appendFileSync(join(main, ".git", "config"), '[url "https://other.example/"]\n\tinsteadOf = https://example.com/\n');
  assert.equal(repo.originUrlByFiles(main), null, "a rewrite means the file isn't the answer");
  const bare = join(scratch, "nogit");
  mkdirSync(bare);
  assert.equal(repo.originUrlByFiles(bare), null);
});

test("a config with a comment on the url, or two urls, is Git's to answer (null here), as is GIT_DIR in the environment", () => {
  const { main: withComment } = setup("e");
  git(withComment, "config", "--replace-all", "remote.origin.url", "https://example.com/owner/a.git");
  appendFileSync(join(withComment, ".git", "config"), "");
  assert.equal(repo.originUrlByFiles(withComment), git(withComment, "remote", "get-url", "origin"));
  // A trailing comment: Git strips it, the file reader must not return it.
  const config = join(withComment, ".git", "config");
  const text = readFileSync(config, "utf8").replace("https://example.com/owner/a.git", "https://example.com/owner/a.git # note");
  writeFileSync(config, text);
  assert.equal(git(withComment, "remote", "get-url", "origin"), "https://example.com/owner/a.git");
  assert.equal(repo.originUrlByFiles(withComment), null);

  const { main: two } = setup("f");
  git(two, "config", "--add", "remote.origin.url", "https://example.com/owner/second.git");
  assert.equal(git(two, "remote", "get-url", "origin"), "https://example.com/owner/the-repo.git", "git returns the first");
  assert.equal(repo.originUrlByFiles(two), null);

  const { main: env } = setup("g");
  process.env["GIT_DIR"] = join(env, ".git");
  try {
    assert.equal(repo.gitDirsByFiles(env), null);
    assert.equal(repo.commitByFiles(env, "HEAD"), null);
  } finally {
    delete process.env["GIT_DIR"];
  }
});
