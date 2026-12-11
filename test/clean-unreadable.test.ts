import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// `braid clean` carries on when one braid or strand of the working tree can't be read: one `skip` line for it, its worktrees and
// branches kept, the rest handled as before. Fixture repositories only.

const { loadTree } = (await load("../../dist/braids/store.js")) as {
  loadTree: (tree: unknown, skipped?: { file: string; message: string }[]) => { number: string; strands: { letter: string }[] }[];
};

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

async function mergedStrandA() {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  return r;
}

test("a strand folder with only report.md is skipped, and the other safe worktrees are still removed", async () => {
  const r = await mergedStrandA();
  const bare = join(r.root, "braids", "0001-alpha", "D-bare");
  mkdirSync(bare);
  writeFileSync(join(bare, "report.md"), "x\n");
  const a = join(r.wt, "proj", "0001-A");
  assert.ok(existsSync(a));

  const dry = await cleanCommand(r.root, [], src([merged(5, "braid/0001/A-first")]), r.env);
  assert.match(dry, /skip braids\/0001-alpha\/D-bare: can't read braids\/0001-alpha\/D-bare\/brief\.md: file is missing/);
  assert.match(dry, /would remove 0001\/A: worktree/);
  assert.equal(dry.split("\n").filter((l) => l.startsWith("skip braids/")).length, 1, "one line for it");

  const out = await cleanCommand(r.root, ["--yes"], src([merged(5, "braid/0001/A-first")]), r.env);
  assert.match(out, /skip braids\/0001-alpha\/D-bare/);
  assert.equal(existsSync(a), false, "the safe worktree is removed");
  assert.equal(gone(r.root, "braid/0001/A-first"), true);
});

test("a braid whose own brief can't be parsed is skipped and its branches and worktree stay", async () => {
  const r = await mergedStrandA();
  mkdirSync(join(r.root, "braids", "0003-broken"));
  writeFileSync(join(r.root, "braids", "0003-broken", "brief.md"), "no front matter here\n");
  git(r.root, "branch", "braid/0003-broken");
  const out = await cleanCommand(r.root, ["--yes"], src([merged(5, "braid/0001/A-first")]), r.env);
  assert.match(out, /skip braids\/0003-broken: can't read braids\/0003-broken\/brief\.md: /);
  assert.equal(gone(r.root, "braid/0003-broken"), false, "its branch stays");
  assert.equal(gone(r.root, "braid/0001/A-first"), true, "the other braid is cleaned");
});

test("loadTree skips only the smallest unit that fails, and only for a FormatError", () => {
  const files = new Map<string, string>([
    ["braids/0001-a/brief.md", "---\nid: '0001'\ntitle: a\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n"],
    ["braids/0001-a/B-bare/report.md", "x"],
    ["braids/0002-b/brief.md", "garbage"],
  ]);
  const dirs: Record<string, string[]> = { braids: ["0001-a", "0002-b"], "braids/0001-a": ["B-bare", "brief.md"], "braids/0001-a/B-bare": ["report.md"], "braids/0002-b": ["brief.md"] };
  const tree = (read: (f: string) => string | null) => ({
    source: null,
    exists: (p: string) => files.has(p),
    list: (d: string) => (dirs[d] ?? []).map((name) => ({ name, isDir: !name.endsWith(".md") })),
    read,
  });
  const skipped: { file: string; message: string }[] = [];
  const braids = loadTree(tree((f) => files.get(f) ?? null), skipped);
  assert.deepEqual(braids.map((b) => [b.number, b.strands.length]), [["0001", 0]]);
  assert.deepEqual(skipped.map((e) => e.file).sort(), ["braids/0001-a/B-bare/brief.md", "braids/0002-b/brief.md"]);
  // Without a list (the commands about one item, 0153) the unreadable items stay as stand-ins and a warning names them.
  const kept = loadTree(tree((f) => files.get(f) ?? null));
  assert.deepEqual(kept.map((b) => [b.number, b.strands.map((s) => s.letter).join()]), [["0001", "B"], ["0002", ""]]);
  assert.throws(
    () => loadTree(tree(() => { throw new Error("disk on fire"); }), []),
    /disk on fire/,
    "a non-FormatError still stops",
  );
});

test("a strand unreadable in the working tree is not added back from its own merged branch, while a readable sibling is cleaned", async () => {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  await startCommand(r.root, ["0001/B", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const a = join(r.wt, "proj", "0001-A");
  const b = join(r.wt, "proj", "0001-B");
  // B's branch holds a readable brief that reads Done and is not in HEAD (a squash-merged PR); main's working tree has lost the file.
  const brief = join(b, "braids", "0001-alpha", "B-second-one", "brief.md");
  writeFileSync(brief, readFileSync(brief, "utf8").replace("status: To Do", "status: Done"));
  git(b, "commit", "-q", "-am", "B done");
  const tip = git(b, "rev-parse", "HEAD").trim();
  rmSync(join(r.root, "braids", "0001-alpha", "B-second-one", "brief.md"));
  const prB = { ...merged(7, "braid/0001/B-second-one"), headRefOid: tip };

  const out = await cleanCommand(r.root, ["--yes"], src([merged(5, "braid/0001/A-first"), prB]), r.env);
  assert.match(out, /skip braids\/0001-alpha\/B-second-one: can't read /);
  assert.doesNotMatch(out, /removed 0001\/B/);
  assert.equal(existsSync(b), true, "the skipped strand's worktree stays");
  assert.equal(gone(r.root, "braid/0001/B-second-one"), false, "and its branch");
  assert.equal(existsSync(a), false, "the readable sibling is cleaned");
  assert.equal(gone(r.root, "braid/0001/A-first"), true);
});
