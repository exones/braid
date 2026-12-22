import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// `braid clean` in a repository whose `git ls-files --stage` output passes 1 MB (Node's default spawnSync buffer): the worktree is read
// and removed as in a small one, and a "can't be read" reason is one short line. Fixture repositories only.

const { failureReason } = (await load("../../dist/braids/remove-worktree.js")) as {
  failureReason: (r: { stderr: string; error?: string; status?: number | null; signal?: string | null }) => string;
};

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

test("clean removes a safe worktree whose index listing is over 1 MB", async () => {
  const r = repo();
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  const dir = join(r.root, "bulk");
  mkdirSync(dir);
  for (let i = 0; i < 8000; i++) {
    writeFileSync(join(dir, `${"generated-name-for-a-large-index-listing-".repeat(2)}${String(i).padStart(6, "0")}.txt`), "");
  }
  git(r.root, "add", "-A");
  git(r.root, "commit", "-q", "-m", "bulk");
  git(r.root, "push", "-q", "origin", "braid/0001-alpha");
  git(r.root, "checkout", "-q", "main");
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const a = join(r.wt, "proj", "0001-A");
  const listing = spawnSync("git", ["ls-files", "-z", "--stage"], { cwd: a, maxBuffer: 64 * 1024 * 1024 }).stdout.length;
  assert.ok(listing > 1024 * 1024, `the listing passes 1 MB (${listing})`);

  const out = await cleanCommand(r.root, ["--yes"], src([merged(5, "braid/0001/A-first")]), r.env);
  assert.doesNotMatch(out, /can't be read/);
  assert.ok(Math.max(...out.split("\n").map((l) => l.length)) < 1000, "no line holds command output");
  assert.equal(existsSync(a), false, "the worktree is removed");
  assert.equal(gone(r.root, "braid/0001/A-first"), true);
});

test("a failure reason is one short line: the spawn error first, never command output", () => {
  const big = "160000 abc 0\tpath\n".repeat(50000);
  const enobufs = failureReason({ stderr: "", error: "spawnSync git ENOBUFS" });
  assert.equal(enobufs, "spawnSync git ENOBUFS");
  assert.equal(failureReason({ stderr: big }).includes("\n"), false);
  assert.ok(failureReason({ stderr: "x".repeat(5000) }).length <= 200);
  assert.ok(failureReason({ stderr: big, error: "e".repeat(5000) }).length <= 200);
  assert.equal(failureReason({ stderr: "", status: 3 }), "exit 3");
  assert.equal(failureReason({ stderr: "", status: null, signal: "SIGKILL" }), "signal SIGKILL");
  assert.equal(failureReason({ stderr: "fatal: bad\nsecond line" }), "fatal: bad");
});
