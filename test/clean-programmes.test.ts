import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, gone, ok, repo, src } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// 0159/D: `braid clean` sweeps finished planning (`plan-<slug>`) and PM plan (`pm-<slug>`) worktrees by the worker checkouts' safe rules.
// A PM worktree goes only for a done or stopped programme that is pushed; the record branch `pm/<slug>` stays. Temporary repositories, faked GitHub and T3.

const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const plan = (slug: string, state: string) =>
  `---\nprogramme: ${slug}\ntitle: T ${slug}\ngoal: g\nthread: pm-thread\nlimit: 2\nstate: ${state}\nhold:\nnext: x\ndigest:\nrows:\n  - P1 | - | x | ${state === "running" ? "planned" : "done"}\n---\n# PM plan\n`;

/** A PM worktree `pm-<slug>` on `pm/<slug>` with its plan file in `state`, pushed unless `push` is false. */
function pm(r: ReturnType<typeof repo>, slug: string, state: string, push = true): string {
  const dir = join(r.wt, "proj", `pm-${slug}`);
  mkdirSync(join(r.wt, "proj"), { recursive: true });
  git(r.root, "worktree", "add", "-q", dir, "-b", `pm/${slug}`, "origin/main");
  mkdirSync(join(dir, "pm"), { recursive: true });
  writeFileSync(join(dir, "pm", `${slug}.md`), plan(slug, state));
  git(dir, "add", "-A");
  git(dir, ...who, "commit", "-q", "-m", "plan");
  if (push) {
    git(dir, "push", "-q", "origin", `pm/${slug}`);
  }
  return dir;
}

test("a done or stopped programme's clean, pushed PM worktree is removed, its branch stays; a running, held, unpushed or dirty one is kept with its reason", async () => {
  const r = repo();
  const done = pm(r, "done", "done");
  const stopped = pm(r, "stopped", "stopped");
  const running = pm(r, "running", "running");
  const held = pm(r, "held", "held");
  const unpushed = pm(r, "unpushed", "done", false);
  const dirty = pm(r, "dirty", "done");
  writeFileSync(join(dirty, "notes.txt"), "work");
  const dry = await cleanCommand(r.root, [], src(), r.env);
  assert.match(dry, /would remove .*pm-done \(its programme is finished/);
  assert.match(dry, /would remove .*pm-stopped /);
  assert.match(dry, /keep .*pm-running: programme running/);
  assert.match(dry, /keep .*pm-held: programme held/);
  assert.match(dry, /keep .*pm-unpushed: its commits are not on origin\/pm\/unpushed/);
  assert.match(dry, /keep .*pm-dirty: .*(uncommitted|untracked)/);
  for (const p of [done, stopped, running, held, unpushed, dirty]) {
    assert.ok(existsSync(p), "a dry run removes nothing");
  }
  const out = await cleanCommand(r.root, ["--yes"], src(), r.env);
  assert.match(out, /removed .*pm-done /);
  assert.equal(existsSync(done), false);
  assert.equal(existsSync(stopped), false);
  for (const p of [running, held, unpushed, dirty]) {
    assert.ok(existsSync(p), `${p} stays`);
  }
  for (const slug of ["done", "stopped", "running", "held", "unpushed", "dirty"]) {
    assert.equal(gone(r.root, `pm/${slug}`), false, `pm/${slug} is the programme's record`);
  }
});

test("a PM worktree a running or an idle thread has is kept even when its programme is done", async () => {
  const r = repo();
  const used = pm(r, "used", "done");
  const listed = pm(r, "listed", "done");
  useStore([{ id: "pm-1", folder: used, run: "running" }, { id: "idle-2", folder: listed }]);
  const t3 = (_r: string, args: readonly string[]) =>
    Promise.resolve(
      args[1] === "list"
        ? ok([{ threadId: "pm-1", status: "running", title: "pm" }, { threadId: "idle-2", status: "idle", title: "idle" }])
        : ok({ thread: { status: args[2] === "pm-1" ? "running" : "idle", worktreePath: args[2] === "pm-1" ? used : listed, branch: null } }),
    );
  const out = await cleanCommand(r.root, ["--yes"], { ...src(), t3 }, r.env);
  assert.match(out, /keep .*pm-used: running thread pm-1 uses the checkout/);
  assert.match(out, /keep .*pm-listed: T3's database has it as the checkout of thread idle-2/);
  assert.ok(existsSync(used) && existsSync(listed));
});

test("a detached planning worktree whose commit is merged is removed; one with work in it is kept", async () => {
  const r = repo();
  const folder = join(r.wt, "proj");
  mkdirSync(folder, { recursive: true });
  const merged = join(folder, "plan-merged");
  const work = join(folder, "plan-work");
  const ahead = join(folder, "plan-ahead");
  for (const p of [merged, work, ahead]) {
    git(r.root, "worktree", "add", "-q", "--detach", p, "origin/main");
  }
  writeFileSync(join(work, "x.txt"), "x");
  git(ahead, ...who, "commit", "-q", "--allow-empty", "-m", "not merged");
  const out = await cleanCommand(r.root, ["--yes"], src(), r.env);
  assert.match(out, /removed .*plan-merged \(its planning work is merged/);
  assert.match(out, /keep .*plan-work: .*(uncommitted|untracked)/);
  assert.match(out, /keep .*plan-ahead: its commit is in no braid branch on origin/);
  assert.equal(existsSync(merged), false);
  assert.ok(existsSync(work) && existsSync(ahead));
});

test("a squash-merged planning PR's plan/ branch and worktree go by the PR's head; a dirty one stays", async () => {
  const r = repo();
  const folder = join(r.wt, "proj");
  mkdirSync(folder, { recursive: true });
  const heads: Record<string, string> = {};
  for (const slug of ["sq", "sqdirty"]) {
    const dir = join(folder, `plan-${slug}`);
    git(r.root, "worktree", "add", "-q", dir, "-b", `plan/${slug}`, "origin/main");
    git(dir, ...who, "commit", "-q", "--allow-empty", "-m", "planned");
    git(dir, "push", "-q", "origin", `plan/${slug}`);
    heads[slug] = git(dir, "rev-parse", "HEAD");
  }
  writeFileSync(join(folder, "plan-sqdirty", "y.txt"), "y");
  const pr = (n: number, slug: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: `plan/${slug}`, headRefOid: heads[slug], mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });
  const out = await cleanCommand(r.root, ["--yes"], src([pr(8, "sq"), pr(9, "sqdirty")]), r.env);
  assert.match(out, /removed planning branch plan\/sq and worktree .*plan-sq \(PR #8 merged\)/);
  assert.equal(gone(r.root, "plan/sq"), true);
  assert.equal(existsSync(join(folder, "plan-sq")), false);
  assert.match(out, /skip planning branch plan\/sqdirty .*: .*(uncommitted|untracked)/);
  assert.ok(existsSync(join(folder, "plan-sqdirty")));
});

test("with T3 unreadable a finished PM and a detached planning worktree are kept; a plan/ tip ahead of the merged PR's head keeps the branch", async () => {
  const r = repo();
  const folder = join(r.wt, "proj");
  mkdirSync(folder, { recursive: true });
  const pmDir = pm(r, "blind", "done");
  const planDir = join(folder, "plan-blind");
  git(r.root, "worktree", "add", "-q", "--detach", planDir, "origin/main");
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  const blind = await cleanCommand(r.root, ["--yes"], { ...src(), t3: down }, r.env);
  assert.match(blind, /keep .*pm-blind: T3 could not be read, so a thread in it can't be ruled out/);
  assert.match(blind, /keep .*plan-blind: T3 could not be read, so a thread in it can't be ruled out/);
  assert.ok(existsSync(pmDir) && existsSync(planDir));

  const ahead = join(folder, "plan-ahead");
  git(r.root, "worktree", "add", "-q", ahead, "-b", "plan/ahead", "origin/main");
  git(ahead, ...who, "commit", "-q", "--allow-empty", "-m", "planned");
  git(ahead, "push", "-q", "origin", "plan/ahead");
  const head = git(ahead, "rev-parse", "HEAD");
  git(ahead, ...who, "commit", "-q", "--allow-empty", "-m", "after the PR");
  git(ahead, "push", "-q", "origin", "plan/ahead");
  const merged = { number: 11, url: "https://github.com/o/r/pull/11", state: "MERGED", headRefName: "plan/ahead", headRefOid: head, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] };
  const out = await cleanCommand(r.root, ["--yes"], src([merged]), r.env);
  assert.match(out, /skip planning branch plan\/ahead .*its tip is not the merged PR's head/);
  assert.ok(existsSync(ahead));
  assert.equal(gone(r.root, "plan/ahead"), false);
});

test("a PM worktree whose local plan says done is kept when origin/pm/<slug> says the programme runs", async () => {
  const r = repo();
  const dir = pm(r, "stale", "done");
  // The PM's live plan on origin moved on (as a separate clone pushes it); this checkout's local ref still says done and is an ancestor of it.
  const other = join(dirname(r.root), "pm-clone");
  git(dirname(r.root), "clone", "-q", "-b", "pm/stale", join(dirname(r.root), "remote.git"), other);
  writeFileSync(join(other, "pm", "stale.md"), plan("stale", "running"));
  git(other, "add", "-A");
  git(other, ...who, "commit", "-q", "-m", "resumed");
  git(other, "push", "-q", "origin", "pm/stale");
  git(r.root, "fetch", "-q", "origin");
  const out = await cleanCommand(r.root, ["--yes"], src(), r.env);
  assert.match(out, /keep .*pm-stale: origin\/pm\/stale says programme running/);
  assert.ok(existsSync(dir));
});
