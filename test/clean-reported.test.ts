import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { cleanCommand, git, gone, load, ok, repo, src } from "./support/start-fixtures.ts";
import { useStore, type StoredThread } from "./support/t3-store.ts";

// 0088/V: the folder of a reviewer or a PM's checker goes once it has reported, also while its item runs, when nothing in it is unsaved or missing on
// origin. Temporary repositories with a scratch origin that has pull requests' refs, faked GitHub and T3, a synthetic T3 database.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview, loadReviews, reviewsFile }: any = await load("../../dist/braids/reviews.js");
const { spyOnGit }: any = await load("../../dist/braids/gitio.js");
const { reviews }: any = await load("../../dist/t3/reported.js");
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const file = ["-c", "protocol.file.allow=always"];
const pr = (n: number, branch: string, state = "OPEN") => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state, headRefName: branch, statusCheckRollup: [], ...(state === "MERGED" ? { mergedAt: "2026-11-14T00:00:00Z" } : {}) });
const REVIEWER = "👀 proj 0001/B review: T 0001/B, a title T3 cut o...";
const CHECKER = "🧭 proj pm check: 0001 T 0001";
const DONE: Partial<StoredThread> = { parent: "coord", results: [["completed", "delivered"]] };

/** Braid 0001 runs; strand B's PR #6 is open and its head is only on `refs/pull/6/head` of origin, as after a squash or a deleted branch. */
function world() {
  const r = repo();
  const home = join(r.wt, "proj");
  mkdirSync(home, { recursive: true });
  /** A commit on `parent` that no ref names. */
  const commit = (parent: string, text: string): string => git(r.root, ...who, "commit-tree", `${parent}^{tree}`, "-p", parent, "-m", text);
  const push = (sha: string, n: number): string => git(r.root, "push", "-q", "origin", `${sha}:refs/pull/${n}/head`);
  const head = commit("origin/main", "the PR's head");
  push(head, 6);
  const add = (name: string, at = head): string => {
    const path = join(home, `t3-${name}`);
    git(r.root, "worktree", "add", "-q", "--detach", path, at);
    return path;
  };
  const store = (...threads: StoredThread[]): string => useStore([{ id: "coord", folder: r.root }, ...threads]);
  const clean = (...args: string[]): Promise<string> => cleanCommand(r.root, args, src([pr(6, "braid/0001/B-second-one")]), r.env);
  return { ...r, home, head, commit, push, add, store, clean };
}
const record = (root: string, thread: string, folder: string, role = "review", id = "0001/B") => recordReview(root, id, thread, undefined, { folder, branch: null }, role);
const lineOf = (out: string, folder: string): string => out.replaceAll("\\", "/").split("\n").find((l) => l.toLowerCase().includes(`${folder.replaceAll("\\", "/").toLowerCase()}`)) ?? "";

interface Case {
  readonly over?: Partial<StoredThread>;
  readonly more?: (id: string, folder: string) => StoredThread[];
  /** Makes the folder's own state; its commit when not the PR's head. */
  readonly at?: (w: ReturnType<typeof world>) => string;
  readonly make?: (folder: string, w: ReturnType<typeof world>) => void;
  readonly why: RegExp;
}
/** Each keeps the folder of a reviewer that is otherwise like the one that goes. */
const KEPT: Record<string, Case> = {
  running: { over: { run: "running" }, why: /goes on \(its run is running\)/ },
  waiting: { over: { run: "waiting" }, why: /its run is waiting/ },
  background: { over: { tasks: [{ taskId: "t" }] }, why: /pending background task/ },
  subruns: { more: (id, folder) => [{ id: `${id}-sub`, folder: `${folder}-sub`, parent: id, run: "running" }], why: /its subagent subruns-sub: its run is running/ },
  failed: { over: { run: "failed" }, why: /its last run is failed, not completed/ },
  interrupted: { over: { run: "interrupted" }, why: /its last run is interrupted/ },
  cancelled: { over: { run: "cancelled" }, why: /its last run is cancelled/ },
  taskfailed: { over: { results: [["completed", "delivered"], ["failed", "delivered"]] }, why: /its result is not known to have reached/ },
  undelivered: { over: { results: [["completed", "pending"]] }, why: /its result is not known to have reached/ },
  disposed: { over: { results: [["completed", "disposed"]] }, why: /its result is not known to have reached/ },
  stateless: { over: { results: [["completed", null]] }, why: /its result is not known to have reached/ },
  noresult: { over: { results: [] }, why: /doesn't say what became of its result/ },
  again: { over: { requested: "2026-12-23T02:00:00.000Z" }, why: /it ran again after its report/ },
  // Asked for while the reviewer still ran, so before its report ended, and run after it.
  queued: { over: { requested: "2026-12-23T00:30:00.000Z", ended: "2026-12-23T01:30:00.000Z" }, why: /it ran again after its report/ },
  // The later message's own result is on its way: the newest one counts.
  queuedowed: { over: { requested: "2026-12-23T00:30:00.000Z", ended: "2026-12-23T01:30:00.000Z", results: [["completed", "delivered"], ["completed", "pending", "2026-12-23T01:30:01.000Z"]] }, why: /its result is not known to have reached/ },
  // The other thread is archived and at rest, so only its record speaks for it.
  named: { more: (_id, folder) => [{ id: "other", folder, parent: "coord", archived: true }], make: (f, w) => record(w.root, "other", f, "worker", "0001/C"), why: /it is the checkout of worker thread other of 0001\/C/ },
  notown: { make: (f, w) => recordReview(w.root, "0001/B", "notown", undefined, { kept: { folder: f, why: "somebody else works there" } }, "review"), why: /it isn't its own: somebody else works there/ },
  person: { more: (_id, folder) => [{ id: "someone", folder }], why: /as the checkout of thread someone/ },
  parents: { over: { parent: "old" }, more: (_id, folder) => [{ id: "old", folder, archived: true }], why: /its parent thread old has the same checkout/ },
  changed: { make: (f) => appendFileSync(join(f, "BRAID.md"), "x"), why: /uncommitted changes or untracked files/ },
  untracked: { make: (f) => writeFileSync(join(f, "notes.md"), "x"), why: /uncommitted changes or untracked files/ },
  stashed: {
    at: (w) => {
      const own = w.commit(w.head, "its own");
      w.push(own, 8);
      return own;
    },
    make: (f) => {
      appendFileSync(join(f, "BRAID.md"), "x");
      git(f, ...who, "stash", "-q");
    },
    why: /a stash was made on a commit it has been on/,
  },
  unpushed: { at: (w) => w.commit(w.head, "beside every PR"), why: /is on no branch of origin, nor at or behind a pull request's head/ },
  itembranch: { make: (f) => git(f, "switch", "-q", "-c", "braid/0001/B-second-one"), why: /braid\/0001\/B-second-one|isn't finished/ },
};

test("braid clean <id> of a running item: its reported reviewer's folder goes, the worker's and every reviewer's in doubt stay; the records stay (0088/V)", async () => {
  const w = world();
  const good = w.add("good");
  const worker = w.add("worker");
  record(w.root, "good", good);
  record(w.root, "worker", worker, "worker");
  const threads: StoredThread[] = [{ id: "good", folder: good, ...DONE }, { id: "worker", folder: worker, ...DONE, title: REVIEWER }];
  const folders = new Map<string, string>();
  for (const [id, c] of Object.entries(KEPT)) {
    const folder = w.add(id, c.at?.(w));
    c.make?.(folder, w);
    record(w.root, id, folder);
    threads.push({ id, folder, ...DONE, ...c.over }, ...(c.more?.(id, folder) ?? []));
    folders.set(id, folder);
  }
  w.store(...threads);
  const dry = await w.clean("0001/B");
  assert.match(lineOf(dry, good), /^would remove 0001\/B: review thread good: checkout .* \(it has reported/, dry);
  assert.ok(existsSync(good));
  const records = loadReviews(w.root).length;
  for (const args of [["0001/B", "--yes"], ["0001", "--yes"], ["--yes"]]) {
    const out = await w.clean(...args);
    assert.equal(existsSync(good), false, out);
    assert.deepEqual([...folders].filter(([, f]) => !existsSync(f)).map(([id]) => id), [], out);
    assert.ok(existsSync(worker), out);
    for (const [id, folder] of folders) {
      assert.match(lineOf(out, folder), KEPT[id]?.why as RegExp, `${args.join(" ")}: ${id}\n${out}`);
      assert.match(lineOf(dry, folder), KEPT[id]?.why as RegExp, `dry: ${id}\n${dry}`);
    }
    assert.doesNotMatch(out, /^removed .*(worker|sub)/m);
  }
  assert.equal(loadReviews(w.root).length, records, "the board still shows the reviewers");
  // Once the item is merged the record of the folder that is gone goes too.
  const merged = await cleanCommand(w.root, ["0001/B", "--yes"], src([pr(6, "braid/0001/B-second-one", "MERGED")]), w.env);
  assert.match(merged, /dropped the record of 0001\/B: review thread good: its checkout .* was already gone/);
});

test("the whole-project clean: reviewers and checkers without a record go by their titles, recorded and programme ones by the record; the same doubts keep them (0088/V)", async () => {
  const w = world();
  const threads: StoredThread[] = [];
  const goes: string[] = [];
  const put = (id: string, over: Partial<StoredThread> = {}): string => {
    const folder = w.add(id);
    threads.push({ id, folder, ...DONE, ...over });
    return folder;
  };
  goes.push(put("titled", { title: REVIEWER }), put("oldname", { title: "👀 former 0002 review: x" }), put("checker", { title: CHECKER }), put("acked", { title: REVIEWER, results: [["interrupted", "disposed"], ["completed", "acknowledged"]] }));
  goes.push(put("recorded"), put("programme"), put("nofolder"));
  // Its parent wrote to it while it ran, and has the answer to that too.
  goes.push(put("answered", { title: REVIEWER, requested: "2026-12-23T00:30:00.000Z", ended: "2026-12-23T01:30:00.000Z", results: [["completed", "delivered"], ["completed", "delivered", "2026-12-23T01:30:01.000Z"]] }));
  record(w.root, "recorded", goes[4] as string);
  record(w.root, "programme", goes[5] as string, "review", "pm/plan");
  // `braid review pm/<slug>` records no folder.
  recordReview(w.root, "pm/other", "nofolder", undefined, null, "review");
  const other = Object.entries({
    worker: "💻 proj 0001/B worker: T", research: "🧪 proj 0001/B research: T", coordinator: "🧠 proj 0001 coordinator: T", sprinter: "🏃 proj 0001 sprinter: T",
    bare: "proj 0001/B review: T", pm: "🧭 proj pm: the plan", nonumber: "🧭 proj pm check: PR 335", words: "please look at 👀 proj 0001/B review: T", none: "",
  }).map(([id, title]) => put(id, { title }));
  // A title counts only for a subagent, and a record of another role wins over it.
  const top = put("top", { title: REVIEWER });
  delete threads.at(-1)?.parent;
  const fork = put("fork", { title: REVIEWER, rel: "fork" });
  const asWorker = put("asworker", { title: REVIEWER });
  record(w.root, "asworker", asWorker, "worker");
  const kept = new Map<string, string>();
  for (const [id, c] of Object.entries(KEPT)) {
    const folder = w.add(`k-${id}`, c.at?.(w));
    c.make?.(folder, w);
    threads.push({ id, folder, title: REVIEWER, ...DONE, ...c.over }, ...(c.more?.(id, folder) ?? []));
    kept.set(id, folder);
  }
  w.store(...threads);
  const dry = await w.clean();
  const out = await w.clean("--yes");
  for (const f of goes) {
    assert.match(lineOf(dry, f), /^would remove .*it has reported, its commit is on origin/, dry);
    assert.match(lineOf(out, f), /^removed .*it has reported/, out);
    assert.equal(existsSync(f), false, out);
  }
  for (const f of [...other, top, fork, asWorker]) {
    assert.match(lineOf(out, f), /^keep /, out);
    assert.ok(existsSync(f), out);
  }
  for (const [id, f] of kept) {
    assert.match(lineOf(out, f), KEPT[id]?.why as RegExp, `${id}\n${out}`);
    assert.ok(existsSync(f), id);
  }
  assert.equal(existsSync(w.root), true);
});

test("braid clean <number> and <id> take the reported checkers whose title names exactly that item, recorded for a programme or not, and no other checker (0088/I)", async () => {
  const title = (rest: string) => `🧭 proj pm check: ${rest}`;
  const all: Record<string, { title: string; over?: Partial<StoredThread>; record?: [role: string, id: string] }> = {
    // Of the braid.
    plain: { title: title("0001 The first") },
    programme: { title: title("0001 The first"), record: ["review", "pm/plan"] },
    // Of its strand B, so of the braid's run too.
    strand: { title: title("0001/B Its second") },
    // None of them is the item's alone.
    other: { title: title("0002 Another") },
    otherprog: { title: title("0002 Another"), record: ["review", "pm/plan"] },
    several: { title: title("0001 and 0002 together") },
    severalprog: { title: title("0001 and 0002 together"), record: ["review", "pm/plan"] },
    withstrand: { title: title("0001 after 0001/B") },
    cut: { title: title("0001 and 00...") },
    none: { title: title("PR 335, a fix") },
    longer: { title: title("00012 T") },
    reviewer: { title: REVIEWER },
    // Reported is asked as of a reviewer.
    running: { title: title("0001 The first"), over: { run: "running" } },
    unheard: { title: title("0001 The first"), over: { results: [["completed", "pending"]] } },
    // A record of an item wins over the title.
    ofother: { title: title("0001 The first"), record: ["review", "0002"] },
    asworker: { title: title("0001 The first"), record: ["worker", "pm/plan"] },
  };
  const stays = Object.keys(all).filter((id) => !["plain", "programme", "strand"].includes(id));
  for (const [args, state, goes] of [
    [["0001", "--yes"], "OPEN", ["plain", "programme", "strand"]],
    [["0001/B", "--yes"], "OPEN", ["strand"]],
    // A merged item's recorded children go by their own rule; its checkers by this one.
    [["0001/B", "--yes"], "MERGED", ["strand"]],
  ] as const) {
    const w = world();
    const at = Object.fromEntries(Object.keys(all).map((id) => [id, w.add(id)])) as Record<string, string>;
    for (const [id, { record: r }] of Object.entries(all)) {
      if (r !== undefined) {
        record(w.root, id, at[id] as string, ...r);
      }
    }
    w.store(...Object.entries(all).map(([id, c]) => ({ id, folder: at[id] as string, title: c.title, ...DONE, ...c.over })));
    const prs = src([pr(6, "braid/0001/B-second-one", state)]);
    const dry = await cleanCommand(w.root, args.slice(0, 1), prs, w.env);
    const out = await cleanCommand(w.root, [...args], prs, w.env);
    assert.deepEqual(Object.keys(all).filter((id) => !existsSync(at[id] as string)), goes, out);
    for (const id of goes) {
      const item = id === "strand" ? "0001/B" : "0001";
      assert.ok(lineOf(dry, at[id] as string).startsWith(`would remove ${item}: checker thread ${id}: checkout `), dry);
      assert.ok(lineOf(out, at[id] as string).startsWith(`removed ${item}: checker thread ${id}: checkout `), out);
    }
    if (args[0] === "0001") {
      assert.match(lineOf(out, at["running"] as string), /^keep 0001: checker thread running: .*its run is running/);
      assert.match(lineOf(out, at["unheard"] as string), /^keep 0001: checker thread unheard: .*its result is not known to have reached/);
    }
    for (const id of stays.filter((s) => !["running", "unheard"].includes(s))) {
      assert.equal(lineOf(out, at[id] as string), "", `${id} isn't the item's\n${out}`);
    }
  }
});

test("a commit no branch of origin holds counts when it is at or behind a pull request's head; beside one, or when that can't be told, the folder stays (0088/V)", async () => {
  const w = world();
  const behind = w.commit("origin/main", "first of the PR");
  w.push(w.commit(behind, "second of the PR"), 7);
  const beside = w.commit(behind, "never pushed");
  const folders = { at: w.add("at"), behind: w.add("behind", behind), beside: w.add("beside", beside) };
  w.store(...Object.entries(folders).map(([id, folder]) => ({ id, folder, title: REVIEWER, ...DONE })));
  const calls: string[] = [];
  spyOnGit((args: readonly string[]) => void (args[0] === "ls-remote" && args.includes("refs/pull/*/head") && calls.push(args.join(" "))));
  const dry = await w.clean().finally(() => spyOnGit(undefined));
  assert.equal(calls.length, 1, "origin is read once per run");
  assert.match(lineOf(dry, folders.at), /^would remove /, dry);
  assert.match(lineOf(dry, folders.behind), /^would remove /, dry);
  assert.match(lineOf(dry, folders.beside), /^keep .*is on no branch of origin, nor at or behind a pull request's head/, dry);
  // A pull request pushed from elsewhere, its head not in this repository: `beside` may be behind it.
  const elsewhere = join(dirname(w.root), "elsewhere");
  git(dirname(w.root), "clone", "-q", join(dirname(w.root), "remote.git"), elsewhere);
  git(elsewhere, ...who, "commit", "-q", "--allow-empty", "-m", "theirs");
  git(elsewhere, "push", "-q", "origin", "HEAD:refs/pull/9/head");
  const unsure = await w.clean("--yes");
  assert.match(lineOf(unsure, folders.beside), /^keep .*1 of origin's heads are not in this repository, so it can't be told/, unsure);
  assert.ok(existsSync(folders.beside) && !existsSync(folders.at) && !existsSync(folders.behind), unsure);
});

test("a branch of origin that is gone there doesn't count, though the local copy of it is still here (0088/V)", async () => {
  const w = world();
  const sha = w.commit("origin/main", "on a branch");
  git(w.root, "push", "-q", "origin", `${sha}:refs/heads/topic`);
  const folder = w.add("topic", sha);
  w.store({ id: "topic", folder, title: REVIEWER, ...DONE });
  assert.match(lineOf(await w.clean(), folder), /^would remove /);
  git(join(dirname(w.root), "remote.git"), "update-ref", "-d", "refs/heads/topic");
  git(w.root, "update-ref", "refs/remotes/origin/topic", sha);
  const out = await w.clean("--yes");
  assert.match(lineOf(out, folder), /^keep .*is on no branch of origin/, out);
  assert.ok(existsSync(folder));
});

test("origin, T3, its database or braid's record unreadable: every folder stays (0088/V)", async () => {
  const w = world();
  const folder = w.add("one");
  const titled = w.add("two");
  record(w.root, "one", folder);
  const threads: StoredThread[] = [{ id: "one", folder, ...DONE }, { id: "two", folder: titled, title: REVIEWER, ...DONE }];
  const stay = async (what: string, run: (args: string[]) => Promise<string>, why: RegExp | null): Promise<void> => {
    for (const args of [["0001/B", "--yes"], ["--yes"]]) {
      const out = await run(args);
      assert.ok(existsSync(folder) && existsSync(titled), `${what}\n${out}`);
      if (why !== null) {
        assert.match(lineOf(out, folder), why, `${what}\n${out}`);
      }
    }
  };
  const usual = (args: string[]) => w.clean(...args);
  const url = git(w.root, "remote", "get-url", "origin");
  w.store(...threads);
  git(w.root, "remote", "set-url", "origin", join(w.wt, "none.git"));
  await stay("origin", usual, /origin can't be read/);
  git(w.root, "remote", "set-url", "origin", url);
  await stay("T3", (args) => cleanCommand(w.root, args, { ...src([pr(6, "braid/0001/B-second-one")]), t3: () => Promise.resolve({ status: 1, stdout: "", stderr: "down" }) }, w.env), /T3 could not be read/);
  const db = new DatabaseSync(w.store(...threads));
  db.exec("ALTER TABLE orchestration_v2_projection_subagents RENAME COLUMN child_thread_id TO child");
  db.close();
  await stay("a changed layout", usual, /whether it has reported can't be told \(T3's table .* has no column child_thread_id\)/);
  process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite");
  await stay("no database", usual, null);
  w.store(...threads);
  writeFileSync(reviewsFile(w.root), "[{");
  await stay("the record", usual, null);
  // The control: with all of them back, both go.
  writeFileSync(reviewsFile(w.root), "[]");
  record(w.root, "one", folder);
  const out = await w.clean("--yes");
  assert.ok(!existsSync(folder) && !existsSync(titled), out);
});

test("a reviewer that starts again, or ran again, between the check and the removal keeps its folder (0088/V)", async () => {
  for (const [sql, why] of [
    ["UPDATE orchestration_v2_projection_runs SET status = 'running' WHERE thread_id = 'one'", /its run is running/],
    ["UPDATE orchestration_v2_projection_runs SET completed_at = '2026-12-24T00:00:00.000Z' WHERE thread_id = 'one'", /it ran again after its report/],
  ] as const) {
    const w = world();
    const folder = w.add("one");
    record(w.root, "one", folder);
    const store = w.store({ id: "one", folder, ...DONE });
    let done = false;
    spyOnGit((args: readonly string[]) => {
      // The first check has passed by the time origin is read.
      if (!done && args[0] === "ls-remote" && args.includes("refs/pull/*/head")) {
        done = true;
        const db = new DatabaseSync(store);
        db.exec(sql);
        db.close();
      }
    });
    const out = await w.clean("0001/B", "--yes").finally(() => spyOnGit(undefined));
    assert.ok(done && existsSync(folder), out);
    assert.match(lineOf(out, folder), why, out);
  }
});

test("what T3 itself says keeps a folder its database calls free: the thread not at rest or not answered for, another one running there, a live list that names it or can't be read (0088/V)", async () => {
  const w = world();
  const recorded = ["queued", "silent", "guested", "free"];
  const titled = ["livethread", "livefolder", "loose"];
  const at = Object.fromEntries([...recorded, ...titled, "check"].map((id) => [id, w.add(id)])) as Record<string, string>;
  const folder = (id: string): string => at[id] as string;
  for (const id of recorded) {
    record(w.root, id, folder(id));
  }
  // A programme's checker isn't among the threads the first read finds running, so only the question about it tells.
  record(w.root, "check", folder("check"), "review", "pm/plan");
  // To the database the guest is archived and at rest.
  w.store(...Object.entries(at).map(([id, f]) => ({ id, folder: f, ...DONE, ...(titled.includes(id) ? { title: REVIEWER } : {}) })), { id: "guest", folder: null, cwds: [w.wt], parent: "coord", archived: true });
  const status: Record<string, string> = { queued: "queued", check: "running", guest: "running" };
  const row = (id: string) => ({ threadId: id, title: "x", status: status[id] ?? "completed", worktreePath: id === "guest" ? folder("guested") : (at[id] ?? null), branch: null, pendingRequestCount: 0 });
  // T3 answers for `silent` once, when the first run reads every thread (which then remembers it as at rest), and no more when its folder is judged.
  let asked = 0;
  const t3 = (_r: string, args: readonly string[]) =>
    Promise.resolve(args[1] === "list" ? ok([row("guest")]) : args[2] === "silent" && ++asked > 1 ? { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync t3 ETIMEDOUT"), { code: "ETIMEDOUT" }) } : ok({ thread: row(args[2] ?? "") }));
  const clean = (root: string, args: string[], source: object): Promise<string> => cleanCommand(root, args, source, w.env);
  const live = (l: object) => ({ ...src([pr(6, "braid/0001/B-second-one")]), t3, live: () => Promise.resolve(l) });
  const some = live({ threads: [{ id: "livethread", folder: null }, { id: "someone", folder: folder("livefolder") }] });
  const why: Record<string, RegExp> = {
    queued: /T3 says it goes on \(queued\)/,
    silent: /T3 didn't answer for the thread/,
    guested: /running thread guest uses the checkout/,
  };
  const whole: Record<string, RegExp> = {
    ...why,
    check: /T3 says it goes on \(running\)/,
    livethread: /live thread livethread uses the checkout/,
    livefolder: /live thread someone uses the checkout/,
  };
  const check = (out: string, expected: Record<string, RegExp>): void => {
    for (const [id, reason] of Object.entries(expected)) {
      assert.match(lineOf(out, folder(id)), reason, `${id}\n${out}`);
      assert.match(lineOf(out, folder(id)), /^keep /, `${id}\n${out}`);
    }
    assert.deepEqual(Object.keys(expected).filter((id) => !existsSync(folder(id))), [], out);
  };
  // Run from inside a reviewer's checkout, with the record and the rest of the state in the main one.
  const inside = await clean(folder("free"), ["0001/B", "--yes"], some);
  check(inside, { ...why, free: /checked out in this checkout/ });
  check(await clean(w.root, ["--yes"], live({ why: "T3's live list is closed today" })), { ...why, check: whole["check"] as RegExp, livethread: /T3's live list is closed today, so a running thread in it can't be ruled out/, livefolder: /can't be ruled out/, loose: /can't be ruled out/ });
  assert.equal(existsSync(folder("free")), false, "the control: nothing speaks for this one");
  const out = await clean(w.root, ["--yes"], some);
  check(out, whole);
  assert.equal(existsSync(folder("loose")), false, out);
});

test("a checkout that moves to another commit, or gets a stash, between the check and the removal stays (0088/V)", async () => {
  for (const [what, why] of [["moved", /its tip moved since it was checked/], ["stash", /a stash was made on a commit it has been on/]] as const) {
    const w = world();
    const folder = w.add("one");
    record(w.root, "one", folder);
    w.store({ id: "one", folder, ...DONE });
    let seen = false;
    let done = false;
    spyOnGit((args: readonly string[]) => {
      if (done) {
        return;
      }
      if (what === "moved" && args[0] === "ls-remote" && args.includes("refs/pull/*/head")) {
        // The commit to judge has been read by now; the new one is on origin too, so nothing else keeps the folder.
        done = true;
        git(folder, "checkout", "-q", "--detach", "origin/main");
      } else if (what === "stash" && seen) {
        done = true;
        appendFileSync(join(folder, "BRAID.md"), "x");
        git(folder, ...who, "stash", "-q");
      }
      // The first look for a stash starts now; the next command comes after it.
      seen ||= args[0] === "for-each-ref" && args.includes("refs/stash");
    });
    const out = await w.clean("0001/B", "--yes").finally(() => spyOnGit(undefined));
    assert.ok(done && existsSync(folder), `${what}\n${out}`);
    assert.match(lineOf(out, folder), why, out);
  }
});

test("an item whose PR closed without a merge: the folder of its reviewer or checker that has reported goes; its worktree, its branch and every other helper's folder stay (0088/V, D0088.4)", async () => {
  for (const args of [["0001/C", "--yes"], ["--yes"]]) {
    const w = world();
    const branch = "braid/0001/C-third";
    const tree = join(w.home, "0001-C");
    git(w.root, "worktree", "add", "-q", "-b", branch, tree, "origin/braid/0001-alpha");
    git(tree, ...who, "commit", "-q", "--allow-empty", "-m", "work of C");
    git(tree, "push", "-q", "origin", "HEAD");
    const at = Object.fromEntries(["reviewer", "worker", "research", "failed", "checker"].map((id) => [id, w.add(id)])) as Record<string, string>;
    for (const [id, role] of [["reviewer", "review"], ["worker", "worker"], ["research", "research"], ["failed", "review"]] as const) {
      record(w.root, id, at[id] as string, role, "0001/C");
    }
    // The checker has no record: only the whole-project run looks at it.
    w.store(...Object.entries(at).map(([id, folder]) => ({ id, folder, ...DONE, ...(id === "failed" ? { run: "failed" } : {}), ...(id === "checker" ? { title: CHECKER } : {}) })));
    const out = await cleanCommand(w.root, args, src([pr(7, branch, "CLOSED")]), w.env);
    const goes = args.length === 1 ? ["reviewer", "checker"] : ["reviewer"];
    assert.deepEqual(Object.keys(at).filter((id) => !existsSync(at[id] as string)), goes, out);
    for (const id of goes) {
      assert.match(lineOf(out, at[id] as string), /^removed .*it has reported/, out);
    }
    assert.ok(existsSync(tree) && !gone(w.root, branch), out);
    assert.match(out, /skip 0001\/C: worktree .*its item isn't Done or Dropped \(.+\), so its worktree, its branch and its children's checkouts stay \(but for a reviewer's or checker's that has reported\)/);
    assert.equal(loadReviews(w.root).length, 4, "the records stay until the item is finished");
  }
});

test("a reviewer's checkout with only a moved submodule pointer goes when the submodule is clean and pushed; an unpushed submodule commit or a stash in it keeps it (0088/V)", async () => {
  const w = world();
  const base = dirname(w.root);
  const work = join(base, "lib-work");
  git(base, "init", "-q", "--bare", "-b", "main", "lib.git");
  git(base, "init", "-q", "-b", "main", work);
  writeFileSync(join(work, "lib.txt"), "lib");
  git(work, "add", "-A");
  git(work, ...who, "commit", "-q", "-m", "one");
  const url = pathToFileURL(join(base, "lib.git")).href;
  git(work, "push", "-q", url, "main");
  git(w.root, ...file, "submodule", "add", "-q", url, "lib");
  git(w.root, ...who, "commit", "-q", "-m", "add lib");
  git(w.root, "push", "-q", "origin", "main");
  git(work, ...who, "commit", "-q", "--allow-empty", "-m", "two");
  git(work, "push", "-q", url, "main");
  const make = (name: string): string => {
    const folder = w.add(name, "main");
    git(folder, ...file, "submodule", "update", "-q", "--init");
    git(join(folder, "lib"), ...file, "fetch", "-q", "origin");
    git(join(folder, "lib"), "checkout", "-q", "origin/main");
    assert.match(git(folder, "status", "--porcelain"), /^M lib$/, "only the pointer moved");
    return folder;
  };
  const moved = make("moved");
  const unpushed = make("unpushed");
  git(join(unpushed, "lib"), ...who, "commit", "-q", "--allow-empty", "-m", "not pushed");
  const stashed = make("stashed");
  appendFileSync(join(stashed, "lib", "lib.txt"), "x");
  git(join(stashed, "lib"), ...who, "stash", "-q");
  const folders = { moved, unpushed, stashed };
  for (const [id, folder] of Object.entries(folders)) {
    record(w.root, id, folder);
  }
  w.store(...Object.entries(folders).map(([id, folder]) => ({ id, folder, ...DONE })));
  const out = await w.clean("0001/B", "--yes");
  assert.equal(existsSync(moved), false, out);
  assert.match(lineOf(out, unpushed), /submodule lib has commits that are on no remote/, out);
  assert.match(lineOf(out, stashed), /submodule lib has a stash/, out);
  assert.ok(existsSync(unpushed) && existsSync(stashed));
});

test("a thread counts as a reviewer by all its records, or by its title only without one", () => {
  const t = (title: string, parent: string | null = "coord") => ({ id: "x", title, parent });
  const rec = (role?: string) => ({ id: "0001", thread: "x", at: "", ...(role === undefined ? {} : { role }) });
  assert.equal(reviews(t("anything"), [rec()]), true);
  assert.equal(reviews(t(REVIEWER), [rec(), rec("worker")]), false);
  assert.equal(reviews(t(REVIEWER), []), true);
  assert.equal(reviews(t(REVIEWER, null), []), false);
  assert.equal(reviews(t(REVIEWER, null), [rec()]), false);
});
