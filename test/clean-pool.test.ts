import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, repo, src } from "./support/start-fixtures.ts";

// 0159/E: a dry run of `braid clean` has the never-lose-work checks of its worktrees made by a pool of worker threads; the answers, the lines
// and their order are the plain run's. Temp repositories and faked GitHub and T3 only.

const { CheckPool } = (await load("../../dist/braids/worktree-checks.js")) as {
  CheckPool: new (root: string, size?: number, done?: (path: string, why: string | null) => void) => { add(path: string): void; finish(): Promise<ReadonlyMap<string, string | null>> };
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
