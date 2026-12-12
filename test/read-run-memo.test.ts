// 0152/I: what a read-only run keeps (refs, the blob memo) is never stale after a command that may write, and the blob memo's cap
// never costs the current call its answers.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-readrun-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const home = join(scratch, "home");
mkdirSync(home);
for (const key of ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"]) {
  process.env[key] = home;
}
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const gitio: any = await load("../dist/braids/gitio.js");
const gitbranch: any = await load("../dist/braids/gitbranch.js");

const git = (cwd: string, ...args: string[]): string => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

const spec = { branch: "braid-requests", folders: ["requests"], lock: "requests", what: "x", noun: "y" };
const repoWith = (name: string): string => {
  const root = join(scratch, name);
  mkdirSync(root);
  git(root, "init", "-q", "-b", "main");
  git(root, "commit", "-q", "--allow-empty", "-m", "one");
  git(root, "branch", "braid-requests");
  return root;
};

test("tips are read once in a read-only run, and again after a command that may write", () => {
  const root = repoWith("a");
  gitio.setReadRun(true);
  const seen: string[][] = [];
  gitio.spyOnGit((args: string[]) => seen.push(args));
  try {
    const first = gitbranch.tips(root, spec);
    gitbranch.tips(root, spec);
    assert.equal(seen.filter((a) => a[0] === "for-each-ref").length, 1, "the second ask is answered from the run");
    // A write through gitio (what the inbox sweep verbs do) moves the ref and bumps the counter.
    const head = git(root, "rev-parse", "HEAD");
    git(root, "commit", "-q", "--allow-empty", "-m", "two");
    const moved = git(root, "rev-parse", "HEAD");
    gitio.gitSync(root, ["update-ref", "refs/heads/braid-requests", moved, head]);
    const after = gitbranch.tips(root, spec);
    assert.notEqual(after.local, first.local);
    assert.equal(after.local, moved);
  } finally {
    gitio.spyOnGit(undefined);
    gitio.setReadRun(false);
  }
});

test("outside a read-only run nothing is kept: every ask reads the refs", () => {
  const root = repoWith("b");
  const seen: string[][] = [];
  gitio.spyOnGit((args: string[]) => seen.push(args));
  try {
    gitbranch.tips(root, spec);
    gitbranch.tips(root, spec);
    assert.equal(seen.filter((a) => a[0] === "for-each-ref").length, 2);
  } finally {
    gitio.spyOnGit(undefined);
  }
});

test("a call that crosses the blob memo's cap still gets every text it asked for, and the memo then serves the next call", () => {
  const root = repoWith("c");
  const blobs = ["one", "two", "three", "four", "five"].map((t) => spawnSync("git", ["hash-object", "-w", "--stdin"], { cwd: root, input: t, encoding: "utf8" }).stdout.trim());
  gitio.setReadRun(true);
  gitbranch.setBlobMemoLimit(3);
  const seen: string[][] = [];
  gitio.spyOnGit((args: string[]) => seen.push(args));
  try {
    assert.deepEqual(gitbranch.readBlobs(root, blobs.slice(0, 2)), ["one", "two"]);
    // 2 in the memo, 2 more coming: over the cap of 3. A blob that was in the memo and is wanted again must still come back.
    assert.deepEqual(gitbranch.readBlobs(root, [blobs[0], blobs[2], blobs[3]], []), ["one", "three", "four"]);
    assert.deepEqual(gitbranch.readBlobs(root, [blobs[4]]), ["five"]);
    const before = seen.length;
    assert.deepEqual(gitbranch.readBlobs(root, [blobs[4]]), ["five"]);
    assert.equal(seen.length, before, "served from the memo");
  } finally {
    gitio.spyOnGit(undefined);
    gitbranch.setBlobMemoLimit();
    gitio.setReadRun(false);
  }
});
