import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, ok, repo, src, startCommand } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// 0085/C: what `braid clean --yes` can't remove (a finished item's worktree with work in it) is one request for the user per project,
// key `cleanup`, kept up to date by each run. The temp repository has its own request record (a branch of its bare origin), never the real one.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { closeRequest, loadRecord, loadRequests, openRequest }: any = await load("../../dist/braids/requests.js");
const { folderSize, human, scrub, localPrefixes, contextOf, raceForTest, syncCleanupRequest }: any = await load("../../dist/braids/cleanup-request.js");
const { recordReview }: any = await load("../../dist/braids/reviews.js");

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

/** Braid 0001 with A and B started and merged on GitHub; the braid branch is merged into main. */
async function finished() {
  const r = repo();
  for (const l of ["A", "B"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
  return { ...r, prs, a: join(r.wt, "proj", "0001-A"), b: join(r.wt, "proj", "0001-B") };
}

const cleanups = (root: string): any[] => loadRecord(root).requests.filter((q: any) => q.key === "cleanup");
const open = (root: string): any[] => cleanups(root).filter((q: any) => q.state === "open");

test("a dry run says what it would ask and opens nothing; --yes opens one request for the user listing the folder, its size and why", async () => {
  const { root, env, prs, a } = await finished();
  writeFileSync(join(a, "scratch.txt"), "x".repeat(2048));
  const dry = await cleanCommand(root, [], src(prs), env);
  assert.match(dry, /skip 0001\/A: .*its worktree has uncommitted changes or untracked files \(would ask you\)/);
  assert.match(dry, /would open the cleanup request: 1 folder only you can settle\n/);
  assert.doesNotMatch(dry, /\d (B|KB|MB|GB)/, "no size is measured unless asked");
  assert.deepEqual(cleanups(root), []);

  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  const [q, ...rest] = open(root);
  assert.equal(rest.length, 0);
  assert.equal(q.kind, "action");
  assert.equal(q.id, "0001");
  assert.equal(q.to, undefined, "to the user");
  assert.equal(q.by, undefined);
  assert.match(q.context, /^- 0001-A \(0001\/A\): its worktree has uncommitted changes or untracked files$/m);
  assert.doesNotMatch(q.context, /\[|in all/, "no size without --sizes");
  // The record branch is public: no absolute path, no temp root, no user or host name.
  assert.doesNotMatch(q.context, /[A-Za-z]:[\\/]|(^|[\s(])\/[\w.-]+\//);
  assert.ok(!q.context.includes(dirname(root)) && !q.context.includes(tmpdir()), q.context);
  assert.equal(scrub("cannot (C:\\Users\\me\\wt\\x) or /home/me/wt/z: busy"), "cannot (x) or z: busy");
  // A home folder with a space, in the other letter case and with the other slash, leaves no fragment.
  const home = "C:\\Users\\John Smith";
  assert.equal(scrub("fatal: 'C:\\Users\\John Smith\\wt\\x' is locked", [home]), "fatal: '<path>' is locked");
  assert.equal(scrub("fatal: c:/users/john smith/wt/x failed", [home]), "fatal: wt/x failed");
  assert.equal(scrub("in /Users/Jane Doe/work/proj/sub: busy", ["/Users/Jane Doe"]), "in work/proj/sub: busy");
  assert.match(out, /\(asked you: [a-z]+-[a-z]+-[a-z0-9]+\)/);
  assert.match(out, /cleanup request \S+ opened: 1 folder only you can settle/);
  assert.ok(existsSync(a), "nothing the user hasn't acted on is removed");
  // The finished item's other worktree (clean) went as before.
  assert.equal(existsSync(join(root, "..", "wt", "proj", "0001-B")), false);
});

test("--sizes measures the kept folders once and shows them in the output and the request; the list stays the same with or without them", async () => {
  const { root, env, prs, a } = await finished();
  writeFileSync(join(a, "scratch.txt"), "x".repeat(2048));
  const dry = await cleanCommand(root, ["--sizes"], src(prs), env);
  assert.match(dry, /would open the cleanup request: 1 folder only you can settle, [\d.]+ (B|KB|MB)\n/);
  await cleanCommand(root, ["--yes", "--sizes"], src(prs), env);
  const [q] = open(root);
  assert.match(q.context, /\(([\d.]+ (B|KB|MB)) in all\)/);
  assert.match(q.context, /^- 0001-A \(0001\/A\) \[[\d.]+ (B|KB|MB)\]: its worktree has uncommitted changes or untracked files$/m);
  const again = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(again, /cleanup request \S+ unchanged/, "the same list, sizes aside");
});

test("a second clean opens no second request, a changed list updates it, an empty list closes it", async () => {
  const { root, env, prs, a, b } = await finished();
  writeFileSync(join(a, "scratch.txt"), "x");
  await cleanCommand(root, ["--yes"], src(prs), env);
  const first = open(root)[0];
  const again = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(again, /cleanup request \S+ unchanged/);
  assert.deepEqual(open(root).map((q: any) => q.code), [first.code]);
  assert.equal(cleanups(root).length, 1, "no second record");
  // A file written in the folder changes its size, not the list.
  writeFileSync(join(a, "more.txt"), "y".repeat(5000));
  await cleanCommand(root, ["--yes"], src(prs), env);
  assert.deepEqual(open(root).map((q: any) => q.code), [first.code]);

  // B (it was removed above) can't be dirty; a second kept folder: B's worktree back, with work.
  git(root, "worktree", "add", "-q", "-b", "braid/0001/B-second-one", b, "HEAD");
  writeFileSync(join(b, "work.txt"), "z");
  const changed = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(changed, /cleanup request \S+ updated: 2 folders/);
  assert.equal(open(root).length, 1);
  assert.equal(open(root)[0].code, first.code, "updated in place: the same request");
  assert.match(open(root)[0].context, /0001-B/);

  rmSync(join(a, "scratch.txt"));
  rmSync(join(a, "more.txt"));
  rmSync(join(b, "work.txt"));
  const clear = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(clear, /cleanup request \S+ closed \(nothing left to clean\)/);
  assert.deepEqual(open(root), []);
  const last = cleanups(root).at(-1);
  assert.equal(last.state, "withdrawn");
  assert.equal(last.events.at(-1).text, "nothing left to clean");
  assert.equal(existsSync(a), false);
});

test("a coordinator's open question, decision and handover on the item stay open beside the cleanup request, before and after it changes", async () => {
  const { root, env, prs, a } = await finished();
  const at = new Date().toISOString();
  const mine = (kind: string, id: string, extra: object = {}) => openRequest(root, { id, kind, text: `a ${kind}`, context: "c", at, thread: "coordinator-1", ...extra });
  const q1 = mine("question", "0001");
  const q2 = mine("decision", "0001/A");
  const review = mine("review", "0001", { pr: 6, head: "a".repeat(40) });
  writeFileSync(join(a, "scratch.txt"), "x");
  await cleanCommand(root, ["--yes"], src(prs), env);
  writeFileSync(join(a, "other.txt"), "x");
  rmSync(join(a, "scratch.txt"));
  await cleanCommand(root, ["--yes"], src(prs), env);
  const still = loadRequests(root).filter((q: any) => q.state === "open" && q.key !== "cleanup").map((q: any) => q.code).sort();
  assert.deepEqual(still, [q1.code, q2.code, review.code].sort());
  assert.equal(open(root).length, 1);
  // A new coordinator question or handover on the item later doesn't withdraw the cleanup request either.
  mine("question", "0001");
  mine("review", "0001", { pr: 6, head: "b".repeat(40) });
  assert.equal(open(root).length, 1);
});

test("what passes by itself asks nothing: a running thread, an unfinished item, a checkout named in the run", async () => {
  const { root, env, prs, a } = await finished();
  const running = { threadId: "w", status: "running", title: "t", worktreePath: a };
  const t3 = (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? ok([running]) : { status: 1, stdout: "", stderr: "x" });
  writeFileSync(join(a, "scratch.txt"), "x");
  const out = await cleanCommand(root, ["--yes"], { ...src(prs), t3 }, env);
  assert.match(out, /skip 0001\/A: .*running thread w uses the checkout/);
  assert.doesNotMatch(out, /asked you/);
  assert.deepEqual(cleanups(root), []);
});

test("a run with a number sees only part of the list and leaves the request alone", async () => {
  const { root, env, prs, a } = await finished();
  writeFileSync(join(a, "scratch.txt"), "x");
  await cleanCommand(root, ["--yes"], src(prs), env);
  const code = open(root)[0].code;
  rmSync(join(a, "scratch.txt"));
  await cleanCommand(root, ["0001/B", "--yes"], src(prs), env);
  assert.deepEqual(open(root).map((q: any) => q.code), [code]);
});

test("sizes: a folder's size counts its files, not links; human-readable", () => {
  assert.equal(human(0), "0 B");
  assert.equal(human(1536), "1.5 KB");
  assert.equal(human(5 * 1024 ** 3), "5.0 GB");
  const dir = join(dirname(repo().root), "size");
  mkdirSync(join(dir, "sub"), { recursive: true });
  writeFileSync(join(dir, "a"), "1234");
  writeFileSync(join(dir, "sub", "b"), "123456");
  assert.equal(folderSize(dir), 10);
  assert.equal(folderSize(join(dir, "missing")), 0);
});

test("clean's output names a removed folder once, also when the record reaches it through a link", async () => {
  const { root, env, prs, wt } = await finished();
  const link = join(dirname(root), "link");
  symlinkSync(join(wt, "proj"), link, "junction");
  const via = join(link, "0001-B");
  recordReview(root, "0001/B", "worker-thread-1", undefined, { folder: via, branch: "braid/0001/B-second-one" }, "worker");
  useStore([{ id: "worker-thread-1", folder: via, parent: "coord" }]);
  const t3 = (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? ok([]) : ok({ thread: { status: "completed", relationshipToParent: "subagent", worktreePath: via, branch: "braid/0001/B-second-one" } }));
  const out = await cleanCommand(root, ["--yes"], { ...src(prs), t3 }, env);
  assert.match(out, /removed 0001\/B: worker thread worker-thread-1: checkout /);
  assert.doesNotMatch(out, /skip 0001\/B/);
  assert.match(out, /^removed 0001\/B: branch braid\/0001\/B-second-one/m, "the thread's line named the worktree, so the branch's line names none");
  // Besides its Done recorded on braid-requests (0174/A).
  assert.equal(out.split("\n").filter((l) => l.includes("0001/B") && !l.startsWith("recorded ")).length, 2, `the thread's line, then the branch's:\n${out}`);
});

test("an empty list withdraws every open cleanup request, also with no live braid left", async () => {
  const { root, env, prs } = await finished();
  const at = new Date().toISOString();
  const left = (id: string) => openRequest(root, { id, kind: "action", text: "Clean up", context: "c", key: "cleanup", at, thread: null });
  const one = left("0001");
  const other = left("0099");
  const question = openRequest(root, { id: "0001", kind: "question", text: "q", context: "c", at, thread: "coordinator-1" });
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /cleanup request \S+ closed \(nothing left to clean\)/);
  assert.deepEqual(open(root), []);
  assert.deepEqual(cleanups(root).map((q: any) => [q.code, q.state]).sort(), [[one.code, "withdrawn"], [other.code, "withdrawn"]].sort());
  assert.deepEqual(loadRequests(root).map((q: any) => q.code), [question.code], "a coordinator's question stays");

  // No braid at all: nothing to open on, but an open request is still withdrawn.
  const again = left("0099");
  git(root, "rm", "-q", "-r", "braids");
  git(root, "commit", "-q", "-m", "no braids");
  for (const b of git(root, "branch", "--list", "braid/*", "--format=%(refname:short)").split("\n").filter((x) => x !== "")) {
    git(root, "branch", "-D", b);
  }
  git(root, "push", "-q", "origin", "main");
  git(root, "push", "-q", "origin", "--delete", "braid/0001-alpha");
  git(root, "fetch", "-q", "--prune", "origin");
  const bare = await cleanCommand(root, ["--yes"], src([]), env);
  assert.match(bare, /closed \(nothing left to clean\)/, bare);
  assert.equal(open(root).length, 0);
  assert.ok(cleanups(root).some((q: any) => q.code === again.code && q.state === "withdrawn"));
});

/** Braids on main beside 0001: the same brief shape as the fixture's. */
function addBraids(root: string, ...braids: [string, string][]) {
  for (const [n, status] of braids) {
    mkdirSync(join(root, "braids", `${n}-other`), { recursive: true });
    writeFileSync(join(root, "braids", `${n}-other`, "brief.md"), `---
id: '${n}'
title: "T ${n}"
status: ${status}
labels: []
dependencies: []
---

## Goal

x
`);
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "more braids");
  git(root, "push", "-q", "origin", "main");
}

test("the request opens on the newest kept folder's braid, not on an unrelated newer braid", async () => {
  const { root, env, prs, a } = await finished();
  addBraids(root, ["0003", "In Progress"]);
  writeFileSync(join(a, "scratch.txt"), "x");
  await cleanCommand(root, ["--yes"], src(prs), env);
  assert.deepEqual(open(root).map((q: any) => q.id), ["0001"]);
  assert.deepEqual(loadRequests(root).filter((q: any) => q.id === "0003"), [], "the unrelated braid shows no request");
});

test("with no kept folder of a braid, the request opens on the newest Done braid, never a running one; with no Done braid, none opens and clean says why", async () => {
  const { root, env, prs, wt } = await finished();
  addBraids(root, ["0002", "Done"], ["0003", "In Progress"]);
  const t3 = join(wt, "proj", "t3-scratch");
  git(root, "worktree", "add", "-q", "--detach", t3, "HEAD");
  writeFileSync(join(t3, "scratch.txt"), "x");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /cleanup request \S+ opened/, out);
  assert.deepEqual(open(root).map((q: any) => q.id), ["0002"]);
  assert.deepEqual(loadRequests(root).filter((q: any) => q.id === "0003"), []);

  // The open request stays on its item; with it withdrawn and no Done braid left, nothing opens.
  git(root, "rm", "-q", "-r", "braids/0002-other");
  git(root, "commit", "-q", "-m", "drop 0002");
  git(root, "push", "-q", "origin", "main");
  const refreshed = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(refreshed, /cleanup request \S+ unchanged/, "an open request is kept up to date, whatever braids there are (0159/C)");
  git(root, "worktree", "add", "-q", "--detach", `${t3}-2`, "HEAD");
  writeFileSync(join(`${t3}-2`, "scratch.txt"), "x");
  assert.match(await cleanCommand(root, ["--yes"], src(prs), env), /cleanup request \S+ updated: \d folders/);
  assert.match(open(root)[0].context, /t3-scratch-2/);
  assert.deepEqual(open(root).map((q: any) => q.id), ["0002"], "an open request stays on its item");
  closeRequest(root, "0002", undefined, { state: "withdrawn", who: "board", text: "x" });
  const none = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(none, /no cleanup request opened: .*no Done braid/, none);
  assert.deepEqual(open(root), []);
  git(root, "worktree", "remove", "--force", `${t3}-2`);
  git(root, "worktree", "remove", "--force", t3);
});

test("scrub leaves no fragment of a path (0158)", () => {
  const home = "C:\\Users\\John";
  // A prefix inside a longer folder name is not a match: the whole path goes.
  for (const text of ["in C:\\Users\\John Smithson\\x: busy", "in C:\\Users\\Johnson\\x: busy"]) {
    const out = scrub(text, [home]);
    assert.ok(!/John|Smith|son|Users/.test(out), out);
    assert.match(out, /: busy$/);
  }
  assert.equal(scrub("at C:\\Users\\John\\wt\\x now", [home]), "at wt\\x now");
  assert.equal(scrub("at c:\\users\\JOHN\\wt now", [home]), "at wt now");
  // Quoted paths with spaces go whole, in each quote.
  for (const q of ["'", '"', "`"]) {
    const out = scrub(`fatal: ${q}D:\\My Stuff\\Secret Dir\\proj${q} is locked`);
    assert.equal(out, `fatal: ${q}<path>${q} is locked`);
  }
  // Unquoted paths with spaces outside any known prefix.
  const spaced = scrub("cannot remove D:\\Work Files\\Big Client\\proj\\sub: busy");
  assert.equal(spaced, "cannot remove <path>: busy");
  assert.ok(!/Work|Client|Big/.test(scrub("cannot remove D:\\Work Files\\proj\\sub failed")));
  assert.equal(scrub("in /home/ann lee/code/proj/sub: busy", ["/home/ann lee"]), "in code/proj/sub: busy");
  // A word after a space may be a name, so an unquoted private path goes to a clear sentence end (0159/C).
  assert.equal(scrub("in /home/ann lee: busy"), "in <path>: busy");
  assert.equal(scrub("in '/home/ann lee': busy"), "in '<path>': busy");
  assert.equal(scrub("in /home/ann lee: busy", ["/home/ann lee"]), "in <path>: busy");
  assert.equal(scrub("C:\\Users\\ann lee failed"), "<path>");
  assert.equal(scrub("C:\\Users\\Ann Marie Lee failed"), "<path>");
  // A URL is no path.
  assert.equal(scrub("fetch https://github.com/a/b.git failed"), "fetch https://github.com/a/b.git failed");
  assert.ok(!/ann|lee/.test(scrub("in '/home/ann lee/code/proj': busy")));
  // UNC, ~ and POSIX paths.
  assert.equal(scrub("on \\\\fileserver\\share\\a\\b\\c: busy"), "on c: busy");
  assert.ok(!/fileserver|share/.test(scrub("on \\\\fileserver\\share: busy")));
  assert.equal(scrub("in ~/work/proj/sub: busy"), "in sub: busy");
  assert.ok(!/ann/.test(scrub("in ~/ann: busy")));
  assert.equal(scrub("in /var/lib/x/y: busy"), "in /var/lib/x/y: busy");
  // Text that holds no path stays as it is.
  assert.equal(scrub("it has 3/4 left and can't be removed"), "it has 3/4 left and can't be removed");
});

test("braid clean <id> --yes cleans only that item: another finished item's worktree stays, and the project's cleanup request is left alone", async () => {
  const { root, env, prs, a, b } = await finished();
  writeFileSync(join(a, "scratch.txt"), "x");
  const out = await cleanCommand(root, ["0001/B", "--yes"], src(prs), env);
  assert.match(out, /removed 0001\/B/);
  assert.doesNotMatch(out, /0001-A|cleanup request/, "nothing is said of the other item");
  assert.ok(existsSync(a), "the other item's worktree is not looked at");
  assert.equal(existsSync(b), false);
  assert.deepEqual(open(root), []);
});

test("scrub leaves routes and slash commands, and drops paths under machine roots (0158)", () => {
  for (const text of [
    "Should GET /apples/grapes return 404 for an unknown id?",
    "See /api/v1/apples/grapes for details",
    "Run /clear now?",
    "GET /users/42 and/or 3/4 of https://example.com/home/ann/x",
  ]) {
    assert.equal(scrub(text), text);
  }
  const roots = ["/home/", "/Users/", "/root/", "/mnt/c/Users/", "/media/", "/Volumes/", "/tmp/", "/var/folders/", "/private/var/", "/run/user/", "/c/Users/", "/z/"];
  for (const root of roots) {
    const out = scrub(`fatal: ${root}annlee/wt is locked`);
    assert.ok(!out.includes("annlee/") && !out.includes(root), out);
    assert.match(out, /^fatal: (wt is locked|<path>)$/);
  }
  for (const path of ["C:\\Users\\annlee", "C:/Users/annlee", "/c/Users/annlee", "\\\\annlee\\share", "//annlee/share/x", "~/annlee", "file:///home/annlee"]) {
    assert.ok(!scrub(`at ${path}: busy`).includes("annlee"), scrub(`at ${path}: busy`));
  }
});

test("scrub with the prefixes the real caller builds keeps no piece of a user name (0158)", () => {
  // A worktree directly in the home folder: the folders' parents include the folder that holds the home folders.
  const home = homedir();
  const prefixes = localPrefixes(join(home, "repo"), [join(home, "wt")]);
  assert.ok(prefixes.includes(dirname(home)));
  const sibling = join(dirname(home), "Zed Qworp", "x");
  for (const path of [sibling, sibling.replace(/\\/g, "/")]) {
    const text = contextOf([{ path: join(home, "wt"), why: `cannot lock ${path}` }], prefixes);
    assert.ok(!/Zed|Qworp/.test(text), text);
    assert.match(text, /cannot lock <path>/);
  }
});

test("scrub catches a private path after a colon or a host, and all of a drive or share path (0158)", () => {
  for (const text of [
    "buildbox:/home/annlee/repo.git",
    "error:/home/annlee/wt",
    "file://localhost/home/annlee/wt",
    "annlee@buildbox:/home/annlee/wt",
    "cannot open C:\\Program Files (x86)\\Acme Corp\\x",
    "cannot open C:\\Users\\Smith, John\\x",
    "cannot open C:\\Users\\J. Smith\\x",
    "cannot open 'C:\\Users\\O'Brien\\x' now",
    "cannot open \\\\srv\\homes\\annlee",
  ]) {
    for (const prefixes of [[], ["C:\\Users\\Smith", "C:\\Users"]]) {
      const out = scrub(text, prefixes);
      assert.ok(!/annlee\/?(wt|$)|Acme|Corp|x86|John|Smith|Brien/.test(out), `${text} -> ${out}`);
    }
  }
  assert.equal(scrub("(C:\\a b\\c) then stop"), "(<path>) then stop");
});

test("a request closed between the read and the write is opened again, not reported as updated (0159/C, vwss)", async () => {
  const { root, env, prs, a, b } = await finished();
  writeFileSync(join(a, "one.txt"), "x");
  await cleanCommand(root, ["--yes"], src(prs), env);
  const [first] = open(root);
  git(root, "worktree", "add", "-q", "-B", "braid/0001/B-second-one", b, "HEAD");
  writeFileSync(join(b, "two.txt"), "x");
  raceForTest(() => closeRequest(root, first.id, undefined, { state: "withdrawn", who: "board", text: "closed meanwhile" }));
  try {
    const out = await cleanCommand(root, ["--yes"], src(prs), env);
    assert.match(out, /cleanup request \S+ opened: 2 folders/, out);
  } finally {
    raceForTest(undefined);
  }
  const [now, ...none] = open(root);
  assert.equal(none.length, 0);
  assert.notEqual(now.code, first.code);
  assert.match(now.context, /0001-B/);
});

test("a request on a running braid that holds no kept folder moves to the kept folders' braid (0159/C, py2b)", async () => {
  const { root, env, prs, a } = await finished();
  addBraids(root, ["0003", "In Progress"]);
  // What an older build left: the request on an unrelated running braid.
  openRequest(root, { id: "0003", kind: "action", text: "Clean up", context: "c", key: "cleanup", at: "2026-01-01T00:00:00.000Z", thread: null });
  writeFileSync(join(a, "notes.md"), "x");
  assert.match(await cleanCommand(root, [], src(prs), env), /would move the cleanup request/);
  assert.deepEqual(open(root).map((q: any) => q.id), ["0003"], "a dry run writes nothing");
  const out = await cleanCommand(root, ["--yes"], src(prs), env);
  assert.match(out, /cleanup request \S+ moved to 0001: 1 folder/, out);
  assert.deepEqual(open(root).map((q: any) => q.id), ["0001"]);
  assert.match(cleanups(root).find((q: any) => q.id === "0003").events.at(-1).text, /^replaced by /);
  assert.match(await cleanCommand(root, ["--yes"], src(prs), env), /cleanup request \S+ unchanged/);
});

test("the same list is the same folders, items and reasons, sizes aside; past the cut only their number counts (0159/C, py2b)", async () => {
  const { root } = await finished();
  const need = (name: string, why: string) => ({ path: join(root, "..", name), why, item: "0001/A" });
  assert.equal(syncCleanupRequest(root, [need("a", "one")], "0001", false).did, "opened");
  assert.equal(syncCleanupRequest(root, [{ ...need("a", "one"), size: 5 }], "0001", false).did, "kept");
  assert.equal(syncCleanupRequest(root, [need("a", "two")], "0001", false).did, "updated");
  const many = (n: number) => Array.from({ length: n }, (_, i) => need(`folder-${i}`, "x".repeat(100)));
  assert.equal(syncCleanupRequest(root, many(200), "0001", false).did, "updated");
  assert.match(open(root)[0].context, /- … and \d+ more/);
  assert.equal(syncCleanupRequest(root, many(200), "0001", false).did, "kept");
  assert.equal(syncCleanupRequest(root, many(201), "0001", false).did, "updated");
});

// The exact inputs of the leftovers from the live check of 0158 (names and hosts made up).
test("the host of a file:// URL goes before a drive path too; words stay only past a clear end (0159/C, koyl)", () => {
  assert.equal(scrub("open file://workstation/C:/Users/John/x now"), "open file:///<path>");
  assert.equal(scrub("open file://workstation/srv/share now"), "open file:///srv/share now");
  assert.equal(scrub("Should I delete D:\\work\\proj\\sub? It is old."), "Should I delete sub? It is old.");
  assert.equal(scrub("cannot lock D:\\work\\proj\\sub: it is busy"), "cannot lock sub: it is busy");
});

test("a spaced path under a private root leaves no surname or folder name, and a bare host: goes (0159/C, xp60)", () => {
  assert.equal(scrub("/mnt/c/Users/John Smith/x"), "<path>");
  for (const text of [
    "cannot lock /mnt/c/Users/John Smith/x now",
    "is /Users/John Smith failed",
    "is /home/J. Smith/x locked",
    "see /home/Smith, John/x",
    "rm /mnt/data/Big Client",
    "cd ~/Big Client now",
    "buildbox:/home/annlee/repo.git",
    "buildbox:C:\\Users\\John\\x",
    "annlee@buildbox:C:\\Users\\John\\x",
  ]) {
    const out = scrub(text);
    assert.ok(!/John|Smith|Big|Client|buildbox|annlee/.test(out), `${text} -> ${out}`);
  }
  assert.equal(scrub("buildbox:/home/annlee/repo.git"), "<host>:repo.git");
  // Routes, slash commands and URLs after a path are never taken for more of it.
  for (const rest of ["/clear", "then GET /api/users", "(/api/users)", "url=/api/users", "[/clear]", "see https://example.com/a/b"]) {
    const kept = rest.slice(rest.search(/[([]?\/|url=|https/));
    assert.ok(scrub(`open /tmp/a/b ${rest}`).endsWith(kept), scrub(`open /tmp/a/b ${rest}`));
  }
});

test("no word, punctuation or character inside a folder or user name leaves a part of it (0159/C, review)", () => {
  for (const text of [
    "D:\\Big File Client\\x: busy",
    "\\\\srv01\\share\\Big File Client\\x is locked",
    "C:\\work\\Acme Now Ltd\\secret\\x",
    "D:\\Clients\\Bank of America: busy",
    "C:\\Users\\Jane\\Mergers and Acquisitions failed",
    "C:\\Users\\Clifford Still failed",
    "C:\\Users\\Lisa See",
    "D:\\Work\\Acme, Inc. Files\\x: busy",
    "D:\\Clients\\Smith, John Paul\\x",
    "D:\\a\\Acme; Sons Ltd\\x",
    "D:\\work\\Smith + Jones\\proj\\sub",
    "C:\\Users\\ann\\OneDrive \u2013 Contoso Ltd\\Documents\\x",
    "C:\\Users\\John Smith -old backup\\x",
  ]) {
    for (const t of [text, text.replace(/^[A-Z]:|^\\\\srv01\\share/, "/mnt/d").replace(/\\/g, "/")]) {
      const out = scrub(t);
      assert.ok(!/File|Client|Now|Ltd|America|Acquisitions|Still|See|Inc|John|Paul|Sons|Jones|Contoso|backup|Smith|srv01/.test(out), `${t} -> ${out}`);
    }
  }
});

test("a known prefix is left alone only inside a route or an http URL (0159/C, ifsi)", () => {
  for (const prefixes of [["/home"], ["/Users"], ["/home/annlee"]]) {
    for (const text of ["GET /api/home/settings return 404…", "GET /api/Users/settings return 404", "GET /api/home/annlee/x and /clear", "see url=/v1/item/home/annlee", "fetch https://example.com/home/annlee/x failed"]) {
      assert.equal(scrub(text, prefixes), text);
    }
  }
  for (const text of ["ssh://buildbox/home/annlee/repo.git", "vscode://file/home/annlee/x", "cc -I/home/annlee/inc", "--dir=/home/annlee/x", "file:///home/annlee/wt is locked"]) {
    for (const prefixes of [["/home/annlee"], ["/home"]]) {
      assert.ok(!scrub(text, prefixes).includes("annlee"), `${text} -> ${scrub(text, prefixes)}`);
    }
  }
  assert.ok(!scrub("cc -IC:\\Users\\john\\inc", ["C:\\Users\\john"]).includes("john"));
  assert.equal(scrub("in /home/annlee/wt: busy", ["/home"]), "in wt: busy");
  // A known folder in a private path, with punctuation after it, leaves no tail.
  assert.ok(!/Inc/.test(scrub("in /home/annlee/Acme, Inc/x", ["/home/annlee/Acme"])));
});

test("a request closed during the write with no braid to put a new one on opens none (0159/C)", async () => {
  const { root } = await finished();
  const need = (why: string) => ({ path: join(root, "..", "a"), why, item: null });
  assert.equal(syncCleanupRequest(root, [need("one")], "0001", false).did, "opened");
  raceForTest(() => closeRequest(root, open(root)[0].id, undefined, { state: "withdrawn", who: "board", text: "x" }));
  try {
    assert.equal(syncCleanupRequest(root, [need("two")], "", false).did, "no braid");
  } finally {
    raceForTest(undefined);
  }
  assert.deepEqual(open(root), []);
});
