import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanCommand, git, load, repo, src } from "./support/start-fixtures.ts";

// 0174/A: Done on the record. A `done` event in lifecycle/<item>.json on braid-requests, written by each place that sees a
// merge (braid accept: done.test.ts and done-merge.test.ts; braid clean --yes, the board's step, braid edit --status Done: here),
// read first by `statusOf`; older items still read Done from their merged PR. Temp repositories with a bare origin, fake GitHub.

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

/* eslint-disable @typescript-eslint/no-explicit-any */
const life: any = await load("../../dist/braids/lifecycle.js");
const { editItem, newStrand }: any = await load("../../dist/commands/edit.js");
const { recordStatuses }: any = await load("../../dist/commands/braids.js");
const { planNotes }: any = await load("../../dist/braids/plan.js");
const { checkBraids }: any = await load("../../dist/braids/check.js");
const { loadBraids }: any = await load("../../dist/braids/store.js");
const { doneRecorder }: any = await load("../../dist/board/record-done.js");
const { resetGithubMemory }: any = await load("../../dist/board/github.js");

const AT = "2026-12-17T10:00:00.000Z";
const merged = (n: number, branch: string, at = "2026-12-17T09:00:00Z") => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: at, statusCheckRollup: [] });
const opened = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "OPEN", headRefName: branch, statusCheckRollup: [] });
const pr = (n: number, state: string, mergedAt?: string) => ({ number: n, url: `u/${n}`, state, checks: { state: "none" }, ...(mergedAt === undefined ? {} : { mergedAt }) });
const done = (pr: number, at = AT) => ({ kind: "done", at, pr, merge: null, thread: null });
const lc = (...events: object[]) => ({ id: "0002", events });
/** The record as the remote has it, as a fresh read sees it. */
const recordOf = (root: string, id: string) => life.loadLifecycle(root).get(id);
const porcelain = (root: string) => git(root, "status", "--porcelain");

/** The story repository (0002, stored To Do on main) with its branch `braid/0002-story` on origin; the checkout stays on main. */
function story() {
  const r = repo(false);
  git(r.root, "branch", "braid/0002-story");
  git(r.root, "push", "-q", "origin", "braid/0002-story");
  git(r.root, "branch", "-D", "braid/0002-story");
  return r;
}

test("statusOf: a done event reads Done without any PR; an old merged PR without one still reads Done", () => {
  assert.equal(life.statusOf("Working", lc(done(6)), null).status, "Done");
  // The known bad case: the same record without the done event, and no PR passed, reads Working (as the code before 0174/A read every merge).
  assert.equal(life.statusOf("Working", lc({ kind: "started", at: AT, thread: null, branch: "braid/0002-story" }), null).status, "Working");
  // An item merged before this change: no done on the record, its merged PR makes it Done.
  assert.equal(life.statusOf("Working", undefined, pr(6, "merged")).status, "Done");
  assert.equal(life.statusOf("Working", lc({ kind: "started", at: AT, thread: null, branch: "b" }), pr(6, "merged")).status, "Done");
  // Done wins over a review request, a stored Backlog and an open follow-up PR.
  assert.equal(life.statusOf("Working", lc(done(6)), null, true).status, "Done");
  assert.equal(life.statusOf("Backlog", lc(done(6)), null).status, "Done");
  assert.equal(life.statusOf("Working", lc(done(6)), pr(9, "open")).status, "Done");
});

test("statusOf: a later move after Done wins (a drop, a backlog), and Done after a move wins again", () => {
  const later = "2026-12-17T11:00:00.000Z";
  assert.equal(life.statusOf("Working", lc(done(6), { kind: "dropped", at: later, why: "x", thread: null }), null).status, "Dropped");
  assert.equal(life.statusOf("Working", lc(done(6), { kind: "backlog", at: later, thread: null }), null).status, "Backlog");
  assert.equal(life.statusOf("Working", lc({ kind: "dropped", at: AT, why: "x", thread: null }, done(6, later)), null).status, "Done");
  assert.equal(life.doneOn(lc(done(6), { kind: "planned", at: later, thread: null })), false);
  assert.equal(life.doneOn(lc(done(6), { kind: "accepted", at: later, head: "abc", review: "", thread: null })), true);
});

test("a done event parses, and a record with a kind this CLI doesn't know still reads", () => {
  const text = JSON.stringify({ id: "0002", events: [done(6), { kind: "moved", at: AT }] });
  assert.deepEqual(life.parseLifecycle("lifecycle/0002.json", text).events, [done(6)]);
});

test("countedMerge: a strand's or story's merged PR counts; a braid's early PR merged while a strand is open doesn't", () => {
  const braid = { number: "0001", brief: { status: "Working" }, strands: [{ letter: "A", brief: { status: "Working" } }] };
  const early = new Map([["0001", pr(4, "merged", "2026-12-01T00:00:00Z")]]);
  assert.equal(life.countedMerge(braid, "0001", new Map(), early), null);
  const final = new Map([["0001/A", pr(5, "merged", "2026-12-02T00:00:00Z")], ["0001", pr(6, "merged", "2026-12-03T00:00:00Z")]]);
  assert.equal(life.countedMerge(braid, "0001", new Map(), final)?.number, 6);
  assert.equal(life.countedMerge(braid, "0001/A", new Map(), final)?.number, 5);
  assert.equal(life.countedMerge(braid, "0001/A", new Map(), new Map([["0001/A", pr(5, "open")]])), null);
});

test("recordDone writes once: a second call over a record that carries Done commits nothing", () => {
  const r = story();
  const first = life.recordDone(r.root, "0002", 6);
  assert.notEqual(first.commit, null);
  assert.equal(life.recordDone(r.root, "0002", 6).commit, null);
  assert.deepEqual(recordOf(r.root, "0002").events.map((e: any) => [e.kind, e.pr]), [["done", 6]]);
  assert.equal(git(r.root, "--git-dir", join(r.root, "..", "remote.git"), "log", "-1", "--format=%s", "braid-requests"), "docs(record): 0002 done");
});

test("braid clean --yes records Done for a merged story the record lacks; the dry run writes nothing", async () => {
  const r = story();
  const gh = src([merged(7, "braid/0002-story")]);
  const dry = await cleanCommand(r.root, ["0002"], gh, r.env);
  assert.doesNotMatch(dry, /recorded 0002 Done/);
  assert.equal(recordOf(r.root, "0002"), undefined);
  resetGithubMemory();
  const out = await cleanCommand(r.root, ["0002", "--yes"], gh, r.env);
  assert.match(out, /recorded 0002 Done on braid-requests \(PR #7 merged\)/);
  const l = recordOf(r.root, "0002");
  assert.deepEqual(l.events.map((e: any) => [e.kind, e.pr]), [["done", 7]]);
  assert.equal(life.statusOf("Working", l, null).status, "Done");
  resetGithubMemory();
  assert.doesNotMatch(await cleanCommand(r.root, ["0002", "--yes"], gh, r.env), /recorded 0002 Done/, "a second run writes nothing");
});

test("braid clean --yes records no Done over a later drop or backlog move (D0162.1)", async () => {
  for (const kind of ["dropped", "backlog"]) {
    const r = story();
    life.recordEvent(r.root, "0002", kind === "dropped" ? { kind, at: AT, why: "not needed", thread: null } : { kind, at: AT, thread: null });
    resetGithubMemory();
    const out = await cleanCommand(r.root, ["0002", "--yes"], src([merged(7, "braid/0002-story")]), r.env);
    assert.doesNotMatch(out, /recorded 0002 Done/, kind);
    assert.deepEqual(recordOf(r.root, "0002").events.map((e: any) => e.kind), [kind]);
    // The known bad case: the record writer itself, asked anyway, writes nothing over the move (checked under the lock).
    assert.equal(life.recordDone(r.root, "0002", 7).commit, null);
  }
});

test("the board's step records Done for a recently merged strand once, and skips an early braid PR, an old merge and an unread GitHub", async () => {
  const r = repo(true);
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const warned: string[] = [];
  const good = (prs: Map<string, object>, state = "ok") => ({
    braids: loadBraids(r.root),
    github: { status: state === "ok" ? { state } : { state, reason: "down" }, prs },
    sig: { lifecycle: life.loadLifecycle(r.root) },
  });
  const step = doneRecorder();
  const run = (g: object) => step({ root: r.root, good: g }, new Date(), (l: string) => warned.push(l));
  // Braid 0001's PR merged while strands B and C are open: an early PR, no Done.
  await run(good(new Map([["0001", pr(4, "merged", ago(2))]])));
  assert.equal(recordOf(r.root, "0001"), undefined);
  // A merge older than the bulk writers' window reads Done from its PR, as before: not backfilled.
  await run(good(new Map([["0001/A", pr(5, "merged", ago(30))]])));
  assert.equal(recordOf(r.root, "0001/A"), undefined);
  // Strand A merged into its braid branch: Done on the record.
  await run(good(new Map([["0001/A", pr(5, "merged", ago(1))]]), "unavailable"));
  assert.equal(recordOf(r.root, "0001/A"), undefined, "nothing written when GitHub wasn't read");
  await run(good(new Map([["0001/A", pr(5, "merged", ago(1))]])));
  assert.deepEqual(recordOf(r.root, "0001/A").events.map((e: any) => [e.kind, e.pr]), [["done", 5]]);
  // The next read sees the record carry it: nothing more.
  const commits = git(r.root, "rev-list", "--count", "braid-requests");
  await run(good(new Map([["0001/A", pr(5, "merged", ago(1))]])));
  assert.equal(git(r.root, "rev-list", "--count", "braid-requests"), commits);
  // A drop after the merge stands: the board doesn't record Done over it (D0162.1), now or at the next refresh.
  life.recordEvent(r.root, "0001/A", { kind: "dropped", at: new Date(Date.now() + 1000).toISOString(), why: "not needed", thread: null });
  await run(good(new Map([["0001/A", pr(5, "merged", ago(1))]])));
  await run(good(new Map([["0001/A", pr(5, "merged", ago(1))]])));
  assert.deepEqual(recordOf(r.root, "0001/A").events.map((e: any) => e.kind), ["done", "dropped"]);
  assert.equal(life.statusOf("Working", recordOf(r.root, "0001/A"), null).status, "Dropped");
  // A strand dropped before its PR merged (drop --force over an open PR): no Done either.
  life.recordEvent(r.root, "0001/B", { kind: "backlog", at: AT, thread: null });
  await run(good(new Map([["0001/B", pr(6, "merged", ago(1))]])));
  assert.equal(recordOf(r.root, "0001/B").events.length, 1);
  assert.deepEqual(warned, []);
});

test("doneBlocked agrees with the last move: a drop or a backlog stands until a later start; a Done item reopened takes only a merge after its move", () => {
  const later = "2026-12-17T11:00:00.000Z";
  const started = { kind: "started", at: later, thread: null, branch: "b" };
  assert.equal(life.doneBlocked(lc({ kind: "dropped", at: AT, why: "x", thread: null })), true);
  assert.equal(life.doneBlocked(lc({ kind: "backlog", at: AT, thread: null })), true);
  assert.equal(life.doneBlocked(lc(done(6), { kind: "planned", at: later, thread: null })), true);
  // The usual way to a merge: backlog, planned, started. Nothing stands against Done.
  assert.equal(life.doneBlocked(lc({ kind: "backlog", at: AT, thread: null }, { kind: "planned", at: later, thread: null }, started)), false);
  // A later start lifts a backlog or a drop, as statusOf reads it (Working).
  assert.equal(life.doneBlocked(lc({ kind: "backlog", at: AT, thread: null }, started)), false);
  assert.equal(life.doneBlocked(lc({ kind: "dropped", at: AT, why: "x", thread: null }, started)), false);
  assert.equal(life.statusOf("Backlog", lc({ kind: "backlog", at: AT, thread: null }, started), null).status, "Working");
  // Done, moved back and started again: the old merge (or one of unknown time) doesn't count, a merge after the start does.
  const reopened = lc(done(6), { kind: "planned", at: later, thread: null }, started);
  assert.equal(life.doneBlocked(reopened, "2026-12-17T09:00:00Z"), true);
  assert.equal(life.doneBlocked(reopened, null), true);
  assert.equal(life.doneBlocked(reopened, "2026-12-17T12:00:00Z"), false);
  // The user's explicit Done (braid edit) stands against a drop or a backlog only.
  assert.equal(life.doneBlocked(lc(done(6), { kind: "planned", at: later, thread: null }), null, true), false);
  assert.equal(life.doneBlocked(lc({ kind: "backlog", at: AT, thread: null }), null, true), true);
  assert.equal(life.doneBlocked(undefined), false);
});

test("braid clean --yes records Done once a later start lifts a backlog move, and for a reopened item only for a merge after its start", async () => {
  const later = "2026-12-17T11:00:00.000Z";
  const started = { kind: "started", at: later, thread: null, branch: "braid/0002-story" };
  const r = story();
  life.recordEvent(r.root, "0002", { kind: "backlog", at: AT, thread: null });
  life.recordEvent(r.root, "0002", started);
  resetGithubMemory();
  assert.match(await cleanCommand(r.root, ["0002", "--yes"], src([merged(7, "braid/0002-story", "2026-12-17T12:00:00Z")]), r.env), /recorded 0002 Done on braid-requests \(PR #7 merged\)/);
  assert.deepEqual(recordOf(r.root, "0002").events.map((e: any) => e.kind), ["backlog", "started", "done"]);
  // Done with PR 6, moved back to Planned and started again: the old merge makes no Done, the new PR's merge does.
  const s = story();
  life.recordEvent(s.root, "0002", done(6, AT));
  life.recordEvent(s.root, "0002", { kind: "planned", at: later, thread: null });
  life.recordEvent(s.root, "0002", started);
  resetGithubMemory();
  assert.doesNotMatch(await cleanCommand(s.root, ["0002", "--yes"], src([merged(6, "braid/0002-story", "2026-12-17T09:00:00Z")]), s.env), /recorded 0002 Done/);
  resetGithubMemory();
  assert.match(await cleanCommand(s.root, ["0002", "--yes"], src([merged(8, "braid/0002-story", "2026-12-17T12:00:00Z")]), s.env), /recorded 0002 Done on braid-requests \(PR #8 merged\)/);
  assert.deepEqual(recordOf(s.root, "0002").events.map((e: any) => [e.kind, e.pr]), [["done", 6], ["planned", undefined], ["started", undefined], ["done", 8]]);
  assert.equal(life.statusOf("Working", recordOf(s.root, "0002"), null).status, "Done");
});

test("the board's step records Done once a later start lifts a backlog move, and for a reopened strand only for a merge after its start", async () => {
  const r = repo(true);
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const warned: string[] = [];
  const good = (prs: Map<string, object>) => ({ braids: loadBraids(r.root), github: { status: { state: "ok" }, prs }, sig: { lifecycle: life.loadLifecycle(r.root) } });
  const step = doneRecorder();
  const run = (prs: Map<string, object>) => step({ root: r.root, good: good(prs) }, new Date(), (l: string) => warned.push(l));
  // 0001/B: put in the backlog, then started; its PR merges.
  life.recordEvent(r.root, "0001/B", { kind: "backlog", at: ago(3), thread: null });
  life.recordEvent(r.root, "0001/B", { kind: "started", at: ago(2), thread: null, branch: "braid/0001/B-second-one" });
  await run(new Map([["0001/B", pr(6, "merged", ago(1))]]));
  assert.deepEqual(recordOf(r.root, "0001/B").events.map((e: any) => e.kind), ["backlog", "started", "done"]);
  // 0001/A: Done with PR 5, moved back to Planned and started again. The old PR 5 makes no Done; its new PR 9 does.
  life.recordEvent(r.root, "0001/A", done(5, ago(5)));
  life.recordEvent(r.root, "0001/A", { kind: "planned", at: ago(4), thread: null });
  life.recordEvent(r.root, "0001/A", { kind: "started", at: ago(3), thread: null, branch: "braid/0001/A-first" });
  await run(new Map([["0001/A", pr(5, "merged", ago(5))]]));
  await run(new Map([["0001/A", pr(5, "merged", ago(5))]]));
  assert.equal(recordOf(r.root, "0001/A").events.length, 3);
  await run(new Map([["0001/A", pr(9, "merged", ago(1))]]));
  assert.deepEqual(recordOf(r.root, "0001/A").events.map((e: any) => [e.kind, e.pr]), [["done", 5], ["planned", undefined], ["started", undefined], ["done", 9]]);
  assert.deepEqual(warned, []);
});

test("braid edit --status Done after a backlog move and a later start records Done", () => {
  const r = story();
  life.recordEvent(r.root, "0002", { kind: "backlog", at: AT, thread: null });
  life.recordEvent(r.root, "0002", { kind: "started", at: "2026-12-17T11:00:00.000Z", thread: null, branch: "braid/0002-story" });
  resetGithubMemory();
  assert.match(editItem(r.root, ["0002", "--status", "Done"], src([merged(7, "braid/0002-story", "2026-12-17T12:00:00Z")]).gh).stdout, /→ Done, recorded on braid-requests/);
  assert.deepEqual(recordOf(r.root, "0002").events.map((e: any) => e.kind), ["backlog", "started", "done"]);
  assert.equal(porcelain(r.root), "");
});

test("braid edit --status Done in the main checkout records Done for a merged story and leaves git status clean", () => {
  const r = story();
  const before = porcelain(r.root);
  const out = editItem(r.root, ["0002", "--status", "Done"], src([merged(7, "braid/0002-story")]).gh);
  assert.match(out.stdout, /^0002: Planned → Done, recorded on braid-requests; this checkout is on main, not braid\/0002-story, so its brief was left alone/);
  assert.equal(porcelain(r.root), before);
  assert.equal(porcelain(r.root), "");
  assert.equal(life.statusOf("Planned", recordOf(r.root, "0002"), null).status, "Done");
  // Again: the record reads Done, nothing is written.
  resetGithubMemory();
  assert.match(editItem(r.root, ["0002", "--status", "Done"], src([merged(7, "braid/0002-story")]).gh).stdout, /^Nothing changed in 0002/);
  assert.equal(recordOf(r.root, "0002").events.length, 1);
});

test("braid edit --status Done on main for a merged story whose branch is deleted records Done and leaves git status clean", () => {
  const r = story();
  life.recordEvent(r.root, "0002", { kind: "started", at: AT, thread: null, branch: "braid/0002-story" });
  git(r.root, "push", "-q", "origin", "--delete", "braid/0002-story");
  git(r.root, "fetch", "-q", "--prune", "origin");
  assert.equal(git(r.root, "branch", "-a", "--list", "*0002*"), "", "no branch of 0002 is left");
  resetGithubMemory();
  const out = editItem(r.root, ["0002", "--status", "Done"], src([merged(7, "braid/0002-story")]).gh);
  assert.match(out.stdout, /recorded on braid-requests; this checkout is on main, not braid\/0002-story, so its brief was left alone/);
  assert.equal(porcelain(r.root), "");
  assert.deepEqual(recordOf(r.root, "0002").events.map((e: any) => e.kind), ["started", "done"]);
});

test("braid edit --status Done over a drop or a backlog move refuses and names the undo, writing nothing", () => {
  const r = story();
  life.recordEvent(r.root, "0002", { kind: "dropped", at: AT, why: "not needed", thread: null });
  resetGithubMemory();
  assert.throws(() => editItem(r.root, ["0002", "--status", "Done"], src([merged(7, "braid/0002-story")]).gh), /reads Dropped on the record .*braid drop 0002 --undo/);
  life.recordEvent(r.root, "0002", { kind: "backlog", at: "2026-12-17T11:00:00.000Z", thread: null });
  resetGithubMemory();
  assert.throws(() => editItem(r.root, ["0002", "--status", "Done"], src([merged(7, "braid/0002-story")]).gh), /reads Backlog on the record .*braid edit 0002 --status Planned first/);
  assert.equal(recordOf(r.root, "0002").events.length, 2);
  assert.equal(porcelain(r.root), "");
});

test("braid edit --status Done without a merged PR refuses and names braid drop --why, writing nothing", () => {
  const r = story();
  resetGithubMemory();
  assert.throws(() => editItem(r.root, ["0002", "--status", "Done"], src([opened(7, "braid/0002-story")]).gh), /no merged PR that makes it Done: .*braid drop 0002 --why "<reason>"; nothing changed/);
  // A braid whose own PR merged while its strands were open: not Done either.
  const b = repo(true);
  resetGithubMemory();
  assert.throws(() => editItem(b.root, ["0001", "--status", "Done"], src([merged(4, "braid/0001-alpha")]).gh), /braid drop 0001 --why/);
  // On the item's own branch too: Done comes from a merge.
  git(b.root, "checkout", "-q", "braid/0001-alpha");
  resetGithubMemory();
  assert.throws(() => editItem(b.root, ["0001", "--status", "Done"], src([]).gh), /braid drop 0001 --why/);
  assert.equal(porcelain(r.root), "");
  assert.equal(porcelain(b.root), "");
  assert.equal(recordOf(r.root, "0002"), undefined);
  assert.equal(recordOf(b.root, "0001"), undefined);
});

test("braid edit --status from a checkout not on the item's branch records Backlog and Planned, refuses Working, Dropped and other fields; on its branch it writes the brief", () => {
  const r = repo(true);
  const out = editItem(r.root, ["0001", "--status", "Backlog"], src([]).gh);
  assert.match(out.stdout, /^0001: Working → Backlog, recorded on braid-requests; this checkout is on main, not braid\/0001-alpha/);
  assert.equal(porcelain(r.root), "");
  assert.equal(life.statusOf("Working", recordOf(r.root, "0001"), null).status, "Backlog");
  assert.throws(() => editItem(r.root, ["0001", "--status", "Dropped"], src([]).gh), /braid drop 0001 --why/);
  assert.throws(() => editItem(r.root, ["0001", "--status", "Working"], src([]).gh), /Working is set on its branch/);
  assert.throws(() => editItem(r.root, ["0001", "--status", "Planned", "--title", "New"], src([]).gh), /set the other fields on that branch/);
  assert.equal(porcelain(r.root), "");
  // A strand not started lives on its braid's branch: from main it is recorded too, the working tree untouched.
  assert.match(editItem(r.root, ["0001/C", "--status", "Backlog"], src([]).gh).stdout, /^0001\/C: Planned → Backlog, recorded on braid-requests; this checkout is on main, not braid\/0001-alpha/);
  assert.equal(porcelain(r.root), "");
  // A planning checkout (plan/…) still writes it, as planning does.
  git(r.root, "checkout", "-q", "-b", "plan/alpha-more");
  editItem(r.root, ["0001/B", "--status", "Backlog"], src([]).gh);
  assert.match(porcelain(r.root), /B-second-one\/brief\.md/);
  git(r.root, "checkout", "-q", "--", ".");
  // On the braid's own branch the brief is written, as before, and the record kept in step.
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  editItem(r.root, ["0001", "--status", "Planned"], src([]).gh);
  assert.match(porcelain(r.root), /0001-alpha\/brief\.md/);
  assert.equal(life.statusOf("Planned", recordOf(r.root, "0001"), null).status, "Planned");
});

test("braid check --plan reads the record, offline: a braid Done on the record raises no row note; a row dropped while its braid isn't is noted", () => {
  const r = story();
  life.recordDone(r.root, "0002", 7);
  const statuses: Map<string, string> = recordStatuses(r.root);
  assert.equal(statuses.get("0002"), "Done");
  const doneMap = (m: Map<string, string>) => new Map([...m].map(([n, s]) => [n, s === "Dropped" ? "dropped" : s === "Done"]));
  const plan = (state: string) => ({ rows: [{ row: 1, braid: "0002", state }] });
  assert.deepEqual(planNotes(plan("done"), doneMap(statuses), false), []);
  // The known bad case: the stored statuses alone (what the check read before) say the braid isn't Done.
  const stored = new Map<string, string>(loadBraids(r.root).map((b: any) => [b.number, b.brief.status]));
  assert.match(planNotes(plan("done"), doneMap(stored)).join("\n"), /row 1 says done but braid 0002 is not Done/);
  // Read offline, a braid not Done on the record may be Done by a merged PR: a row that says done isn't judged.
  assert.deepEqual(planNotes(plan("done"), doneMap(stored), false), []);
  // r2v7: a row the PM drops without braid drop.
  assert.match(planNotes(plan("dropped"), doneMap(stored)).join("\n"), /row 1 says dropped but braid 0002 is not Dropped: .*braid drop 0002 --why/);
  // jzu6 (0187/A): read offline, a braid not Done may be Done by its merged PR, which braid drop would refuse: no advice to drop it.
  assert.deepEqual(planNotes(plan("dropped"), doneMap(stored), false), []);
  assert.deepEqual(planNotes(plan("dropped"), new Map([["0002", "dropped"]]), false), []);
});

test("braid check warns, offline, on a brief stored Done of a started item the record has no Done for", () => {
  const r = story();
  const file = join(r.root, "braids", "0002-story", "brief.md");
  writeFileSync(file, `---\nid: '0002'\ntitle: "T 0002"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  const warnings = () => checkBraids(r.root, { record: true, related: false }).warnings.filter((w: string) => w.includes("0002"));
  // An item from before the record (no started event): not judged.
  assert.deepEqual(warnings(), []);
  life.recordEvent(r.root, "0002", { kind: "started", at: AT, thread: null, branch: "braid/0002-story" });
  assert.match(warnings().join("\n"), /status Done, but the record on braid-requests has no Done for 0002: if its PR merged, braid edit 0002 --status Done records it; .*braid drop 0002 --why/);
  life.recordDone(r.root, "0002", 7);
  assert.deepEqual(warnings(), []);
});
test("braid check --plan refuses a queued braid that is Done only on the record, its stored status still Working", () => {
  const r = story();
  const path = resolve(r.root, loadBraids(r.root)[0].folder, "brief.md");
  writeFileSync(path, readFileSync(path, "utf8").replace(/^status: .*$/m, "status: Working"));
  assert.equal(loadBraids(r.root)[0].brief.status, "Working");
  const file = join(r.root, "..", "plan.md");
  writeFileSync(file, "---\nprogramme: demo\ntitle: P\ngoal: g\nstate: running\nrows:\n  - P1 | 0002 | A | planned\nqueue:\n  - 0002\n---\n");
  const check = () => spawnSync(process.execPath, [CLI, "check", "--plan", file], { cwd: r.root, encoding: "utf8" });
  const before = check();
  assert.equal(before.status, 0, `a Working braid the record does not carry as Done stays in the line: ${before.stderr}`);
  life.recordDone(r.root, "0002", 7);
  const after = check();
  assert.deepEqual([after.status, /queue: braid 0002 is Done: the line holds Planned and started braids only/.test(after.stderr)], [2, true], after.stderr);
});

test("braid strand new on a braid the record reads Done warns and names braid edit --status Planned (l9nz)", () => {
  const r = story();
  assert.doesNotMatch(newStrand(r.root, ["0002", "First", "--no-fetch"]), /warning/);
  life.recordDone(r.root, "0002", 7);
  assert.match(newStrand(r.root, ["0002", "Second", "--no-fetch"]), /warning: braid 0002 reads Done on the record.*braid edit 0002 --status Planned/);
});
