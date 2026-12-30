// 0086/K: a thread of an open braid that waits on the user in T3 (a permission prompt, or a question asked in T3) becomes a
// request of kind `action` with a T3 "done when": one per pending prompt, never twice across refreshes or a board restart,
// closed `met` once T3 no longer shows it; the PM of a PM-run braid is told once; it shows in the Questions panel's group,
// Needs You and the programme card, and pushes once with only a Thread button. T3 is a mock (signed in) or a fake runner
// (signed out); no test reaches a real T3.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { git, load, scratch, world } from "./support/done-fixtures.ts";
import { MOCK_TOKEN, startT3Mock, type MockThread } from "./fixtures/t3-mcp-mock.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rec: any = await load("../../dist/braids/requests.js");
const T3R: any = await load("../../dist/board/t3-requests.js");
const { namesForTest }: any = await load("../../dist/braids/private-text.js");
const { boardT3 }: any = await load("../../dist/board/t3-mcp.js");
const { readT3 }: any = await load("../../dist/board/t3.js");
const { mcpClient }: any = await load("../../dist/t3mcp/client.js");
const { agentsDir }: any = await load("../../dist/braids/worktree-folders.js");
const { waker }: any = await load("../../dist/board/wake.js");
const model: any = await load("../../dist/board/model.js");
const demo: any = await load("../../dist/board/demo.js");
const { pushesOf }: any = await load("../../dist/notify/message.js");
const { shownCount, NO_FILTER, RANK_LABEL }: any = await load("../../dist/board/question-list.js");
const { pmNeedsYou }: any = await load("../../dist/board/programme.js");

const NOW = new Date("2026-12-06T12:00:00.000Z");
const later = (s: number) => new Date(NOW.getTime() + s * 1000);
const warnings: string[] = [];
const warn = (line: string) => void warnings.push(line);

/** A waiting thread as the snapshot carries it. */
const waiting = (thread: string, item: string, pending: number, questions: { id: string; text: string }[] | null, role = "worker") => ({ thread, item, role, pending, questions, link: `https://t3.example/env/${thread}` });
const t3With = (...ws: any[]): any => ({ status: { state: "ok" }, threads: new Map(), states: new Map([["pm-thread", "idle"]]), waiting: new Map(ws.map((w) => [w.thread, w])) });
const card = (id: string, lane = "In Progress", strands: any[] = []): any => ({ id, title: `Braid ${id}`, lane, strands });
const planRead = (slug: string, braid: string): any => ({ slug, branch: `pm/${slug}`, error: null, plan: { title: slug, state: "running", thread: "pm-thread", rows: [{ braid, state: "running" }] } });

/** A fake `t3` that records each `thread send`. */
function sender() {
  const sent: { thread: string; text: string }[] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    assert.deepEqual(args.slice(0, 2), ["thread", "send"], "braid only sends messages; it never approves or answers in T3");
    sent.push({ thread: args[2] as string, text: args[3] as string });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  return { t3, sent };
}
const good = (t3: any, opts: { plans?: any[]; pauses?: string[]; cards?: any[] } = {}): any => ({
  t3,
  board: { braids: opts.cards ?? [card("0001"), card("0002")] },
  sig: { plans: opts.plans ?? [], pauses: new Map((opts.pauses ?? []).map((b) => [b, { braid: b }])) },
  start: { main: "main", expected: null },
  github: { status: { state: "ok" }, prs: new Map() },
});
const openT3 = (root: string) => Rec.loadRecord(root).requests.filter((r: any) => r.state === "open" && Rec.isT3Request(r));

// --- What T3 gives: signed in (MCP, questions listed) and signed out (the CLI, a count only) ---

const PROJECT = "p-braid";
function project(): { root: string; threads: MockThread[] } {
  const root = join(scratch, `t3k-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(join(root, "braids", "0001-a"), { recursive: true });
  writeFileSync(join(root, "braids", "0001-a", "brief.md"), "---\nid: '0001'\ntitle: A\nstatus: In Progress\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd: root });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "x");
  const tree = agentsDir(root) as string;
  const thread = (threadId: string, extra: Record<string, unknown>): MockThread => ({ threadId, projectId: PROJECT, title: `${threadId}`, status: "running", link: `http://127.0.0.1:3773/env/${threadId}`, providerInstanceId: "claude", latestRunId: `run-${threadId}`, settled: false, pendingBackgroundTasks: [], blockedOnThreadWait: false, relationshipToParent: null, updatedAt: NOW.toISOString(), ...extra });
  return {
    root,
    threads: [
      thread("t-approve", { detail: { worktreePath: join(tree, "0001-A"), pendingRequestCount: 1 } }),
      thread("t-both", { detail: { worktreePath: join(tree, "0001-B"), pendingRequestCount: 2 }, questions: [{ id: "req-7", text: "Keep the  old\nexport format?" }] }),
      thread("t-quiet", { detail: { worktreePath: join(tree, "0001-C"), pendingRequestCount: 0 } }),
    ],
  };
}
const cliRunner = (threads: readonly MockThread[]) => (_root: string, args: readonly string[]) => {
  assert.ok(args[1] === "list" || args[1] === "show", `the signed-out read only lists and shows: ${args.join(" ")}`);
  const t = threads.find((x) => x.threadId === args[2]);
  const out = args[1] === "list" ? threads.map(({ detail: _d, questions: _q, ...item }) => item) : { thread: { ...t, pendingRequestCount: 0, ...(t?.detail as object) } };
  return Promise.resolve({ status: 0, stdout: JSON.stringify(out), stderr: "" });
};

test("signed in, T3's pending questions come with their text and the rest of the count are approvals; signed out, only the count", async () => {
  const mock = await startT3Mock();
  after(() => mock.close());
  const p = project();
  after(() => rmSync(p.root, { recursive: true, force: true }));
  mock.switches.world = { projects: [{ id: PROJECT, title: "app", workspaceRoot: p.root }], threads: p.threads };
  const hub = boardT3({ client: () => mcpClient(mock.url, () => MOCK_TOKEN, { timeoutMs: 5_000 }), now: () => NOW.getTime(), warn });
  const cli = () => readT3(p.root, { run: cliRunner(p.threads) });
  const signedIn = await hub.project(p.root).read(cli);
  const signedOut = await cli();
  const pick = (t3: any) => [...t3.waiting.values()].map((w: any) => [w.thread, w.item, w.role, w.pending, w.questions]).sort();
  assert.deepEqual(pick(signedIn), [
    ["t-approve", "0001/A", "worker", 1, []],
    ["t-both", "0001/B", "worker", 2, [{ id: "req-7", text: "Keep the  old\nexport format?" }]],
  ]);
  assert.deepEqual(pick(signedOut), [
    ["t-approve", "0001/A", "worker", 1, null],
    ["t-both", "0001/B", "worker", 2, null],
  ]);
  const calls = mock.requests.filter((r: any) => r.method === "tools/call" && r.params["name"] === "t3_pending_request").map((r: any) => r.params["arguments"].action);
  assert.ok(calls.length > 0 && calls.every((a: string) => a === "list" || a === "read"), "the board only lists and reads pending requests, never responds");

  const cards = [card("0001", "In Progress", [card("0001/A"), card("0001/B")])];
  const inWant = T3R.wantedOf(signedIn, cards, [planRead("shop", "0001")], NOW).map((r: any) => [r.id, r.text, r.doneWhen]).sort();
  assert.deepEqual(inWant, [
    ["0001/A", "A worker waits for your approval in T3", "t3:t-approve"],
    ["0001/B", "A worker waits for your approval in T3", "t3:t-both"],
    ["0001/B", "Keep the old export format?", "t3:t-both/req-7"],
  ]);
  const outWant = T3R.wantedOf(signedOut, cards, [], NOW).map((r: any) => [r.id, r.text, r.doneWhen]).sort();
  assert.deepEqual(outWant, [
    ["0001/A", "A worker waits for you in T3 (an approval or a question)", "t3:t-approve"],
    ["0001/B", "A worker waits for you in T3 (an approval or a question)", "t3:t-both"],
  ]);
});

test("a request has the who, the stopped-since time and the thread to open; a Done braid's thread asks nothing; approvals are never called questions", () => {
  const t3 = t3With(waiting("t-1", "0001/A", 1, []), waiting("t-c", "0002", 1, [], "coordinator"), waiting("t-done", "0003/A", 1, []));
  const cards = [card("0001", "In Progress", [card("0001/A")]), card("0002"), card("0003", "Done")];
  const [a, c, ...rest] = T3R.wantedOf(t3, cards, [planRead("shop", "0001")], NOW);
  assert.equal(rest.length, 0, "the Done braid's thread asks nothing");
  assert.deepEqual([a.kind, a.thread, a.at, a.to, a.by], ["action", "t-1", NOW.toISOString(), undefined, undefined]);
  assert.equal(a.context, "**Who:** PM of shop · braid 0001 Braid 0001 · worker of 0001/A\n\nStopped since 2026-12-06 12:00 UTC.\n\nOpen the thread in T3 ↗: approve or answer it there; braid never approves. The board closes this request when T3 no longer shows it.");
  assert.match(c.context, /^\*\*Who:\*\* braid 0002 Braid 0002 · coordinator\n/);
  assert.equal(c.text, "A coordinator waits for your approval in T3");
  assert.doesNotMatch(`${a.text} ${c.text}`, /question/i);
});

test("t3Ending: met once T3 no longer shows the prompt; unknown while T3 is unread, or signed out for a question", () => {
  const ending = (doneWhen: string, t3: any) => T3R.t3Ending({ doneWhen }, t3)?.state ?? null;
  const both = t3With(waiting("t-1", "0001", 2, [{ id: "q1", text: "x" }]));
  assert.deepEqual([ending("t3:t-1", both), ending("t3:t-1/q1", both), ending("t3:t-1/q2", both)], [null, null, "met"]);
  const onlyQuestion = t3With(waiting("t-1", "0001", 1, [{ id: "q1", text: "x" }]));
  assert.equal(ending("t3:t-1", onlyQuestion), "met", "no approval left");
  const out = t3With(waiting("t-1", "0001", 1, null));
  assert.deepEqual([ending("t3:t-1", out), ending("t3:t-1/q1", out)], [null, null]);
  assert.deepEqual([ending("t3:t-1", t3With()), ending("t3:t-1/q1", t3With())], ["met", "met"]);
  assert.equal(ending("t3:t-1", { status: { state: "unavailable", reason: "down" }, threads: new Map() }), null);
  assert.equal(ending("answered", both), null);
});

// --- The acting board's step on a real record ---

test("one request per pending prompt across two refreshes and a board restart; closed met by the board once T3 clears it", async () => {
  const w = world();
  const t3 = t3With(waiting("t-a", "0001/A", 2, [{ id: "q-9", text: "Ship it on Friday?" }]));
  const s = sender();
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3) }, NOW, warn);
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3) }, later(30), warn);
  await T3R.t3Requests(sender().t3)({ root: w.root, good: good(t3) }, later(60), warn); // a restarted board: a new step
  const open = openT3(w.root);
  assert.deepEqual(open.map((r: any) => [r.id, r.kind, r.text, r.doneWhen, r.thread]).sort(), [
    ["0001/A", "action", "A worker waits for your approval in T3", "t3:t-a", "t-a"],
    ["0001/A", "action", "Ship it on Friday?", "t3:t-a/q-9", "t-a"],
  ]);
  assert.equal(s.sent.length, 0, "no PM: nobody is told");
  // The question is answered in T3: its request is met; the approval stays.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3With(waiting("t-a", "0001/A", 1, []))) }, later(90), warn);
  assert.deepEqual(openT3(w.root).map((r: any) => r.doneWhen), ["t3:t-a"]);
  const met = Rec.loadRecord(w.root).requests.find((r: any) => r.doneWhen === "t3:t-a/q-9");
  assert.deepEqual([met.state, met.events.at(-1).by, met.events.at(-1).text], ["met", "board", "T3 no longer shows it"]);
  // Approved in T3: nothing waits.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3With()) }, later(120), warn);
  assert.equal(openT3(w.root).length, 0);
  // A new prompt later is a new request.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3With(waiting("t-a", "0001/A", 1, []))) }, later(150), warn);
  assert.equal(openT3(w.root).length, 1);
});

test("T3 unread opens and closes nothing", async () => {
  const w = world();
  const s = sender();
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3With(waiting("t-a", "0001", 1, null))) }, NOW, warn);
  assert.equal(openT3(w.root).length, 1);
  await T3R.t3Requests(s.t3)({ root: w.root, good: good({ status: { state: "unavailable", reason: "down" }, threads: new Map() }) }, later(30), warn);
  assert.equal(openT3(w.root).length, 1, "kept while T3 can't be read");
});

test("the PM of a PM-run braid is woken once per request, not while the braid is held; the closing wakes nobody", async () => {
  const w = world();
  const plans = [planRead("shop", "0001")];
  const t3 = t3With(waiting("t-a", "0001/A", 1, []));
  const s = sender();
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3, { plans, pauses: ["0001"] }) }, NOW, warn);
  assert.equal(openT3(w.root).length, 1, "a held braid's thread still becomes a request");
  assert.equal(s.sent.length, 0, "held: the PM isn't told yet");
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3, { plans }) }, later(30), warn);
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3, { plans }) }, later(60), warn);
  assert.equal(s.sent.length, 1, "one wake");
  assert.equal(s.sent[0]?.thread, "pm-thread");
  assert.match(s.sent[0]?.text ?? "", /^FYI: [a-z]+-[a-z]+-[a-z0-9]+ 0001\/A: A worker waits for your approval in T3 \(thread t-a\)\. .*Nothing to answer$/);
  assert.ok(openT3(w.root)[0].events.some((e: any) => e.event === "reminded" && e.by === "board" && e.text === "sent to the PM"));
  // Cleared in T3: met, and the board's wake step sends nothing to the waiting thread.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3With(), { plans }) }, later(90), warn);
  const w2 = sender();
  await waker(w2.t3)({ root: w.root, good: good(t3With(), { plans }) }, later(120), warn);
  assert.equal(w2.sent.length, 0);
});

test("a thread whose read failed keeps its requests as they are: none met, none reopened, no new push, no second FYI", async () => {
  // What the reads say of a failed thread: signed out, a failed `thread show`; signed in, its pending requests unreadable.
  const p = project();
  after(() => rmSync(p.root, { recursive: true, force: true }));
  const failing = (_root: string, args: readonly string[]) => (args[1] === "show" && args[2] === "t-both" ? Promise.resolve({ status: 1, stdout: "", stderr: "timed out" }) : cliRunner(p.threads)(_root, args));
  const out = await readT3(p.root, { run: failing });
  assert.deepEqual([...(out.unread ?? [])], ["t-both"]);
  assert.deepEqual([...out.waiting.keys()], ["t-approve"], "the failed thread isn't read as waiting");
  assert.equal((await readT3(p.root, { run: cliRunner(p.threads) })).unread, undefined, "every read good: no unread");
  const mock = await startT3Mock();
  after(() => mock.close());
  mock.switches.world = { projects: [{ id: PROJECT, title: "app", workspaceRoot: p.root }], threads: p.threads.map((t) => (t.threadId === "t-both" ? { ...t, questionsFail: true } : t)) };
  const hub = boardT3({ client: () => mcpClient(mock.url, () => MOCK_TOKEN, { timeoutMs: 5_000 }), now: () => NOW.getTime(), warn });
  const signedIn = await hub.project(p.root).read(() => readT3(p.root, { run: cliRunner(p.threads) }));
  assert.deepEqual([...(signedIn.unread ?? [])], ["t-both"]);
  assert.deepEqual(T3R.wantedOf(signedIn, [card("0001", "In Progress", [card("0001/A"), card("0001/B")])], [], NOW).map((r: any) => r.doneWhen), ["t3:t-approve"], "nothing is asked for the unread thread");

  // The step: two threads wait; one thread's read then fails, the other's prompt is cleared.
  const w = world();
  const plans = [planRead("shop", "0001")];
  const s = sender();
  const both = t3With(waiting("t-a", "0001/A", 2, [{ id: "q-1", text: "Ship it?" }]), waiting("t-b", "0001/B", 1, []));
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(both, { plans }) }, NOW, warn);
  const before = openT3(w.root).map((r: any) => [r.code, r.doneWhen, r.at]).sort();
  assert.equal(before.length, 3);
  assert.equal(s.sent.length, 3, "the PM told once per request");
  const blip = { ...t3With(waiting("t-b", "0001/B", 1, [])), unread: new Set(["t-a"]) };
  for (const at of [later(30), later(60)]) {
    await T3R.t3Requests(s.t3)({ root: w.root, good: good(blip, { plans }) }, at, warn);
  }
  // The read is good again: the same requests, so the same pushes (one per request code), and no second FYI.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(both, { plans }) }, later(90), warn);
  assert.deepEqual(openT3(w.root).map((r: any) => [r.code, r.doneWhen, r.at]).sort(), before, "kept: none met, none reopened");
  assert.equal(Rec.loadRecord(w.root).requests.filter((r: any) => Rec.isT3Request(r)).length, 3, "no request written besides them");
  assert.equal(s.sent.length, 3, "no second FYI to the PM");
  // The unread thread's prompt is gone at a good read: met then, as before.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3With(waiting("t-b", "0001/B", 1, [])), { plans }) }, later(120), warn);
  assert.deepEqual(openT3(w.root).map((r: any) => r.doneWhen), ["t3:t-b"]);
});

// --- The reader as it is on main tolerates the new "done when" ---

test("an older reader: the record with T3 requests reads, the other requests read unchanged, and no T3 request is ever met by the condition check", () => {
  // parseRecord, conditionEnding and filterLive are unchanged from main by 0086/K (its report shows the diff), so this is main's reader.
  const file = (code: string, doneWhen: string) => JSON.stringify({ code, item: "0001", kind: "action", text: "x", by: "coordinator", thread: "t-a", to: "user", doneWhen, eta: null, events: [{ event: "opened", at: NOW.toISOString(), by: "coordinator" }] });
  const t3 = Rec.parseRecord("requests/q-ab12.json", file("q-ab12", "t3:t-a/req-1"));
  const plain = Rec.parseRecord("requests/q-cd34.json", file("q-cd34", "answered"));
  assert.equal(t3.doneWhen, "t3:t-a/req-1");
  assert.equal(plain.doneWhen, "answered");
  assert.equal(Rec.conditionEnding(t3, { pr: () => assert.fail("no PR is asked for"), now: later(1e9) }), null, "never met by an older braid: only the board's T3 step closes it");
  assert.deepEqual(Rec.filterLive([t3, plain], () => null).map((r: any) => r.code), ["q-ab12", "q-cd34"]);
});

// --- Where it shows, and the push ---

test("the demo board: the group in the Questions panel, the card's mark with the thread to open, the programme card's line, and one push", () => {
  const board = model.toBoard("sample", demo.demoBraids(), demo.demoGithub(), demo.demoT3(), { ...demo.demoShown(NOW), plans: demo.demoPlans(NOW) }, demo.DEMO_START);
  // The demo's snoozed T3 approval (0183/C) is out of the group.
  const q = board.questions.filter((x: any) => x.t3 && x.snoozed == null);
  assert.deepEqual(q.map((x: any) => [x.id, x.rank, x.text]).sort(), [
    ["0006", "t3", "Which audit events should be kept longer than 90 days?"],
    ["0009/B", "t3", "A worker waits for your approval in T3"],
  ]);
  assert.equal(RANK_LABEL.t3, "Waits for your approval in T3");
  assert.equal(q.find((x: any) => x.id === "0009/B").who, "braid 0009 Sample reports · worker of 0009/B");
  const b9 = board.braids.find((b: any) => b.id === "0009");
  assert.equal(b9.lane, "In Progress", "the lane says how far it is");
  assert.equal(b9.need.verb, "asked", "and the need that it waits for you");
  const s9 = b9.strands.find((s: any) => s.id === "0009/B");
  assert.equal(s9.need.text, "A worker waits for your approval in T3");
  assert.equal(s9.need.t3, true);
  // A request on an item takes the place of the generic agent question; without one (0003/A here) the generic line stays.
  const a3 = board.braids.find((b: any) => b.id === "0003").strands.find((s: any) => s.id === "0003/A");
  assert.equal(a3.need.text, "An agent asked a question: answer it in its thread");
  const sweep = board.programmes.find((p: any) => p.slug === "inbox-sweep");
  assert.equal(sweep.section, "needs");
  assert.match(sweep.need.text, /^The PM needs you: a thread of 0006 waits for your answer in T3 \(\d+m\)$/);
  const pushes = pushesOf(board).filter((p: any) => p.item.includes("#q-f005"));
  assert.equal(pushes.length, 1, "one push per request");
  assert.equal(pushes[0].thread, "t3code://threads/thread/demo-4", "its Thread button opens the waiting thread");
  assert.doesNotMatch(JSON.stringify(pushes[0]), /token|127\.0\.0\.1|localhost|:7800/i, "no board address or token");
  assert.doesNotMatch(pushes[0].body, /Open the board/, "a Thread button, not the board");
});

test("the programme card's line for an approval names the role and the braid", () => {
  const need = { kind: "action", text: "A worker waits for your approval in T3", verb: "asked", age: "35m", since: NOW.toISOString(), key: null, pr: null, who: null, more: 0, t3: true, link: "x" };
  assert.equal(pmNeedsYou([{ id: "0089/D", title: "t", need }])?.text, "The PM needs you: a worker of 0089 waits for your approval in T3 (35m)");
  assert.equal(pmNeedsYou([{ id: "0089/D", title: "t", need: { ...need, t3: undefined } }]), null);
});

test("one count: the header, the phone tab, the panel and the programmes' parts read it (0205/D)", () => {
  const board = model.toBoard("sample", demo.demoBraids(), demo.demoGithub(), demo.demoT3(), { ...demo.demoShown(NOW), plans: demo.demoPlans(NOW) }, demo.DEMO_START);
  const items = [...board.questions, ...(board.rows ?? [])].map((i: any) => ({ ...i, project: "sample" }));
  const all = shownCount(items, NO_FILTER);
  assert.ok(all > 0);
  const parts = board.programmes.map((p: any) => shownCount(items, { ...NO_FILTER, programmes: [`sample/${p.slug}`] }));
  const loose = shownCount(items.filter((i: any) => i.owner.programme === null), NO_FILTER);
  assert.equal(parts.reduce((s: number, n: number) => s + n, loose), all);
  const source = (file: string): string => readFileSync(join(import.meta.dirname, "..", "web", "src", file), "utf8");
  const app = source("App.tsx");
  assert.match(app, /const count = shownCount\(useForYou\(\), NO_FILTER\);/, "the header's chip");
  assert.match(app, /needsYou=\{shownCount\(useForYou\(\), NO_FILTER\)\}/, "the phone's programmes strip");
  assert.match(app, /shownCount<TaggedQuestion \| TaggedRow>\(\[\.\.\.questions, \.\.\.rows\], NO_FILTER\)/, "the phone's Requests tab");
  assert.match(source("Questions.tsx"), /shownCount<Item>\(\[\.\.\.questions, \.\.\.rows\], f\)/, "the panel");
});

test("a T3 question's text goes public without any local path in it (0158)", () => {
  const t3 = t3With(waiting("t-q", "0001/A", 1, [{ id: "r1", text: "Delete C:\\Users\\ann lee\\work\\proj\\x? Or 'D:\\My Stuff\\p' ?" }]));
  const [r] = T3R.wantedOf(t3, [card("0001", "In Progress", [card("0001/A")])], [], NOW);
  assert.ok(r !== undefined && !/Users|ann|lee|Stuff/.test(r.text), r?.text);
});

const NEUTRAL = "The question names private details: read it in T3";

test("a T3 question that names a private detail is recorded with a neutral line and none of its words, and still opens a request (0093/D)", async () => {
  namesForTest(["robinvale", "MARLOW-PC7"]);
  after(() => namesForTest(undefined));
  const long = `Which export format ${"should the nightly report keep ".repeat(12)}`;
  assert.ok(long.length > 300);
  const questions: [kind: string, text: string][] = [
    ["path", "Delete D:\\Quillfenfolder\\old now?"],
    ["user", "Should Robinvale approve the quillfen export?"],
    ["host", "Restart the quillfen service on\nmarlow-pc7?"],
    ["tailscale", "Open quillfen.tail1234.ts.net to the team?"],
    ["address", "Bind the quillfen port to 10.0.0.12?"],
    ["after-the-cut", `${long}on robinvale?`],
  ];
  const w = world();
  const s = sender();
  const plans = [planRead("shop", "0001")];
  const t3 = t3With(waiting("t-q", "0001/A", questions.length + 1, [...questions.map(([id, text]) => ({ id, text })), { id: "plain", text: long }]));
  // The braid's title is written by an agent too: with a private detail in it, the context goes without it.
  await T3R.t3Requests(s.t3)({ root: w.root, good: good(t3, { plans, cards: [{ ...card("0001"), title: "Quillfen on marlow-pc7" }] }) }, NOW, warn);
  const open = openT3(w.root);
  assert.deepEqual(
    open.map((r: any) => [r.doneWhen, r.text]).sort(),
    [...questions.map(([id]) => [`t3:t-q/${id}`, NEUTRAL]), ["t3:t-q/plain", long.slice(0, 300)]].sort(),
  );
  assert.ok(open.every((r: any) => r.context.startsWith("**Who:** PM of shop · braid 0001 · worker of 0001/A\n")), open[0]?.context);
  assert.equal(s.sent.length, open.length, "the PM is told of each");
  assert.equal(s.sent.filter((m) => m.text.includes(NEUTRAL)).length, questions.length);
  // None of these is a word of src/braids/words.ts, so no request name can hold one.
  const words = /quillfen|robinvale|marlow|ts\.net|10\.0\.0\.12/i;
  assert.doesNotMatch(s.sent.map((m) => m.text).join("\n"), words);
  assert.doesNotMatch(git(w.remote, "log", "-p", "--format=%B", "braid-records"), words, "nothing of them on the public branch, in a file or a commit message");
});
