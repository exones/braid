// 0097/A: the CLI reads T3 over the sign-in first (src/t3/read.ts), reads only what the command decides on, and a read that hit
// its limit starts nothing more. The sign-in is a fake MCP client that counts its calls; the `t3` command line a fake runner.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { acceptCommand, brief, git, ok, world } from "./support/done-fixtures.ts";
import { detailOf, listItem, MOCK_TOKEN, startT3Mock, type MockThread } from "./fixtures/t3-mcp-mock.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { readSnapshot, readSignedIn }: any = await load("../dist/t3/read.js");
const { unfinished }: any = await load("../dist/board/t3.js");
const t3Module: any = await load("../dist/board/t3.js");
const { mainCheckout } = t3Module;
const { nextCommand }: any = await load("../dist/commands/coordinate.js");
const { startCommand }: any = await load("../dist/commands/start.js");
const { dropCommand }: any = await load("../dist/commands/moves.js");
const { statusCommand }: any = await load("../dist/commands/coordinate.js");
const { launchCommand }: any = await load("../dist/commands/launch.js");
const { cleanCommand }: any = await load("../dist/commands/clean.js");
const { recordReview }: any = await load("../dist/braids/reviews.js");
const { McpError, mcpClient }: any = await load("../dist/t3mcp/client.js");
const mcp: any = await load("../dist/board/t3-mcp.js");
const { tickMcp }: any = await load("../dist/board/stop.js");
const { liveThreads }: any = await load("../dist/t3/live.js");

const wait = (ms: number) => new Promise<void>((done) => void setTimeout(done, ms));
/** Waits until `what` holds (a loaded machine makes a fixed wait a guess). */
const until = async (what: () => boolean, ms = 20_000): Promise<void> => {
  for (const end = Date.now() + ms; !what() && Date.now() < end; ) {
    await wait(10);
  }
  assert.ok(what(), "the condition never held");
};

interface Row {
  threadId: string;
  title: string;
  status: string;
  [k: string]: unknown;
}
const row = (threadId: string, title: string, status = "running", extra: Record<string, unknown> = {}): Row => ({ threadId, title, status, projectId: "p1", relationshipToParent: null, settled: false, pendingBackgroundTasks: [], updatedAt: "2026-12-22T10:00:00.000Z", ...extra });

/** A signed-in T3: one project at `root`, these threads; every tool call is counted, `slow` delays the named tool. */
function fakeT3(root: string, threads: readonly Row[], options: { slow?: Record<string, number>; fail?: boolean } = {}) {
  const calls: { tool: string; args: any; at: number }[] = [];
  const client = {
    call: async () => ({}),
    callTool: async (tool: string, args: any) => {
      calls.push({ tool, args, at: Date.now() });
      if (options.fail === true) {
        throw new Error("T3 down");
      }
      await wait(options.slow?.[tool] ?? 0);
      if (tool === "t3_project_list") {
        return { projects: [{ id: "p1", workspaceRoot: mainCheckout(root) }] };
      }
      if (tool === "t3_thread_list") {
        const live = args.statuses !== undefined;
        return { threads: threads.filter((t) => (live ? ["running", "waiting"].includes(t.status) : args.projectId === undefined || t.projectId === args.projectId)) };
      }
      if (tool === "t3_thread_read") {
        const t = threads.find((x) => x.threadId === args.threadId);
        if (t === undefined) {
          throw new McpError("error", "no such thread", "thread_not_found");
        }
        return { thread: { ...t, worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", "elsewhere"), pendingRequestCount: 0 }, recentRuns: [] };
      }
      throw new Error(`unexpected tool ${tool}`);
    },
  };
  return { calls, signIn: async () => client, reads: () => calls.filter((c) => c.tool === "t3_thread_read").map((c) => c.args.threadId as string).sort() };
}

/** The `t3` command line: counts every call. */
function cli(rows: readonly object[] = []) {
  const calls: string[] = [];
  const run = async (_root: string, args: readonly string[]) => {
    calls.push(args.join(" "));
    return args[1] === "list" ? ok(rows) : ok({ thread: { status: "idle" } });
  };
  return { calls, run };
}

const many = (): Row[] => [
  ...Array.from({ length: 8 }, (_, i) => row(`other-${i}`, `🔨 proj 0001/A worker: x${i}`)),
  row("mine", "🔨 proj 0002 worker: story"),
  row("coord", "🧵 proj 0001 coordinator: x"),
];

test("signed in, the read never calls the t3 command line; failing, refused or signed out it does", async () => {
  const w = world();
  const t3 = fakeT3(w.root, many());
  const used = cli();
  const out = await readSnapshot(w.root, { run: used.run, signIn: t3.signIn });
  assert.equal(out.status.state, "ok");
  assert.equal(used.calls.length, 0);
  assert.ok(out.threads.has("0002"), "the worker of 0002 is found");

  const broken = cli();
  const failed = await readSnapshot(w.root, { run: broken.run, signIn: fakeT3(w.root, many(), { fail: true }).signIn });
  assert.equal(failed.status.state, "ok");
  assert.equal(broken.calls[0]?.startsWith("thread list"), true, "T3's refusal falls back to the command line");

  for (const signIn of [null, async () => null]) {
    const off = cli();
    await readSnapshot(w.root, { run: off.run, signIn });
    assert.equal(off.calls[0]?.startsWith("thread list"), true);
  }
});

/** Every running thread of `many`: one titled for another braid may still work in this one's checkout, which only its read says (0097/J). */
const RUNNING = ["coord", "mine", ...Array.from({ length: 8 }, (_, i) => `other-${i}`)].sort();

test("an item's read asks only about its own threads, a braid's about every running one; idle ones and other items' finished children cost no read", async () => {
  const w = world();
  const scoped = fakeT3(w.root, many());
  await readSnapshot(w.root, { signIn: scoped.signIn, only: "0002" });
  assert.deepEqual(scoped.reads(), ["mine"]);
  recordReview(w.root, "0002", "0002-child", undefined, null, "review");
  recordReview(w.root, "0001/A", "own-finished", undefined, null, "worker");
  const child = { relationshipToParent: "subagent" };
  const idle = [row("idle", "🔨 proj 0001/A worker: x", "completed"), row("own-finished", "🔨 proj 0001/A worker: x", "completed", child), row("0002-child", "👀 proj 0002 review: x", "running", child)];
  const braid = fakeT3(w.root, [...many(), ...idle]);
  await readSnapshot(w.root, { signIn: braid.signIn, only: { braid: "0001" } });
  assert.deepEqual(braid.reads(), RUNNING);
  writeFileSync(join(w.root, ".braid", "reviews.json"), "[]");
  // A row that says where the thread works needs no read: the one in 0001's checkout is read, the one elsewhere isn't.
  const at = (folder: string) => ({ worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", folder) });
  const placed = fakeT3(w.root, [row("here", "🔨 proj 0002 worker: x", "running", at("0001-A")), row("there", "🔨 proj 0002 worker: x", "running", at("0002"))]);
  await readSnapshot(w.root, { signIn: placed.signIn, only: { braid: "0001" } });
  assert.deepEqual(placed.reads(), ["here"]);
  const wide = fakeT3(w.root, many());
  await readSnapshot(w.root, { signIn: wide.signIn });
  assert.equal(wide.reads().length, 10);
});

test("next reads every running thread, whatever braid its title names (the signed-in read and the command line alike)", async () => {
  const w = world();
  const t3 = fakeT3(w.root, many());
  const used = cli(many().map((r) => ({ ...r })));
  await nextCommand(w.root, ["0001"], { ...w.opts, t3: used.run, signIn: t3.signIn });
  assert.deepEqual(t3.reads(), RUNNING);
  assert.equal(used.calls.length, 0);
  const cliOnly = cli(many());
  await nextCommand(w.root, ["0001"], { ...w.opts, t3: cliOnly.run, signIn: null });
  const shown = cliOnly.calls.filter((c) => c.startsWith("thread show")).map((c) => c.split(" ")[2]);
  assert.deepEqual([...shown].sort(), RUNNING);
});

test("after the limit no MCP call or t3 process starts", async () => {
  const w = world();
  // The signed-in list is slow; the limit passes during it; the shows that would follow are never asked.
  const slow = fakeT3(w.root, many(), { slow: { t3_thread_list: 400 } });
  const stop = new AbortController();
  const read = readSnapshot(w.root, { signIn: slow.signIn, signal: stop.signal });
  await until(() => slow.calls.some((c) => c.tool === "t3_thread_list"));
  stop.abort();
  const out = await read;
  assert.equal(out.status.state, "unavailable");
  const before = slow.calls.length;
  await wait(300);
  assert.equal(slow.calls.length, before);
  assert.deepEqual(slow.reads(), []);

  // The command line: the list answers after the limit; no `thread show` starts, and no fallback.
  const shows: string[] = [];
  let lists = 0;
  const run = async (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      lists += 1;
      await wait(300);
      return ok(many());
    }
    shows.push(args[2] ?? "");
    return ok({ thread: { status: "running" } });
  };
  const again = new AbortController();
  const late = readSnapshot(w.root, { run, signIn: null, signal: again.signal });
  await until(() => lists === 1);
  again.abort();
  await late;
  await wait(400);
  assert.deepEqual(shows, []);
  assert.equal(lists, 1);
});

test("a read names the part that didn't finish: the list, the PR checks, or the shows", async () => {
  const w = world();
  const hang = new Promise<never>(() => {});
  // The list.
  const t1 = { listed: false, shows: null, answered: 0 };
  const a = new AbortController();
  let asked = 0;
  const r1 = readSnapshot(w.root, { run: () => (asked++, hang), signIn: null, signal: a.signal, tally: t1 });
  await until(() => asked === 1);
  a.abort();
  void r1;
  assert.equal(unfinished(t1), "the thread list");
  // The PR checks: a thread with a PR watch pending, the checks never answer.
  const watch = [{ kind: "monitor", description: "waiting for pull request #6 checks" }];
  const t2: any = { listed: false, shows: null, answered: 0 };
  const b = new AbortController();
  const fake = fakeT3(w.root, [row("watcher", "🔨 proj 0002 worker: story", "waiting", { pendingBackgroundTasks: watch })]);
  void readSnapshot(w.root, { signIn: fake.signIn, signal: b.signal, tally: t2, prs: () => hang });
  await until(() => t2.checks === "asking");
  b.abort();
  assert.equal(unfinished(t2), "the PR checks");
  // The shows: two threads work, one read never answers.
  const t3: any = { listed: false, shows: null, answered: 0 };
  const c = new AbortController();
  const two = fakeT3(w.root, [row("a", "🔨 proj 0002 worker: story"), row("b", "🔨 proj 0002 worker: story")], { slow: {} });
  const inner = await two.signIn();
  let n = 0;
  const signIn = async () => ({ ...inner, callTool: (tool: string, args: any) => (tool === "t3_thread_read" && ++n === 2 ? hang : inner.callTool(tool, args)) });
  void readSnapshot(w.root, { signIn, signal: c.signal, tally: t3 });
  await until(() => n === 2 && t3.answered === 1);
  c.abort();
  assert.equal(unfinished(t3), "1 of 2 thread shows");
});

test("accept reads signed in and starts the command line only when the sign-in gives no answer", async () => {
  const w = world();
  const t3 = fakeT3(w.root, [row("mine", "🔨 proj 0002 worker: story", "completed")]);
  const used = cli();
  const out = await acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...w.opts, t3: used.run, signIn: t3.signIn });
  assert.match(out, /^0002 accepted at /);
  assert.equal(used.calls.length, 0);
});

test("a scope names a braid and its strands, not another braid that starts with the same digits", () => {
  const { inScope }: any = require_t3();
  assert.equal(inScope({ braid: "0097" }, "0097"), true);
  assert.equal(inScope({ braid: "0097" }, "0097/A"), true);
  assert.equal(inScope({ braid: "0097" }, "00971"), false);
  assert.equal(inScope({ braid: "0097" }, "00971/A"), false);
  assert.equal(inScope("0097/A", "0097/AB"), false);
});

test("a command with the real runner and no sign-in given reads T3 over the stored sign-in (the production path)", async () => {
  const w = world();
  const t3 = await startT3Mock();
  const store = { read: async () => ({ token: MOCK_TOKEN, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), issuer: "x", mcpUrl: t3.url, clientId: "c" }) };
  const thread = (threadId: string, title: string) => ({ threadId, projectId: "p1", title, status: "running", updatedAt: "2026-12-22T10:00:00.000Z", settled: false, relationshipToParent: null, pendingBackgroundTasks: [], detail: { worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", "elsewhere") } });
  t3.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) }], threads: [thread("mine", "🔨 proj 0001/A worker: x"), thread("other", "🔨 proj 0002 worker: y")] };
  try {
    // No `t3` runner and no `signIn`: what `braid next` has in production. A read that falls back would start the real `t3`; the limit bounds it.
    const { t3: _runner, ...opts } = w.opts as any;
    await nextCommand(w.root, ["0001"], { ...opts, signInStore: { store, settings: () => ({ access: "auto", localOnly: true }) }, t3Limit: 4000 });
    const tools = t3.requests.filter((r) => r.method === "tools/call").map((r) => `${r.params["name"]}`);
    assert.ok(tools.includes("t3_thread_list"), `the sign-in was used: ${tools.join(",")}`);
    const reads = t3.requests.filter((r) => (r.params["name"] as string) === "t3_thread_read").map((r) => (r.params["arguments"] as any).threadId);
    assert.deepEqual([...reads].sort(), ["mine", "other"], "each running thread is read once");
  } finally {
    await t3.close();
  }
});

test("accept with no runner and no sign-in given reads T3 over the stored sign-in (the production path)", async () => {
  const w = world();
  const t3 = await startT3Mock();
  const store = { read: async () => ({ token: MOCK_TOKEN, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), issuer: "x", mcpUrl: t3.url, clientId: "c" }) };
  const thread = (status: string): MockThread => ({ threadId: "mine", projectId: "p1", title: "🔨 proj 0002 worker: story", status, updatedAt: "2026-12-22T10:00:00.000Z", settled: false, relationshipToParent: null, pendingBackgroundTasks: [] });
  // `slowT3` stands for the real `t3` that accept would start: no `t3` is given, so accept picks its sign-in as it does for the user.
  const used = cli();
  const { t3: _runner, ...opts } = w.opts as any;
  const accept = () => acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...opts, slowT3: { run: used.run, limit: 20_000 }, signInStore: { store, settings: () => ({ access: "auto", localOnly: true }) } });
  const project = { id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) };
  try {
    t3.switches.world = { projects: [project], threads: [thread("running")] };
    await assert.rejects(accept(), /a worker thread for 0002 is still running \(mine, /);
    t3.switches.world = { projects: [project], threads: [thread("completed")] };
    assert.match(await accept(), /^0002 accepted at /);
    assert.deepEqual(used.calls, [], "the t3 command line is never asked");
  } finally {
    await t3.close();
  }
});

/** The threads of one project as T3 has them, of every kind a command tells apart, and the records braid keeps of the children. */
function everyKind(root: string) {
  let age = 0;
  const thread = (threadId: string, title: string, status: string, extra: Record<string, unknown> = {}): MockThread => ({
    threadId, projectId: "p1", title, status,
    link: `http://127.0.0.1:3773/env/${threadId}`, providerInstanceId: "claude", model: "m", itemCount: 10 + age,
    settled: false, relationshipToParent: null, pendingBackgroundTasks: [], blockedOnThreadWait: false,
    updatedAt: new Date(Date.parse("2026-12-22T10:00:00.000Z") - age++ * 1000).toISOString(), ...extra,
  });
  const at = (folder: string) => join(process.env.BRAID_WORKTREES_DIR as string, "proj", folder);
  const child = { relationshipToParent: "subagent" };
  const threads = [
    thread("placed", "x", "running", { detail: { worktreePath: at("0001-A"), branch: "braid/0001/A-first", pendingRequestCount: 0, activeRunId: "r1" }, runs: [{ runId: "r1", startedAt: "2026-12-22T09:00:00.000Z" }] }),
    thread("asks", "🔨 proj 0001/A worker: a", "running", { detail: { pendingRequestCount: 2 }, questions: [{ id: "q1", text: "Which?" }] }),
    thread("listed-folder", "🔨 proj 0002 worker: story", "running", { worktreePath: at("0002"), detail: { worktreePath: at("0002"), branch: "braid/0002-story" } }),
    thread("waits-thread", "🔨 proj 0002 worker: story", "completed", { blockedOnThreadWait: true }),
    thread("watches-done", "🔨 proj 0002 worker: story", "waiting", { pendingBackgroundTasks: [{ kind: "monitor", description: "Watching pull request #6" }] }),
    thread("watches-idle", "🔨 proj 0002 worker: story", "completed", { pendingBackgroundTasks: [{ kind: "monitor", description: "Watching pull request #6" }] }),
    thread("watches-pending", "🔨 proj 0002 worker: story", "completed", { pendingBackgroundTasks: [{ kind: "monitor", description: "Watching pull request #5" }] }),
    thread("has-child", "🔨 proj 0001/A worker: a", "completed", { pendingBackgroundTasks: [{ kind: "subagent", childThreadId: "review-done" }] }),
    thread("idle", "🔨 proj 0001/A worker: a", "completed"),
    thread("failed", "🔨 proj 0001/A worker: a", "failed"),
    thread("coord", "🧵 proj 0001 coordinator: x", "running", { detail: { pendingRequestCount: 1 }, questions: [] }),
    thread("coord-old", "🧵 proj 0001 coordinator: x", "completed", { settled: true }),
    thread("coord-2", "🧵 proj 0002 coordinator: x", "completed"),
    thread("coord-2-old", "🧵 proj 0002 coordinator: x", "completed"),
    thread("idea", "x", "running", { detail: { branch: "coordinator/idea-2026-12-22-abcd" } }),
    thread("check-listed", "🧭 proj pm check: 0001", "running"),
    thread("steers", "🚦 proj steering: claude", "running", { detail: { worktreePath: at("0001-A") } }),
    thread("other-repo", "🔨 elsewhere 0001/A worker: a", "running"),
    thread("users", "Plan my holiday", "completed", { providerInstanceId: null, link: null, model: null, itemCount: null }),
    thread("archived", "🔨 proj 0001/A worker: a", "completed", { archived: true }),
    thread("other-project", "🔨 proj 0001/A worker: a", "running", { projectId: "p2" }),
    thread("review-runs", "👀 proj 0001/A review: a", "running", { ...child, detail: { worktreePath: at("rev"), branch: "t3/ab", parentThreadId: "coord", pendingRequestCount: 1 } }),
    thread("review-done", "👀 proj 0001/A review: a", "completed", child),
    thread("review-tasks", "👀 proj 0002 review: x", "completed", { ...child, pendingBackgroundTasks: [{ kind: "command" }] }),
    thread("research", "🔎 proj 0001 research: x", "running", child),
    thread("sprinter", "🧠 proj 0003 sprinter: x", "running", child),
    thread("sprinter-idle", "🧠 proj 0004 sprinter: x", "completed", child),
    thread("sprinter-gone", "🧠 proj 0005 sprinter: x", "completed", { ...child, archived: true }),
    thread("check-child", "x", "running", child),
    thread("check-idle", "x", "completed", child),
  ];
  const now = new Date().toISOString();
  const record = (id: string, name: string, role?: string) => ({ id, thread: name, at: now, ...(role === undefined ? {} : { role }) });
  const records = [
    record("0001/A", "review-runs"), record("0001/A", "review-done"), record("0002", "review-tasks"), record("0001", "research", "research"), record("0001/A", "nowhere", "worker"),
    record("0003", "sprinter", "sprinter"), record("0004", "sprinter-idle", "sprinter"), record("0005", "sprinter-gone", "sprinter"), record("pm/one", "check-child"), record("pm/two", "check-idle"),
  ];
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "reviews.json"), JSON.stringify(records));
  return { threads, records };
}

/** The `t3` command line over the same threads: its list has the project's top-level threads, newest first; `show` has any thread. */
const cliOver = (threads: readonly MockThread[]) => async (_root: string, args: readonly string[]) => {
  if (args[1] === "list") {
    return ok(threads.filter((t) => t.projectId === "p1" && t.archived !== true && t.relationshipToParent !== "subagent").map(listItem));
  }
  const t = threads.find((x) => x.threadId === args[2]);
  return t === undefined ? { status: 1, stdout: "", stderr: `Thread ${args[2]} was not found.` } : ok({ thread: detailOf(t) });
};

/**
 * A snapshot without what only the sign-in tells (a turn's start, the text of the questions) and with the running checkouts in one order (each
 * is noted when its read ends).
 */
const comparable = (t3: any): any => ({
  ...t3,
  occupied: [...t3.occupied].sort((a: any, b: any) => (a.id < b.id ? -1 : 1)),
  turns: new Map([...t3.turns].map(([id, t]: [string, any]) => [id, { ...t, startedAt: null }])),
  waiting: new Map([...t3.waiting].map(([id, x]: [string, any]) => [id, { ...x, questions: null }])),
});

test("the sign-in and the t3 command line give the same snapshot of the same threads, whole and for one item or braid", async () => {
  const w = world();
  const { threads, records } = everyKind(w.root);
  const mock = await startT3Mock();
  try {
    mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) }], threads };
    const signIn = async () => mcpClient(mock.url, () => MOCK_TOKEN);
    const prs = async () => new Map([[5, true], [6, false]]);
    let whole: any;
    for (const only of [undefined, "0001/A", "0002", { braid: "0001" }, { braid: "0002" }, { braid: "0003" }]) {
      // The whole read says which braid it is for, as `braid status` does: over the sign-in a recorded thread no list names is asked about only
      // when it is the command's own (0097/O), and the command line asks about every one.
      const scope = { reviews: records, prs, ...(only === undefined ? { own: { braid: "0001" } } : { only }) };
      const byCli = await readSnapshot(w.root, { ...scope, run: cliOver(threads), signIn: null });
      const signed = await readSnapshot(w.root, { ...scope, run: () => assert.fail("the sign-in answers"), signIn });
      assert.equal(signed.status.state, "ok");
      assert.deepEqual(comparable(signed), comparable(byCli), `scope ${JSON.stringify(only ?? "whole")}`);
      whole ??= signed;
    }
    // The threads did reach every part a command decides on: two empty snapshots would agree too.
    const ids = (key: string) => (whole.threads.get(key) ?? []).map((t: any) => t.id).sort();
    assert.deepEqual(ids("0001/A"), ["asks", "has-child", "placed", "review-runs"]);
    assert.deepEqual(ids("0002"), ["listed-folder", "review-tasks", "waits-thread", "watches-done", "watches-pending"]);
    assert.deepEqual(ids("0001"), ["research"]);
    assert.deepEqual([...whole.coordinators.keys()].sort(), ["0001", "0003"]);
    assert.deepEqual([whole.idleCoordinators.get("0002").id, whole.idleCoordinators.get("0004").id, whole.idleCoordinators.has("0005")], ["coord-2", "sprinter-idle", false]);
    assert.deepEqual([...whole.waiting.keys()].sort(), ["asks", "coord", "review-runs"]);
    assert.deepEqual([whole.idle.size, whole.ideaThreads.size, whole.pmChecks.length, whole.turns.size, whole.unread.has("nowhere")], [2, 1, 2, 1, true]);
  } finally {
    await mock.close();
  }
});

test("status, next, accept and drop say the same over the sign-in and the t3 command line", async () => {
  const w = world();
  const { threads } = everyKind(w.root);
  mkdirSync(join(w.root, "braids", "0003-next"), { recursive: true });
  writeFileSync(join(w.root, "braids", "0003-next", "brief.md"), `---\nid: '0003'\ntitle: "T 0003"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  const mock = await startT3Mock();
  try {
    mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) }], threads };
    const said = async (way: object): Promise<string[]> => {
      const src = { ...w.opts, ...way };
      const refused = (run: Promise<unknown>) => run.then(() => assert.fail("it went on"), (e: Error) => e.message);
      return [
        await statusCommand(w.root, ["0001"], src),
        await statusCommand(w.root, ["0002"], src),
        await nextCommand(w.root, ["0001"], src),
        await refused(acceptCommand(w.root, ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge"], src)),
        await refused(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], src)),
        await refused(dropCommand(w.root, ["0001/A", "--why", "x"], src)),
        await refused(dropCommand(w.root, ["0003", "--why", "x"], src)),
      ];
    };
    const byCli = await said({ t3: cliOver(threads), signIn: null });
    const signed = await said({ t3: () => assert.fail("the sign-in answers"), signIn: async () => mcpClient(mock.url, () => MOCK_TOKEN) });
    assert.deepEqual(signed, byCli);
    assert.match(byCli[3] ?? "", /thread for 0001\/A is still running/);
    assert.match(byCli[4] ?? "", /thread for 0002 is still running/);
    assert.match(byCli[6] ?? "", /the coordinator of 0003 is running/);
  } finally {
    await mock.close();
  }
});

/** A signed-in T3 whose thread list never ends. */
const endless = (root: string) => {
  let pages = 0;
  const callTool = async (tool: string) => {
    if (tool === "t3_project_list") {
      return { projects: [{ id: "p1", workspaceRoot: mainCheckout(root) }] };
    }
    pages += 1;
    return { threads: [{ ...row(`t${pages}`, "x", "completed"), worktreePath: "/w/x" }], nextCursor: pages };
  };
  return { client: { call: async () => ({}), callTool }, pages: () => pages };
};

test("a thread list that doesn't end after 100 pages is no answer, for every reader of one", async () => {
  const w = world();
  // The commands' read: the command line is asked instead, and the note says why.
  const cut = endless(w.root);
  const used = cli();
  const said: string[] = [];
  assert.equal(await readSignedIn(w.root, {}, async () => cut.client, undefined, (why: string) => void said.push(why)), null);
  // The two lists read side by side each run to the limit; the live list after them is never asked.
  assert.equal(cut.pages(), 200);
  assert.match(said.join(), /the list didn't end after 100 pages/);
  assert.equal((await readSnapshot(w.root, { run: used.run, signIn: async () => endless(w.root).client })).status.state, "ok");
  assert.ok(used.calls[0]?.startsWith("thread list"));
  // The lists others share: the live one (the board, the stop step), the unsettled one (the tidier, `braid clean <n>`), a command's own.
  for (const list of [mcp.listLive, mcp.listUnsettled, (c: unknown) => mcp.listAsked(c, "p1")]) {
    await assert.rejects(list(endless(w.root).client), /the list didn't end after 100 pages/);
  }
  // The board reads by the command line and says so; the stop step stops nothing; clean's live list says why it can't be trusted.
  const warned: string[] = [];
  const hub = mcp.boardT3({ client: () => endless(w.root).client, warn: (l: string) => void warned.push(l) });
  let fell = 0;
  await hub.project(w.root).read(async () => (fell++, { status: { state: "ok" }, threads: new Map() }));
  assert.equal(fell, 1);
  assert.match(warned.join(), /didn't end after 100 pages\); reading it by the t3 command line/);
  const stop: string[] = [];
  assert.equal(await tickMcp(endless(w.root).client, (l: string) => void stop.push(l)).live(), null);
  assert.match(stop.join(), /nothing is stopped this refresh/);
  assert.deepEqual(await liveThreads(endless(w.root).client), { why: "T3's live thread list didn't end" });
});

test("a project of exactly 100 pages is read whole: an agent on the last one is found", async () => {
  const w = world();
  const pages = new Map<string, number>();
  const client = {
    call: async () => ({}),
    callTool: async (tool: string, args: any) => {
      if (tool === "t3_project_list") {
        return { projects: [{ id: "p1", workspaceRoot: mainCheckout(w.root) }] };
      }
      if (tool === "t3_thread_read") {
        return { thread: { status: "running", pendingRequestCount: 0 } };
      }
      const list = JSON.stringify({ ...args, cursor: undefined });
      const page = (pages.get(list) ?? 0) + 1;
      pages.set(list, page);
      return page === 100 ? { threads: [row("last", "🔨 proj 0002 worker: story")], nextCursor: null } : { threads: [row(`t${page}`, "x", "completed")], nextCursor: page };
    },
  };
  const out = await readSnapshot(w.root, { signIn: async () => client, only: "0002" });
  assert.deepEqual(out.threads.get("0002").map((t: any) => t.id), ["last"]);
});

test("the signed-in read's own limit gives no answer, and the command line is asked", async () => {
  const w = world();
  const slow = fakeT3(w.root, many(), { slow: { t3_thread_list: 300 } });
  assert.equal(await readSignedIn(w.root, {}, slow.signIn, 50), null);
  await wait(400);
  assert.deepEqual(slow.reads(), [], "nothing is asked after the limit");
});

test("a recorded thread that the project's list doesn't name is read by its id; one T3 doesn't have is an answer", async () => {
  const w = world();
  recordReview(w.root, "0002", "in-another-project", undefined, null, "worker");
  recordReview(w.root, "0002", "deleted", undefined, null, "worker");
  const t3 = fakeT3(w.root, [row("in-another-project", "x", "running", { projectId: "p2", relationshipToParent: "subagent" })]);
  const tally = { listed: false, shows: null, answered: 0 };
  const out = await readSnapshot(w.root, { signIn: t3.signIn, only: "0002", tally });
  assert.deepEqual(t3.reads(), ["deleted", "in-another-project"]);
  assert.deepEqual(out.threads.get("0002").map((t: any) => t.id), ["in-another-project"]);
  assert.equal(unfinished(tally), null);
});

test("accept names an agent it found though T3 refused another thread, and refuses when only the refusal is left", async () => {
  const w = world();
  const runner = (rows: readonly Row[]) => async (_root: string, args: readonly string[]) => (args[1] === "list" ? ok(rows) : args[2] === "refused" ? { status: 1, stdout: "", stderr: "Error: database is locked" } : ok({ thread: { status: "running" } }));
  recordReview(w.root, "0002", "refused", undefined, null, "review");
  const accept = (rows: readonly Row[]) => acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...w.opts, t3: runner(rows), signIn: null });
  await assert.rejects(accept([row("mine", "🔨 proj 0002 worker: story")]), /a worker thread for 0002 is still running \(mine, /);
  await assert.rejects(accept([]), /1 of 1 thread shows didn't finish\), so a running worker can't be ruled out/);
});

test("start says that T3 couldn't be read, and drop finds a braid's running sprinter, by both ways", async () => {
  const w = world();
  const put = (id: string) => {
    mkdirSync(join(w.root, "braids", `${id}-next`), { recursive: true });
    writeFileSync(join(w.root, "braids", `${id}-next`, "brief.md"), `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  };
  put("0003");
  put("0004");
  w.setT3Down(true);
  assert.match(await startCommand(w.root, ["0003", "--no-worktree"], w.opts), /^branch braid\/0003-next\n[\s\S]*note: T3 could not be read \(T3 is not running .*a running agent can't be ruled out\n$/);
  recordReview(w.root, "0004", "sprinter", undefined, null, "sprinter");
  const rows = [row("sprinter", "🧠 proj 0004 sprinter: x", "running", { relationshipToParent: "subagent" })];
  const run = async (_root: string, args: readonly string[]) => (args[1] === "list" ? ok([]) : ok({ thread: rows[0] }));
  for (const way of [{ t3: run, signIn: null }, { t3: cli().run, signIn: fakeT3(w.root, rows).signIn }]) {
    await assert.rejects(dropCommand(w.root, ["0004", "--why", "x"], { ...w.opts, ...way }), /the coordinator of 0004 is running/);
  }
});

/** A project with braid 0005 (strands A and B), the unanswered thread `refused` recorded for `items` in that order and listed as `rows`, and `braid drop` there. */
function dropWithUnread(items: readonly string[], rows: readonly Row[] = []) {
  const w = world();
  const put = (path: string, id: string) => {
    mkdirSync(join(w.root, "braids", path), { recursive: true });
    writeFileSync(join(w.root, "braids", path, "brief.md"), `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  };
  put("0005-next", "0005");
  put("0005-next/A-one", "0005/A");
  put("0005-next/B-two", "0005/B");
  for (const item of items) {
    recordReview(w.root, item, "refused", undefined, null, "worker");
  }
  const run = async (_root: string, args: readonly string[]) => (args[1] === "list" ? ok(rows) : { status: 1, stdout: "", stderr: "Error: database is locked" });
  return (id: string) => dropCommand(w.root, [id, "--why", "x"], { ...w.opts, t3: run, signIn: null });
}
const refusedOver = (id: string) => new RegExp(`${id} can't be checked for work under way: T3 could not read thread refused; try again, or drop it anyway with --force; nothing was recorded$`);

test("drop refuses over a thread of the item that T3 gave no answer for and names it; one of another strand is a note", async () => {
  const drop = dropWithUnread(["0005/A"]);
  for (const id of ["0005/A", "0005"]) {
    await assert.rejects(drop(id), refusedOver(id));
  }
  const other = await drop("0005/B");
  assert.match(other.stdout, /^0005\/B: Planned → Dropped/);
  assert.match(other.stderr, /note: T3 could not read thread refused; an agent running there can't be ruled out\n$/);
});

test("a thread recorded for two strands holds the drop of each, whichever was recorded last", async () => {
  for (const items of [["0005/A", "0005/B"], ["0005/B", "0005/A"]]) {
    const drop = dropWithUnread(items);
    for (const id of items) {
      await assert.rejects(drop(id), refusedOver(id));
    }
  }
});

test("an unanswered thread in the item's checkout holds the drop of the strand and its braid, whatever its title; one elsewhere by every sign is a note", async () => {
  const listed = (title: string, folder: string | null) => dropWithUnread([], [row("refused", title, "running", folder === null ? {} : { worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", folder) })]);
  const inA = listed("🔨 proj 0007 worker: x", "0005-A");
  for (const id of ["0005/A", "0005"]) {
    await assert.rejects(inA(id), refusedOver(id));
  }
  const other = await inA("0005/B");
  assert.match(other.stdout, /^0005\/B: Planned → Dropped/);
  assert.match(other.stderr, /note: T3 could not read thread refused; an agent running there can't be ruled out\n$/);
  await assert.rejects(listed("👀 proj 0005/A review: x", "0005-B")("0005/A"), refusedOver("0005/A"), "its title names the item, in any role");
  await assert.rejects(listed("🔨 proj 0007 worker: x", null)("0005/A"), refusedOver("0005/A"), "its row names no folder");
});

test("in a project of hundreds of threads a command makes one call per page of its lists and one per running or unlisted thread", async () => {
  const w = world();
  const rows = [...Array.from({ length: 440 }, (_, i) => row(`old-${i}`, `🔨 proj ${String(5000 + i)} worker: x`, "completed", i % 2 === 0 ? { settled: true } : { relationshipToParent: "subagent" })), ...many()];
  for (let i = 1; i < 41; i += 2) {
    recordReview(w.root, "0001/A", `old-${i}`, undefined, null, "review");
  }
  const mock = await startT3Mock();
  try {
    mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) }], threads: rows.map((r) => ({ ...r, updatedAt: "2026-12-22T10:00:00.000Z" }) as never) };
    const signIn = async () => mcpClient(mock.url, () => MOCK_TOKEN);
    await nextCommand(w.root, ["0001"], { ...w.opts, t3: () => assert.fail("no command line"), signIn });
    const count = (name: string) => mock.requests.filter((r) => r.params["name"] === name).length;
    assert.deepEqual([count("t3_project_list"), count("t3_thread_list"), count("t3_thread_read")], [1, 9, 10], "450 threads, 10 running, 20 recorded children finished: 3 pages and the first again, twice, and one live page");
  } finally {
    await mock.close();
  }
});

// 0097/O: a command asks for the threads it needs, not every thread the project had.

/** A thread of the mock's world: completed, unsettled, top-level; `minute` places it in the newest-first lists. */
const thread = (threadId: string, title: string, minute: number, extra: Record<string, unknown> = {}): Row => ({ ...row(threadId, title, "completed", extra), projectId: "p1", updatedAt: new Date(Date.UTC(2026, 11, 1) + minute * 60_000).toISOString() });
const agentFolder = (folder: string) => ({ worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", folder) });
/** Pages cut by size, of different lengths, as T3 cuts them. */
const cutPages = (from: number): number => [22, 18, 25, 19][from % 4] as number;

async function mockWorld(root: string, threads: readonly object[], pageRows: ((from: number) => number) | null = cutPages) {
  const mock = await startT3Mock();
  mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(root) }], threads: threads as never };
  mock.switches.pageRows = pageRows;
  const of = (name: string) => mock.requests.filter((r) => r.params["name"] === name).map((r) => r.params["arguments"] as any);
  return { mock, signIn: async () => mcpClient(mock.url, () => MOCK_TOKEN), lists: () => of("t3_thread_list"), reads: () => of("t3_thread_read").map((a) => a.threadId as string) };
}
test("in a project of 2000 threads of which 20 work, status, launch, accept and clean <id> ask for at most 15 list pages and read no old record of another braid", async () => {
  const w = world();
  const child = (settled: boolean) => ({ relationshipToParent: "subagent", settled });
  // 82 threads are no subagent; 57 are unsettled; 20 work (8 of them top-level); the rest are finished subagents, settled.
  const threads = [
    ...Array.from({ length: 8 }, (_, i) => thread(`top-run-${i}`, "x", 5000 + i, { status: "running", detail: agentFolder("elsewhere") })),
    ...Array.from({ length: 74 }, (_, i) => thread(`top-${i}`, "x", 3000 + i, { settled: true })),
    ...Array.from({ length: 12 }, (_, i) => thread(`sub-run-${i}`, "x", 4000 + i, { ...child(false), status: "running", detail: agentFolder("elsewhere") })),
    ...Array.from({ length: 37 }, (_, i) => thread(`sub-open-${i}`, "x", 2000 + i, child(false))),
    ...Array.from({ length: 1869 }, (_, i) => thread(`old-${i}`, "x", i, child(true))),
  ];
  // `launch` reads T3 for a strand ready to start, whose brief and BRAID.md name a model.
  const put = (path: string, text: string) => {
    mkdirSync(join(w.root, path, ".."), { recursive: true });
    writeFileSync(join(w.root, path), text);
  };
  put("braids/0001-alpha/B-second/brief.md", brief("0001/B", "To Do").replace("labels: []", "labels: ['kind:task', 'tier:M']"));
  put("BRAID.md", "---\nmain: main\nci: [verify]\nmodels:\n  worker:\n    task: claude_ok / claude-sonnet-5-5 / effort=medium\n---\n");
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "a strand to launch");
  git(w.root, "push", "-q", "origin", "braid/0001-alpha", "HEAD:refs/heads/main");
  git(w.root, "fetch", "-q", "origin");
  for (let i = 0; i < 200; i++) {
    recordReview(w.root, "0009", `old-${i}`, undefined, null, "worker");
  }
  const used = cli();
  const src = { ...w.opts, t3: used.run };
  const commands: [string, (signIn: unknown) => Promise<unknown>][] = [
    ["status", (signIn) => statusCommand(w.root, ["0001"], { ...src, signIn })],
    ["launch", (signIn) => launchCommand(w.root, ["0001/B", "--role", "worker"], { caches: fileURLToPath(new URL("./fixtures/limits", import.meta.url)), now: () => new Date("2026-11-21T18:05:00.000Z"), src: { ...src, signIn }, gh: src.gh })],
    ["accept", (signIn) => acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...src, signIn })],
    ["clean", (signIn) => cleanCommand(w.root, ["0001"], { ...src, signIn, live: () => Promise.resolve({ threads: [] }) }, process.env)],
  ];
  for (const [name, run] of commands) {
    const t3 = await mockWorld(w.root, threads);
    try {
      // What the command then does with its item is not this test's; the reads are made before it.
      await run(t3.signIn).catch(() => {});
      assert.ok(t3.lists().length > 0, `${name} read the lists`);
      assert.ok(t3.lists().length <= 15, `${name}: ${t3.lists().length} list pages`);
      assert.deepEqual(t3.reads().filter((id) => id.startsWith("old-")), [], name);
      assert.deepEqual(used.calls, [], `${name}: no command line`);
    } finally {
      await t3.mock.close();
    }
  }
});

test("the signed-in read finds what the command line finds: subagents at depth two, recorded or not, settled or not, and settled threads that started again", async () => {
  const w = world();
  const child = (settled: boolean, parent: string) => ({ relationshipToParent: "subagent", parentThreadId: parent, settled });
  const waits = (childThreadId: string) => [{ kind: "subagent", childThreadId, description: "a child" }];
  const threads = [
    // A settled top-level thread that runs again, and a coordinator that is idle.
    thread("again", "🔨 proj 0002 worker: story", 1, { status: "running", settled: true, detail: agentFolder("0002") }),
    thread("coord", "🧵 proj 0001 coordinator: x", 2, { settled: true }),
    // A working subagent of a settled parent, and its own child, one of each recorded.
    thread("mid", "x", 3, { ...child(true, "coord"), status: "waiting", pendingBackgroundTasks: waits("deep"), detail: agentFolder("0001-A") }),
    thread("deep", "x", 4, { ...child(false, "mid"), status: "running", detail: agentFolder("0001-A") }),
    // Settled and recorded, with a command still pending: in none of the lists, so read by its id.
    thread("kept", "x", 5, { ...child(true, "coord"), pendingBackgroundTasks: [{ kind: "command", description: "a long command" }], detail: agentFolder("0001-A") }),
    thread("done", "x", 6, { ...child(true, "coord"), detail: agentFolder("0001-A") }),
  ];
  for (const id of ["mid", "kept", "done"]) {
    recordReview(w.root, "0001/A", id, undefined, null, "review");
  }
  const t3 = await mockWorld(w.root, threads);
  try {
    const signed = await readSnapshot(w.root, { run: () => assert.fail("no command line"), signIn: t3.signIn, own: { braid: "0001" } });
    const run = async (_root: string, args: readonly string[]) =>
      args[1] === "list" ? ok(threads.filter((t) => t["relationshipToParent"] !== "subagent").map((t) => listItem(t as never))) : ok({ thread: detailOf(threads.find((t) => t.threadId === args[2]) as never) });
    const cliRead = await readSnapshot(w.root, { run, signIn: null });
    const agents = (t: any) => [...t.threads].map(([item, list]: any) => [item, list.map((x: any) => x.id).sort()]).sort();
    assert.deepEqual(agents(signed), agents(cliRead));
    assert.deepEqual(agents(signed), [["0001/A", ["kept", "mid"]], ["0002", ["again"]]]);
    assert.ok(signed.idleCoordinators.has("0001"));
    assert.ok(t3.reads().includes("kept"), "read by its id");
  } finally {
    await t3.mock.close();
  }
});

test("a thread that moves to the front of a list, or leaves it, while its pages are read is not lost", async () => {
  const w = world();
  const threads = Array.from({ length: 60 }, (_, i) => thread(`t-${i}`, "x", 100 - i, { status: "running" }));
  for (const change of ["moves", "leaves"] as const) {
    const t3 = await mockWorld(w.root, threads.map((t) => ({ ...t })));
    try {
      const client = await t3.signIn();
      let done = false;
      const changing = {
        ...client,
        callTool: async (tool: string, args: any) => {
          // Before the second page: a thread of the third one moves to the front, or one of the first leaves.
          if (!done && args.cursor !== undefined) {
            done = true;
            const world = t3.mock.switches.world!;
            if (change === "moves") {
              Object.assign(world.threads[50] as object, { updatedAt: new Date(Date.UTC(2027, 0, 1)).toISOString() });
            } else {
              world.threads.splice(1, 1);
            }
          }
          return client.callTool(tool, args);
        },
      };
      const ids = (await mcp.listLive(changing)).map((r: any) => r.threadId);
      const expected = threads.map((t) => t.threadId).filter((id) => change === "moves" || id !== "t-1");
      assert.deepEqual(expected.filter((id) => !ids.includes(id)), [], change);
    } finally {
      await t3.mock.close();
    }
  }
});

/** A signed-in T3 whose lists hold 60 threads, 20 a page; `answer` changes what a page says. */
const broken = (root: string, answer: (page: { threads: Row[]; nextCursor: number | null; total: number }, from: number) => object) => ({
  call: async () => ({}),
  callTool: async (tool: string, args: any) => {
    if (tool === "t3_project_list") {
      return { projects: [{ id: "p1", workspaceRoot: mainCheckout(root) }] };
    }
    const from: number = args.cursor ?? 0;
    const threads = Array.from({ length: Math.min(20, 60 - from) }, (_, i) => row(`t-${from + i}`, "x", "completed"));
    return answer({ threads, nextCursor: from + 20 < 60 ? from + 20 : null, total: 60 }, from);
  },
});

test("a list with a page missing, or a total that is larger than its rows, is no answer: accept goes by the command line and refuses when that gives none", async () => {
  const w = world();
  const cases = {
    missing: broken(w.root, (p, from) => ({ ...p, nextCursor: from === 0 ? 40 : p.nextCursor })),
    larger: broken(w.root, (p) => ({ ...p, total: 61 })),
    endless: broken(w.root, (p) => ({ ...p, nextCursor: 20 })),
  };
  for (const [name, client] of Object.entries(cases)) {
    await assert.rejects(mcp.listAsked(client, "p1"), name === "endless" ? /the list didn't end/ : /the list's rows don't add up/, name);
    const down = async () => ({ status: 1, stdout: "", stderr: "Error: down" });
    await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...w.opts, t3: down, signIn: async () => client }), /a running worker can't be ruled out/, name);
  }
});

test("a signed-in read that runs out of time says how many pages and rows it got", async () => {
  const w = world();
  const fast = broken(w.root, (p) => p);
  const slow = { ...fast, callTool: async (tool: string, args: any) => (tool === "t3_thread_list" && (await wait(200)), fast.callTool(tool, args)) };
  const said: string[] = [];
  assert.equal(await readSignedIn(w.root, {}, async () => slow, 500, (why: string) => void said.push(why)), null);
  assert.match(said.join(), /^no answer within 0\.5 s; got \d+ list pages, \d+ of \d+ rows$/);
});

test("the board's list of settled threads, which is only shown, is taken as it came though its total changes on every read", async () => {
  const w = world();
  // The braid's coordinator is the oldest of 30 settled threads, so on the list's second page.
  const threads = [thread("coord", "🧵 proj 0001 coordinator: x", 0, { settled: true }), ...Array.from({ length: 29 }, (_, i) => thread(`old-${i}`, "x", 1 + i, { settled: true }))];
  const t3 = await mockWorld(w.root, threads);
  try {
    let reads = 0;
    const client = await t3.signIn();
    const changing = {
      ...client,
      callTool: async (tool: string, args: any) => {
        const out: any = await client.callTool(tool, args);
        return tool === "t3_thread_list" && args.settled === true ? { ...out, total: out.total + reads++ } : out;
      },
    };
    let fell = 0;
    const hub = mcp.boardT3({ client: () => changing, warn: () => {} });
    const out = await hub.project(w.root).read(async () => {
      fell += 1;
      return { status: { state: "ok" }, threads: new Map() };
    });
    assert.equal(fell, 0, "the command line was not needed");
    assert.ok(out.idleCoordinators.has("0001"));
    assert.equal(reads, 2, "each page once");
  } finally {
    await t3.mock.close();
  }
});

test("signed in, another braid's sprinter that no list names is read by its id: idle it is its braid's coordinator, archived it is none", async () => {
  const w = world();
  const fix = (threadId: string, archived: boolean) => thread(threadId, "x", 1, { relationshipToParent: "subagent", settled: true, archived });
  recordReview(w.root, "0001", "spr-idle", undefined, null, "sprinter");
  recordReview(w.root, "0002", "spr-gone", undefined, null, "sprinter");
  const t3 = await mockWorld(w.root, [fix("spr-idle", false), fix("spr-gone", true)]);
  try {
    const out = await readSnapshot(w.root, { run: () => assert.fail("no command line"), signIn: t3.signIn });
    assert.deepEqual([out.idleCoordinators.has("0001"), out.idleCoordinators.has("0002")], [true, false]);
    assert.deepEqual(t3.reads().sort(), ["spr-gone", "spr-idle"]);
  } finally {
    await t3.mock.close();
  }
});

function require_t3(): any {
  return t3Module;
}
