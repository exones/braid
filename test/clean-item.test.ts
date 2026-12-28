import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createServer } from "node:http";
import { test } from "node:test";
import { MOCK_TOKEN, startT3Mock } from "./fixtures/t3-mcp-mock.ts";
import { cleanCommand, git, load, ok, repo, src, startCommand } from "./support/start-fixtures.ts";
import { useStore, type StoredThread } from "./support/t3-store.ts";

// 0159/F: `braid clean <number>` reads only that braid (its card, its PR states, its own recorded threads), decides what the whole-project run decides for it,
// asks T3 about nothing else, keeps its folders when T3 can't be read, and says what it is waiting for. Temp repositories and faked GitHub and T3 only.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { recordReview }: any = await load("../../dist/braids/reviews.js");
const { viewSettled }: any = await load("../../dist/commands/done.js");

const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

/** Braid 0001 (strand A merged, two recorded review children under one parent, one dirty checkout) and an unrelated braid 0002 with a recorded thread of its own. */
async function world() {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  git(r.root, "worktree", "remove", join(r.wt, "proj", "0001-A"));
  mkdirSync(join(r.root, "braids", "0002-other"), { recursive: true });
  writeFileSync(join(r.root, "braids", "0002-other", "brief.md"), `---\nid: '0002'\ntitle: "T 0002"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  const home = join(dirname(r.wt), "t3home");
  mkdirSync(home);
  const child = (name: string) => {
    const path = join(home, `t3-${name}`);
    git(r.root, "worktree", "add", "-q", "--detach", path, "origin/main");
    return path;
  };
  const one = child("one");
  const two = child("two");
  const mine = child("mine");
  writeFileSync(join(two, "work.txt"), "unpushed work");
  recordReview(r.root, "0001/A", "rev1", undefined, { folder: one, branch: null }, "review");
  recordReview(r.root, "0001/A", "rev2", undefined, { folder: two, branch: null }, "review");
  recordReview(r.root, "0002", "other-thread", undefined, { folder: mine, branch: null }, "review");
  const stored: StoredThread[] = [{ id: "coord", folder: r.root }, { id: "rev1", folder: one, parent: "coord" }, { id: "rev2", folder: two, parent: "coord" }, { id: "other-thread", folder: mine, parent: "coord" }];
  useStore(stored);
  const asked: string[] = [];
  const t3 = (_r: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    const id = args[2] ?? "";
    asked.push(id);
    const folder = id === "rev1" ? one : id === "rev2" ? two : id === "other-thread" ? mine : null;
    return Promise.resolve(id === "coord" ? ok({ thread: { status: "completed", worktreePath: r.root, branch: "main", pendingRequestCount: 0 } }) : ok({ thread: { status: "completed", worktreePath: folder, branch: null, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }));
  };
  return { ...r, t3, asked, stored, prs: [merged(5, "braid/0001/A-first")], one, two };
}

/** The lines of a run that name braid 0001's items. */
const ofItem = (out: string) => out.split("\n").filter((l) => /\b0001(\/A)?\b/.test(l));

test("clean <number> decides for its braid what the whole-project run decides", async () => {
  const w = await world();
  const live = () => Promise.resolve({ threads: [] });
  const whole = await cleanCommand(w.root, [], { gh: src(w.prs).gh, t3: w.t3, live }, w.env);
  const item = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3: w.t3, live }, w.env);
  const lines = ofItem(whole);
  assert.ok(lines.length >= 3, `the whole run names the item: ${whole}`);
  // The whole run also says "(would ask you)" on a kept folder only the user can settle, from the cleanup request it rebuilds; the item run opens no request.
  assert.deepEqual(ofItem(item), lines.map((l) => l.replace(/ \(would ask you(: [^)]*)?\)$/, "")));
  assert.match(item, /would remove 0001\/A: review thread rev1: checkout .*t3-one/);
  assert.match(item, /skip 0001\/A: review thread rev2: .*uncommitted changes or untracked files/);
  assert.doesNotMatch(item, /0002|other-thread/);
  // The comparison sees a difference: with the dirty file gone the item run changes, as the whole run does.
  writeFileSync(join(w.one, "late.txt"), "late");
  const changed = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3: w.t3, live }, w.env);
  assert.notDeepEqual(ofItem(changed), lines);
});

test("clean <number> asks T3 only about its own recorded threads (once each, and a shared parent once); the whole run asks about every record", async () => {
  const w = await world();
  const live = () => Promise.resolve({ threads: [] });
  await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3: w.t3, live }, w.env);
  const own = [...w.asked];
  assert.deepEqual([...new Set(own)].sort(), ["coord", "rev1", "rev2"]);
  assert.equal(own.filter((id) => id === "rev1").length, 1, "each thread once");
  assert.equal(own.filter((id) => id === "coord").length, 1, "the parent of both records once");
  w.asked.length = 0;
  await cleanCommand(w.root, [], { gh: src(w.prs).gh, t3: w.t3, live }, w.env);
  assert.ok(w.asked.includes("other-thread"), "the whole-project read asks about braid 0002's thread (the control that the check can fail)");
});

test("clean <number> keeps a checkout that a running thread of another braid's old record (no folder) works in, as the whole run does", async () => {
  const w = await world();
  const live = () => Promise.resolve({ threads: [] });
  recordReview(w.root, "0002", "old-thread", undefined, null, "review");
  useStore([...w.stored, { id: "old-thread", folder: w.one, parent: "coord", run: "running" }]);
  // T3's list doesn't show it (a subagent); `thread show` says it runs in braid 0001's rev1 checkout, and so does T3's database.
  const t3 = (r: string, args: readonly string[]) =>
    args[1] === "show" && args[2] === "old-thread"
      ? Promise.resolve(ok({ thread: { status: "running", worktreePath: w.one, branch: null, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }))
      : w.t3(r, args);
  const whole = await cleanCommand(w.root, [], { gh: src(w.prs).gh, t3, live }, w.env);
  const item = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3, live }, w.env);
  assert.match(whole, /skip 0001\/A: review thread rev1: .*running thread old-thread uses the checkout/);
  assert.match(item, /skip 0001\/A: review thread rev1: .*T3's database has it as the checkout of thread old-thread/);
  assert.doesNotMatch(item, /would remove 0001\/A: review thread rev1/);
});

/** Six old records of braid 0002 that name no folder, their threads stopped subagents of the coordinator in T3's database. */
function oldRecords(w: Awaited<ReturnType<typeof world>>, more: readonly StoredThread[] = []): string[] {
  const ids = [0, 1, 2, 3, 4, 5].map((i) => `old-${i}`);
  ids.forEach((id) => recordReview(w.root, "0002", id, undefined, null, "review"));
  useStore([...w.stored, ...ids.map((id) => ({ id, parent: "coord" })), ...more]);
  return ids;
}

test("clean <number> asks T3 about no other braid's records, dry run and --yes, with a thread list and without one", async () => {
  const live = () => Promise.resolve({ threads: [] });
  for (const yes of [[], ["--yes"]]) {
    for (const signedIn of [false, true]) {
      const w = await world();
      const old = oldRecords(w);
      const t = signedT3(w);
      await cleanCommand(w.root, ["0001", ...yes], { gh: src(w.prs).gh, t3: w.t3, live, ...(signedIn ? { signIn: t.signIn } : {}) }, w.env);
      const asked = [...w.asked, ...(signedIn ? t.reads() : [])];
      assert.ok(asked.includes("rev1"), `the control: the item's own records are asked about (${asked.join()})`);
      assert.deepEqual(asked.filter((id) => old.includes(id) || id === "other-thread"), [], `${yes.join()} signed in: ${signedIn}`);
    }
  }
});

test("clean <number> keeps a worktree that another braid's thread has, running or idle, by T3's database, and says why when it can't be read; T3's command line answering or down", async () => {
  const live = () => Promise.resolve({ threads: [] });
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  for (const run of ["running", "completed"]) {
    const w = await world();
    const tree = join(w.wt, "proj", "0001-A");
    git(w.root, "worktree", "add", "-q", tree, "braid/0001/A-first");
    oldRecords(w, [{ id: "elsewhere", folder: tree, parent: "coord", run }]);
    recordReview(w.root, "0002", "elsewhere", undefined, null, "worker");
    for (const t3 of [w.t3, down]) {
      const out = await cleanCommand(w.root, ["0001", "--yes"], { gh: src(w.prs).gh, t3, live }, w.env);
      assert.match(out, /skip 0001\/A: worktree .*0001-A and branch .*T3's database has it as the checkout of thread elsewhere/, run);
      assert.ok(existsSync(tree), out);
    }
  }
  const w = await world();
  const tree = join(w.wt, "proj", "0001-A");
  git(w.root, "worktree", "add", "-q", tree, "braid/0001/A-first");
  const before = process.env["BRAID_T3_DB"];
  try {
    process.env["BRAID_T3_DB"] = join(dirname(w.wt), "no-such.sqlite");
    for (const t3 of [w.t3, down]) {
      const out = await cleanCommand(w.root, ["0001", "--yes"], { gh: src(w.prs).gh, t3, live }, w.env);
      assert.match(out, /skip 0001\/A: worktree .*0001-A and branch .*T3's database can't (say|rule out)/);
      assert.ok(existsSync(tree), out);
    }
  } finally {
    process.env["BRAID_T3_DB"] = before;
  }
});

test("clean --yes of one item removes its own folders that only its own stopped threads have, with other braids' old records there and no thread list", async () => {
  const w = await world();
  const tree = join(w.wt, "proj", "0001-A");
  git(w.root, "worktree", "add", "-q", tree, "braid/0001/A-first");
  recordReview(w.root, "0001/A", "work1", undefined, { folder: tree, branch: null }, "worker");
  oldRecords(w, [{ id: "work1", folder: tree, parent: "coord" }]);
  const out = await cleanCommand(w.root, ["0001", "--yes"], { gh: src(w.prs).gh, t3: w.t3, live: () => Promise.resolve({ threads: [] }) }, w.env);
  assert.match(out, /removed 0001\/A: review thread rev1: checkout .*t3-one/);
  assert.equal(existsSync(tree), false, out);
  assert.equal(existsSync(w.one), false, out);
});

test("the signed-in thread list says why it gives no answer, with no token, address or path in it", async () => {
  const { signedInThreads }: any = await load("../../dist/t3/live.js");
  const store = (entry: unknown) => ({ read: () => Promise.resolve(entry), write: () => Promise.resolve(), remove: () => Promise.resolve() });
  const auto = () => ({ access: "auto" });
  let mode = "";
  const server = createServer((req, res) => {
    const reply = (status: number, result: object) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    req.resume();
    if (mode === "silent") {
      return;
    }
    if (mode === "refused") {
      reply(401, {});
    } else if (mode === "error") {
      reply(200, { isError: true, structuredContent: { code: "list_failed", message: "secret-token at C:\\Users\\someone on http://127.0.0.1" } });
    } else {
      reply(200, { structuredContent: { threads: mode === "full" ? [{ threadId: "a" }] : [], ...(mode === "endless" ? { nextCursor: "more" } : {}) } });
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  const entry = { expiresAt: "2999-01-01T00:00:00Z", mcpUrl: `http://127.0.0.1:${port}/mcp`, token: "secret-token" };
  const why = async (options: object): Promise<unknown> => ((await signedInThreads({ store: store(entry), settings: auto, ...options })()) as { why?: string }).why;
  const at = async (m: string, options: object = {}): Promise<unknown> => ((mode = m), why(options));
  try {
    assert.equal(await why({ settings: () => ({ access: "cli" }) }), "T3 access is `cli`");
    assert.equal(await why({ store: store(null) }), "braid isn't signed in to T3: `braid t3 login`");
    assert.equal(await why({ store: store({ ...entry, expiresAt: "2000-01-01T00:00:00Z" }) }), "braid's T3 sign-in has expired: `braid t3 login`");
    assert.equal(await why({ store: { read: () => Promise.reject(new Error("C:\\Users\\someone")) } }), "braid's T3 sign-in couldn't be read");
    assert.match(String(await why({ store: store({ ...entry, mcpUrl: "http://127.0.0.1:1/mcp" }) })), /^T3 is unreachable( \([A-Z0-9_]+\))?$/);
    assert.equal(await at("silent", { timeoutMs: 200 }), "T3 gave no answer within 200 ms");
    assert.equal(await at("refused"), "T3 refused the sign-in: `braid t3 login`");
    assert.equal(await at("error"), "T3 answered with an error (list_failed)");
    assert.equal(await at("empty"), "T3's thread list is empty");
    assert.equal(await at("endless"), "T3's thread list was cut off: too many pages");
    assert.equal(await at("full"), undefined, "a list is no reason");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("a page of the thread list that gets no answer is asked once more: a dropped connection or a slow page doesn't lose the list", async () => {
  const { signedInThreads }: any = await load("../../dist/t3/live.js");
  const entry = { expiresAt: "2999-01-01T00:00:00Z", token: "t" };
  let requests = 0;
  let first: "drop" | "silent" = "drop";
  const server = createServer((req, res) => {
    req.resume();
    if (++requests % 2 === 1) {
      return void (first === "drop" ? req.socket.destroy() : undefined);
    }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { threads: [{ threadId: "a" }] } } }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  const store = { read: () => Promise.resolve({ ...entry, mcpUrl: `http://127.0.0.1:${port}/mcp` }) };
  const list = signedInThreads({ store, settings: () => ({ access: "auto" }), timeoutMs: 1000 });
  try {
    assert.deepEqual(await list(), [{ threadId: "a" }], "after a dropped connection");
    first = "silent";
    assert.deepEqual(await list(), [{ threadId: "a" }], "after a page that gave no answer in time");
    assert.equal(requests, 8, "each of the two lists, twice");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("clean says a thread's record is kept, not its checkout, when T3 gives no answer and the folder is gone", async () => {
  const { McpError }: any = await load("../../dist/t3mcp/client.js");
  const w = await world();
  recordReview(w.root, "0001/A", "away", undefined, { folder: join(w.root, "no-such-folder"), branch: null }, "review");
  const t = signedT3(w);
  const client = await t.signIn();
  const signIn = async () => ({ ...client, callTool: (tool: string, args: any) => (tool === "t3_thread_read" && args.threadId === "away" ? Promise.reject(new McpError("error", "T3 MCP tool t3_thread_read: overloaded", "overloaded")) : client.callTool(tool, args)) });
  const out = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3: w.t3, live: () => Promise.resolve({ threads: [] }), signIn }, w.env);
  assert.match(out, /skip 0001\/A: review thread away: T3 didn't answer for the thread, so the record is kept/);
});

test("clean <number> keeps its checkouts when T3 can't be read", async () => {
  const w = await world();
  const down = () => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is not running" });
  const out = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3: down, live: () => Promise.resolve({ threads: [] }) }, w.env);
  assert.match(out, /skip 0001\/A: review thread rev1: T3 could not be read, so its checkout is kept/);
  assert.doesNotMatch(out, /would remove 0001\/A: review thread/);
  assert.match(out, /note: T3 could not be read/);
});

test("a slow read says what it reads and that it is alive: no stretch over about 5 s without a line", async () => {
  const w = await world();
  const told: string[] = [];
  const slow = async (r: string, args: readonly string[]) => {
    if (args[1] === "list") {
      await new Promise((done) => setTimeout(done, 5600));
    }
    return w.t3(r, args);
  };
  await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3: slow, live: () => Promise.resolve({ threads: [] }), progress: (l: string) => told.push(l) }, w.env);
  assert.ok(told.some((l) => /^reading T3's threads/.test(l)), told.join(" | "));
  assert.ok(told.some((l) => /^reading GitHub/.test(l)), told.join(" | "));
  assert.ok(told.some((l) => /^still reading.*, \d+ s$/.test(l)), `a heartbeat during the slow T3 answer: ${told.join(" | ")}`);
});

test("accept's wait for GitHub's mergeability says so before each wait", async () => {
  const answers = ["UNKNOWN", "UNKNOWN", "MERGEABLE"];
  const run = () => ok({ number: 7, url: "u", state: "OPEN", baseRefName: "main", headRefName: "h", headRefOid: "abc", mergeable: answers.shift() ?? "MERGEABLE", statusCheckRollup: [] });
  const told: string[] = [];
  const waited: number[] = [];
  const pr = await viewSettled(run, process.cwd(), 7, (ms: number) => { waited.push(ms); return Promise.resolve(); }, (l: string) => told.push(l));
  assert.equal(pr.mergeable, "MERGEABLE");
  assert.equal(waited.length, 2);
  assert.equal(told.length, 2, told.join(" | "));
  assert.match(told[0] ?? "", /^waiting for GitHub to work out whether PR #7 is mergeable \(read 2 of 8\)$/);
  // Each wait is 3 s, so a line before each leaves no stretch near 5 s; a PR that is mergeable at once says nothing.
  const quiet: string[] = [];
  await viewSettled(() => ok({ number: 7, url: "u", state: "OPEN", baseRefName: "main", headRefName: "h", headRefOid: "abc", mergeable: "MERGEABLE" }), process.cwd(), 7, () => Promise.resolve(), (l: string) => quiet.push(l));
  assert.deepEqual(quiet, []);
});

test("the heartbeat thread speaks while the main thread is blocked, and stays quiet when the main thread talks", async () => {
  const { spawnSync } = await import("node:child_process");
  const { pathToFileURL, fileURLToPath } = await import("node:url");
  const url = pathToFileURL(fileURLToPath(new URL("../dist/braids/heartbeat.js", import.meta.url))).href;
  // Blocked for 5.5 s with no word: one line. Then 5.5 s of saying something every second: none.
  const code = `import { startThreadBeat } from ${JSON.stringify(url)};
    const beat = startThreadBeat();
    const until = (ms) => { const end = Date.now() + ms; while (Date.now() < end) { /* blocked */ } };
    until(5500);
    for (let i = 0; i < 5; i++) { beat.touch(); await new Promise((d) => setTimeout(d, 1100)); }
    beat.stop();`;
  // From a file, as the command line runs it (a worker inherits `-e` and would run the script itself).
  const folder = mkdtempSync(join(tmpdir(), "braid-beat-"));
  const file = join(folder, "beat.mjs");
  writeFileSync(file, code);
  const r = spawnSync(process.execPath, [file], { encoding: "utf8", timeout: 60_000 });
  rmSync(folder, { recursive: true, force: true });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^still reading, [4-6] s\n$/, `exactly one heartbeat line: ${JSON.stringify(r.stderr)}`);
});

test("irv3: clean <number> keeps this braid's item worktree that another braid's running child, recorded with that folder, works in, as the whole run does", async () => {
  const w = await world();
  const tree = join(w.wt, "proj", "0001-A");
  git(w.root, "worktree", "add", "-q", tree, "braid/0001/A-first");
  recordReview(w.root, "0002", "child-of-two", undefined, { folder: tree, branch: null }, "review");
  useStore([...w.stored, { id: "child-of-two", folder: tree, parent: "coord", run: "running" }]);
  // A subagent's thread: T3's list doesn't show it, `thread show` says it runs in braid 0001's item worktree.
  const t3 = (r: string, args: readonly string[]) =>
    args[1] === "show" && args[2] === "child-of-two"
      ? Promise.resolve(ok({ thread: { status: "running", worktreePath: tree, branch: null, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } }))
      : w.t3(r, args);
  const live = () => Promise.resolve({ threads: [] });
  const held = /skip 0001\/A: worktree .*0001-A and branch .*running thread child-of-two uses the checkout/;
  assert.match(await cleanCommand(w.root, [], { gh: src(w.prs).gh, t3, live }, w.env), held);
  assert.match(await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3, live }, w.env), /skip 0001\/A: worktree .*0001-A and branch .*T3's database has it as the checkout of thread child-of-two/);
});

// 0097/B: signed in, clean reads T3 over the sign-in (one list, then `t3_thread_read` for the item's records and their parents only), and a read
// that hit its limit starts no further call. The sign-in is a fake MCP client that counts its calls; the `t3` command line a counting runner.
const { mainCheckout }: any = await load("../../dist/board/t3.js");

function signedT3(w: Awaited<ReturnType<typeof world>>, options: { hang?: boolean; idle?: readonly string[] } = {}) {
  const calls: { tool: string; args: any }[] = [];
  const client = {
    call: async () => ({}),
    callTool: async (tool: string, args: any) => {
      calls.push({ tool, args });
      if (options.hang === true) {
        return new Promise(() => {});
      }
      if (tool === "t3_project_list") {
        return { projects: [{ id: "p1", workspaceRoot: mainCheckout(w.root) }] };
      }
      if (tool === "t3_thread_list") {
        // The project's list: a thread it shows finished needs no read of its own (0097/J).
        return { threads: (options.idle ?? []).map((threadId) => ({ threadId, status: "completed", pendingBackgroundTasks: [] })) };
      }
      if (tool === "t3_thread_read") {
        const id: string = args.threadId;
        const folder = id === "rev1" ? w.one : id === "rev2" ? w.two : null;
        return id === "coord"
          ? { thread: { status: "completed", worktreePath: w.root, branch: "main", pendingRequestCount: 0 } }
          : { thread: { status: "completed", worktreePath: folder, branch: null, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } };
      }
      throw new Error(`unexpected tool ${tool}`);
    },
  };
  return { calls, signIn: async () => client, reads: () => calls.filter((c) => c.tool === "t3_thread_read").map((c) => c.args.threadId as string).sort() };
}

test("clean <number> signed in reads only the item's records and their parents, over the sign-in, with other braids' old records left alone", async () => {
  const w = await world();
  const live = () => Promise.resolve({ threads: [] });
  for (let i = 0; i < 6; i++) {
    recordReview(w.root, "0002", `old-${i}`, undefined, null, "review");
  }
  // T3's database has every thread its list names.
  useStore([...w.stored, ...[0, 1, 2, 3, 4, 5].map((i) => ({ id: `old-${i}`, parent: "coord" }))]);
  const cli: string[] = [];
  const t3 = (r: string, args: readonly string[]) => {
    cli.push(args.join(" "));
    return w.t3(r, args);
  };
  const plain = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3, live }, w.env);
  assert.ok(cli.includes("thread show rev1 --json"), "the control: the command line is asked");
  assert.deepEqual(cli.filter((c) => c.startsWith("thread show old-")), [], "and about no record of braid 0002");
  cli.length = 0;
  const t = signedT3(w, { idle: ["coord", "rev1", "rev2", ...[0, 1, 2, 3, 4, 5].map((i) => `old-${i}`)] });
  const item = await cleanCommand(w.root, ["0001"], { gh: src(w.prs).gh, t3, live, signIn: t.signIn }, w.env);
  assert.deepEqual(cli, [], "no t3 command line call");
  assert.deepEqual(t.reads(), ["coord", "rev1", "rev2"]);
  assert.deepEqual(ofItem(item), ofItem(plain));
});

test("clean <number> after the T3 limit starts no T3 call, keeps the checkouts and ends", async () => {
  const w = await world();
  const live = () => Promise.resolve({ threads: [] });
  const cli: string[] = [];
  const t3 = () => {
    cli.push("call");
    return new Promise<never>(() => {});
  };
  const t = signedT3(w, { hang: true });
  const began = Date.now();
  const out = await cleanCommand(w.root, ["0001", "--yes"], { gh: src(w.prs).gh, t3, live, signIn: t.signIn, t3Limit: 100 }, w.env);
  assert.ok(Date.now() - began < 120_000, "the run ends"); // the rest is git, slow on a busy machine
  await new Promise((done) => setTimeout(done, 300));
  assert.equal(cli.length, 0, "no t3 command line call after the limit");
  const after = t.calls.length;
  await new Promise((done) => setTimeout(done, 300));
  assert.equal(t.calls.length, after, "no MCP call after the limit");
  assert.match(out, /T3 could not be read/);
  assert.doesNotMatch(out, /removed 0001\/A: review thread/);
});

test("clean --yes over the sign-in drops a no-folder record only when T3 says the thread is gone, keeps it when T3 fails to answer", async () => {
  const { McpError }: any = await load("../../dist/t3mcp/client.js");
  const live = () => Promise.resolve({ threads: [] });
  const run = async (code: string) => {
    const w = await world();
    recordReview(w.root, "0001/A", "nofolder", undefined, null, "review");
    const t = signedT3(w);
    const client = await t.signIn();
    const signIn = async () => ({ ...client, callTool: (tool: string, args: any) => (tool === "t3_thread_read" && args.threadId === "nofolder" ? Promise.reject(new McpError("error", `T3 MCP tool t3_thread_read: ${code}`, code)) : client.callTool(tool, args)) });
    return cleanCommand(w.root, ["0001", "--yes"], { gh: src(w.prs).gh, t3: w.t3, live, signIn }, w.env);
  };
  assert.match(await run("thread_not_found"), /dropped the record of 0001\/A: review thread nofolder: T3 doesn't know the thread/);
  const busy = await run("overloaded");
  assert.match(busy, /skip 0001\/A: review thread nofolder: T3 didn't answer for the thread, so the record is kept/);
  assert.doesNotMatch(busy, /dropped the record of 0001\/A: review thread nofolder/);
});

test("after its caller's limit the thread list over the sign-in asks for no further page", async () => {
  const { signedInThreads }: any = await load("../../dist/t3/live.js");
  // A list that never ends, a page a second: cut off only after 100 pages, unless the caller's limit cancels it.
  let requests = 0;
  const server = createServer((req, res) => {
    req.resume();
    requests++;
    setTimeout(() => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { threads: [{ threadId: "a" }], nextCursor: "more" } } })), 1000);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  const store = { read: () => Promise.resolve({ expiresAt: "2999-01-01T00:00:00Z", token: "t", mcpUrl: `http://127.0.0.1:${port}/mcp` }) };
  try {
    await signedInThreads({ store, settings: () => ({ access: "auto" }) })(AbortSignal.timeout(2500));
    const atEnd = requests;
    assert.ok(atEnd > 0, "the control: the list was asked for");
    await new Promise((done) => setTimeout(done, 2500));
    assert.equal(requests, atEnd, "no request after the limit");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("clean --yes keeps a no-folder record when T3 answers without a thread", async () => {
  const w = await world();
  recordReview(w.root, "0001/A", "nofolder", undefined, null, "review");
  const t = signedT3(w);
  const client = await t.signIn();
  const signIn = async () => ({ ...client, callTool: (tool: string, args: any) => (tool === "t3_thread_read" && args.threadId === "nofolder" ? Promise.resolve({}) : client.callTool(tool, args)) });
  const out = await cleanCommand(w.root, ["0001", "--yes"], { gh: src(w.prs).gh, t3: w.t3, live: () => Promise.resolve({ threads: [] }), signIn }, w.env);
  assert.match(out, /skip 0001\/A: review thread nofolder: T3 didn't answer for the thread, so the record is kept/);
  assert.doesNotMatch(out, /dropped the record of 0001\/A: review thread nofolder/);
});

test("the whole-project dry run, signed in, never starts the t3 command line; a thread T3 no longer lists is asked by its id, and not found is an answer", async () => {
  const w = await world();
  recordReview(w.root, "0001/A", "gone-1", undefined, null, "review");
  recordReview(w.root, "0002", "gone-2", undefined, null, "review");
  // Both were deleted in T3: it says it has no such thread, and its database keeps the row, which shows that they stopped.
  useStore([...w.stored, ...["gone-1", "gone-2"].map((id) => ({ id, parent: "coord", deleted: true }))]);
  // The production path: no `t3` runner and no `signIn` handed in. A `t3` in a home folder of the test's own says so when it is started, and stands before any real one.
  const home = join(dirname(w.wt), "fake-home");
  const started = join(home, "started");
  mkdirSync(join(home, ".t3", "bin"), { recursive: true });
  writeFileSync(join(home, ".t3", "bin", "t3.cmd"), `@echo started>>"${started}"\r\n@exit /b 1\r\n`);
  writeFileSync(join(home, ".t3", "bin", "t3"), `#!/bin/sh\necho started >> '${started}'\nexit 1\n`, { mode: 0o755 });
  const t3 = await startT3Mock();
  const row = (threadId: string, worktreePath: string | null, parent: string | null) => ({ threadId, projectId: "p1", title: threadId, status: "completed", updatedAt: "2026-12-22T10:00:00.000Z", settled: false, relationshipToParent: parent === null ? null : "subagent", pendingBackgroundTasks: [], detail: { worktreePath, branch: null, parentThreadId: parent } });
  t3.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) }], threads: [row("coord", w.root, null), row("rev1", w.one, "coord"), row("rev2", w.two, "coord"), row("other-thread", null, "coord")] };
  const store = { read: async () => ({ token: MOCK_TOKEN, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), issuer: "x", mcpUrl: t3.url, clientId: "c" }) };
  const saved = { HOME: process.env["HOME"], USERPROFILE: process.env["USERPROFILE"] };
  try {
    Object.assign(process.env, { HOME: home, USERPROFILE: home });
    const live = () => Promise.resolve({ threads: [] });
    const out = await cleanCommand(w.root, [], { gh: src(w.prs).gh, live, threads: async () => ({ why: "not in this test" }), signInStore: { store, settings: () => ({ access: "auto", localOnly: true }) } }, w.env);
    assert.equal(existsSync(started), false, "the t3 command line was started");
    assert.doesNotMatch(out, /T3 could not be read|T3 didn't answer/);
    assert.match(out, /would remove 0001\/A: review thread rev1: checkout .*t3-one/);
    assert.match(out, /would drop the record of 0001\/A: review thread gone-1: T3 doesn't know the thread/);
    // The lists cover every record that may work, so the read asks none by id here; clean asks each record and each parent once before it decides.
    const reads = t3.requests.filter((r) => r.params?.["name"] === "t3_thread_read").map((r) => (r.params["arguments"] as any).threadId as string);
    assert.deepEqual(reads.sort(), ["coord", "gone-1", "gone-2", "other-thread", "rev1", "rev2"]);
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    await t3.close();
  }
});

test("clean never keeps a checkout silently: with T3 unread, whole or for one thread, a line names each folder and why", async () => {
  const w = await world();
  recordReview(w.root, "0001/A", "nofolder", undefined, null, "review");
  const live = () => Promise.resolve({ threads: [] });
  const none = { status: 1, stdout: "", stderr: "T3 is not running" };
  const down = await cleanCommand(w.root, [], { gh: src(w.prs).gh, t3: () => Promise.resolve(none), live }, w.env);
  const lines = down.split("\n");
  for (const folder of [w.one, w.two]) {
    assert.ok(lines.some((l) => l.startsWith("skip 0001/A: review thread rev") && l.endsWith(`: T3 could not be read, so its checkout is kept: ${folder}`)), down);
  }
  assert.match(down, /skip 0001\/A: review thread nofolder: T3 could not be read, so the record is kept$/m);
  assert.match(down, /keep .*t3-mine: the checkout of review thread other-thread of 0002, whose PR is not merged/);
  // One thread gets no answer: its own line says so, the others' say that T3's read isn't whole.
  const one = await cleanCommand(w.root, [], { gh: src(w.prs).gh, t3: (r: string, args: readonly string[]) => (args[2] === "rev1" ? Promise.resolve(none) : w.t3(r, args)), live }, w.env);
  assert.ok(one.split("\n").includes(`skip 0001/A: review thread rev1: T3 didn't answer for the thread, so the record is kept, with its checkout ${w.one}`), one);
  assert.ok(one.split("\n").includes(`skip 0001/A: review thread rev2: T3 could not be read, so its checkout is kept: ${w.two}`), one);
  assert.match(one, /note: T3 could not be read \(it gave no answer for thread rev1\)/);
});

test("a kept checkout is not said to wait for a merge when its item's PR is merged or its record is a programme's", async () => {
  const w = await world();
  const add = (name: string) => {
    const path = join(dirname(w.one), name);
    git(w.root, "worktree", "add", "-q", "--detach", path, "origin/main");
    return path;
  };
  recordReview(w.root, "0001/A", "spr", undefined, { folder: add("t3-spr"), branch: null }, "sprinter");
  recordReview(w.root, "pm/plan", "check", undefined, { folder: add("t3-check"), branch: null }, "review");
  const prs = w.prs.map((p) => ({ ...p, mergedAt: new Date().toISOString() }));
  const out = await cleanCommand(w.root, [], { gh: src(prs).gh, t3: w.t3, live: () => Promise.resolve({ threads: [] }) }, w.env);
  assert.match(out, /keep .*t3-spr: the checkout of sprinter thread spr of 0001\/A, whose record is kept/);
  assert.match(out, /keep .*t3-check: the checkout of review thread check of pm\/plan, whose record is kept/);
  assert.match(out, /keep .*t3-mine: the checkout of review thread other-thread of 0002, whose PR is not merged/);
});

test("signed in, both forms of clean keep this braid's item worktree that another braid's child works in, running in another T3 project, its folder recorded or not", async () => {
  for (const folder of ["recorded", "not recorded"] as const) {
    const w = await world();
    const tree = join(w.wt, "proj", "0001-A");
    git(w.root, "worktree", "add", "-q", tree, "braid/0001/A-first");
    recordReview(w.root, "0002", "elsewhere", undefined, folder === "recorded" ? { folder: tree, branch: null } : null, "review");
    useStore([...w.stored, { id: "elsewhere", folder: tree, parent: "coord", run: "running" }]);
    const rows = [{ threadId: "elsewhere", projectId: "p2", title: "x", status: "running", relationshipToParent: "subagent", settled: false, pendingBackgroundTasks: [] }];
    const base = await signedT3(w).signIn();
    const client = {
      ...base,
      callTool: async (tool: string, args: any) => {
        if (tool === "t3_thread_list") {
          return { threads: rows.filter((t) => (args.allProjects === true || t.projectId === args.projectId) && (args.includeSubagents === true || t.relationshipToParent !== "subagent") && (args.statuses === undefined || args.statuses.includes(t.status))) };
        }
        if (tool === "t3_thread_read" && args.threadId === "elsewhere") {
          return { thread: { ...rows[0], worktreePath: tree, branch: null, parentThreadId: "coord", pendingRequestCount: 0 } };
        }
        return base.callTool(tool, args);
      },
    };
    const run = (args: string[]) => cleanCommand(w.root, args, { gh: src(w.prs).gh, t3: w.t3, live: () => Promise.resolve({ threads: [] }), signIn: async () => client }, w.env);
    const held = /skip 0001\/A: worktree .*0001-A and branch .*running thread elsewhere uses the checkout/;
    assert.match(await run(["0001", "--yes"]), /skip 0001\/A: worktree .*0001-A and branch .*T3's database has it as the checkout of thread elsewhere/, folder);
    assert.match(await run(["--yes"]), held, folder);
    assert.ok(existsSync(tree), folder);
  }
});
