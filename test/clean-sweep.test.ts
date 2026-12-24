import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { cleanCommand, git, gone, ok, repo, src, startCommand } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// `braid clean` without a number (0085/B): merged by origin, not this checkout's HEAD; squash merges by the PR's head (start-clean.test.ts);
// unrecorded T3 subagent checkouts (`t3-*`) removed only when nothing holds them; every worktree kept named once.
// Temp repositories with a submodule and faked GitHub and T3 only; local submodules need protocol.file.allow=always.

const file = ["-c", "protocol.file.allow=always"];
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const pr = (n: number, branch: string, state = "MERGED") => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state, headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });
const failed = { status: 1, stdout: "", stderr: "not found" };

type Run = (root: string, args: readonly string[]) => Promise<{ status: number; stdout: string; stderr: string }>;

/** A fake T3: `list` gives `threads` (null: T3 is down), `show` gives `shown[id]`. */
function t3(threads: object[] | null, shown: Record<string, object> = {}): Run {
  return (_root, args) => {
    if (threads === null) {
      return Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
    }
    if (args[1] === "list") {
      return Promise.resolve(ok(threads));
    }
    const t = shown[args[2] ?? ""];
    return Promise.resolve(t === undefined ? failed : ok({ thread: t }));
  };
}

/**
 * Braid 0001 (In Progress, another coordinator's) whose main has a submodule `lib`. Strand A has a commit that GitHub merged into the
 * braid branch on origin (fetched, not in the local braid branch or this checkout's HEAD). Strand C has the same change, pushed, its PR open.
 * In the braid worktree folder, unrecorded T3 checkouts, each with `lib` initialised: `ok` (detached at origin/main), `okb` (branch `t3/okb`
 * at origin/main), `local` (a commit on no remote), `unmerged` (branch at C's pushed commit), `dirty` (a file in its submodule), `run` (a running thread's).
 */
async function sweep() {
  const r = repo();
  const base = dirname(r.root);
  const work = join(base, "lib-work");
  git(base, "init", "-q", "--bare", "-b", "main", "lib.git");
  git(base, "init", "-q", "-b", "main", work);
  writeFileSync(join(work, "lib.txt"), "lib");
  git(work, "add", "-A");
  git(work, ...who, "commit", "-q", "-m", "lib");
  const lib = pathToFileURL(join(base, "lib.git")).href;
  git(work, "push", "-q", lib, "main");
  git(r.root, ...file, "submodule", "add", "-q", lib, "lib");
  git(r.root, "commit", "-q", "-m", "add lib");
  git(r.root, "push", "-q", "origin", "main");
  for (const l of ["A", "C"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  const folder = join(r.wt, "proj");
  for (const l of ["A", "C"]) {
    const dir = join(folder, `0001-${l}`);
    writeFileSync(join(dir, "a.txt"), "a");
    git(dir, "add", "a.txt");
    git(dir, "commit", "-q", "-m", `change in ${l}`);
    git(dir, "push", "-q", "origin", `HEAD:refs/heads/${git(dir, "branch", "--show-current")}`);
  }
  // GitHub merges A into the braid branch: on origin only, as a separate clone does it.
  const gh = join(base, "github");
  git(base, "clone", "-q", "-b", "braid/0001-alpha", join(base, "remote.git"), gh);
  git(gh, ...who, "merge", "-q", "--no-ff", "-m", "merge A", "origin/braid/0001/A-first");
  git(gh, "push", "-q", "origin", "braid/0001-alpha");
  git(r.root, "fetch", "-q", "origin");
  const t3s: Record<string, string> = {};
  const add = (name: string, ...how: string[]) => {
    const path = join(folder, `t3-${name}`);
    git(r.root, "worktree", "add", "-q", ...how, path, ...(how.includes("-b") ? [] : ["origin/main"]));
    git(path, ...file, "submodule", "update", "-q", "--init");
    t3s[name] = path;
    return path;
  };
  add("ok", "--detach");
  git(r.root, "worktree", "add", "-q", "-b", "t3/okb", join(folder, "t3-okb"), "origin/main");
  git(join(folder, "t3-okb"), ...file, "submodule", "update", "-q", "--init");
  t3s["okb"] = join(folder, "t3-okb");
  git(add("local", "--detach"), ...who, "commit", "-q", "--allow-empty", "-m", "on no remote");
  git(r.root, "worktree", "add", "-q", "-b", "t3/unmerged", join(folder, "t3-unmerged"), "origin/braid/0001/C-third");
  t3s["unmerged"] = join(folder, "t3-unmerged");
  writeFileSync(join(add("dirty", "--detach"), "lib", "new.txt"), "work");
  add("run", "--detach");
  add("kid", "--detach");
  // A branch pushed past its merged PR's head: A's remote branch moves on after GitHub merged the PR at A's tip.
  const aHead = git(r.root, "rev-parse", "origin/braid/0001/A-first");
  const past = join(folder, "t3-past");
  git(r.root, "worktree", "add", "-q", "-b", "t3/past", past, "origin/braid/0001/A-first");
  git(past, ...who, "commit", "-q", "--allow-empty", "-m", "after the PR");
  git(past, "push", "-q", "origin", "HEAD:refs/heads/braid/0001/A-first");
  git(r.root, "fetch", "-q", "origin");
  t3s["past"] = past;
  const prs = [{ ...pr(5, "braid/0001/A-first"), headRefOid: aHead }, pr(7, "braid/0001/C-third", "OPEN")];
  // As T3 really lists it: no folder in the row.
  const running = { threadId: "coord-other", status: "running", title: "other coordinator" };
  useStore([{ id: "coord-other", folder: t3s["run"] as string, run: "running" }]);
  const shown = { "coord-other": { status: "running", worktreePath: t3s["run"], branch: null } };
  // T3's live list over the sign-in, every project, subagents included: a grandchild runs in t3-kid while its parent and grandparent are idle (not listed).
  const live = () => Promise.resolve({ threads: [{ id: "gc-1", folder: t3s["kid"] as string }, { id: "elsewhere-project", folder: join(base, "other-project") }] });
  return { ...r, folder, t3s, prs, up: t3([running], shown), down: t3(null), live };
}

/** Every worktree of the repository but the main checkout is named on exactly one line. */
function oneLineEach(out: string, listed: readonly string[]): void {
  for (const path of listed.slice(1)) {
    const lines = out.split("\n").filter((l) => l.includes(`${path} `) || l.includes(`${path}:`));
    assert.equal(lines.length, 1, `${path} on ${lines.length} lines:\n${out}`);
  }
}

const worktreeList = (root: string) => [...git(root, "worktree", "list", "--porcelain").matchAll(/^worktree (.+)$/gm)].map((m) => m[1] as string);

test("clean without a number: merged on origin though this checkout is behind, unrecorded T3 checkouts by their four conditions, each kept worktree on one line", async () => {
  const { root, env, folder, t3s, prs, up, live } = await sweep();
  const listed = worktreeList(root);
  const dry = await cleanCommand(root, [], { gh: () => ok(prs), t3: up, live }, env);
  oneLineEach(dry, listed);
  // Merged into the braid branch on origin, not in this checkout's HEAD or the local braid branch: removed.
  assert.match(dry, /would remove 0001\/A: worktree .*0001-A and branch braid\/0001\/A-first \(PR #5 merged\)/);
  // The same change, unmerged: kept as an unfinished item.
  assert.match(dry, /keep .*0001-C: its item 0001\/C isn't finished/);
  assert.match(dry, /would remove unrecorded T3 checkout .*t3-ok \(pushed, merged, no running thread\)/);
  assert.match(dry, /would remove unrecorded T3 checkout .*t3-okb /);
  assert.match(dry, /keep unrecorded T3 checkout .*t3-local: its HEAD is on no remote branch/);
  assert.match(dry, /keep unrecorded T3 checkout .*t3-unmerged: its work is not merged \(HEAD is on origin\/braid\/0001\/C-third/);
  assert.match(dry, /keep unrecorded T3 checkout .*t3-dirty: submodule lib has uncommitted changes or untracked files/);
  assert.match(dry, /keep .*t3-run: running thread coord-other uses the checkout/);
  assert.match(dry, /keep unrecorded T3 checkout .*t3-kid: live thread gc-1 uses the checkout/);
  assert.match(dry, /keep unrecorded T3 checkout .*t3-past: its work is not merged \(HEAD is on origin\/braid\/0001\/A-first/);
  assert.match(dry, /worktrees: 3 would be removed, 7 kept/);
  for (const path of Object.values(t3s)) {
    assert.ok(existsSync(path), "a dry run removes nothing");
  }

  const out = await cleanCommand(root, ["--yes"], { gh: () => ok(prs), t3: up, live }, env);
  oneLineEach(out, listed);
  assert.match(out, /removed 0001\/A: worktree .*0001-A and branch braid\/0001\/A-first/);
  assert.ok(gone(root, "braid/0001/A-first"));
  assert.match(out, /removed unrecorded T3 checkout .*t3-ok /);
  assert.equal(existsSync(t3s["ok"] as string), false);
  assert.equal(existsSync(t3s["okb"] as string), false);
  for (const kept of ["local", "unmerged", "dirty", "run", "kid", "past"]) {
    assert.ok(existsSync(t3s[kept] as string), `t3-${kept} stays`);
  }
  assert.ok(existsSync(join(t3s["dirty"] as string, "lib", "new.txt")));
  // Another coordinator's unfinished braid: its braid branch, its unfinished strand and its running threads' checkouts stay.
  assert.equal(gone(root, "braid/0001-alpha"), false);
  assert.ok(existsSync(join(folder, "0001-C")));
  assert.equal(gone(root, "braid/0001/C-third"), false);
  assert.match(out, /worktrees: 3 removed, 7 kept/);
  // The main checkout's submodule is untouched.
  assert.ok(existsSync(join(root, "lib", "lib.txt")));
});

test("clean keeps every unrecorded T3 checkout when T3 can't be read, and names a worktree outside every braid folder", async () => {
  const { root, env, t3s, prs, up, down, live } = await sweep();
  // T3's live list can't be read: the listed threads alone can't rule out a running subagent.
  const blind = await cleanCommand(root, [], { gh: () => ok(prs), t3: up, live: () => Promise.resolve({ why: "braid isn't signed in to T3" }) }, env);
  assert.match(blind, /keep unrecorded T3 checkout .*t3-ok: braid isn't signed in to T3, so a running subagent thread in it can't be ruled out/);
  assert.doesNotMatch(blind, /would remove unrecorded/);
  const elsewhere = join(dirname(root), "elsewhere", "t3-far");
  mkdirSync(dirname(elsewhere), { recursive: true });
  git(root, "worktree", "add", "-q", "--detach", elsewhere, "origin/main");
  const listed = worktreeList(root);
  const out = await cleanCommand(root, ["--yes"], { gh: () => ok(prs), t3: down, live }, env);
  oneLineEach(out, listed);
  assert.match(out, /keep unrecorded T3 checkout .*t3-ok: T3 could not be read, so a running thread in it can't be ruled out/);
  assert.match(out, /keep .*elsewhere\/t3-far: not a braid worktree \(no record, not in a braid worktree folder\)/);
  for (const path of [...Object.values(t3s), elsewhere]) {
    assert.ok(existsSync(path));
  }
});

test("clean finds the folder T3 makes subagent checkouts in from a running thread's checkout, outside the braid worktree folder", async () => {
  const { root, env, prs, live } = await sweep();
  const home = join(dirname(root), "t3home");
  mkdirSync(home, { recursive: true });
  const busy = join(home, "t3-busy");
  const done = join(home, "t3-done");
  for (const p of [busy, done]) {
    git(root, "worktree", "add", "-q", "--detach", p, "origin/main");
  }
  useStore([{ id: "w", folder: busy, run: "running" }]);
  const run = t3([{ threadId: "w", status: "running" }], { w: { status: "running", worktreePath: busy, branch: null } });
  const out = await cleanCommand(root, ["--yes"], { gh: () => ok(prs), t3: run, live }, env);
  assert.match(out, /keep .*t3-busy: running thread w uses the checkout/);
  assert.match(out, /removed unrecorded T3 checkout .*t3home\/t3-done /);
  assert.equal(existsSync(done), false);
  assert.ok(existsSync(busy));
});

test("T3's live list for clean asks every project with subagents, and reads a thread's checkout when the row lacks it", async () => {
  const { liveThreads } = (await import(pathToFileURL(join(import.meta.dirname, "..", "dist", "t3", "live.js")).href)) as {
    liveThreads: (client: { callTool: (name: string, args: Record<string, unknown>) => Promise<unknown> }) => Promise<unknown>;
  };
  const calls: [string, Record<string, unknown>][] = [];
  const client = {
    callTool: (name: string, args: Record<string, unknown>) => {
      calls.push([name, args]);
      if (name === "t3_thread_list") {
        return Promise.resolve({ threads: [{ threadId: "gc", worktreePath: "/w/t3-gc" }, { threadId: "child" }], nextCursor: null });
      }
      return Promise.resolve(args["threadId"] === "child" ? { thread: { worktreePath: "/w/t3-child" } } : null);
    },
  };
  assert.deepEqual(await liveThreads(client), { threads: [{ id: "gc", folder: "/w/t3-gc" }, { id: "child", folder: "/w/t3-child" }] });
  const list = calls[0]?.[1] ?? {};
  assert.equal(list["allProjects"], true);
  assert.equal(list["includeSubagents"], true);
  assert.ok(Array.isArray(list["statuses"]) && list["statuses"].includes("running"));
  const broken = { callTool: (name: string) => Promise.resolve(name === "t3_thread_list" ? { threads: [{ threadId: "x" }] } : {}) };
  assert.deepEqual(await liveThreads(broken), { why: "T3 couldn't read live thread x" });
});
