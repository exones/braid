import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// 0154: `braid clean --yes` settles the usual leftovers itself: gate scratch (`temp/`), an empty file, a T3 creation lock, a folder still held.
/* eslint-disable @typescript-eslint/no-explicit-any */
const { loadRecord, unblocksOf, openRequest }: any = await load("../../dist/braids/requests.js");
const { failRemovalForTest, setRetryPauseForTest }: any = await load("../../dist/braids/remove-worktree.js");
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
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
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
  assert.ok(existsSync(a) && existsSync(b));
  const [q, ...rest] = cleanups(root);
  assert.equal(rest.length, 0);
  assert.match(q.context, /0001-A/);
});

test("a T3 creation lock is lifted; another lock reason stays", async () => {
  const { root, env, prs, a, b } = await finished();
  git(root, "worktree", "lock", "--reason", "t3-create-abc123", a);
  git(root, "worktree", "lock", "--reason", "someone else", b);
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
