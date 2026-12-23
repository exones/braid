import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { cleanCommand, git, load, repo, scratch, src } from "./support/start-fixtures.ts";

// 0159/E: a dry run of `braid clean` has the never-lose-work checks of its worktrees made by a pool of worker threads; the answers, the lines
// and their order are the plain run's. Temp repositories and faked GitHub and T3 only.

const { CheckPool } = (await load("../../dist/braids/worktree-checks.js")) as {
  CheckPool: new (root: string, size?: number, done?: (path: string, why: string | null) => void, script?: URL) => { add(path: string): void; finish(): Promise<ReadonlyMap<string, string | null>> };
};
const { worktreeKept } = (await load("../../dist/braids/remove-worktree.js")) as { worktreeKept: (root: string, path: string, safe?: readonly string[]) => string | null };
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];

/** Unrecorded T3 checkouts in the braid worktree folder: `ok` (at origin/main), `local` (a commit on no remote), `dirty` (an untracked file), `more` (clean again). */
function fixture() {
  const r = repo();
  const folder = join(r.wt, "proj");
  mkdirSync(folder, { recursive: true });
  const t3s: Record<string, string> = {};
  for (const name of ["ok", "local", "dirty", "more"]) {
    const path = join(folder, `t3-${name}`);
    git(r.root, "worktree", "add", "-q", "--detach", path, "origin/main");
    t3s[name] = path;
  }
  git(t3s["local"] as string, ...who, "commit", "-q", "--allow-empty", "-m", "on no remote");
  writeFileSync(join(t3s["dirty"] as string, "work.txt"), "work");
  return { ...r, t3s };
}

test("the pool answers what worktreeKept answers, for every worktree, and a path it can't answer is left out", async () => {
  const { root, t3s } = fixture();
  const seen: string[] = [];
  const pool = new CheckPool(root, 3, (p: string) => seen.push(p));
  for (const p of Object.values(t3s)) {
    pool.add(p);
    pool.add(p); // asked twice, checked once
  }
  const answers = await pool.finish();
  assert.equal(answers.size, 4);
  assert.equal(seen.length, 4);
  for (const p of Object.values(t3s)) {
    assert.equal(answers.get(p), worktreeKept(root, p, []), p);
  }
  assert.equal(answers.get(t3s["ok"] as string), null);
  assert.match(answers.get(t3s["dirty"] as string) ?? "", /uncommitted changes or untracked files/);
  assert.match(answers.get(t3s["local"] as string) ?? "", /commits on no branch and no remote/);
  assert.equal((await new CheckPool(root, 2).finish()).size, 0, "nothing asked, nothing answered");
});

test("a dry run with the pool gives the plain run's output, line for line, and the pool made the checks", async () => {
  const f = fixture();
  const world = { ...src(), live: () => Promise.resolve({ threads: [] }) };
  const plain = await cleanCommand(f.root, [], { ...world, pool: 0 }, f.env);
  const told: string[] = [];
  const pooled = await cleanCommand(f.root, [], { ...world, pool: 3, progress: (l: string) => told.push(l) }, f.env);
  assert.equal(pooled, plain);
  assert.match(plain, /would remove unrecorded T3 checkout .*t3-ok /);
  assert.match(plain, /keep unrecorded T3 checkout .*t3-local: its HEAD is on no remote branch/);
  assert.match(plain, /keep unrecorded T3 checkout .*t3-dirty: its worktree has uncommitted changes or untracked files/);
  assert.ok(told.filter((l) => l.startsWith("checked ")).length >= 2, `the pool checked: ${told.join(" | ")}`);
  assert.ok(told.some((l) => l.startsWith("checking ")), "the second pass says which it is reading");
  // The comparison sees a difference: one worktree made dirty after the plain run changes the pooled run's output.
  writeFileSync(join(f.t3s["more"] as string, "late.txt"), "late");
  const changed = await cleanCommand(f.root, [], { ...world, pool: 3 }, f.env);
  assert.notEqual(changed, plain);
  assert.match(changed, /keep unrecorded T3 checkout .*t3-more: its worktree has uncommitted changes or untracked files/);
  assert.equal(changed, await cleanCommand(f.root, [], { ...world, pool: 0 }, f.env));
});

/** A worker module for the pool: it answers an error for a path ending in `boom`, dies on one ending in `die` (or, `all`, on any), else answers null. */
function badWorker(name: string, all: "error" | "die" | null = null): URL {
  const file = join(scratch, `${name}.mjs`);
  writeFileSync(file, `import { parentPort } from "node:worker_threads";
parentPort.on("message", (job) => {
  const all = ${JSON.stringify(all)};
  if (all === "die" || job.path.endsWith("die")) process.exit(1);
  parentPort.postMessage(all === "error" || job.path.endsWith("boom") ? { id: job.id, why: null, error: "boom" } : { id: job.id, why: null });
});
`);
  return pathToFileURL(file);
}

test("the pool leaves out a path its worker answers with an error or dies on, goes on with the others, and ends", async () => {
  const some = new CheckPool("root", 2, undefined, badWorker("some"));
  for (const p of ["a-die", "b-boom", "c", "d", "e-die", "f"]) {
    some.add(p);
  }
  assert.deepEqual([...(await some.finish()).keys()].sort(), ["c", "d", "f"]);
  const none = new CheckPool("root", 2, undefined, badWorker("none", "die"));
  none.add("a");
  none.add("b");
  none.add("c");
  assert.equal((await none.finish()).size, 0);
});

test("a dry run whose pool answers nothing makes every check itself: the plain run's output", async () => {
  const f = fixture();
  const world = { ...src(), live: () => Promise.resolve({ threads: [] }) };
  const plain = await cleanCommand(f.root, [], { ...world, pool: 0 }, f.env);
  assert.match(plain, /keep unrecorded T3 checkout .*t3-dirty/);
  for (const all of ["error", "die"] as const) {
    assert.equal(await cleanCommand(f.root, [], { ...world, pool: 3, poolWorker: badWorker(`dry-${all}`, all) }, f.env), plain, all);
  }
});

test("a commit on no branch that the merged PR holds is removable with the pool too: the second pass asks again with that head", async () => {
  const f = repo();
  // A review checkout from before 0039, detached at the merged PR's head, which no branch or remote holds any more.
  const review = join(f.wt, "proj", "0001-A-review");
  git(f.root, "worktree", "add", "-q", "--detach", review, "origin/main");
  git(review, ...who, "commit", "-q", "--allow-empty", "-m", "the PR's head");
  const head = git(review, "rev-parse", "HEAD");
  const prs = [{ number: 5, url: "u/5", state: "MERGED", headRefName: "braid/0001/A-first", headRefOid: head, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] }];
  const world = { ...src(prs), live: () => Promise.resolve({ threads: [] }) };
  assert.match(worktreeKept(f.root, review) ?? "", /commits on no branch and no remote/);
  const plain = await cleanCommand(f.root, [], { ...world, pool: 0 }, f.env);
  assert.match(plain, /would remove 0001\/A: review checkout /);
  assert.equal(await cleanCommand(f.root, [], { ...world, pool: 3 }, f.env), plain);
  assert.ok(existsSync(review), "a dry run removes nothing");
});
