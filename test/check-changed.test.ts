import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

// `braid check --changed <base>` (D0114.1): the briefs, plus the relative links of the Markdown changed under braids/.
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "braid-check-changed-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const BRIEF = ["---", "id: '0001'", "title: A plan", "status: To Do", "labels: []", "dependencies: []", "---", "", "## Goal", "", "Something.", ""].join("\n");

function git(root: string, ...args: string[]): string {
  const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
}

function braid(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8" });
}

/** A repository with an unchanged note holding a broken link (the base), then a branch that changes `braids/0001-a-plan/notes.md`. */
function fixture(changed: string): { root: string; base: string } {
  const root = mkdtempSync(join(scratch, "repo-"));
  git(root, "init", "-q", "-b", "main");
  mkdirSync(join(root, "braids", "0001-a-plan"), { recursive: true });
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "braids", "0001-a-plan", "brief.md"), BRIEF);
  writeFileSync(join(root, "braids", "0001-a-plan", "old.md"), "[gone](missing-old.md)\n");
  writeFileSync(join(root, "docs", "real.md"), "real\n");
  writeFileSync(join(root, "BRAID.md"), "---\ngate: x\nmain: main\nci: none\nmodels:\n  worker: a / b\n---\n");
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "base");
  const base = git(root, "rev-parse", "HEAD");
  writeFileSync(join(root, "braids", "0001-a-plan", "notes.md"), changed);
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "plan");
  return { root, base };
}

test("a good relative link in a changed file passes", () => {
  const { root, base } = fixture("[brief](brief.md#goal) [docs](../../docs/real.md?x=1) [dir](../../docs) [web](https://example.com/x) [mail](mailto:a@example.com) [here](#top)\n");
  const run = braid(root, "check", "--changed", base);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /braids OK/);
});

test("a broken relative link in a changed file fails naming file, line and target", () => {
  const { root, base } = fixture("one\n\nsee [x](../../docs/nope.md#a)\n");
  const run = braid(root, "check", "--changed", base);
  assert.equal(run.status, 2);
  assert.match(run.stderr, /braids\/0001-a-plan\/notes\.md: line 3: link target \.\.\/\.\.\/docs\/nope\.md#a does not exist/);
});

test("an unchanged file with a broken link is not reported", () => {
  const { root, base } = fixture("fine\n");
  const run = braid(root, "check", "--changed", base);
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stderr, /missing-old/);
});

test("links in code spans and fenced code are ignored", () => {
  const { root, base } = fixture(["`[a](nope-1.md)` and ``[b](nope-2.md)``", "", "```md", "[c](nope-3.md)", "```", "", "~~~", "[d](nope-4.md)", "~~~", ""].join("\n"));
  const run = braid(root, "check", "--changed", base);
  assert.equal(run.status, 0, run.stderr);
});

test("a deleted file is skipped and a broken brief still fails", () => {
  const { root, base } = fixture("[x](nope.md)\n");
  git(root, "rm", "-q", "braids/0001-a-plan/notes.md");
  git(root, "commit", "-q", "-m", "drop");
  assert.equal(braid(root, "check", "--changed", base).status, 0);
  writeFileSync(join(root, "braids", "0001-a-plan", "brief.md"), "no front matter\n");
  assert.equal(braid(root, "check", "--changed", base).status, 2);
});

test("--changed without a base, with --plan, or with an unknown base is an error", () => {
  const { root, base } = fixture("fine\n");
  const none = braid(root, "check", "--changed");
  assert.equal(none.status, 1);
  assert.match(none.stderr, /usage: braid check --changed <base>/);
  const both = braid(root, "check", "--changed", base, "--plan", "x.md");
  assert.equal(both.status, 1);
  assert.match(both.stderr, /usage/);
  const unknown = braid(root, "check", "--changed", "no-such-ref");
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /git diff no-such-ref\.\.\.HEAD failed/);
});
