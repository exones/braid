// 0097/D: a refresh with its steps and a page request start no synchronous git, gh or t3, the log says each minute how long the board's
// event loop was held, and thread reads come under a cap (zqfe, d1zk).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { after, mock, test } from "node:test";
import { git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const gitio: any = await load("../../dist/braids/gitio.js");
const board: any = await load("../../dist/commands/board.js");
const feedMod: any = await load("../../dist/board/feed.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Snoozes: any = await load("../../dist/braids/snoozes.js");
const Handoffs: any = await load("../../dist/braids/handoffs.js");
const { snoozeTeller }: any = await load("../../dist/board/snoozetell.js");
const { repoHandoffs }: any = await load("../../dist/board/valve.js");
const { failureReader }: any = await load("../../dist/board/failure.js");
const { askNext, readT3, sureOf, t3For }: any = await load("../../dist/board/t3.js");
const { combine, projectInfo }: any = await load("../../dist/board/combined.js");
const { snoozeAction }: any = await load("../../dist/commands/snooze.js");
const { holdBraid }: any = await load("../../dist/braids/holds.js");
const { demoBraids }: any = await load("../../dist/board/demo.js");
const { logLoopDelay }: any = await load("../../dist/board/loop-delay.js");

const ASKER = "22222222-aaaa-4bbb-8ccc-333333333333";
const ok = (data: unknown) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });

test("a refresh with its steps and a page request start no synchronous git, gh or t3", async () => {
  const w = world();
  const now = new Date("2026-12-21T10:00:00.000Z");
  const { code } = Rec.openRequest(w.root, { id: "0002", kind: "question", text: "Ship it?", at: "2026-12-21T09:00:00.000Z", thread: ASKER });
  Snoozes.writeSnooze(w.root, code, "2026-12-22T10:00:00.000Z", now.toISOString(), "board");
  // A hand-off on the record branch (0193/A), which the size valve reads too.
  Handoffs.sendHandoff(w.root, { number: "0002", moment: "after-A", thread: null, text: "Next: B.", at: new Date("2026-12-21T09:00:00.000Z") });
  // A hand-off on the braid's own branch, which the size valve looks for.
  git(w.worker, "checkout", "-q", "-B", "braid/0001-alpha", "origin/braid/0001-alpha");
  mkdirSync(join(w.worker, "braids/0001-alpha/handoffs"), { recursive: true });
  writeFileSync(join(w.worker, "braids/0001-alpha/handoffs/2026-12-20T10-00Z.md"), "# hand-off\n");
  writeFileSync(join(w.worker, "braids/0001-alpha/brief.md"), "---\nid: '0001'\ntitle: \"T 0001\"\nstatus: In Progress\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nnow\n");
  git(w.worker, "add", "-A");
  // Dated after the root's own copy of the branch: of two commits in one second the local one is read (`winners`, src/braids/branches.ts).
  process.env["GIT_COMMITTER_DATE"] = "2030-01-01T00:00:00Z";
  git(w.worker, "commit", "-q", "-m", "docs: hand-off");
  delete process.env["GIT_COMMITTER_DATE"];
  git(w.worker, "push", "-q", "origin", "braid/0001-alpha");
  git(w.root, "fetch", "-q", "origin");
  const web = join(scratch, "web-loop");
  mkdirSync(web, { recursive: true });
  writeFileSync(join(web, "index.html"), "<p>board</p>");

  const blocking: string[] = [];
  const runners: string[] = [];
  const spied = (name: string, run: (root: string, args: readonly string[]) => unknown) => (root: string, args: readonly string[]) => {
    runners.push(name);
    const out = run(root, args);
    if (typeof (out as { then?: unknown })?.then !== "function") {
      blocking.push(`${name} ${args.join(" ")}`);
    }
    return out;
  };
  const sent: string[] = [];
  const t3 = spied("t3", (_root, args) => {
    if (args[1] === "send") {
      sent.push(args[2] ?? "");
    }
    return Promise.resolve(ok(args[1] === "list" ? [] : {}));
  });
  const gh = spied("gh", (root, args) => Promise.resolve(w.opts.gh(root, args)));
  const src = board.repoSources(w.root, gh, t3);
  const started = await board.startBoardWith(src, web, 600_000);
  after(() => started.close());
  for (const name of ["spawnSync", "execFileSync", "execSync"]) {
    const original = (childProcess as any)[name];
    mock.method(childProcess as any, name, (...args: any[]) => {
      blocking.push(`${name} ${String(args[0])}`);
      return original(...args);
    });
  }
  syncBuiltinESMExports();
  gitio.spyOnGit((args: readonly string[], sync?: boolean) => {
    runners.push("git");
    if (sync === true) {
      blocking.push(`git ${args.join(" ")}`);
    }
  });
  try {
    const good = await feedMod.readSnapshot(src, true);
    assert.equal(good.ok, true, String(good.error));
    const warnings: string[] = [];
    await snoozeTeller(t3)({ root: w.root, good }, new Date("2026-12-21T11:00:00.000Z"), (l: string) => void warnings.push(l));
    assert.deepEqual([sent, warnings], [[ASKER], []], "the snooze message went out and was recorded");
    assert.equal(await repoHandoffs.coordinator(w.root, "0001"), "2026-12-20T10-00Z.md");
    assert.equal(await repoHandoffs.coordinator(w.root, "0002"), "2026-12-21T090000Z-after-A.md");
    const page = await fetch(started.url);
    assert.deepEqual([page.status, await page.text()], [200, "<p>board</p>"]);
    assert.equal((await fetch(`${started.url}none.js`)).status, 404);
  } finally {
    gitio.spyOnGit(undefined);
    mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.deepEqual([...new Set(runners)].sort(), ["gh", "git", "t3"], "the spies saw each kind of process");
  assert.deepEqual(blocking, [], "nothing blocked");
});

/** A project with a snoozed question whose snooze the board now records as told, slowly: the first push takes 4 s. Resolves once that write holds the record's lock. */
async function tellingSlowly() {
  const w = world();
  const { code, handle } = Rec.openRequest(w.root, { id: "0002", kind: "question", text: "Ship it?", at: "2026-12-21T09:00:00.000Z", thread: ASKER });
  Snoozes.writeSnooze(w.root, code, "2099-12-22T10:00:00.000Z", "2026-12-21T10:00:00.000Z", "board");
  const hook = join(w.root, ".git", "hooks", "pre-push");
  mkdirSync(join(w.root, ".git", "hooks"), { recursive: true });
  writeFileSync(hook, '#!/bin/sh\nif mkdir "$0.once" 2>/dev/null; then sleep 4; fi\n');
  chmodSync(hook, 0o755);
  const warnings: string[] = [];
  const good = { board: { questions: [{ code }] }, t3: { status: { state: "ok" }, states: new Map() }, sig: { plans: [] } };
  const told = snoozeTeller(() => Promise.resolve(ok({})))({ root: w.root, good }, new Date("2026-12-21T11:00:00.000Z"), (l: string) => void warnings.push(l));
  while (!existsSync(`${hook}.once`)) {
    await new Promise((done) => setTimeout(done, 20));
  }
  assert.ok(existsSync(join(w.root, ".braid", "requests.lock")), "the write under way holds the lock");
  const events = () => Snoozes.loadSnoozes(w.root).files.get(code).events.map((e: any) => e.by);
  return { root: w.root, handle, told, warnings, events };
}

test("a snooze pressed while the board records an earlier one as told waits without holding the event loop, and both are recorded", async () => {
  const s = await tellingSlowly();
  let longest = 0;
  let last = performance.now();
  const beat = setInterval(() => {
    longest = Math.max(longest, performance.now() - last);
    last = performance.now();
  }, 20);
  try {
    const out = await snoozeAction(s.root)({ handle: s.handle, lift: true });
    assert.deepEqual([out.ok, out.until], [true, null]);
    await s.told;
  } finally {
    clearInterval(beat);
  }
  assert.deepEqual([s.warnings, s.events()], [[], ["user", "board", "user"]]);
  assert.ok(longest < 2000, `the loop was held ${Math.round(longest)} ms`);
});

test("a write that waits for the record's lock on the board's own thread gets it while the board records a snooze as told", async () => {
  const s = await tellingSlowly();
  // As the Hold action does: a synchronous write (0097/E makes these asynchronous).
  assert.equal(holdBraid(s.root, "0001", { words: "wait", who: "user", waitsFor: null, thread: "", at: new Date("2026-12-21T11:00:00.000Z") }).done, "recorded");
  await s.told;
  assert.deepEqual([s.warnings, s.events()], [[], ["user", "board"]]);
});

test("20 newly failed threads are shown at most 6 at a time", async () => {
  let running = 0;
  let most = 0;
  let shows = 0;
  const read = failureReader(async () => {
    shows++;
    most = Math.max(most, ++running);
    await new Promise((done) => setTimeout(done, 5));
    running--;
    return ok({ thread: { status: "failed" }, messages: [], error: "Request timed out" });
  }, ".");
  // A card names one thread per item: 20 braids whose coordinators failed.
  const ids = Array.from({ length: 20 }, (_, i) => `f${i}`);
  const braids = ids.map((_, i) => ({ ...demoBraids().find((b: any) => b.number === "0004"), number: String(i + 1).padStart(4, "0"), strands: [] }));
  const t3 = {
    status: { state: "ok" },
    threads: new Map(),
    idle: new Map(),
    idleCoordinators: new Map(ids.map((id, i) => [braids[i]!.number, { id, link: null, provider: null, model: null }])),
    states: new Map(ids.map((id) => [id, "failed"])),
  };
  assert.equal((await read(t3, braids)).size, 20);
  assert.equal(shows, 20);
  assert.ok(most > 1 && most <= 6, `${most} at once`);
});

/** A `t3` whose list is empty, and which has only the threads of `known`. */
function t3Of(known: ReadonlySet<string>, refuse = (id: string) => ({ status: 1, stdout: "", stderr: `Thread ${id} is no longer available. Refresh the thread list.\n` })) {
  const shown: string[] = [];
  const run = (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    const id = args[2] ?? "";
    shown.push(id);
    return Promise.resolve(known.has(id) ? ok({ thread: { threadId: id, status: "running", worktreePath: null } }) : refuse(id));
  };
  return { run, shown };
}
const record = (thread: string, minute: number, role: string) => ({ id: "0001/A", thread, role, at: new Date(Date.UTC(2026, 11, 20, 10, minute)).toISOString() });

test("a thread T3 says it doesn't have is asked about once in three reads, whatever its role; after a new record, again", async () => {
  const w = world();
  const { run, shown } = t3Of(new Set());
  const reviews = [record("gone-review", 1, "review"), record("gone-worker", 2, "worker"), record("gone-sprinter", 3, "sprinter")];
  const read = (minute: number, list = reviews) => readT3(w.root, { run, agents: join(scratch, "no-agents"), project: w.root, reviews: list, now: new Date(Date.UTC(2026, 11, 21, 10, minute)), firstShows: 12 });
  for (const minute of [0, 1, 2]) {
    assert.equal((await read(minute)).status.state, "ok");
  }
  assert.deepEqual([...shown].sort(), ["gone-review", "gone-sprinter", "gone-worker"]);
  shown.length = 0;
  await read(3, [{ ...reviews[0]!, at: new Date(Date.UTC(2026, 11, 21, 10, 2, 30)).toISOString() }, ...reviews.slice(1)]);
  assert.deepEqual(shown, ["gone-review"]);
});

test("a thread T3 couldn't read is no missing thread: it is asked about again", async () => {
  const w = world();
  const { run, shown } = t3Of(new Set(), () => ({ status: 1, stdout: "", stderr: "T3 is not running" }));
  for (const minute of [0, 1]) {
    await readT3(w.root, { run, agents: join(scratch, "no-agents"), project: w.root, reviews: [record("unsure", 1, "review")], now: new Date(Date.UTC(2026, 11, 21, 10, minute)) });
  }
  assert.deepEqual(shown, ["unsure", "unsure"]);
});

test("a board's first read shows 12 records, the newest first, and names the others unread; the next reads show them. A command shows all at once", async () => {
  const w = world();
  const names = (p: string) => Array.from({ length: 30 }, (_, i) => `${p}${i}`);
  const readOf = (p: string, firstShows?: number) => {
    const { run, shown } = t3Of(new Set(names(p)));
    const reviews = names(p).map((id, i) => record(id, i, "review"));
    let minute = 0;
    return { shown, read: () => readT3(w.root, { run, agents: join(scratch, "no-agents"), project: w.root, reviews, now: new Date(Date.UTC(2026, 11, 21, 10, minute++)), ...(firstShows === undefined ? {} : { firstShows }) }) };
  };
  const spread = readOf("s", 12);
  const first = await spread.read();
  assert.deepEqual([...spread.shown].sort(), names("s").slice(18).sort());
  assert.deepEqual([...first.unread].sort(), names("s").slice(0, 18).sort(), "unknown, not gone");
  await spread.read();
  const third = await spread.read();
  assert.deepEqual([...new Set(spread.shown)].sort(), names("s").sort());
  assert.equal(third.unread, undefined);
  // What runs of the braid isn't known until each of its threads was asked about.
  assert.deepEqual([...first.unasked], ["0001"]);
  assert.deepEqual([t3For(first, "0001").status.state, t3For(first, "0002").status.state, third.unasked], ["unavailable", "ok", undefined]);
  const wanted = readOf("n", 12);
  askNext(w.root, "0001");
  assert.equal((await wanted.read()).unasked, undefined, "a hold or a pause waits for this braid: all of its threads at once");
  assert.equal(wanted.shown.length, 30);
  const all = readOf("c");
  await all.read();
  assert.equal(all.shown.length, 30);
});

test("a partial read says which threads T3 refused beside the ones not asked about yet, and only T3's own 'no such thread' is remembered", async () => {
  const w = world();
  const names = Array.from({ length: 14 }, (_, i) => `p${i}`);
  const { run, shown } = t3Of(new Set(names.slice(0, 13)), () => ({ status: 1, stdout: "", stderr: "The calling thread was not found" }));
  const reviews = names.map((id, i) => record(id, i, "review"));
  const read = (minute: number) => readT3(w.root, { run, agents: join(scratch, "no-agents"), project: w.root, reviews, now: new Date(Date.UTC(2026, 11, 21, 10, minute)), firstShows: 12 });
  const first = await read(0);
  assert.deepEqual([first.unanswered, [...first.unasked], [...first.unread].sort()], [["p13"], ["0001"], ["p0", "p1", "p13"]]);
  const second = await read(1);
  assert.deepEqual([second.unanswered, second.unasked], [["p13"], undefined]);
  assert.equal(shown.filter((id) => id === "p13").length, 2, "a refusal is no answer: it is asked about again");
});

/** A board's reads of one project whose T3 answers for a thread as `says` does at the time. */
function boardReads(says: (id: string) => object, reviews: () => object[], more: object = { firstShows: 12 }) {
  const w = world();
  const shown: string[] = [];
  const run = (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    shown.push(args[2] ?? "");
    return Promise.resolve(says(args[2] ?? ""));
  };
  const read = async (minute: number, o: object = more) => {
    shown.length = 0;
    return readT3(w.root, { run, agents: join(scratch, "no-agents"), project: w.root, reviews: reviews(), now: new Date(Date.UTC(2026, 11, 21, 10, minute)), ...o });
  };
  return { root: w.root, shown, read };
}
const RUNS = ok({ thread: { status: "running", worktreePath: null } });
const NONE = { status: 1, stdout: "", stderr: "Thread x is no longer available. Refresh the thread list.\n" };
const REFUSED = { status: 1, stdout: "", stderr: "T3 is not running" };

test("a thread T3 didn't have, recorded again and then refused, is asked about at the next read: an old 'no such thread' never stands for the new record", async () => {
  let says: object = NONE;
  let list = [record("again", 1, "review")];
  const b = boardReads(() => says, () => list);
  await b.read(0);
  list = [{ ...list[0]!, at: new Date(Date.UTC(2026, 11, 21, 10, 0, 30)).toISOString() }];
  says = REFUSED;
  assert.deepEqual((await b.read(1)).unanswered, ["again"]);
  says = RUNS;
  const third = await b.read(2);
  assert.deepEqual([[...b.shown], third.threads.get("0001/A")?.map((t: any) => t.id)], [["again"], ["again"]]);
});

test("a board's read names the braids it left a thread out of for a remembered 'no such thread'; asked by a step that stops or releases one, the next reads ask T3 again, for five minutes", async () => {
  let says: object = NONE;
  const list = [record("r-review", 1, "review"), { ...record("r-sprinter", 2, "sprinter"), id: "0002" }, { ...record("r-other", 3, "review"), id: "0003/A" }];
  const b = boardReads(() => says, () => list);
  assert.equal((await b.read(0)).remembered, undefined, "T3 said so in this read");
  says = RUNS;
  const second = await b.read(1);
  assert.deepEqual([[...second.remembered].sort(), [...b.shown], second.unasked, second.threads.size], [["0001", "0002", "0003"], [], undefined, 0], "the cards go by the memory");
  assert.deepEqual([sureOf(second, b.root, "0009"), sureOf(second, b.root, "0001"), sureOf(second, b.root, "0002")], [true, false, false]);
  const third = await b.read(2);
  assert.deepEqual([[...b.shown].sort(), [...third.remembered]], [["r-review", "r-sprinter"], ["0003"]], "only the braids named are asked about");
  assert.deepEqual([third.threads.get("0001/A")?.map((t: any) => t.id), third.coordinators.get("0002")?.id], [["r-review"], "r-sprinter"]);
  assert.ok(sureOf(third, b.root, "0001") && sureOf(third, b.root, "0002"));
  says = NONE;
  await b.read(3);
  assert.notEqual((await b.read(6)).remembered?.has("0001"), true, "still asked: a Go pressed some refreshes later isn't refused again");
  assert.deepEqual([...(await b.read(7)).remembered].sort(), ["0001", "0002", "0003"], "then the memory serves the cards again");
});

test("a braid a hold waits for has its missing threads asked about again, not those seen finished", async () => {
  let gone: object = NONE;
  const DONE = ok({ thread: { status: "completed", worktreePath: null } });
  const old = Array.from({ length: 10 }, (_, i) => record(`f-done${i}`, i, "review"));
  const b = boardReads((id) => (id === "f-gone" ? gone : DONE), () => [...old, record("f-gone", 20, "worker")]);
  await b.read(0);
  assert.equal(b.shown.length, 11);
  assert.equal(sureOf(await b.read(1), b.root, "0001"), false);
  gone = RUNS;
  for (const minute of [2, 3]) {
    const read = await b.read(minute);
    assert.deepEqual([[...b.shown], sureOf(read, b.root, "0001")], [["f-gone"], true], `minute ${minute}`);
  }
});

test("every read but the board's asks T3 again about a thread it said it doesn't have", async () => {
  let says: object = NONE;
  const list = [record("c-review", 1, "review"), { ...record("c-sprinter", 2, "sprinter"), id: "0002" }];
  const b = boardReads(() => says, () => list);
  await b.read(0);
  says = RUNS;
  const command = await b.read(1, {});
  assert.deepEqual([[...b.shown].sort(), command.remembered, command.threads.get("0001/A")?.length, command.coordinators.has("0002")], [["c-review", "c-sprinter"], undefined, 1, true]);
});

const idle = (_root: string, args: readonly string[]) => Promise.resolve(ok(args[1] === "list" ? [] : {}));

test("an answer asked for again is not turned into JSON again, says what the board says now, and a refresh replaces it", async () => {
  const w = world();
  const web = join(scratch, "web-json");
  mkdirSync(web, { recursive: true });
  writeFileSync(join(web, "index.html"), "<p>board</p>");
  const src = board.repoSources(w.root, w.opts.gh, idle);
  const started = await board.startBoardWith(() => [{ name: "one", src }], web, 600_000);
  after(() => started.close());
  const original = JSON.stringify;
  let written = 0;
  const get = async (path: string): Promise<{ body: any; written: number }> => {
    written = 0;
    const r = await fetch(`${started.url}${path}`, { headers: { "x-braid-token": started.token } });
    const text = await r.text();
    assert.equal(r.status, 200, text);
    return { body: JSON.parse(text), written };
  };
  // The pages don't wait for a first read (0097/E): measured once it has ended.
  for (let i = 0; i < 400 && (await get("api/all")).body.projects[0].readAt === null; i += 1) {
    await new Promise((done) => setTimeout(done, 25));
  }
  mock.method(JSON, "stringify", (...args: any[]) => {
    const text = (original as any)(...args);
    written += typeof text === "string" ? text.length : 0;
    return text;
  });
  try {
    const again = await get("api/all");
    const size = original(again.body).length;
    assert.ok(size > 1000 && again.written < size / 10, `${again.written} of ${size} characters written again`);
    const listed = await get("api/projects");
    assert.ok(listed.written < original(listed.body).length / 10, `${listed.written} characters written again`);
    // The same facts as the plain functions give from the same board, whatever was kept.
    const one = await get("api/board?project=one");
    const held = [{ name: "one", repo: src.repo, board: one.body, readAt: Date.parse(one.body.readAt), failure: null, problems: [] }];
    const plain = (v: unknown) => JSON.parse(original(v));
    const { ageMs, ...info } = again.body.projects[0];
    const { ageMs: _now, ...expected } = plain(projectInfo(held[0]));
    assert.ok(Number.isInteger(ageMs) && ageMs >= 0);
    assert.deepEqual(info, expected);
    assert.deepEqual(listed.body.projects[0].counts, expected.counts);
    const { projects: _p, ...rest } = again.body;
    const { projects: _q, ...want } = plain(combine(held, false));
    // The programmes of `/api/board` are tagged already; tagging them again changes nothing.
    assert.deepEqual(rest, { ...want, t3SignIn: null, outgoing: [] });
    // The age is of the answer, not of the kept entry.
    await new Promise((done) => setTimeout(done, 30));
    assert.ok((await get("api/projects")).body.projects[0].ageMs > ageMs);
    // Another choice of projects is another answer.
    assert.deepEqual((await get("api/all?projects=gone")).body.braids, []);
    assert.deepEqual((await get("api/all?projects=one,gone")).body.missing, ["gone"]);
    const file = join(w.root, "braids/0002-story/brief.md");
    writeFileSync(file, fs.readFileSync(file, "utf8").replace("T 0002", "Renamed"));
    git(w.root, "branch", "-D", "-r", "origin/braid/0002-story");
    const fresh = await get("api/all?fresh=1");
    assert.equal(fresh.body.braids.find((b: any) => b.id === "0002").title, "Renamed");
  } finally {
    mock.restoreAll();
  }
});

test("one read of the board reads .braid/resumed.json at most twice per programme, however many cards ask whether it is held", async () => {
  const w = world();
  const dir = join(mkdtempSync(join(scratch, "pm-")), "pm");
  git(w.root, "worktree", "add", "-q", "-b", "pm/p", dir, "origin/main");
  mkdirSync(join(dir, "pm"), { recursive: true });
  writeFileSync(join(dir, "pm", "p.md"), ["---", "programme: p", "title: P", "goal: g", `thread: ${ASKER}`, "state: held", "rows:", "  - P1 | 0001 | One | running", "  - P2 | 0002 | Two | running", "---", ""].join("\n"));
  git(dir, "add", "pm/p.md");
  git(dir, "commit", "-q", "-m", "plan");
  git(dir, "push", "-q", "-u", "origin", "pm/p");
  const src = board.repoSources(w.root, w.opts.gh, idle);
  let reads = 0;
  const original = fs.readFileSync as any;
  mock.method(fs as any, "readFileSync", (...args: any[]) => {
    reads += String(args[0]).endsWith("resumed.json") ? 1 : 0;
    return original(...args);
  });
  syncBuiltinESMExports();
  try {
    const good = await feedMod.readSnapshot(src, true);
    assert.equal(good.ok, true, String(good.error));
    assert.deepEqual(good.board.programmes.map((p: any) => p.slug), ["p"]);
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.ok(reads >= 1 && reads <= 2, `${reads} reads`);
});

test("the log line: once a minute, with the p99 and the longest delay of that minute, which a blocking step raises", async () => {
  mock.timers.enable({ apis: ["setInterval"] });
  const lines: string[] = [];
  const stop = logLoopDelay((line: string) => void lines.push(line), () => new Date("2026-12-22T10:00:00.000Z"));
  // The delays are the process's real ones; only the minute is mocked.
  const turn = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const maxOf = (line: string | undefined): number => Number(/^braid board: 2026-12-22T10:00:00\.000Z event loop delay: p99 \d+ ms, max (\d+) ms\n$/.exec(line ?? "")?.[1]);
  try {
    await turn(100);
    const until = Date.now() + 700;
    while (Date.now() < until);
    await turn(100);
    mock.timers.tick(59_999);
    assert.deepEqual(lines, []);
    mock.timers.tick(1);
    assert.equal(lines.length, 1);
    assert.ok(maxOf(lines[0]) >= 600, lines[0]);
    // The next minute starts from nothing.
    await turn(100);
    mock.timers.tick(60_000);
    assert.equal(lines.length, 2);
    assert.ok(maxOf(lines[1]) < maxOf(lines[0]), lines.join(""));
  } finally {
    stop();
    mock.timers.reset();
  }
  assert.equal(lines.length, 2);
});
