// 0088/G: the acting board sweeps leftover checkouts by itself. With a fake clock, a fake MCP client and a fake sweep: signed out it starts
// nothing and says so once; signed in it starts a project's sweep at most once an hour (also across a restart, by `.braid/clean-sweep.json`),
// never two at once, never waits for one, and logs `<project>: cleaned: removed <n>, kept <m>` when it ends.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, test } from "node:test";
import { load } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const S: any = await load("../../dist/board/sweep.js");

const T0 = new Date("2026-12-22T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);

const scratch = mkdtempSync(join(tmpdir(), "braid-sweep-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

function repo(): string {
  const root = mkdtempSync(join(scratch, "r-"));
  execFileSync("git", ["init", "-q", root]);
  return root;
}

/** A sweep the test ends by hand: `starts` counts the sweeps started, `end(i, result)` ends the i-th. */
function fakeRun() {
  const ends: ((r: unknown) => void)[] = [];
  const roots: string[] = [];
  const run = (root: string) => {
    roots.push(root);
    return new Promise((resolve) => ends.push(resolve));
  };
  return { run, roots, end: (i: number, r: unknown) => ends[i]?.(r) };
}

const settle = () => new Promise((r) => setImmediate(r));
const project = (root: string) => ({ root, good: { board: { braids: [], programmes: [] } } });

test("signed out: no sweep starts, and the board says so once per warning key", async () => {
  const root = repo();
  const f = fakeRun();
  const warned: string[] = [];
  const step = S.sweeper({ mcp: () => null, run: f.run, log: () => undefined });
  await step(project(root), at(0), (line: string, key?: string) => warned.push(`${key}: ${line}`));
  await step(project(root), at(120), (line: string, key?: string) => warned.push(`${key}: ${line}`));
  assert.equal(f.roots.length, 0);
  assert.match(warned[0] ?? "", /^sweep signed out: signed out of T3: the board doesn't sweep leftover checkouts/);
});

test("signed in: a sweep at most once an hour, never two at once, the board not waiting, its count logged", async () => {
  const a = repo();
  const b = repo();
  const f = fakeRun();
  const logged: string[] = [];
  const step = S.sweeper({ mcp: () => ({}), run: f.run, log: (l: string) => logged.push(l) });
  const warn = () => undefined;
  // The step returns while the sweep still runs: the board doesn't wait for it.
  await step(project(a), at(0), warn);
  assert.deepEqual(f.roots, [a]);
  // Another project waits while one sweep runs.
  await step(project(b), at(1), warn);
  assert.deepEqual(f.roots, [a]);
  f.end(0, { removed: 3, kept: 2 });
  await settle();
  assert.deepEqual(logged, [`${basename(a)}: cleaned: removed 3, kept 2`]);
  await step(project(b), at(2), warn);
  assert.deepEqual(f.roots, [a, b]);
  f.end(1, { failed: "exit 2: GitHub could not be read" });
  await settle();
  assert.equal(logged[1], `${basename(b)}: clean sweep failed (exit 2: GitHub could not be read); trying again in an hour`);
  // Within the hour, nothing; at the hour, again.
  await step(project(a), at(59), warn);
  assert.equal(f.roots.length, 2);
  await step(project(a), at(60), warn);
  assert.deepEqual(f.roots, [a, b, a]);
  f.end(2, { removed: 0, kept: 0 });
  await settle();
  // A new board (a restart) reads when the last sweep started: not again before the hour.
  const again = fakeRun();
  const fresh = S.sweeper({ mcp: () => ({}), run: again.run, log: () => undefined });
  await fresh(project(a), at(90), warn);
  assert.equal(again.roots.length, 0);
  await fresh(project(a), at(121), warn);
  assert.deepEqual(again.roots, [a]);
  assert.equal(S.readLastSweep(a)?.toISOString(), at(121).toISOString());
});

test("a sweep that throws is logged and frees the slot", async () => {
  const root = repo();
  const logged: string[] = [];
  const step = S.sweeper({ mcp: () => ({}), run: () => Promise.reject(new Error("spawn failed")), log: (l: string) => logged.push(l) });
  await step(project(root), at(0), () => undefined);
  await settle();
  assert.match(logged[0] ?? "", /clean sweep failed \(spawn failed\)/);
  const other = repo();
  const f = fakeRun();
  const step2 = S.sweeper({ mcp: () => ({}), run: f.run, log: () => undefined });
  await step2(project(other), at(0), () => undefined);
  assert.equal(f.roots.length, 1);
});

test("the counts of a clean run's output: worktrees, orphan folders and artifacts summed", () => {
  assert.deepEqual(S.sweepCounts("removed x\nworktrees: 4 removed, 6 kept\norphan folders: 1 removed, 2 kept\n"), { removed: 5, kept: 8 });
  assert.deepEqual(S.sweepCounts("worktrees: 1 removed, 1 kept\nartifacts: 3 removed (1.2 GB), 2 kept\n"), { removed: 4, kept: 3 });
  assert.deepEqual(S.sweepCounts("artifacts: nothing would be removed (x); without that, 3 (1 B) would be, 2 kept\n"), { removed: 0, kept: 0 });
  assert.deepEqual(S.sweepCounts("nothing to clean\n"), { removed: 0, kept: 0 });
  assert.deepEqual(S.sweepCounts("worktrees: 4 would be removed, 6 kept\n"), { removed: 0, kept: 0 }, "a dry run's count is not a sweep's");
});
