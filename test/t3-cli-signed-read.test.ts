// 0097/A: the CLI reads T3 over the sign-in first (src/t3/read.ts), reads only what the command decides on, and a read that hit
// its limit starts nothing more. The sign-in is a fake MCP client that counts its calls; the `t3` command line a fake runner.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { acceptCommand, ok, world } from "./support/done-fixtures.ts";
import { MOCK_TOKEN, startT3Mock } from "./fixtures/t3-mcp-mock.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { readSnapshot }: any = await load("../dist/t3/read.js");
const { unfinished }: any = await load("../dist/board/t3.js");
const t3Module: any = await load("../dist/board/t3.js");
const { mainCheckout } = t3Module;
const { nextCommand }: any = await load("../dist/commands/coordinate.js");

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
        const t = threads.find((x) => x.threadId === args.threadId) as Row;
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

test("a scoped read reads only that item's threads; the project-wide read reads them all", async () => {
  const w = world();
  const scoped = fakeT3(w.root, many());
  await readSnapshot(w.root, { signIn: scoped.signIn, only: "0002" });
  assert.deepEqual(scoped.reads(), ["mine"]);
  const braid = fakeT3(w.root, many());
  await readSnapshot(w.root, { signIn: braid.signIn, only: { braid: "0001" } });
  assert.deepEqual(braid.reads(), ["coord", ...Array.from({ length: 8 }, (_, i) => `other-${i}`)].sort());
  const wide = fakeT3(w.root, many());
  await readSnapshot(w.root, { signIn: wide.signIn });
  assert.equal(wide.reads().length, 10);
});

test("next reads only its braid's threads (the signed-in read and the command line alike)", async () => {
  const w = world();
  const t3 = fakeT3(w.root, many());
  const used = cli(many().map((r) => ({ ...r })));
  await nextCommand(w.root, ["0001"], { ...w.opts, t3: used.run, signIn: t3.signIn });
  assert.deepEqual(t3.reads(), ["coord", ...Array.from({ length: 8 }, (_, i) => `other-${i}`)].sort());
  assert.equal(used.calls.length, 0);
  const cliOnly = cli(many());
  await nextCommand(w.root, ["0001"], { ...w.opts, t3: cliOnly.run, signIn: null });
  const shown = cliOnly.calls.filter((c) => c.startsWith("thread show")).map((c) => c.split(" ")[2]);
  assert.ok(!shown.includes("mine"), `0002's thread is not shown: ${shown.join(",")}`);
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
    assert.deepEqual(reads, ["mine"], "only the braid's thread is read");
  } finally {
    await t3.close();
  }
});

function require_t3(): any {
  return t3Module;
}
