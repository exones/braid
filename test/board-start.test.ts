import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-start-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

// Start on a braid, over the demo data and a fake `t3`. Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}
interface Call {
  root: string;
  args: readonly string[];
  input: string | undefined;
}
interface Start {
  base: string;
  branch: string;
  planned: boolean;
  expected: string | null;
  reason: string | null;
}
interface Card {
  id: string;
  lane: string;
  start: Start;
  coordinator: { link: string | null; warning: string | null } | null;
}
interface Sources {
  braids(): { number: string; source: unknown }[];
  github(fresh: boolean): unknown;
  signals(github: unknown): unknown;
  t3(fresh: boolean): Promise<unknown>;
  start(): unknown;
  [key: string]: unknown;
}
interface Started {
  ok: boolean;
  thread: string | null;
  link: string | null;
  base: string;
  branch: string;
  planned: boolean;
  warning: string | null;
}
const board = (await load("../dist/commands/board.js")) as {
  demoSources(down?: boolean): Sources;
  startAction(src: Sources, root: string, t3: (root: string, args: readonly string[], input?: string) => Promise<Result>, git?: (root: string, args: readonly string[]) => Result): (body: unknown) => Promise<Started>;
  readStartContext(root: string): { main: string; expected: { provider: string; model: string } | null };
  startOwner(src: Sources, root: string, t3: unknown, id: string): Promise<{ link: string | null; warning: string | null }>;
  coordinatorMessage(id: string, start: { base: string; branch: string; planned: boolean }): string;
  openAction?: unknown;
};
const model = (await load("../dist/board/model.js")) as { toBoard(repo: string, braids: unknown, gh: unknown, t3: unknown, sig: unknown, ctx: unknown): { braids: Card[] } };
const demo = await load("../dist/board/demo.js");

async function cards(src: Sources = board.demoSources()): Promise<Card[]> {
  const github = src.github(false);
  return model.toBoard("demo", src.braids(), github, await src.t3(false), src.signals(github), src.start()).braids;
}
const card = async (id: string, src?: Sources): Promise<Card> => {
  const c = (await cards(src)).find((x) => x.id === id);
  assert.ok(c, id);
  return c;
};

/** A fake `t3`: `start` answers with a thread id, `show` with the thread's provider and model. */
function fake(provider = "Claude_Everix", modelSlug = "claude-opus-5-5", startStatus = 0) {
  const calls: Call[] = [];
  const run = (root: string, args: readonly string[], input?: string): Promise<Result> => {
    calls.push({ root, args, input });
    if (startStatus !== 0) {
      return Promise.resolve({ status: startStatus, stdout: "", stderr: "T3 is not running\nmore" });
    }
    const out = args[1] === "start" ? { threadId: "new-1" } : { thread: { threadId: "new-1", link: "https://t3.example/thread/new-1", providerInstanceId: provider, model: modelSlug } };
    return Promise.resolve({ status: 0, stdout: JSON.stringify(out), stderr: "" });
  };
  return { calls, run };
}

/** A fake `git`: fetch works, every ref exists, and the listed branches are taken (locally or on origin). */
function fakeGit(opts: { local?: string[]; remote?: string[]; fetch?: number; missing?: string[] } = {}) {
  const calls: string[][] = [];
  const run = (_root: string, args: readonly string[]): Result => {
    calls.push([...args]);
    const [cmd] = args;
    if (cmd === "fetch") {
      return { status: opts.fetch ?? 0, stdout: "", stderr: opts.fetch ? "could not resolve host\nmore" : "" };
    }
    if (cmd === "branch") {
      return { status: 0, stdout: (opts.local ?? []).join("\n"), stderr: "" };
    }
    if (cmd === "ls-remote") {
      return { status: 0, stdout: (opts.remote ?? []).map((b) => `abc123	refs/heads/${b}`).join("\n"), stderr: "" };
    }
    return { status: (opts.missing ?? []).includes(args[args.length - 1] ?? "") ? 1 : 0, stdout: "", stderr: "" };
  };
  return { calls, run };
}

/** The demo with the braid's brief read from `branch`, as for a braid with a braid branch. */
function onBranch(number: string, branch: string): Sources {
  const base = board.demoSources();
  return { ...base, braids: () => base.braids().map((b) => (b.number === number ? { ...b, source: { branch, commit: "c0ffee" } } : b)) };
}

test("start launches one coordinator thread: title, base branch, first message on stdin, no model flags", async () => {
  const t3 = fake();
  const out = await board.startAction(board.demoSources(), scratch, t3.run, fakeGit().run)({ id: "0012" });
  assert.equal(out.ok, true);
  assert.equal(out.thread, "new-1");
  assert.equal(out.link, "https://t3.example/thread/new-1");
  const start = t3.calls[0];
  assert.deepEqual(start?.args, ["thread", "start", ".", "-", "--title", "🧠 demo 0012 coordinator: Sample CSV import", "--worktree", "origin/main", "--branch", "coordinator/0012-sample-import-csv", "--json"]);
  assert.match(start?.input ?? "", /^Use the braid skill and run 0012\./);
  assert.ok(!(start?.args ?? []).some((a) => a === "--model" || a === "--provider"));
  assert.deepEqual(t3.calls[1]?.args, ["thread", "show", "new-1", "--json"]);
  assert.equal(t3.calls.length, 2);
});

test("a started braid whose thread is gone gets a new owner, in the project's folder and not by Start", async () => {
  const begun = (await cards()).find((c) => /isn't To Do/.test(c.start.reason ?? ""));
  assert.ok(begun);
  const t3 = fake();
  await assert.rejects(board.startAction(board.demoSources(), scratch, t3.run, fakeGit().run)({ id: begun.id }), /^UsageError: Start: /);
  assert.deepEqual(await board.startOwner(board.demoSources(), scratch, t3.run, begun.id), { link: "https://t3.example/thread/new-1", warning: null });
  assert.deepEqual(t3.calls[0]?.args.filter((a) => a.startsWith("--")), ["--title", "--json"]);
  assert.match(t3.calls[0]?.input ?? "", new RegExp(`^Use the braid skill\\. You are the new owner of braid ${begun.id}.*braid take ${begun.id}`));
  await assert.rejects(board.startOwner(board.demoSources(), scratch, fake("x", "y", 1).run, begun.id), /T3 is not running/);
});

test("a braid with a braid branch starts from it, on a coordinator branch; one without a braid branch starts from origin/main", async () => {
  assert.deepEqual(await card("0012").then((c) => [c.start.base, c.start.branch, c.start.planned]), ["origin/main", "coordinator/0012-sample-import-csv", false]);
  const src = onBranch("0012", "origin/braid/0012-sample-import-csv");
  assert.deepEqual(await card("0012", src).then((c) => [c.start.base, c.start.branch, c.start.planned]), ["origin/braid/0012-sample-import-csv", "coordinator/0012-sample-import-csv", true]);
  const t3 = fake();
  await board.startAction(src, scratch, t3.run, fakeGit().run)({ id: "12" });
  assert.deepEqual(t3.calls[0]?.args.slice(6, 10), ["--worktree", "origin/braid/0012-sample-import-csv", "--branch", "coordinator/0012-sample-import-csv"]);
  assert.match(t3.calls[0]?.input ?? "", /resuming a braid you didn.t plan.*git switch braid\/0012-sample-import-csv.*checked out elsewhere/s);
  assert.match(board.coordinatorMessage("0012", { base: "origin/main", branch: "coordinator/0012-x", planned: false }), /already exists in braids\/ on the main branch.*Detail it or run it.*don't plan it again/);
});

test("Start fetches first and branches from origin, not from the local branch; the first message of an item without a braid branch says to detail or run it", async () => {
  const t3 = fake();
  const git = fakeGit();
  await board.startAction(board.demoSources(), scratch, t3.run, git.run)({ id: "0012" });
  assert.deepEqual(git.calls[0], ["fetch", "origin"]);
  assert.equal(t3.calls[0]?.args[7], "origin/main");
  assert.match(t3.calls[0]?.input ?? "", /already exists in braids\/ on the main branch.*don't plan it again/s);
  assert.doesNotMatch(t3.calls[0]?.input ?? "", /resuming a braid/);
  const braid = fake();
  await board.startAction(onBranch("0012", "braid/0012-sample-import-csv"), scratch, braid.run, fakeGit().run)({ id: "0012" });
  assert.equal(braid.calls[0]?.args[7], "origin/braid/0012-sample-import-csv");
});

test("a taken branch name gets -2, -3, …; Start never passes T3 an existing branch", async () => {
  for (const [git, want] of [
    [fakeGit({ local: ["main", "coordinator/0012-sample-import-csv"] }), "coordinator/0012-sample-import-csv-2"],
    [fakeGit({ remote: ["coordinator/0012-sample-import-csv", "coordinator/0012-sample-import-csv-2"] }), "coordinator/0012-sample-import-csv-3"],
    [fakeGit({ local: ["coordinator/0012-sample-import-csv"], remote: ["coordinator/0012-sample-import-csv-2"] }), "coordinator/0012-sample-import-csv-3"],
    [fakeGit({ local: ["plan/sample-import-csv"] }), "coordinator/0012-sample-import-csv"],
  ] as const) {
    const t3 = fake();
    const out = await board.startAction(board.demoSources(), scratch, t3.run, git.run)({ id: "0012" });
    assert.equal(out.branch, want);
    assert.equal(t3.calls[0]?.args[9], want);
    assert.match(t3.calls[0]?.input ?? "", new RegExp(`on \`${want}\``));
    assert.ok(git.calls.some((c) => c[0] === "ls-remote" && c.includes("--heads") && c.includes("origin")));
  }
});

test("a failed fetch, a missing base or a branch listing that can't run disables Start with its reason, and nothing launches", async () => {
  const t3 = fake();
  await assert.rejects(board.startAction(board.demoSources(), scratch, t3.run, fakeGit({ fetch: 1 }).run)({ id: "0012" }), /Start: git fetch failed \(could not resolve host\)$/);
  await assert.rejects(board.startAction(board.demoSources(), scratch, t3.run, fakeGit({ missing: ["origin/main"] }).run)({ id: "0012" }), /Start: origin\/main not found after the fetch/);
  const broken = (root: string, args: readonly string[]): Result => (args[0] === "ls-remote" ? { status: 128, stdout: "", stderr: "no remote\n" } : fakeGit().run(root, args));
  await assert.rejects(board.startAction(board.demoSources(), scratch, t3.run, broken)({ id: "0012" }), /Start: branches can't be listed \(no remote\)/);
  assert.deepEqual(t3.calls, []);
});

test("the launch warns when the thread's provider or model differ from BRAID.md's coordinator", async () => {
  const same = await board.startAction(board.demoSources(), scratch, fake().run, fakeGit().run)({ id: "0012" });
  assert.equal(same.warning, null);
  const other = await board.startAction(board.demoSources(), scratch, fake("Claude_Everix", "claude-sonnet-5-5").run, fakeGit().run)({ id: "0012" });
  assert.match(other.warning ?? "", /Claude_Everix \/ claude-sonnet-5-5; BRAID\.md names Claude_Everix \/ claude-opus-5-5/);
  const provider = await board.startAction(board.demoSources(), scratch, fake("cursor", "claude-opus-5-5").run, fakeGit().run)({ id: "0012" });
  assert.match(provider.warning ?? "", /cursor \/ claude-opus-5-5/);
});

test("the card of a running coordinator warns when its model differs, and says nothing when it matches", async () => {
  assert.equal((await card("0011")).coordinator?.warning, null);
  assert.match((await card("0013")).coordinator?.warning ?? "", /claude-sonnet-5-5; BRAID\.md names Claude_Everix \/ claude-opus-5-5/);
  assert.equal((await card("0012")).coordinator, null);
});

test("Start is off with its reason: not To Do, a coordinator runs, T3 isn't reachable", async () => {
  assert.equal((await card("0012")).start.reason, null);
  assert.equal((await card("0002")).start.reason, "the braid isn't To Do");
  assert.equal((await card("0011")).start.reason, "a coordinator for this braid is running");
  const down = board.demoSources(true);
  assert.equal((await card("0012", down)).start.reason, "T3 isn't reachable");
  const t3 = fake();
  for (const [id, src, reason] of [
    ["0002", board.demoSources(), /Start: the braid isn't To Do/],
    ["0011", board.demoSources(), /Start: a coordinator for this braid is running/],
    ["0012", down, /Start: T3 isn't reachable/],
  ] as const) {
    await assert.rejects(board.startAction(src, scratch, t3.run, fakeGit().run)({ id }), reason);
  }
  await assert.rejects(board.startAction(board.demoSources(), scratch, t3.run, fakeGit().run)({}), /start needs \{ id \}/);
  await assert.rejects(board.startAction(board.demoSources(), scratch, t3.run, fakeGit().run)({ id: "0099" }), /Start: no braid 0099/);
  assert.deepEqual(t3.calls, []);
});

test("a failed launch says why and claims nothing", async () => {
  await assert.rejects(board.startAction(board.demoSources(), scratch, fake("a", "b", 1).run, fakeGit().run)({ id: "0012" }), /Not started: T3 is not running$/);
});

test("a title can't carry a shell character to cmd.exe", async () => {
  const src = board.demoSources();
  const odd = { ...src, braids: () => src.braids().map((b) => (b.number === "0012" ? { ...b, brief: { ...(b as unknown as { brief: object }).brief, title: 'Say "hi" & 50% | <go>' } } : b)) };
  const t3 = fake();
  await board.startAction(odd as Sources, scratch, t3.run, fakeGit().run)({ id: "0012" });
  assert.equal(t3.calls[0]?.args[5], "🧠 demo 0012 coordinator: Say hi 50 go");
});

test("BRAID.md's coordinator is read for the main branch and the model", () => {
  writeFileSync(join(scratch, "BRAID.md"), "---\nmain: trunk\nmodels:\n  coordinator: Claude_Everix / claude-opus-5-5 / effort=medium\n  worker:\n    story: A / b / effort=medium\n---\n");
  assert.deepEqual(board.readStartContext(scratch), { main: "trunk", expected: { provider: "Claude_Everix", model: "claude-opus-5-5" } });
  assert.deepEqual(board.readStartContext(join(scratch, "none")), { main: "main", expected: null });
  assert.deepEqual(demo.DEMO_START, { main: "main", expected: { provider: "Claude_Everix", model: "claude-opus-5-5" } });
});

test("a running thread titled `<emoji> <repo> <number> coordinator: …` is that braid's coordinator, with its provider and model; a stopped one is not", async () => {
  const t3 = (await load("../dist/board/t3.js")) as { readT3(root: string, o: { run: unknown; agents: string; project: string }): Promise<{ coordinators: Map<string, { id: string; link: string | null; provider: string | null; model: string | null }> }> };
  const root = join(scratch, "demo");
  const listed = [
    { threadId: "c1", status: "running", title: "🧠 demo 0012 coordinator: Sample", link: "http://t3/c1", providerInstanceId: "Claude_Everix", model: "claude-opus-5-5" },
    { threadId: "c2", status: "completed", title: "demo 0013 coordinator: Sample", providerInstanceId: "x", model: "y" },
    { threadId: "c3", status: "running", title: "other 0014 coordinator: Sample" },
    { threadId: "c4", status: "running", title: "demo 0015 worker: Sample" },
  ];
  const run = (_root: string, args: readonly string[]): Promise<Result> => Promise.resolve({ status: 0, stdout: args[1] === "list" ? JSON.stringify(listed) : "{}", stderr: "" });
  const read = await t3.readT3(root, { run, agents: join(scratch, "agents"), project: root });
  assert.deepEqual([...read.coordinators], [["0012", { id: "c1", link: "http://t3/c1", provider: "Claude_Everix", model: "claude-opus-5-5" }]]);
});

test("Open thread: an idle, non-archived thread of an item or a braid's coordinator is kept for opening, a running one wins, an archived one is dropped", async () => {
  const t3 = (await load("../dist/board/t3.js")) as { readT3(root: string, o: { run: unknown; agents: string; project: string }): Promise<{ coordinators: Map<string, unknown>; idleCoordinators: Map<string, { id: string }>; threads: Map<string, { id: string }[]>; idle: Map<string, { id: string; link: string | null }[]> }> };
  const root = join(scratch, "demo");
  const agents = join(scratch, "agents-idle");
  const where: Record<string, string> = { w1: join(agents, "0020-A") };
  const shown: string[] = [];
  const listed = [
    { threadId: "w1", status: "running", link: "http://t3/w1" },
    { threadId: "w2", status: "completed", title: "💻 demo 0020/A worker: Sample", link: "http://t3/w2" },
    { threadId: "w3", status: "idle", title: "demo 0020/B review: Sample", link: "http://t3/w3" },
    { threadId: "w4", status: "idle", archived: true, title: "💻 demo 0020/B worker: Sample", link: "http://t3/w4" },
    { threadId: "w5", status: "idle", title: "Some other chat", link: "http://t3/w5" },
    { threadId: "c1", status: "idle", title: "🧠 demo 0020 coordinator: Sample", link: "http://t3/c1" },
    { threadId: "c2", status: "idle", archivedAt: "2026-11-18T00:00:00Z", title: "demo 0021 coordinator: Sample", link: "http://t3/c2" },
  ];
  const run = (_root: string, args: readonly string[]): Promise<Result> => {
    const id = args[2] ?? "";
    if (args[1] === "show") {
      shown.push(id);
    }
    const out = args[1] === "list" ? listed : { thread: { worktreePath: where[id] ?? null, pendingRequestCount: 0 } };
    return Promise.resolve({ status: 0, stdout: JSON.stringify(out), stderr: "" });
  };
  const read = await t3.readT3(root, { run, agents, project: root });
  assert.deepEqual(read.threads.get("0020/A")?.map((t) => t.id), ["w1"]);
  assert.deepEqual(read.idle.get("0020/A")?.map((t) => t.id), ["w2"]);
  assert.equal(read.idle.has("0020/B"), false, "an idle thread titled as a review is no thread of the item: reviewers are subagents now");
  assert.equal(read.threads.has("0020/B"), false, "an idle thread is no running agent");
  assert.deepEqual([...read.idleCoordinators.keys()], ["0020"]);
  assert.equal(read.coordinators.size, 0);
  assert.deepEqual(shown, ["w1"], "no `thread show` for an idle thread");
});

test("the card opens an idle worker thread and an idle coordinator, and Start stays off only for a running coordinator", async () => {
  assert.equal((await card("0002")).coordinator, null);
  const strand = (await cards()).find((c) => c.id === "0002") as unknown as { strands: { id: string; thread: string | null; running: boolean }[] };
  const b = strand.strands.find((s) => s.id === "0002/B");
  assert.equal(b?.thread, "https://t3.example/thread/demo-8");
  assert.equal(b?.running, false);
  const idle = await card("0010");
  assert.equal(idle.coordinator?.link, "https://t3.example/thread/demo-9");
  assert.equal((await card("0011")).start.reason, "a coordinator for this braid is running");
  // A Done item gets no button from an idle thread.
  const base = board.demoSources();
  const doneRow = (await cards()).flatMap((c) => (c as unknown as { strands: { id: string; lane: string }[] }).strands).find((s) => s.lane === "Done");
  assert.ok(doneRow);
  const t3 = await base.t3(false) as { idle: Map<string, unknown[]>; idleCoordinators: Map<string, unknown> };
  const withDone = { ...base, t3: () => Promise.resolve({ ...t3, idle: new Map([...t3.idle, [doneRow.id, [{ id: "d1", role: "worker", pending: 0, link: "https://t3.example/thread/d1" }]]]), idleCoordinators: new Map([...t3.idleCoordinators, ["0001", { id: "d2", link: "https://t3.example/thread/d2", provider: null, model: null }]]) }) } as Sources;
  const all = await cards(withDone);
  const done = all.filter((c) => c.lane === "Done");
  assert.ok(done.length > 0);
  for (const c of done) {
    assert.equal((c as unknown as { thread: string | null }).thread, null, c.id);
    assert.equal(c.coordinator, null, c.id);
  }
  const rows = all.flatMap((c) => (c as unknown as { strands: { id: string; lane: string; thread: string | null }[] }).strands).filter((s) => s.lane === "Done");
  assert.ok(rows.length > 0);
  assert.ok(rows.some((s) => s.id === doneRow.id));
  assert.ok(rows.every((s) => s.thread === null), "a Done row has no idle thread");
});

test("open: the server opens t3code://threads/<env>/<thread> for the item's own thread, never a client's URL; no thread is refused", async () => {
  const { openAction, t3codeUrl } = board as unknown as { openAction(src: Sources, open: (url: string) => Promise<void>): (body: unknown) => Promise<{ ok: boolean; url: string }>; t3codeUrl(link: string): string | null };
  const opened: string[] = [];
  const open = (url: string): Promise<void> => {
    opened.push(url);
    return Promise.resolve();
  };
  const act = openAction(board.demoSources(), open);
  assert.deepEqual(await act({ id: "0002/A" }), { ok: true, id: "0002/A", url: "t3code://threads/thread/demo-1" });
  assert.equal((await act({ id: "2/b" })).url, "t3code://threads/thread/demo-8", "an idle thread opens too");
  assert.equal((await act({ id: "0011" })).url, "t3code://threads/thread/demo-6", "a braid without an agent opens its coordinator");
  assert.deepEqual(opened, ["t3code://threads/thread/demo-1", "t3code://threads/thread/demo-8", "t3code://threads/thread/demo-6"]);
  await assert.rejects(act({ id: "0012" }), /Open thread: 0012 has no thread/);
  await assert.rejects(act({ id: "0099" }), /no braid 0099/);
  await assert.rejects(act({ id: "0002/A", url: "t3code://evil" , link: "x" }).then(() => act({})), /open needs \{ id \}/);
  assert.equal(opened.length, 4, "an extra url in the body is ignored, not opened");
  assert.ok(!opened.some((u) => u.includes("evil")));
  await assert.rejects(openAction(board.demoSources(), () => Promise.reject(new Error("no handler")))({ id: "0002/A" }), /the OS couldn't open t3code:\/\/threads\/thread\/demo-1 \(no handler\)/);
  assert.equal(t3codeUrl("http://127.0.0.1:3773/env-1/th%3A1/"), "t3code://threads/env-1/th%3A1");
  assert.equal(t3codeUrl("http://127.0.0.1:3773/a/b/c"), null);
  assert.equal(t3codeUrl("http://h/a/b c\"&x"), null);
  assert.equal(t3codeUrl("not a url"), null);
});

test("open with thread: \"coordinator\": while strands run, the braid opens its coordinator and a strand its own worker; refused without a coordinator", async () => {
  const { openAction } = board as unknown as { openAction(src: Sources, open: (url: string) => Promise<void>): (body: unknown) => Promise<{ ok: boolean; url: string }> };
  const opened: string[] = [];
  const act = openAction(board.demoSources(), (url) => {
    opened.push(url);
    return Promise.resolve();
  });
  const c9 = (await card("0009")) as unknown as { thread: string | null; running: boolean; coordinator: { link: string } | null; strands: { id: string; thread: string | null }[] };
  assert.equal(c9.running, true);
  assert.equal(c9.thread, null, "a braid with strands has no agent thread of its own");
  assert.equal(c9.coordinator?.link, "https://t3.example/thread/demo-10");
  assert.equal(c9.strands.find((x) => x.id === "0009/A")?.thread, "https://t3.example/thread/demo-3");
  assert.equal((await act({ id: "0009", thread: "coordinator" })).url, "t3code://threads/thread/demo-10", "the coordinator, not a running strand");
  assert.equal((await act({ id: "0009/A" })).url, "t3code://threads/thread/demo-3", "the strand's own worker");
  assert.equal((await act({ id: "0010", thread: "coordinator" })).url, "t3code://threads/thread/demo-9", "an idle coordinator opens too");
  await assert.rejects(act({ id: "0002", thread: "coordinator" }), /Open thread: 0002 has no coordinator thread/);
  await assert.rejects(act({ id: "0009/A", thread: "coordinator" }), /is a strand/);
  await assert.rejects(act({ id: "0009", thread: "reviewer" }), /thread can only be "coordinator"/);
  assert.equal(opened.length, 3);

  // A story with a running worker and a coordinator: card.thread is set, yet `thread: "coordinator"` must open the coordinator, and a url/link in the body is ignored.
  const base = board.demoSources();
  const t3 = (await base.t3(false)) as { threads: Map<string, unknown[]> };
  const withWorker = { ...base, t3: () => Promise.resolve({ ...t3, threads: new Map([...t3.threads, ["0011", [{ id: "w11", role: "worker", pending: 0, link: "https://t3.example/thread/w11" }]]]) }) } as Sources;
  assert.equal(((await card("0011", withWorker)) as unknown as { thread: string | null }).thread, "https://t3.example/thread/w11");
  const opened2: string[] = [];
  const act2 = openAction(withWorker, (url) => {
    opened2.push(url);
    return Promise.resolve();
  });
  assert.equal((await act2({ id: "0011" })).url, "t3code://threads/thread/w11", "without thread: the story's worker");
  assert.equal((await act2({ id: "0011", thread: "coordinator", url: "t3code://evil", link: "x" })).url, "t3code://threads/thread/demo-6", "the coordinator, not the worker, and no client url");
  assert.deepEqual(opened2, ["t3code://threads/thread/w11", "t3code://threads/thread/demo-6"]);
});

test("idle threads are found by title alone (with or without the emoji): worker and coordinator, not review, and a fake t3 counts no show for them", async () => {
  const t3 = (await load("../dist/board/t3.js")) as { readT3(root: string, o: { run: unknown; agents: string; project: string }): Promise<{ idle: Map<string, { id: string; role: string }[]>; idleCoordinators: Map<string, { id: string }> }> };
  const root = join(scratch, "demo");
  const listed = [
    { threadId: "i1", status: "idle", title: "💻 demo 0030/A worker: x" },
    { threadId: "i2", status: "idle", title: "demo 0030/A review: x" },
    { threadId: "i3", status: "idle", title: "👀 other 0030/B review: x" },
    { threadId: "i4", status: "idle", title: "plain chat" },
    { threadId: "i5", status: "idle", title: "🧠 demo 0030 coordinator: x" },
    { threadId: "r1", status: "running" },
    ...Array.from({ length: 45 }, (_, n) => ({ threadId: `old${n}`, status: "completed" })),
  ];
  const shown: string[] = [];
  const run = (_root: string, args: readonly string[]): Promise<Result> => {
    if (args[1] === "list") {
      return Promise.resolve({ status: 0, stdout: JSON.stringify(listed), stderr: "" });
    }
    shown.push(args[2] ?? "");
    return Promise.resolve({ status: 0, stdout: JSON.stringify({ thread: {} }), stderr: "" });
  };
  const read = await t3.readT3(root, { run, agents: join(scratch, "agents-cheap"), project: root });
  assert.deepEqual(read.idle.get("0030/A")?.map((t) => [t.id, t.role]), [["i1", "worker"]], "a thread titled as a review is no item's thread");
  assert.equal(read.idle.has("0030/B"), false, "another repository's title is no thread of this one");
  assert.deepEqual([...read.idleCoordinators.keys()], ["0030"]);
  assert.deepEqual(shown, ["r1"], "only the running thread is shown");
});

test("Start is off with the coordinator's reason even when the running coordinator lifted the braid to Working", async () => {
  const src = board.demoSources();
  const all = await cards(src);
  const c = all.find((x) => x.coordinator !== null && x.start.reason === "a coordinator for this braid is running");
  assert.ok(c, "a demo braid with a running coordinator");
});

test("a running coordinator titled in the new format (or with the checkout's old repo name) lifts its To Do braid to Working", async () => {
  const t3 = (await load("../dist/board/t3.js")) as { readT3(root: string, o: { run: unknown; agents: string; project: string }): Promise<unknown> };
  const m = (await load("../dist/board/model.js")) as { toCard(b: unknown, g: unknown, t: unknown, s: unknown): { lane: string } };
  const base = demo.demoBraids().find((b: { number: string }) => b.number === "0007") as { brief: object; strands: { brief: object }[] };
  const todo = { ...base, brief: { ...base.brief, status: "To Do" }, strands: base.strands.map((s) => ({ ...s, brief: { ...s.brief, status: "To Do" } })) };
  const root = join(scratch, "demo");
  const read = (title: string) =>
    t3.readT3(root, { agents: join(scratch, "agents"), project: root, run: (_r: string, args: readonly string[]): Promise<Result> => Promise.resolve({ status: 0, stdout: args[1] === "list" ? JSON.stringify([{ threadId: "c1", status: "running", title }]) : "{}", stderr: "" }) });
  const lane = async (title: string) => m.toCard(todo, { status: { state: "ok" }, prs: new Map() }, await read(title), { now: new Date(), requests: new Map(), alarm: () => null }).lane;
  assert.equal(await lane("🧠 demo 0007 coordinator: Sample"), "In Progress");
  assert.equal(await lane("demo 0007 coordinator: Sample"), "In Progress", "no emoji");
  assert.equal(await lane("🧠 other 0007 coordinator: Sample"), "To Do", "another repository's coordinator");
});

test("Start refuses when GitHub didn't answer for an accepted PR of the braid", async () => {
  const sample = board.demoSources();
  const src: Sources = { ...sample, github: (fresh: boolean) => ({ ...(sample.github(fresh) as object), unread: { ids: ["0012"], reason: "gh failed: HTTP 502" } }) };
  const t3 = fake();
  await assert.rejects(board.startAction(src, scratch, t3.run, fakeGit().run)({ id: "0012" }), /Start: GitHub could not be read for 0012 \(gh failed: HTTP 502\); nothing was started/);
  assert.equal(t3.calls.length, 0);
});

// Each way GitHub can refuse, through the board's own reads (0097/M): the list, the second list behind a full one, one lookup of an
// accepted PR, and many of them (the board asks each on its own, never in a batch).
const reads = (await load("../dist/board/github.js")) as { readGithubAsync(root: string, run: unknown): Promise<unknown>; resetGithubMemory(): void };
const acceptedPrs = (await load("../dist/board/accepted-prs.js")) as { withAcceptedPrsAsync(root: string, gh: unknown, life: unknown, run: unknown, braids: unknown): Promise<unknown> };
const refused = { status: 1, stdout: "", stderr: "gh: HTTP 502" };
const full = JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ number: i + 1, url: `https://github.com/o/r/pull/${i + 1}`, state: "MERGED", headRefName: `other-${i}`, headRefOid: "a".repeat(40), baseRefName: "main", mergedAt: "2026-11-28T10:00:00Z" })));

for (const [what, failing, accepted] of [
  ["the PR list", (args: readonly string[]) => args[1] === "list", 0],
  ["the second list", (args: readonly string[]) => args.includes("open"), 0],
  ["a single lookup", (args: readonly string[]) => args[1] === "view", 1],
  ["many single lookups", (args: readonly string[]) => args[1] === "view", 12],
] as const) {
  test(`Start with ${what} refused launches nothing`, async () => {
    reads.resetGithubMemory();
    const root = join(scratch, `refused ${what}`);
    mkdirSync(root);
    const asked: string[] = [];
    const run = (_root: string, args: readonly string[]): Promise<Result> => {
      asked.push(args.join(" "));
      return Promise.resolve(failing(args) ? refused : { status: 0, stdout: args[1] === "list" && what === "the second list" ? full : "[]", stderr: "" });
    };
    const life = new Map(Array.from({ length: accepted }, (_, i) => [i === 0 ? "0012" : `0012/${String.fromCharCode(64 + i)}`, { events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: `https://github.com/o/r/pull/${600 + i}`, thread: "t" }] }]));
    const sample = board.demoSources();
    const src: Sources = { ...sample, github: () => reads.readGithubAsync(root, run), accepted: (github: unknown, _life: unknown, braids: unknown) => acceptedPrs.withAcceptedPrsAsync(root, github, life, run, braids) };
    const t3 = fake();
    await assert.rejects(board.startAction(src, scratch, t3.run, fakeGit().run)({ id: "0012" }), /Start: GitHub could not be read.*HTTP 502.*; nothing was started/);
    assert.ok(asked.some((a) => failing(a.split(" "))), "it was asked");
    assert.equal(t3.calls.length, 0);
  });
}

test("Start with a rate-limited lookup of an accepted PR launches nothing and names the reset", async () => {
  reads.resetGithubMemory();
  const root = join(scratch, "rate limited lookup");
  mkdirSync(root);
  const reset = Date.parse("2026-12-20T11:00:00Z") / 1000;
  const run = (_root: string, args: readonly string[]): Promise<Result> =>
    Promise.resolve(args[1] === "rate_limit" ? { status: 0, stdout: JSON.stringify({ resources: { graphql: { remaining: 0, reset } } }), stderr: "" } : args[1] === "view" ? { status: 1, stdout: "", stderr: "GraphQL: API rate limit exceeded for user ID 1." } : { status: 0, stdout: "[]", stderr: "" });
  const life = new Map([["0012", { events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: "https://github.com/o/r/pull/600", thread: "t" }] }]]);
  const src: Sources = { ...board.demoSources(), github: () => reads.readGithubAsync(root, run), accepted: (github: unknown, _life: unknown, braids: unknown) => acceptedPrs.withAcceptedPrsAsync(root, github, life, run, braids) };
  const t3 = fake();
  await assert.rejects(board.startAction(src, scratch, t3.run, fakeGit().run)({ id: "0012" }), /Start: GitHub could not be read for 0012 \(GitHub's rate limit is used up, it resets at 2026-12-20 11:00Z: .*\); nothing was started/);
  assert.equal(t3.calls.length, 0);
});
