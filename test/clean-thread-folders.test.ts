import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { cleanCommand, git, gone, listed, load, ok, repo, src } from "./support/start-fixtures.ts";
import { addThreads, useStore, type StoredThread } from "./support/t3-store.ts";

// 0088/K: `braid clean` never removes a checkout a T3 thread still has, idle or not, on any path that removes a folder. T3's list rows name no
// folder, as the real ones; only its database does. Temporary repositories, faked GitHub and T3, a synthetic database.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview, loadReviews, dropReviews }: any = await load("../../dist/braids/reviews.js");
const { t3RunnerWith }: any = await load("../../dist/board/t3.js");
const { signedInLive }: any = await load("../../dist/t3/live.js");
const { sweepByStore }: any = await load("../../dist/board/sweep.js");
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const pr = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, statusCheckRollup: [], mergedAt: "2026-11-14T00:00:00Z" });
const PLAN = "---\nprogramme: old\ntitle: T\ngoal: g\nthread: pm-thread\nlimit: 2\nstate: done\nhold:\nnext: x\ndigest:\nrows:\n  - P1 | - | x | done\n---\n# PM plan\n";
const coord = (root: string): StoredThread => ({ id: "coord", folder: root });
const kid = (folder: string, over: Partial<StoredThread> = {}): StoredThread => ({ id: "kid", folder, parent: "coord", ...over });

/** One clean, pushed folder for each path of clean that removes one; nothing but a thread holds any of them. */
function world() {
  const r = repo();
  const home = join(r.wt, "proj");
  mkdirSync(home, { recursive: true });
  const at = (name: string) => join(home, name);
  const add = (name: string, ...how: string[]) => {
    git(r.root, "worktree", "add", "-q", ...how.slice(0, -1), at(name), how.at(-1) as string);
    return at(name);
  };
  const folders = {
    item: add("0001-A", "-b", "braid/0001/A-first", "origin/braid/0001-alpha"),
    child: add("t3-kid", "--detach", "origin/main"),
    review: add("0001-A-review", "--detach", "origin/main"),
    plan: add("plan-x", "-b", "plan/x", "origin/main"),
    detachedPlan: add("plan-y", "--detach", "origin/main"),
    pm: add("pm-old", "-b", "pm/old", "origin/main"),
    unrecorded: add("t3-loose", "--detach", "origin/main"),
    orphan: add("orph", "--detach", "origin/main"),
  };
  mkdirSync(join(folders.pm, "pm"));
  writeFileSync(join(folders.pm, "pm", "old.md"), PLAN);
  git(folders.pm, "add", "-A");
  git(folders.pm, ...who, "commit", "-q", "-m", "plan");
  git(folders.pm, "push", "-q", "origin", "pm/old");
  rmSync(join(r.root, ".git", "worktrees", "orph"), { recursive: true, force: true });
  recordReview(r.root, "0001/A", "kid", undefined, { folder: folders.child, branch: null }, "worker");
  const prs = [pr(5, "braid/0001/A-first"), pr(8, "plan/x")];
  return { ...r, folders, prs, base: [coord(r.root), kid(folders.child)] };
}

const lineOf = (out: string, folder: string): string => out.replaceAll("\\", "/").split("\n").find((l) => new RegExp(`${folder.replaceAll("\\", "/")}[ :]`, "i").test(l)) ?? "";
/** A T3 whose list has these rows, shaped as the real ones: no folder in any. */
const listing = (...rows: object[]) => (_r: string, args: readonly string[]) =>
  Promise.resolve(args[1] === "list" ? ok(rows) : ok({ thread: { status: "completed", worktreePath: null, branch: null, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }));

test("every path keeps a clean, pushed checkout that an idle, a settled, another project's or a subagent's thread has; without one, each goes", async () => {
  const w = world();
  const all = Object.values(w.folders);
  useStore(w.base);
  const free = await cleanCommand(w.root, [], src(w.prs), w.env);
  for (const f of all) {
    assert.match(lineOf(free, f), /^would remove /, `the control: nothing else holds ${f}\n${free}`);
  }
  const kinds: [string, Partial<StoredThread>][] = [
    ["idle", {}],
    ["settled", { settled: true }],
    ["elsewhere", { project: "p2", title: "🔎 other 0042 worker: x" }],
    ["subagent", { parent: "coord" }],
  ];
  for (const [id, over] of kinds) {
    useStore([...w.base, ...all.map((folder, i) => ({ id: `${id}-${i}`, folder, ...over }))]);
    for (const args of id === "idle" ? [[], ["--yes"]] : [[]]) {
      const out = await cleanCommand(w.root, args, { ...src(w.prs), t3: listing({ threadId: "coord", status: "completed", title: "c" }) }, w.env);
      all.forEach((f, i) => assert.match(lineOf(out, f), new RegExp(`^(keep|skip) .*T3's database has it as the checkout of thread ${id}-${i}`), `${id}: ${f}\n${out}`));
      assert.doesNotMatch(out, /ask(ed)? you/);
    }
    assert.ok(all.every((f) => existsSync(f)));
  }
  // An archived or deleted thread has no claim.
  useStore([...w.base, ...all.flatMap((folder, i) => [{ id: `a-${i}`, folder, archived: true }, { id: `d-${i}`, folder, deleted: true }])]);
  const out = await cleanCommand(w.root, ["--yes"], src(w.prs), w.env);
  for (const f of all) {
    assert.match(lineOf(out, f), /^removed /, out);
    assert.equal(existsSync(f), false, out);
  }
});

test("a database that is missing or lacks a thread T3 lists keeps every folder, with the reason on its line", async () => {
  const w = world();
  const all = Object.values(w.folders);
  useStore(w.base);
  const stale = await cleanCommand(w.root, ["--yes"], { ...src(w.prs), t3: listing({ threadId: "new-thread", status: "completed", title: "n" }) }, w.env);
  process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite");
  const missing = await cleanCommand(w.root, ["--yes"], src(w.prs), w.env);
  for (const f of all) {
    assert.match(lineOf(stale, f), /^(keep|skip) .*T3's database doesn't have thread new-thread, which T3 lists/, stale);
    assert.match(lineOf(missing, f), /^(keep|skip) .*there is no T3 database/, missing);
    assert.ok(existsSync(f));
  }
  assert.equal(gone(w.root, "braid/0001/A-first"), false, "a recorded child that may go on keeps the item's branch");
});

test("an empty, an emptied and a cut-off database, and one with a folder in another shape, keep every folder (0088/O)", async () => {
  const w = world();
  const all = Object.values(w.folders);
  const broken: [what: string, breakIt: (file: string) => void, why: RegExp][] = [
    ["empty", (file) => writeFileSync(file, ""), /T3's database has no table /],
    ["emptied", (file) => sql(file, "DELETE FROM orchestration_v2_projection_threads"), /T3's database has no thread/],
    ["cut off", (file) => truncateSync(file, Math.floor(readFileSync(file).length / 2)), /T3's database can't be read/],
    ["a folder that is no text", (file) => sql(file, "UPDATE orchestration_v2_projection_threads SET payload_json = json_set(payload_json, '$.worktreePath', json('{\"path\":\"x\"}')) WHERE thread_id = 'coord'"), /gives a thread's folder in another way than braid knows/],
  ];
  const sql = (file: string, s: string): void => {
    const db = new DatabaseSync(file);
    db.exec(s);
    db.close();
  };
  for (const [what, breakIt, why] of broken) {
    breakIt(useStore(w.base));
    const out = await cleanCommand(w.root, ["--yes"], src(w.prs), w.env);
    for (const f of all) {
      assert.match(lineOf(out, f), /^(keep|skip) /, `${what}: ${f}\n${out}`);
      assert.match(lineOf(out, f), why, `${what}: ${f}\n${out}`);
      assert.ok(existsSync(f));
    }
    assert.equal(gone(w.root, "braid/0001/A-first"), false);
  }
});

/** A `t3` command line that takes about 3 s and says nothing, in a scratch home; it ends by itself. Its calls are cut off after half a second. */
const hangingCli = <T>(body: (t3: unknown) => Promise<T>): Promise<T> =>
  listed([], () => {
    const bin = join(homedir(), ".t3", "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "t3.cmd"), "@ping -n 4 127.0.0.1 <nul >nul 2>nul\r\n");
    writeFileSync(join(bin, "t3"), "#!/bin/sh\nexec sleep 3\n", { mode: 0o755 });
    return body(t3RunnerWith(500));
  });

/** T3's signed-in client against a server that takes every call and answers none; `asked` counts the calls. */
async function hangingLive<T>(body: (live: unknown, asked: () => number) => Promise<T>): Promise<T> {
  let calls = 0;
  const server = createServer(() => void calls++);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const issuer = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const entry = { token: "x", expiresAt: "2999-01-01T00:00:00.000Z", issuer, mcpUrl: `${issuer}/mcp`, clientId: "c" };
    return await body(signedInLive({ store: { read: () => Promise.resolve(entry) }, settings: () => ({ access: "auto", localOnly: true }), timeoutMs: 300 }), () => calls);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("T3's command line hangs: nothing goes that its database doesn't clear, and nothing at all when that can't be read either (0088/O)", async () => {
  const w = world();
  const { item, review, plan, child, ...rest } = w.folders;
  await hangingCli(async (t3) => {
    process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite");
    const none = await cleanCommand(w.root, ["--yes"], { ...src(w.prs), t3 }, w.env);
    assert.match(none, /^note: T3 could not be read \(.*didn't answer.*\), and its database neither \(there is no T3 database/m, none);
    assert.equal(sweepByStore(none), false);
    for (const f of Object.values(w.folders)) {
      assert.ok(existsSync(f), none);
    }
    assert.doesNotMatch(none, /^removed /m);
    assert.equal(gone(w.root, "braid/0001/A-first"), false);
    // A merged item's and a merged planning branch's own worktree go by the database alone (0159/D, 0088/K); every other folder stays.
    useStore(w.base);
    const decided = /^note: T3 could not be read \(.*didn't answer.*\); T3's database alone decided whether a thread has a merged item's or planning branch's worktree$/gm;
    const dry = await cleanCommand(w.root, [], { ...src(w.prs), t3 }, w.env);
    assert.equal(dry.match(decided)?.length, 1, `a dry run says it, once\n${dry}`);
    const out = await cleanCommand(w.root, ["--yes"], { ...src(w.prs), t3 }, w.env);
    assert.equal(out.match(decided)?.length, 1, out);
    assert.ok(sweepByStore(out), "the board's sweep reads it there");
    for (const f of Object.values(rest)) {
      assert.match(lineOf(out, f), /^(keep|skip) .*T3 could not be read/, out);
      assert.ok(existsSync(f), out);
    }
    assert.match(out, /^skip .*thread kid.*: T3 could not be read, so its checkout is kept: .+$/m, out);
    assert.ok(existsSync(child));
    for (const f of [item, review, plan]) {
      assert.match(lineOf(out, f), /^removed /, out);
    }
  });
});

test("T3's command line hangs: a new or changed file, or a commit that isn't merged, keeps the merged item's worktree, its old review checkout and the merged planning worktree (0088/O, salty-lantern-h4ya)", async () => {
  const w = world();
  const three = [w.folders.item, w.folders.review, w.folders.plan];
  useStore(w.base);
  await hangingCli(async (t3) => {
    const kept = async (why: RegExp): Promise<void> => {
      for (const args of [[], ["--yes"]]) {
        const out = await cleanCommand(w.root, args, { ...src(w.prs), t3 }, w.env);
        for (const f of three) {
          assert.match(lineOf(out, f), /^skip /, out);
          assert.match(lineOf(out, f), why, out);
          assert.ok(existsSync(f));
        }
      }
    };
    three.forEach((f) => writeFileSync(join(f, "new.txt"), "work"));
    await kept(/uncommitted changes or untracked files/);
    for (const f of three) {
      rmSync(join(f, "new.txt"));
      writeFileSync(join(f, "BRAID.md"), "changed");
    }
    await kept(/uncommitted changes or untracked files/);
    for (const f of three) {
      git(f, ...who, "commit", "-q", "-a", "-m", "not merged");
      // On a branch of origin, so nothing but the merge is missing.
      git(f, "push", "-q", "origin", `HEAD:refs/heads/elsewhere-${three.indexOf(f)}`);
    }
    await kept(/its commits are (not in|in no braid branch)/);
  });
  assert.equal(gone(w.root, "braid/0001/A-first") || gone(w.root, "plan/x"), false);
});

test("a commit made after the check keeps the merged item's worktree, its old review checkout and the merged planning worktree (0088/O)", async () => {
  const w = world();
  const three = [w.folders.item, w.folders.review, w.folders.plan];
  useStore(w.base);
  const seen = new Set<string>();
  const progress = (l: string) => {
    const f = three.find((x) => /^removing /.test(l) && lineOf(`${l} `, x) !== "");
    if (f !== undefined && !seen.has(f)) {
      seen.add(f);
      git(f, ...who, "commit", "-q", "--allow-empty", "-m", "late");
      git(f, "branch", `late-${seen.size}`);
    }
  };
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  const out = await cleanCommand(w.root, ["--yes"], { ...src(w.prs), t3: down, progress }, w.env);
  assert.equal(seen.size, 3, out);
  for (const f of three) {
    assert.match(lineOf(out, f), /^skip .*(its tip moved since it was checked|its commits are not in)/, out);
    assert.ok(existsSync(f));
  }
  // A tip that moved clears by itself: it asks the user nothing (0088/P).
  for (const f of [w.folders.item, w.folders.plan]) {
    assert.match(lineOf(out, f), /: busy, retry later: its tip moved since it was checked$/, out);
  }
  assert.equal(gone(w.root, "braid/0001/A-first") || gone(w.root, "plan/x"), false);
});

test("the note says that T3's database decided also when a later read of it failed (0088/P)", async () => {
  const w = world();
  useStore(w.base);
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  // The item's worktree goes on the database's word; before the planning worktree goes, the database can't be read any more.
  const progress = (l: string) => {
    if (/^removing /.test(l) && lineOf(`${l} `, w.folders.plan) !== "") {
      process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite");
    }
  };
  const out = await cleanCommand(w.root, ["--yes"], { ...src(w.prs), t3: down, progress }, w.env);
  assert.match(lineOf(out, w.folders.item), /^removed /, out);
  assert.match(lineOf(out, w.folders.plan), /^skip .*there is no T3 database/, out);
  assert.match(out, /^note: T3 could not be read \(.*\); T3's database alone decided .*; at one point the database couldn't be read either \(there is no T3 database/m, out);
  assert.ok(sweepByStore(out), "the hourly clean's log line says it too");
});

test("T3's signed-in client hangs: the unrecorded T3 checkout and the orphan folder, which only it clears, stay (0088/O)", async () => {
  const w = world();
  useStore(w.base);
  await hangingLive(async (live, asked) => {
    const out = await cleanCommand(w.root, ["--yes"], { ...src(w.prs), live }, w.env);
    assert.ok(asked() > 0, "T3 was asked");
    for (const f of [w.folders.unrecorded, w.folders.orphan]) {
      assert.match(lineOf(out, f), /^keep .*T3's live thread list couldn't be read \(.*no answer within 300 ms/, out);
      assert.ok(existsSync(f));
    }
  });
});

test("a thread that appears after the first read keeps the folder: T3's database is read again right before each removal, and so does a second read that fails", async () => {
  const w = world();
  const all = Object.values(w.folders);
  // Said after the run's read and before the last one: "removing" for a worktree, "checking" for the orphan folder.
  const run = (then: (folder: string) => void) => {
    const seen = new Set<string>();
    const progress = (l: string) => {
      const f = all.find((x) => /^(removing|checking) /.test(l) && lineOf(`${l} `, x) !== "");
      if (f !== undefined && !seen.has(f)) {
        seen.add(f);
        then(f);
      }
    };
    return cleanCommand(w.root, ["--yes"], { ...src(w.prs), progress }, w.env).then((out) => ({ out, seen }));
  };
  let n = 0;
  const file = useStore(w.base);
  const late = await run((folder) => addThreads(file, [{ id: `late-${n++}`, folder }]));
  assert.equal(late.seen.size, all.length, "every folder came to its removal, so the first read had cleared it");
  for (const f of late.seen) {
    assert.match(lineOf(late.out, f), /T3's database has it as the checkout of thread late-/, late.out);
    assert.ok(existsSync(f));
  }
  useStore(w.base);
  const cut = await run(() => (process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite")));
  assert.ok(cut.seen.size > 0);
  for (const f of cut.seen) {
    assert.match(lineOf(cut.out, f), /can't rule out a thread in it \(there is no T3 database/, cut.out);
    assert.ok(existsSync(f));
  }
  // A finished item's own child that started again after the first read.
  const again = useStore(w.base);
  const woken = await run((f) => {
    if (f === w.folders.child) {
      addThreads(again, [{ id: "kid-of-kid", folder: f, parent: "kid", run: "queued" }]);
    }
  });
  assert.match(lineOf(woken.out, w.folders.child), /T3's database says thread kid goes on \(its subagent kid-of-kid: its run is queued\)/, woken.out);
  assert.ok(existsSync(w.folders.child));
});

test("a finished item's recorded child: idle, its checkout goes; going on in any way T3 shows, its checkout and the item's branch stay", async () => {
  const w = world();
  const { child, item } = w.folders;
  const ways: [string, Partial<StoredThread>][] = [
    ...["queued", "preparing", "starting", "running", "waiting"].map((run): [string, Partial<StoredThread>] => [run, { run }]),
    ["a pending background task", { tasks: [{ taskId: "t", kind: "command" }] }],
    // T3 shows a thread blocked on a thread wait as a running run with an unfinished tool call.
    ["blocked on a thread wait", { run: "running", item: ["dynamic_tool", "running"] }],
    ["a scheduled wake-up", { scheduled: [1, "2026-12-24T10:00:00.000Z"] }],
  ];
  for (const [name, over] of ways) {
    useStore([coord(w.root), kid(child, over)]);
    const out = await cleanCommand(w.root, ["0001/A"], src(w.prs), w.env);
    assert.match(lineOf(out, child), /^skip .*T3's database says thread kid goes on/, `${name}\n${out}`);
    assert.match(lineOf(out, item), /^skip 0001\/A: worktree .*branch braid\/0001\/A-first .*worker thread kid of the item is not known to have stopped/, `${name}\n${out}`);
  }
  // A settled top-level worker with a pending task, and a thread titled for another braid, both in the item's checkout.
  for (const t of [{ id: "top", settled: true, tasks: [{ taskId: "t" }] }, { id: "top", title: "💻 proj 0042 worker: y" }]) {
    useStore([...w.base, { ...t, folder: item }]);
    assert.match(lineOf(await cleanCommand(w.root, ["0001/A"], src(w.prs), w.env), item), /^skip .*has it as the checkout of thread top/);
  }
  // T3's command line says it is queued while the database still shows its last run over.
  useStore(w.base);
  const queued = (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? ok([]) : ok({ thread: { status: "queued", worktreePath: child, branch: null, relationshipToParent: "subagent", pendingRequestCount: 0 } }));
  const said = await cleanCommand(w.root, ["0001/A", "--yes"], { ...src(w.prs), t3: queued }, w.env);
  assert.match(lineOf(said, child), /^skip .*still going on \(queued\)/, said);
  assert.equal(gone(w.root, "braid/0001/A-first"), false);
  const out = await cleanCommand(w.root, ["0001/A", "--yes"], src(w.prs), w.env);
  assert.match(lineOf(out, child), /^removed /, out);
  assert.ok(!existsSync(child) && !existsSync(item) && gone(w.root, "braid/0001/A-first"), out);
  assert.deepEqual(loadReviews(w.root), []);
});

test("T3's command line doesn't answer: a merged item's and planning branch's worktree go by the database alone, and stay when it can't be read, for the whole project and for one item", async () => {
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  for (const args of [[], ["0001/A"]]) {
    const w = world();
    const { item, plan, child } = w.folders;
    const mine = args.length === 0 ? [item, plan] : [item];
    const run = (...more: string[]) => cleanCommand(w.root, [...args, ...more], { ...src(w.prs), t3: down }, w.env);
    const kept = async (why: RegExp) => {
      for (const out of [await run(), await run("--yes")]) {
        for (const f of mine) {
          assert.match(lineOf(out, f), /^skip /, `${args.join()}\n${out}`);
          assert.match(lineOf(out, f), why, out);
        }
      }
      assert.ok(mine.every((f) => existsSync(f)));
      assert.equal(gone(w.root, "braid/0001/A-first"), false);
    };
    // The database names a thread in the folder.
    useStore([...w.base, ...mine.map((folder, i) => ({ id: `idle-${i}`, folder }))]);
    await kept(/T3's database has it as the checkout of thread idle-/);
    // It can't be read either.
    process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite");
    await kept(/there is no T3 database/);
    // The item's own child, in another folder, goes on: the item's branch stays with it.
    useStore([coord(w.root), kid(child, { run: "running" })]);
    assert.match(lineOf(await run(), item), /^skip .*T3's database says thread kid goes on/);
    // It shows no thread there but the item's own stopped child.
    useStore([coord(w.root), kid(child), { id: "kid-in-item", folder: item, parent: "kid" }]);
    const free = await run("--yes");
    for (const f of mine) {
      assert.match(lineOf(free, f), /^removed /, `${args.join()}\n${free}`);
      assert.equal(existsSync(f), false);
    }
    assert.match(lineOf(free, child) || free, /T3 could not be read, so its checkout is kept/);
    assert.ok(existsSync(child), "a recorded child's own folder waits for T3");
    // Without a recorded child the unreadable database is the worktree's own reason.
    const v = world();
    dropReviews(v.root, "0001/A", ["kid"]);
    process.env["BRAID_T3_DB"] = join(v.wt, "none.sqlite");
    const bare = await cleanCommand(v.root, [...args, "--yes"], { ...src(v.prs), t3: down }, v.env);
    assert.match(lineOf(bare, v.folders.item), /^skip .*can't rule out a thread in it \(there is no T3 database/, bare);
    assert.ok(existsSync(v.folders.item));
  }
});

test("T3's command line doesn't answer: a child's record without a folder of its own only stays; its line claims no kept checkout", async () => {
  const w = world();
  dropReviews(w.root, "0001/A", ["kid"]);
  recordReview(w.root, "0001/A", "bare");
  recordReview(w.root, "0001/A", "shares", undefined, { kept: { folder: w.root, why: "x" } });
  recordReview(w.root, "0001/A", "went", undefined, { folder: join(w.wt, "went"), branch: null });
  recordReview(w.root, "0001/A", "kid", undefined, { folder: w.folders.child, branch: null });
  useStore(w.base);
  const out = await cleanCommand(w.root, ["0001/A"], { ...src(w.prs), t3: () => Promise.resolve({ status: 1, stdout: "", stderr: "down" }) }, w.env);
  const line = (id: string) => out.split("\n").find((l) => l.includes(` thread ${id}:`)) ?? "";
  for (const id of ["bare", "shares"]) {
    assert.match(line(id), /T3 could not be read, so the record is kept$/, out);
  }
  assert.match(line("went"), /so the record is kept$/, out);
  assert.match(line("kid"), /so its checkout is kept: .+$/, out);
});

test("an unrecorded t3-* checkout whose completed subagent has a pending background task, or that is blocked on a thread wait, is kept though T3's live list lacks the thread; also when it shows only right before the removal", async () => {
  const w = world();
  const folder = w.folders.unrecorded;
  const run = (args: string[], progress?: (l: string) => void) => cleanCommand(w.root, args, { ...src(w.prs), live: () => Promise.resolve({ threads: [] }), ...(progress === undefined ? {} : { progress }) }, w.env);
  const ways: Partial<StoredThread>[] = [{ run: "completed", tasks: [{ taskId: "t", kind: "command" }] }, { run: "running", item: ["dynamic_tool", "running"] }];
  for (const way of ways) {
    const sub: StoredThread = { id: "sub", folder, parent: "coord", ...way };
    useStore([...w.base, sub]);
    assert.match(lineOf(await run([]), folder), /^keep unrecorded T3 checkout .*T3's database has it as the checkout of thread sub/);
    const file = useStore(w.base);
    let added = false;
    const out = await run(["--yes"], (l) => {
      if (!added && /^removing /.test(l) && lineOf(`${l} `, folder) !== "") {
        added = true;
        addThreads(file, [sub]);
      }
    });
    assert.ok(added, "the first read had cleared it");
    assert.match(lineOf(out, folder), /^keep .*T3's database has it as the checkout of thread sub/, out);
    assert.ok(existsSync(folder));
  }
});

test("a recorded child that starts again just before a removal keeps the item's worktree and branch too, for the whole project and for one item", async () => {
  for (const args of [["--yes"], ["0001/A", "--yes"]]) {
    // Before the child's own checkout goes: that checkout, the item's worktree and its branch stay. Before the item's worktree goes: the last two do.
    for (const at of ["child", "item"] as const) {
      const w = world();
      const { item, child } = w.folders;
      const file = useStore(w.base);
      let woke = false;
      const progress = (l: string) => {
        if (!woke && /^removing /.test(l) && lineOf(`${l} `, w.folders[at]) !== "") {
          woke = true;
          addThreads(file, [{ id: "again", folder: child, parent: "kid", run: "running" }]);
        }
      };
      const out = await cleanCommand(w.root, args, { ...src(w.prs), progress }, w.env);
      assert.ok(woke, out);
      assert.match(lineOf(out, item), /^skip 0001\/A: worktree .*worker thread kid of the item is not known to have stopped: .*its subagent again: its run is running/, out);
      assert.ok(existsSync(item));
      assert.equal(gone(w.root, "braid/0001/A-first"), false);
      assert.equal(existsSync(child), at === "child");
      assert.doesNotMatch(out, /ask(ed)? you/);
    }
    // After the worktree went, or with none: the branch alone stays.
    const v = world();
    git(v.root, "worktree", "remove", "--force", v.folders.item);
    const file = useStore(v.base);
    const out = await cleanCommand(v.root, args, { ...src(v.prs), progress: (l: string) => /^removing /.test(l) && lineOf(`${l} `, v.folders.child) !== "" && addThreads(file, [{ id: "again", folder: v.folders.child, parent: "kid", run: "running" }]) }, v.env);
    assert.match(out, /^kept branch braid\/0001\/A-first of 0001\/A: worker thread kid of the item is not known to have stopped/m, out);
    assert.equal(gone(v.root, "braid/0001/A-first"), false);
  }
});
