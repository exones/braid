import "./support/git-pin.ts";
// What `braid accept` says when it refuses or fails, and what a rerun finishes (0190/E).
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { acceptCommand, brief, git, ok, resetGithubMemory, TICKED, world } from "./support/done-fixtures.ts";

const THREAD = "mcp:launch:abcdef01-2345-4678-9abc-def012345678";

/** A merge run with --log whose entry file is returned with it. */
function strandMerge(w: ReturnType<typeof world>) {
  const head = w.headOf("braid/0001/A-first");
  const log = join(w.root, "..", "entry.md");
  writeFileSync(log, "0001/A merged: PR #5.\n");
  return { head, log, args: ["0001/A", "--head", head, "--merge", "--review", "https://x/pr/5#c1", "--log", log, "--thread", THREAD] };
}

/** How many times the braid branch on origin carries the acceptance line. */
const entries = (w: ReturnType<typeof world>): number => {
  const names = git(w.root, "--git-dir", w.remote, "ls-tree", "--name-only", "braid/0001-alpha", "braids/0001-alpha/").split("\n").filter((n) => /\/log-[^/]*\.md$/.test(n));
  return names.map((n) => w.show("braid/0001-alpha", n).split("Accepted: 0001/A at ").length - 1).reduce((a, b) => a + b, 0);
};

test("an open PR refused without --head names the PR's head (rkem)", async () => {
  const w = world();
  const story = w.headOf("braid/0002-story").slice(0, 7);
  await assert.rejects(acceptCommand(w.root, ["0002"], w.opts), new RegExp(`PR #6 is open at ${story}; check that this is the reviewed head, then give the reviewed head with --head <sha>`));
  const strand = w.headOf("braid/0001/A-first").slice(0, 7);
  await assert.rejects(acceptCommand(w.root, ["0001/A"], w.opts), new RegExp(`its head is ${strand}: check that it is the reviewed one`));
});

test("a failure after the merge names the step and the command; the rerun writes the log entry once (lkh2)", async () => {
  const w = world();
  const { log, head, args } = strandMerge(w);
  // A ref lock, as seen live: the pull before the log entry can't move the branch.
  const lock = join(w.root, ".git", "refs", "heads", "braid", "0001-alpha.lock");
  writeFileSync(lock, "");
  await assert.rejects(acceptCommand(w.root, args, w.opts), (e: Error) => {
    assert.match(e.message, /^PR #5 is merged, but writing the braid log entry on braid\/0001-alpha failed: /);
    assert.ok(e.message.includes("finish with: braid accept 0001/A --review \"https://x/pr/5#c1\" --log "), e.message);
    assert.ok(e.message.includes(`--thread ${THREAD}`), e.message);
    return true;
  });
  assert.equal(entries(w), 0);
  assert.equal(git(w.root, "status", "--porcelain", "--untracked-files=no"), "");
  rmSync(lock);
  resetGithubMemory();
  // The rerun as printed: no --head and no --merge.
  const rerun = ["0001/A", "--log", log, "--thread", THREAD];
  const out = await acceptCommand(w.root, rerun, w.opts);
  assert.match(out, new RegExp(`0001/A is already accepted at ${head}\nlog entry on braid/0001-alpha in [0-9a-f]{40}`));
  assert.equal(entries(w), 1);
  resetGithubMemory();
  assert.match(await acceptCommand(w.root, rerun, w.opts), /already accepted at [0-9a-f]{40}; nothing changed \(its log entry is on the braid branch\)/);
  assert.equal(entries(w), 1);
});

test("a failed commit of the log entry leaves the checkout clean, so the rerun can write it (lkh2)", async () => {
  const w = world();
  const { log, args } = strandMerge(w);
  writeFileSync(join(w.root, ".git", "hooks", "pre-commit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  git(w.root, "config", "core.hooksPath", ".git/hooks");
  await assert.rejects(acceptCommand(w.root, args, w.opts), /PR #5 is merged, but writing the braid log entry .* failed: git commit failed/);
  assert.equal(git(w.root, "status", "--porcelain"), "");
  rmSync(join(w.root, ".git", "hooks", "pre-commit"));
  resetGithubMemory();
  await acceptCommand(w.root, ["0001/A", "--log", log, "--thread", THREAD], w.opts);
  assert.equal(entries(w), 1);
});

test("a log entry committed but not pushed is pushed by the rerun, not written again (lkh2)", async () => {
  const w = world();
  const { log, args } = strandMerge(w);
  git(w.root, "config", "remote.origin.pushurl", join(w.root, "..", "nowhere.git"));
  await assert.rejects(acceptCommand(w.root, args, w.opts), /PR #5 is merged, but .*committed [0-9a-f]{7} but the push to braid\/0001-alpha failed/);
  git(w.root, "config", "--unset", "remote.origin.pushurl");
  resetGithubMemory();
  const out = await acceptCommand(w.root, ["0001/A", "--log", log, "--thread", THREAD], w.opts);
  assert.match(out, /was committed here already; pushed to braid\/0001-alpha/);
  assert.equal(entries(w), 1);
});

test("a PR stuck in a GitHub stack is refused with the PRs below and the unstack step (8r3c)", async () => {
  const w = world();
  const calls: string[][] = [];
  const gh = (root: string, args: readonly string[]) => {
    calls.push([...args]);
    if (args[0] === "pr" && args[1] === "merge") {
      return { status: 1, stdout: "", stderr: "GraphQL: This pull request is part of a stack and must be merged using the asynchronous merge REST API\n" };
    }
    if (args[0] === "api" && args[1] === "repos/{owner}/{repo}/pulls/5") {
      return ok({ stack: { number: 3 } });
    }
    if (args[1] === "list" && args.includes("number,baseRefName")) {
      return ok(args.includes("braid/0001-alpha") ? [{ number: 7, baseRefName: "main" }] : []);
    }
    return w.opts.gh(root, args);
  };
  const before = w.headOf("braid/0001-alpha");
  await assert.rejects(acceptCommand(w.root, ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge"], { ...w.opts, gh }), (e: Error) => {
    assert.match(e.message, /PR #5 not merged: it is part of a GitHub stack.*nothing was merged\. Open PRs below it: #7 into main\./);
    assert.match(e.message, /Don't use GitHub's asynchronous merge API/);
    assert.ok(e.message.includes("gh api -X POST repos/{owner}/{repo}/stacks/3/unstack,"), e.message);
    return true;
  });
  assert.equal(w.headOf("braid/0001-alpha"), before);
  assert.equal(calls.filter((a) => a[1] === "merge").length, 1);
});

test("a merged story this checkout doesn't have yet is found on origin's main (j456)", async () => {
  const w = world();
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-b", "braid/0003-gone", "origin/main");
  const dir = join(w.worker, "braids", "0003-gone");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brief.md"), brief("0003", "In Progress", TICKED));
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "feat: gone");
  // Merged into main and its branch deleted, while the coordinator's checkout fetched neither.
  git(w.worker, "push", "-q", "origin", "HEAD:main");
  w.prs.push({ number: 9, branch: "braid/0003-gone", base: "main", state: "MERGED", checks: "SUCCESS", mergeable: "MERGEABLE" });
  resetGithubMemory();
  assert.match(await acceptCommand(w.root, ["0003"], w.opts), /0003 is Done: PR #9 is merged/);
});
