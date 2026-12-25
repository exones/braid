import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { git, load, repo, src, startCommand } from "./support/start-fixtures.ts";

// 0174/B: a local braid branch gone on origin overrides neither main nor the record, a Working braid nothing is moving
// is marked stale, a reopened item isn't Done by its old merged PR, and a relaunch records `started` again.

/* eslint-disable @typescript-eslint/no-explicit-any */
const life: any = await load("../../dist/braids/lifecycle.js");
const { braidBranches, loadLiveBraids }: any = await load("../../dist/braids/branches.js");
const { statusCommand }: any = await load("../../dist/commands/coordinate.js");
const { listOpen }: any = await load("../../dist/commands/braids.js");
const { titleRepoName }: any = await load("../../dist/braids/title.js");
const { mainCheckout }: any = await load("../../dist/board/t3.js");
const { isStale, lastActivity, STALE_MS }: any = await load("../../dist/braids/stale.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");

const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const put = (dir: string, path: string, text: string) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const commit = (dir: string, message: string) => {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "--allow-empty", "-m", message);
};
const OLD = "2026-01-05T00:00:00Z";
/** `body` with git committing at `OLD`. */
function atOld(body: () => void): void {
  const saved = process.env["GIT_COMMITTER_DATE"];
  process.env["GIT_COMMITTER_DATE"] = OLD;
  try {
    body();
  } finally {
    if (saved === undefined) {
      delete process.env["GIT_COMMITTER_DATE"];
    } else {
      process.env["GIT_COMMITTER_DATE"] = saved;
    }
  }
}

/**
 * The stale case of 1gdq: story 0002's branch merged into main and main's brief stored Done, its branch deleted on origin
 * and pruned, while a worktree still has the local branch, one commit past the merge, its brief Working.
 */
function goneStory() {
  const r = repo(false);
  const wt = join(r.wt, "stale");
  git(r.root, "worktree", "add", "-q", "-b", "braid/0002-story", wt);
  put(wt, "braids/0002-story/brief.md", brief("0002", "Working"));
  commit(wt, "start");
  git(wt, "push", "-q", "-u", "origin", "braid/0002-story");
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge", "braid/0002-story");
  put(r.root, "braids/0002-story/brief.md", brief("0002", "Done"));
  commit(r.root, "done by hand");
  git(r.root, "push", "-q", "origin", "main");
  git(r.root, "push", "-q", "origin", "--delete", "braid/0002-story");
  git(r.root, "fetch", "-q", "--prune");
  commit(wt, "a leftover commit");
  return { ...r, stale: wt };
}

test("a local branch gone on origin, held by a worktree, doesn't override main: the braid reads Done", async () => {
  const r = goneStory();
  assert.equal(braidBranches(r.root).find((b: any) => b.branch === "braid/0002-story")?.gone, true);
  const braid = loadLiveBraids(r.root).find((b: any) => b.number === "0002");
  assert.equal(braid.source, null, "read from main");
  assert.equal(braid.brief.status, "Done");
  assert.match(await statusCommand(r.root, ["2"], src()), /^0002 {2}Done {2}Done {2}branch local {2}/m);
  // The board's nudge sees a finished braid, though a coordinator sits idle.
  const t3 = { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0002", { id: "c", link: null }]]), states: new Map() };
  const gh = { status: { state: "ok" }, prs: new Map() };
  const sig = signals.readSignals(r.root, gh, new Date());
  const card = model.toCard(braid, gh, t3, sig);
  assert.equal(card.lane, "Done");
  assert.deepEqual(card.alarms.filter((a: any) => a.holds === true), []);
});

test("a gone branch still gives what no other source has, and a branch never pushed reads as before with no origin fetched", () => {
  const r = repo(false);
  git(r.root, "checkout", "-q", "-b", "braid/0009-only");
  put(r.root, "braids/0009-only/brief.md", brief("0009", "Working"));
  put(r.root, "braids/0009-only/A-one/brief.md", brief("0009/A", "To Do"));
  commit(r.root, "only here");
  git(r.root, "checkout", "-q", "-b", "braid/0009/A-one");
  put(r.root, "braids/0009-only/A-one/brief.md", brief("0009/A", "Working"));
  commit(r.root, "strand");
  git(r.root, "checkout", "-q", "main");
  const found = loadLiveBraids(r.root).find((b: any) => b.number === "0009");
  assert.equal(found.brief.status, "Working");
  assert.equal(found.strands[0].brief.status, "Working", "the gone strand branch's newer copy, over the gone braid branch's");
  git(r.root, "remote", "remove", "origin");
  assert.equal(braidBranches(r.root).some((b: any) => b.gone === true), false);
});

test("a live branch of an item beats a gone one of another name, though the gone one is newer", () => {
  const r = repo(false);
  git(r.root, "checkout", "-q", "-b", "braid/0009-new");
  put(r.root, "braids/0009-only/brief.md", brief("0009", "Planned"));
  atOld(() => commit(r.root, "live"));
  git(r.root, "push", "-q", "origin", "braid/0009-new");
  git(r.root, "checkout", "-q", "main");
  git(r.root, "branch", "-q", "-D", "braid/0009-new");
  git(r.root, "checkout", "-q", "-b", "braid/0009-old");
  put(r.root, "braids/0009-only/brief.md", brief("0009", "Working"));
  commit(r.root, "gone, newer");
  git(r.root, "checkout", "-q", "main");
  const found = loadLiveBraids(r.root).find((b: any) => b.number === "0009");
  assert.equal(found.source.branch, "origin/braid/0009-new");
  assert.equal(found.brief.status, "Planned");
});

const OK = { status: { state: "ok" }, prs: new Map() };
const IDLE = { status: { state: "ok" }, threads: new Map() };
const NOW = new Date("2026-12-17T12:00:00Z");

test("isStale: each thing moving a Working braid clears it, and so does an unread source", () => {
  const b = { number: "0007" };
  const old = () => NOW.getTime() - STALE_MS;
  const stale = (over: { status?: string; gh?: any; t3?: any; last?: () => number | null } = {}) => isStale(b, over.status ?? "Working", over.gh ?? OK, over.t3 ?? IDLE, over.last ?? old, NOW);
  assert.equal(stale(), true);
  assert.equal(stale({ last: () => null }), true);
  assert.equal(stale({ last: () => NOW.getTime() - STALE_MS + 1 }), false, "moved within 24 hours");
  assert.equal(stale({ status: "Planned" }), false);
  assert.equal(stale({ status: "Done" }), false);
  assert.equal(stale({ t3: { ...IDLE, coordinators: new Map([["0007", {}]]) } }), false);
  assert.equal(stale({ t3: { ...IDLE, threads: new Map([["0007/A", [{}]]]) } }), false);
  assert.equal(stale({ t3: { ...IDLE, pmChecks: ["live check of 0007"] } }), false);
  assert.equal(stale({ t3: { status: { state: "unavailable", reason: "x" }, threads: new Map() } }), false);
  assert.equal(stale({ gh: { ...OK, prs: new Map([["0007/A", { state: "open" }]]) } }), false);
  assert.equal(stale({ gh: { ...OK, planning: new Map([["0007", {}]]) } }), false);
  assert.equal(stale({ gh: { status: { state: "unavailable", reason: "x" }, prs: new Map() } }), false);
});

/** Story 0002 Working on main, nothing else: committed long ago. */
function idle() {
  const r = repo(false);
  put(r.root, "braids/0002-story/brief.md", brief("0002", "Working"));
  atOld(() => commit(r.root, "working"));
  return r;
}
const listed = async (root: string) => (await listOpen(root, false, src().gh, src().t3)).stdout as string;
const MARK = /^0002 {2}Working {2}stale {2}T 0002$/m;

test("signed in, braid list --open starts no t3 process and marks the same braids stale as over the command line", async () => {
  const r = idle();
  put(r.root, "braids/0003-run/brief.md", brief("0003", "Working"));
  atOld(() => commit(r.root, "working too"));
  const coordinator = { threadId: "c", projectId: "p1", title: `🧵 ${titleRepoName(r.root)} 0003 coordinator: run`, status: "running", relationshipToParent: null, settled: false, pendingBackgroundTasks: [], updatedAt: OLD };
  const signIn = async () => ({
    call: async () => ({}),
    callTool: async (tool: string) =>
      tool === "t3_project_list" ? { projects: [{ id: "p1", workspaceRoot: mainCheckout(r.root) }] } : tool === "t3_thread_list" ? { threads: [coordinator] } : { thread: { ...coordinator, pendingRequestCount: 0 } },
  });
  const none = () => assert.fail("no t3 process");
  const signed = (await listOpen(r.root, false, src().gh, none, new Date(), signIn)).stdout as string;
  const run = async (_root: string, args: readonly string[]) => ({ status: 0, stderr: "", stdout: JSON.stringify(args[1] === "list" ? { threads: [coordinator] } : { thread: coordinator }) });
  const cli = (await listOpen(r.root, false, src().gh, run, new Date(), null)).stdout as string;
  assert.equal(signed, cli);
  assert.match(signed, MARK);
  assert.doesNotMatch(signed, /^0003 {2}Working {2}stale/m);
});

test("braid list --open, braid status and the card mark a Working braid nothing is moving; a log entry, a commit or a start clears it", async () => {
  const r = idle();
  assert.match(await listed(r.root), MARK);
  assert.match(await statusCommand(r.root, ["2"], src()), /^0002 {2}Working {2}Working {2}stale {2}/m);
  const braid = () => loadLiveBraids(r.root).find((b: any) => b.number === "0002");
  const card = () => model.toCard(braid(), OK, IDLE, signals.readSignals(r.root, OK, new Date()));
  assert.equal(card().stale, true);

  const minute = new Date().toISOString().slice(0, 16).replace("T", " ");
  put(r.root, "braids/0002-story/log-2026-01-05-aaaabbbb.md", `## ${minute}Z\n\nFound: x\n`);
  assert.equal(card().stale, undefined, "a log entry");
  assert.doesNotMatch(await listed(r.root), MARK);

  const c = idle();
  git(c.root, "branch", "braid/0002-story", "main");
  assert.match(await listed(c.root), MARK, "a branch at an old commit");
  git(c.root, "checkout", "-q", "braid/0002-story");
  commit(c.root, "new work");
  git(c.root, "checkout", "-q", "main");
  assert.doesNotMatch(await listed(c.root), MARK, "a new commit on its branch");

  const s = idle();
  life.recordEvent(s.root, "0002", { kind: "started", at: new Date().toISOString(), thread: null, branch: "braid/0002-story" });
  assert.doesNotMatch(await listed(s.root), MARK, "just started");
  assert.ok(lastActivity(s.root, loadLiveBraids(s.root)[0], life.loadLifecycle(s.root)) > Date.parse(OLD));
});

test("each strand carries the newest commit of its own branch, not its sibling's (0135/L)", () => {
  const r = repo();
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  git(r.root, "checkout", "-q", "-b", "braid/0001/B-second-one");
  atOld(() => commit(r.root, "old work on B"));
  git(r.root, "checkout", "-q", "-b", "braid/0001/C-third", "braid/0001-alpha");
  commit(r.root, "new work on C");
  git(r.root, "checkout", "-q", "main");
  const strands = Object.fromEntries(loadLiveBraids(r.root).find((b: any) => b.number === "0001").strands.map((s: any) => [s.letter, s.committed]));
  assert.equal(strands.A, undefined, "no branch");
  assert.equal(strands.B, Date.parse(OLD) / 1000);
  assert.ok(strands.C > strands.B);
});

const pr = (mergedAt?: string) => ({ number: 6, url: "u/6", state: "merged", checks: "none", ...(mergedAt === undefined ? {} : { mergedAt }) });
const event = (kind: string, at: string, extra: object = {}) => ({ kind, at, thread: null, ...extra });
const lc = (...events: object[]) => ({ id: "0002", events });
const BEFORE = "2026-12-17T09:00:00Z";
const DONE_AT = "2026-12-17T10:00:00Z";
const REOPEN = "2026-12-17T11:00:00Z";
const AFTER = "2026-12-17T12:00:00Z";

test("statusOf: a reopened item isn't Done by its old merged PR, only by one merged after the reopening", () => {
  const done = event("done", DONE_AT, { pr: 6, merge: null });
  const planned = event("planned", REOPEN);
  const started = event("started", REOPEN, { branch: "b" });
  assert.equal(life.statusOf("Working", lc(done, planned), pr(BEFORE)).status, "Planned");
  assert.equal(life.statusOf("Working", lc(done, planned, started), pr(BEFORE)).status, "Working");
  assert.equal(life.statusOf("Working", lc(done, planned), pr()).status, "Planned", "an unread merge time counts as before");
  assert.equal(life.statusOf("Working", lc(done, planned), pr(AFTER)).status, "Done");
  // Done by its PR alone (no `done` event), then moved back to Planned.
  assert.equal(life.statusOf("Working", lc(planned), pr(BEFORE)).status, "Planned");
  assert.equal(life.statusOf("Working", lc(planned), pr(AFTER)).status, "Done");
  // A brief still stamped Done doesn't make a reopened item Done again, relaunched or not.
  for (const merge of [pr(BEFORE), null]) {
    assert.equal(life.statusOf("Done", lc(done, planned), merge).status, "Planned");
    assert.equal(life.statusOf("Done", lc(done, planned, started), merge).status, "Working");
  }
  assert.equal(life.statusOf("Done", lc(planned, started), pr(BEFORE)).status, "Working");
  assert.equal(life.statusOf("Done", lc(done, planned, started), pr(AFTER)).status, "Done");
  // A start alone is no reopening.
  assert.equal(life.statusOf("Working", lc(started), pr(BEFORE)).status, "Done");
});

test("braid status reads a reopened story from the record, not from its old merged PR", async () => {
  const r = repo(false);
  git(r.root, "push", "-q", "origin", "main:refs/heads/braid/0002-story");
  const merged = { number: 7, url: "u/7", state: "MERGED", headRefName: "braid/0002-story", mergedAt: BEFORE, statusCheckRollup: [] };
  assert.match(await statusCommand(r.root, ["2"], src([merged])), /^0002 {2}Done /m);
  life.recordEvent(r.root, "0002", event("planned", REOPEN));
  assert.match(await statusCommand(r.root, ["2"], src([merged])), /^0002 {2}Planned /m);
});

test("a relaunch records started again after a drop: braid start --no-worktree and the worktree retry", async () => {
  for (const flags of [["--no-worktree"], []]) {
    const r = repo(false);
    const run = () => startCommand(r.root, ["0002", ...flags], src(), r.env);
    await run();
    const kinds = () => life.loadLifecycle(r.root).get("0002").events.map((e: any) => e.kind);
    await run();
    assert.deepEqual(kinds(), ["started"], `${flags}: a plain second run records nothing`);
    for (const move of [event("dropped", new Date().toISOString(), { why: "x" }), event("planned", new Date().toISOString())]) {
      life.recordEvent(r.root, "0002", move);
      await run();
      assert.deepEqual(kinds().slice(-2), [move.kind, "started"], `${flags}`);
    }
  }
});
