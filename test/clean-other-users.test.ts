import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { cleanCommand, git, gone, load, ok, repo, src } from "./support/start-fixtures.ts";
import { useStore, type StoredThread } from "./support/t3-store.ts";

// 0088/P: the seven ways in which a live check of `braid clean --yes` saw it remove a folder it must keep, each in the check's shape: real worktrees, a T3
// whose thread list names no folder, and T3's database. By id and over the whole project. At the end, 0088/R: the four cases in which T3's sources disagree.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview, loadReviews }: any = await load("../../dist/braids/reviews.js");
const { worktreeKept, publicWhy }: any = await load("../../dist/braids/remove-worktree.js");
const { McpError }: any = await load("../../dist/t3mcp/client.js");
const { mainCheckout }: any = await load("../../dist/board/t3.js");
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, statusCheckRollup: [], mergedAt: "2026-11-14T00:00:00Z" });
const BY_ID = ["0001/A", "--yes"];
const WHOLE = ["--yes"];

/** Strand A (merged) with its worktree and one recorded, stopped child in `t3-kid`; `t3-loose`, which no record names; strand B, open, with its worktree. */
function scene() {
  const r = repo();
  const home = join(r.wt, "proj");
  mkdirSync(home, { recursive: true });
  const add = (name: string, ...how: string[]): string => {
    const path = join(home, name);
    git(r.root, "worktree", "add", "-q", ...how.slice(0, -1), path, how.at(-1) as string);
    return path;
  };
  const item = add("0001-A", "-b", "braid/0001/A-first", "origin/braid/0001-alpha");
  const open = add("0001-B", "-b", "braid/0001/B-second-one", "origin/braid/0001-alpha");
  const child = add("t3-kid", "--detach", "origin/main");
  const loose = add("t3-loose", "--detach", "origin/main");
  record(r.root, "kid", child);
  const base: StoredThread[] = [{ id: "coord", folder: r.root }, { id: "kid", folder: child, parent: "coord" }];
  return { ...r, add, item, open, child, loose, base, prs: [merged(5, "braid/0001/A-first")] };
}
const record = (root: string, thread: string, folder: string) => recordReview(root, "0001/A", thread, undefined, { folder, branch: null }, "review");

const down = { status: 1, stdout: "", stderr: "it refused" };
/** T3's command line over `threads`: the list has every one that is neither archived nor deleted; `refused` ones get no answer to `show`. */
const t3Of = (threads: readonly StoredThread[], refused: readonly string[] = []) => (_r: string, args: readonly string[]) => {
  const status = (t: StoredThread) => t.run ?? "completed";
  if (args[1] === "list") {
    return Promise.resolve(ok(threads.filter((t) => t.archived !== true && t.deleted !== true).map((t) => ({ threadId: t.id, title: `thread ${t.id}`, status: status(t), updatedAt: "2026-12-20T00:00:00Z", relationshipToParent: t.parent === undefined ? null : "subagent", parentThreadId: t.parent ?? null, pendingBackgroundTasks: t.tasks ?? [] }))));
  }
  const t = threads.find((x) => x.id === args[2]);
  return Promise.resolve(t === undefined || refused.includes(t.id) ? down : ok({ thread: { status: status(t), worktreePath: t.folder ?? null, branch: null, relationshipToParent: t.parent === undefined ? null : "subagent", parentThreadId: t.parent ?? null, pendingRequestCount: 0 } }));
};
const lineOf = (out: string, folder: string): string => out.replaceAll("\\", "/").split("\n").find((l) => new RegExp(`${folder.replaceAll("\\", "/")}[ :,]`, "i").test(`${l} `)) ?? "";
/** The dry run and the run of `args` over a scene whose T3 has `threads`; `folder` must stay in both, with a line that says so. */
async function stays(w: ReturnType<typeof scene>, args: readonly string[], folder: string, threads: readonly StoredThread[], why: RegExp, refused: readonly string[] = []): Promise<string> {
  useStore(threads);
  const source = { ...src(w.prs), t3: t3Of(threads, refused) };
  let out = "";
  for (const a of [args.filter((x) => x !== "--yes"), [...args]]) {
    out = await cleanCommand(w.root, a, source, w.env);
    assert.match(lineOf(out, folder), /^(skip|keep) /, `${a.join(" ")}\n${out}`);
    assert.match(lineOf(out, folder), why, `${a.join(" ")}\n${out}`);
    assert.ok(existsSync(folder), out);
  }
  return out;
}

test("the control: a finished child's own checkout, clean and merged, goes, and so do its item's worktree and an unrecorded checkout nobody has", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    useStore(w.base);
    const out = await cleanCommand(w.root, args, { ...src(w.prs), t3: t3Of(w.base) }, w.env);
    assert.match(lineOf(out, w.child), /^removed /, out);
    assert.match(lineOf(out, w.item), /^removed /, out);
    assert.ok(!existsSync(w.child) && !existsSync(w.item) && existsSync(w.open), out);
    assert.equal(existsSync(w.loose), args === BY_ID);
    assert.deepEqual(loadReviews(w.root), []);
  }
});

test("1: the parent of a recorded child runs in the child's folder and T3 gives no answer for it: the folder stays", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    const threads: StoredThread[] = [{ id: "par", folder: w.child, run: "running" }, { id: "kid", folder: w.child, parent: "par" }];
    await stays(w, args, w.child, threads, /T3/, ["par"]);
  }
});

test("2: a subagent of the recorded child, which no record names, runs in its folder: the folder stays", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    await stays(w, args, w.child, [...w.base, { id: "kid4", folder: w.child, parent: "kid", run: "running" }], /thread kid4|goes on/);
  }
});

test("3: a pending background task keeps the folder of its completed thread, also of an archived or deleted one", async () => {
  for (const state of [{}, { archived: true }, { deleted: true }]) {
    const w = scene();
    const sub: StoredThread = { id: "sub", folder: w.loose, parent: "coord", ...state };
    await stays(w, WHOLE, w.loose, [...w.base, { ...sub, tasks: [{ kind: "command", description: "still building" }] }], /thread sub\b/);
    if (Object.keys(state).length > 0) {
      useStore([...w.base, sub]);
      const out = await cleanCommand(w.root, WHOLE, { ...src(w.prs), t3: t3Of(w.base) }, w.env);
      assert.match(lineOf(out, w.loose), /^removed /, `without the task it goes\n${out}`);
    }
  }
});

test("4: a record that names the worktree of another item, a planning branch or a programme doesn't remove it; the record stays", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    const plan = w.add("plan-x", "-b", "plan/x", "origin/main");
    const pm = w.add("pm-old", "-b", "pm/old", "origin/main");
    const braid = w.add("0001", "braid/0001-alpha");
    const others = [[w.open, "0001/B (braid/0001/B-second-one)"], [plan, "plan/x"], [pm, "pm/old"], [braid, "0001 (braid/0001-alpha)"]] as const;
    others.forEach(([f], i) => record(w.root, `other-${i}`, f));
    // A record whose folder is its own item's worktree still removes it.
    record(w.root, "mine", w.item);
    const threads = [...w.base, { id: "mine", folder: w.item, parent: "coord" }, ...others.map(([folder], i) => ({ id: `other-${i}`, folder, parent: "coord" }))];
    useStore(threads);
    for (const a of [args.filter((x) => x !== "--yes"), args]) {
      const out = await cleanCommand(w.root, a, { ...src(w.prs), t3: t3Of(threads) }, w.env);
      others.forEach(([f, name], i) => {
        const line = out.split("\n").find((l) => l.includes(`thread other-${i}:`)) ?? "";
        assert.ok(line.startsWith("skip ") && line.includes(`it is the worktree of ${name}, not of 0001/A`), out);
        assert.ok(existsSync(f), out);
      });
      assert.doesNotMatch(out, /ask(ed)? you/);
    }
    assert.equal(existsSync(w.item), false);
    assert.equal(existsSync(w.child), false);
    assert.deepEqual(loadReviews(w.root).map((r: any) => r.thread).sort(), others.map((_, i) => `other-${i}`));
    assert.equal(["braid/0001/B-second-one", "plan/x", "pm/old", "braid/0001-alpha"].some((b) => gone(w.root, b)), false);
  }
});

test("4: the other item's own rules still remove its worktree once it is merged, in the same run", async () => {
  const w = scene();
  record(w.root, "other", w.open);
  // Archived: it has no claim on the folder.
  const threads = [...w.base, { id: "other", folder: w.open, parent: "coord", archived: true }];
  useStore(threads);
  const out = await cleanCommand(w.root, WHOLE, { ...src([...w.prs, merged(6, "braid/0001/B-second-one")]), t3: t3Of(threads) }, w.env);
  assert.match(out, /^removed 0001\/B: worktree /m, out);
  assert.equal(existsSync(w.open), false);
  assert.deepEqual(loadReviews(w.root).map((r: any) => r.thread), ["other"]);
  await cleanCommand(w.root, WHOLE, { ...src(w.prs), t3: t3Of(threads) }, w.env);
  assert.deepEqual(loadReviews(w.root), [], "the next run drops the record");
});

test("5: a change hidden by assume-unchanged keeps the recorded child's folder", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    git(w.child, "update-index", "--assume-unchanged", "BRAID.md");
    writeFileSync(join(w.child, "BRAID.md"), "hidden change\n");
    assert.equal(git(w.child, "status", "--porcelain"), "");
    await stays(w, args, w.child, w.base, /files git is told not to check for changes/);
  }
});

test("6: T3's list shows a thread running but refuses to show it: the merged item's worktree it is in stays", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    await stays(w, args, w.item, [...w.base, { id: "0005", folder: w.item, run: "running" }], /thread 0005\b/, ["0005"]);
  }
});

const REASON = /uncommitted changes or untracked files|git could not open a folder in it/;
/** The folders the links point to: one that isn't there, an empty one, and one with a file. */
function targets(w: ReturnType<typeof scene>) {
  const [none, empty, full] = ["none", "empty", "full"].map((n) => join(dirname(w.root), "outside", n)) as [string, string, string];
  mkdirSync(empty, { recursive: true });
  mkdirSync(full);
  writeFileSync(join(full, "keep.txt"), "outside");
  return { none, empty, full, whole: () => assert.ok(existsSync(empty) && readdirSync(full).join() === "keep.txt", "the targets are whole") };
}
const link = (target: string, ...at: string[]): void => {
  mkdirSync(dirname(join(...at)), { recursive: true });
  symlinkSync(target, join(...at), "junction");
};

test("7: a new link to nothing or to an empty folder keeps the folder, in a new folder at any depth or in one git tracks", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const [inChild, inItem] of [[["newdir", "link"], ["braids", "link"]], [["a", "b", "c", "link"], ["link"]]] as const) {
      for (const which of ["none", "empty"] as const) {
        const w = scene();
        const t = targets(w);
        link(t[which], w.child, ...inChild);
        link(t[which], w.item, ...inItem);
        const out = await stays(w, args, w.child, w.base, REASON);
        assert.match(lineOf(out, w.item), /^skip /, out);
        assert.match(lineOf(out, w.item), REASON, out);
        assert.ok(existsSync(join(w.item, "BRAID.md")) && existsSync(join(w.child, "BRAID.md")), "the committed files too");
        t.whole();
      }
    }
  }
});

test("7: an ignored link in a new folder, empty new folders and a link under the gate's temp folder don't keep it; the targets stay whole", async () => {
  const w = scene();
  const t = targets(w);
  writeFileSync(join(w.root, ".git", "info", "exclude"), "node_modules\n");
  link(t.full, w.child, "packages", "x", "node_modules");
  link(t.empty, w.child, "node_modules");
  mkdirSync(join(w.child, "bare", "deep"), { recursive: true });
  link(t.empty, w.item, "temp", "run", "link");
  useStore(w.base);
  const source = { ...src(w.prs), t3: t3Of(w.base) };
  const dry = await cleanCommand(w.root, ["0001/A"], source, w.env);
  assert.match(lineOf(dry, w.child), /^would remove /, dry);
  const out = await cleanCommand(w.root, BY_ID, source, w.env);
  for (const f of [w.child, w.item]) {
    assert.match(lineOf(out, f), /^removed /, out);
    assert.equal(existsSync(f), false, out);
  }
  t.whole();
});

test("7: such a link keeps a half-deleted folder and an orphan folder too; the public reason names nothing", async () => {
  const w = scene();
  const t = targets(w);
  link(t.empty, w.child, "newdir", "link");
  rmSync(join(w.child, ".git"));
  link(t.empty, w.loose, "newdir", "link");
  rmSync(join(w.root, ".git", "worktrees", "t3-loose"), { recursive: true, force: true });
  await stays(w, WHOLE, w.child, w.base, /half deleted and holds uncommitted or untracked files: newdir\/link/);
  assert.equal(publicWhy(worktreeKept(w.root, w.child)), "its folder is half deleted and holds 1 uncommitted or untracked file");
  assert.ok(existsSync(join(w.loose, "newdir")) && existsSync(join(w.loose, "BRAID.md")), "the orphan");
  t.whole();
});

test("7: such a link in a submodule keeps the worktree", () => {
  const w = scene();
  const t = targets(w);
  const base = dirname(w.root);
  const file = ["-c", "protocol.file.allow=always"];
  const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
  git(base, "init", "-q", "-b", "main", "lib");
  writeFileSync(join(base, "lib", "lib.txt"), "lib");
  git(join(base, "lib"), "add", "-A");
  git(join(base, "lib"), ...who, "commit", "-q", "-m", "lib");
  git(w.item, ...file, "submodule", "add", "-q", pathToFileURL(join(base, "lib")).href, "lib");
  git(w.item, ...who, "commit", "-q", "-m", "lib");
  assert.equal(worktreeKept(w.root, w.item), null, "the control");
  link(t.empty, w.item, "lib", "newdir", "link");
  assert.match(worktreeKept(w.root, w.item) ?? "", /submodule lib has uncommitted changes or untracked files/);
  t.whole();
});

// 0088/R: T3's sources disagree. Found by the live check of 0097/O, on code that didn't read T3's database.

/** The `t3` command line as it is: its list leaves out subagents, and a thread it doesn't have, or one in `lost`, is "no longer available". */
const cliOf = (threads: readonly StoredThread[], lost: readonly string[] = []) => (r: string, args: readonly string[]) =>
  args[1] === "list"
    ? t3Of(threads.filter((t) => t.parent === undefined))(r, args)
    : lost.includes(args[2] ?? "") || !threads.some((t) => t.id === args[2])
      ? Promise.resolve({ status: 1, stdout: "", stderr: `Thread ${args[2]} is no longer available. Thread ids belong to one environment.` })
      : t3Of(threads)(r, args);
/** T3 over the sign-in: its lists name subagents too; the threads in `lost` are in them, but reading one says there is none. */
const signedOver = (root: string, threads: readonly StoredThread[], lost: readonly string[] = []) => async () => ({
  call: async () => ({}),
  callTool: async (tool: string, args: any) => {
    if (tool === "t3_project_list") {
      return { projects: [{ id: "p1", workspaceRoot: mainCheckout(root) }] };
    }
    if (tool === "t3_thread_list") {
      const rows = threads.map((t) => ({ threadId: t.id, projectId: "p1", title: `thread ${t.id}`, status: t.run ?? "completed", settled: false, updatedAt: "2026-12-20T00:00:00Z", relationshipToParent: t.parent === undefined ? null : "subagent", pendingBackgroundTasks: [] }));
      return { threads: rows.filter((t) => (args.includeSubagents === true || t.relationshipToParent === null) && (args.statuses === undefined || args.statuses.includes(t.status)) && (args.settled === undefined || args.settled === t.settled)) };
    }
    if (tool === "t3_thread_read" && !lost.includes(args.threadId) && threads.some((t) => t.id === args.threadId)) {
      return JSON.parse((await t3Of(threads)(root, ["thread", "show", args.threadId])).stdout);
    }
    throw new McpError("error", `T3 MCP tool ${tool}: no such thread`, "thread_not_found");
  },
});
/** A sign-in that T3 refuses at every call. */
const refusedSignIn = async () => {
  const refuse = async () => {
    throw new McpError("unauthorized", "T3 MCP: HTTP 401", 401);
  };
  return { call: refuse, callTool: refuse };
};
const noCli = () => assert.fail("no command line");
const DISPUTED = /T3 lists the thread as live but says it has no such thread/;

/** The dry run and the run of `args` with this T3: `folder` stays in both, its line says why. */
async function keeps(w: ReturnType<typeof scene>, args: readonly string[], t3: object, folder: string, why: RegExp): Promise<string> {
  let out = "";
  for (const a of [args.filter((x) => x !== "--yes"), [...args]]) {
    out = await cleanCommand(w.root, a, { ...src(w.prs), ...t3 }, w.env);
    assert.match(lineOf(out, folder), /^(skip|keep) /, `${a.join(" ")}\n${out}`);
    assert.match(lineOf(out, folder), why, `${a.join(" ")}\n${out}`);
    assert.ok(existsSync(folder), out);
  }
  return out;
}
/** The control: the same scene with this T3, in which `folders` go. */
async function goes(w: ReturnType<typeof scene>, args: readonly string[], t3: object, ...folders: string[]): Promise<string> {
  const out = await cleanCommand(w.root, [...args], { ...src(w.prs), ...t3 }, w.env);
  for (const f of folders) {
    assert.match(lineOf(out, f), /^removed /, out);
    assert.ok(!existsSync(f), out);
  }
  return out;
}

test("R1: T3 answers neither over the sign-in nor by its command line: an item's worktree a thread runs in stays, and any when its database can't be read either; without a thread it goes", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    const t3 = { signIn: refusedSignIn, t3: () => Promise.resolve(down) };
    useStore([...w.base, { id: "agent", folder: w.item, run: "running" }]);
    await keeps(w, args, t3, w.item, /T3's database has it as the checkout of thread agent/);
    process.env["BRAID_T3_DB"] = join(w.wt, "none.sqlite");
    await keeps(w, args, t3, w.item, /there is no T3 database/);
    useStore(w.base);
    await goes(w, args, t3, w.item);
    assert.ok(existsSync(w.child), "a recorded child's checkout waits for T3");
  }
});

test("R2: T3 refuses the sign-in while its command line works: the item's worktree a listed thread runs in stays, and no record goes; without the thread the worktree goes", async () => {
  for (const args of [BY_ID, WHOLE]) {
    const w = scene();
    recordReview(w.root, "0001/A", "bare", undefined, null, "review");
    const base: StoredThread[] = [...w.base, { id: "bare", parent: "coord", deleted: true }];
    const threads: StoredThread[] = [...base, { id: "agent", folder: w.item, run: "running" }];
    useStore(threads);
    const out = await keeps(w, args, { signIn: refusedSignIn, t3: cliOf(threads) }, w.item, /T3's database has it as the checkout of thread agent/);
    assert.doesNotMatch(out, /T3 doesn't know the thread/);
    useStore(base);
    // Over the refused sign-in the recorded children get no answer: their checkouts and records stay.
    await goes(w, args, { signIn: refusedSignIn, t3: cliOf(base) }, w.item);
    assert.ok(existsSync(w.child));
    assert.deepEqual(loadReviews(w.root).map((r: any) => r.thread).sort(), ["bare", "kid"]);
  }
});

test("R3: T3 lists a thread as running and has no such thread by its id: the item's worktree or the recorded child's checkout it is in stays; without it that folder goes", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const signed of [false, true]) {
      for (const at of ["item", "child"] as const) {
        const w = scene();
        const t3 = (threads: readonly StoredThread[], lost: readonly string[] = []) => (signed ? { signIn: signedOver(w.root, threads, lost), t3: noCli } : { t3: cliOf(threads, lost) });
        const threads: StoredThread[] = [...w.base, { id: "agent", folder: w[at], run: "running" }];
        useStore(threads);
        await keeps(w, args, t3(threads, ["agent"]), w[at], at === "item" ? /T3's database has it as the checkout of thread agent/ : /T3 could not be read, so its checkout is kept/);
        useStore(w.base);
        await goes(w, args, t3(w.base), w[at]);
      }
    }
  }
});

test("R3: a recorded child that T3 lists as running or queued and has no thread for by its id keeps its record, and the item's worktree and branch, though T3's database shows it stopped; one that neither knows is gone", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const run of ["running", "queued"]) {
      const w = scene();
      recordReview(w.root, "0001/A", "ghost", undefined, null, "review");
      const ghost: StoredThread = { id: "ghost", folder: w.item, parent: "coord" };
      useStore([...w.base, ghost]);
      const out = await keeps(w, args, { signIn: signedOver(w.root, [...w.base, { ...ghost, run }], ["ghost"]), t3: noCli }, w.item, DISPUTED);
      assert.match(out.split("\n").find((l) => l.includes("review thread ghost: ")) ?? "", DISPUTED, out);
      assert.ok(loadReviews(w.root).some((r: any) => r.thread === "ghost"), out);
      assert.equal(gone(w.root, "braid/0001/A-first"), false);
      useStore([...w.base, { ...ghost, deleted: true }]);
      const after = await goes(w, args, { signIn: signedOver(w.root, w.base), t3: noCli }, w.item, w.child);
      assert.match(after, /dropped the record of 0001\/A: review thread ghost: T3 doesn't know the thread/);
      assert.deepEqual(loadReviews(w.root), []);
      assert.ok(gone(w.root, "braid/0001/A-first"));
    }
  }
});

test("R4: a running subagent of an unrelated thread, which no record names, keeps the item's worktree or the recorded child's checkout it is in, listed or not; without it that folder goes", async () => {
  for (const args of [BY_ID, WHOLE]) {
    for (const signed of [false, true]) {
      for (const at of ["item", "child"] as const) {
        const w = scene();
        const t3 = (threads: readonly StoredThread[]) => (signed ? { signIn: signedOver(w.root, threads), t3: noCli } : { t3: cliOf(threads) });
        const threads: StoredThread[] = [...w.base, { id: "other", folder: w.root }, { id: "stranger", folder: w[at], parent: "other", run: "running" }];
        useStore(threads);
        await keeps(w, args, t3(threads), w[at], /T3's database has it as the checkout of thread stranger/);
        useStore(w.base);
        await goes(w, args, t3(w.base), w[at]);
      }
    }
  }
});
