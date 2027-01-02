// 0171/B: the board's moves for the queue line. "Back to the queue" puts a Working braid in the line (`braid queue`) and the board
// tells its coordinator once, never for the coordinator's, the PM's or a Go's own move; a Go of a held braid keeps its place in the
// line or puts a started one at the front (one commit), with Go texts that say so; a braid in no programme gets today's Go; a row
// with no braid yet is a card of its own; the board's order writes a braid waiting outside the line into the line.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Plan: any = await load("../../dist/braids/plan.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Holds: any = await load("../../dist/braids/holds.js");
const Holding: any = await load("../../dist/board/holding.js");
const Switch: any = await load("../../dist/board/switch.js");
const Plans: any = await load("../../dist/board/plans.js");
const Moves: any = await load("../../dist/board/lane-moves.js");
const Wake: any = await load("../../dist/board/queuewake.js");
const Pauses: any = await load("../../dist/commands/pauses.js");
const Q: any = await load("../../dist/commands/queue.js");
const W: any = await load("../../dist/commands/waitfor.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const HeldMoves: any = await load("../../dist/board/held-moves.js");
const Board: any = await load("../../dist/commands/board.js");
const Life: any = await load("../../dist/braids/lifecycle.js");

const NOW = new Date("2026-12-16T12:00:00Z");
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const PLAN = [
  "---",
  "programme: demo",
  "title: Demo",
  "goal: A demo programme",
  `thread: ${PM}`,
  "limit: 2",
  "state: running",
  "rows:",
  "  - P1 | 0001 | Alpha | running",
  "  - P2 | 0003 | Gamma | planned",
  "  - P3 | 0004 | Delta | running",
  "  - P5 | - | Epsilon | planned",
  "---",
  "",
  "# Demo",
  "",
].join("\n");

/** 0001 and 0004 started, 0003 Planned (all rows of pm/demo), 0005 started in no programme. */
function programme() {
  const w = world();
  for (const [n, s] of [["0003", "Planned"], ["0004", "In Progress"], ["0005", "In Progress"]] as const) {
    put(w.root, `braids/${n}-b${n}/brief.md`, brief(n, s));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", PLAN);
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const opts = { gh: w.opts.gh, now: () => NOW, env: {} };
  const queueOf = (): string[] => Plan.parsePlan(w.show("pm/demo", "pm/demo.md"), "pm/demo.md").queue.map((e: any) => (e.row === undefined ? e.braid : `${e.row}:${e.braid ?? "-"}`));
  const commits = (): number => Number(git(w.root, "--git-dir", w.remote, "rev-list", "--count", "pm/demo").trim());
  const sends: { thread: string; input: string }[] = [];
  const run = async (_root: string, args: string[], input?: string) => {
    if (args[1] === "send") {
      sends.push({ thread: args[2] ?? "", input: input ?? args[3] ?? "" });
      return { status: 0, stdout: "{}", stderr: "" };
    }
    return { status: 1, stdout: "", stderr: "unexpected" };
  };
  return { w, opts, queueOf, commits, sends, run };
}

const co = (n: string) => ({ id: `co-${n}`, link: null, provider: "claude", model: null });
const snapshot = () => ({
  status: { state: "ok" },
  coordinators: new Map(),
  idleCoordinators: new Map(["0001", "0003", "0004", "0005"].map((n) => [n, co(n)])),
  threads: new Map(),
  idle: new Map(),
  states: new Map(),
  links: new Map(),
});
const boardData = async () => ({ braids: [], programmes: [{ slug: "demo", thread: PM, link: null, section: "working", braids: ["0001", "0003", "0004"] }] });
const hold = (root: string, ...braids: string[]) => {
  for (const b of braids) {
    Holds.holdBraid(root, b, { words: "w", who: "user", waitsFor: null, thread: "", at: NOW });
  }
};
const goAct = (p: ReturnType<typeof programme>, body: object) => Holding.goAction(p.w.root, p.run, () => snapshot(), () => NOW, p.w.opts.gh)(body, boardData);
const textTo = (p: ReturnType<typeof programme>, thread: string): string => p.sends.filter((s) => s.thread === thread).map((s) => s.input).join("\n");

test("Go of a braid held in the line keeps its place: no line commit, the coordinator and the PM told where it is", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Q.queueCommand(p.w.root, ["4"], p.opts);
  hold(p.w.root, "0004");
  const before = p.commits();
  const out = await goAct(p, { braid: "0004" });
  assert.deepEqual([p.queueOf(), p.commits()], [["0003", "0004"], before]);
  assert.equal(textTo(p, "co-0004"), "Go from the user: braid 0004's hold is released. Braid 0004 is back in the queue of pm/demo at place 2. Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.");
  assert.match(textTo(p, PM), /braid 0004 is released from the hold; the board has told their threads\. The queue of pm\/demo: 0004 keeps place 2\. Go on with them in your order\./);
  assert.equal(out.text, "0004 is back in the queue at place 2");
});

test("Go of a braid held from Working puts it at the front, one commit; a braid in no programme gets today's Go", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  hold(p.w.root, "0001", "0005");
  const before = p.commits();
  await goAct(p, { braid: "0001" });
  assert.deepEqual([p.queueOf(), p.commits() - before], [["0001", "0003"], 1]);
  assert.equal(textTo(p, "co-0001"), "Go from the user: braid 0001's hold is released. Braid 0001 is back in the queue of pm/demo at place 1. Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.");
  assert.match(textTo(p, PM), /The queue of pm\/demo changed: 0001 is at place 1\./);
  await goAct(p, { braid: "0005" });
  assert.equal(textTo(p, "co-0005"), "Go from the user: braid 0005's hold is released. Go on where you left off.");
});

test("a programme's Go and Hold all's Go: started braids not in the line go to the front in one commit, a Planned one not in the line stays out", async () => {
  const p = programme();
  const before = p.commits();
  Switch.holdProgramme(p.w.root, "demo", { words: "w", who: "user", waitsFor: null, thread: "", at: NOW }, { gh: p.w.opts.gh });
  assert.deepEqual([p.queueOf(), p.commits() - before], [["0001", "0004"], 1], "the hold puts the started ones at the front, in its one commit (0180); 0003 is not started: it stays out");
  await goAct(p, { programme: "demo" });
  assert.deepEqual([p.queueOf(), p.commits() - before], [["0001", "0004"], 2], "nothing of them runs: they stay first");
  assert.match(textTo(p, PM), /The queue of pm\/demo: 0001 keeps place 1, 0004 keeps place 2\./);

  Q.unqueueCommand(p.w.root, ["4"], p.opts);
  Holds.holdAll(p.w.root, ["0001", "0004"], { words: "w", who: "user", waitsFor: null, thread: "", at: NOW });
  p.sends.length = 0;
  const said = await goAct(p, { all: true });
  assert.deepEqual(p.queueOf(), ["0004", "0001"], "0001 keeps its place, 0004 goes to the front");
  assert.equal(said.text, "0001 is back in the queue at place 2 · 0004 is back in the queue at place 1");
});

test("braid release says where the braid is, by the same path as the board's Go", async () => {
  const p = programme();
  hold(p.w.root, "0001");
  const out = await Pauses.releaseCommand(p.w.root, ["1"], { t3: p.run, gh: p.w.opts.gh, now: NOW });
  assert.match(out, /\n0001 is back in the queue at place 1\n/);
  assert.deepEqual(p.queueOf(), ["0001"]);
});

test("Back to the queue puts a Working braid at the end of the line through braid queue; a row id can be unqueued", async () => {
  const p = programme();
  const a = Moves.laneMoveActions(p.w.root, { gh: p.w.opts.gh });
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const out = await a["requeue"]({ project: "x", id: "0001" });
  assert.equal(out.text, "0001 goes back to the queue after this step, at place 2 · its coordinator is told");
  assert.deepEqual(p.queueOf(), ["0003", "0001"]);
  await assert.rejects(() => a["requeue"]({ project: "x", id: "0005" }), /no programme runs 0005/);
  Q.queueCommand(p.w.root, ["P5"], p.opts);
  await a["unqueue"]({ project: "x", id: "P5" });
  assert.deepEqual(p.queueOf(), ["0003", "0001"]);
});

/** The board's read as the waker sees it, `status` the card's stored one. */
const seen = async (p: ReturnType<typeof programme>) => ({
  root: p.w.root,
  good: {
    board: { braids: ["0001", "0003", "0004"].map((n) => ({ id: n, status: n === "0003" ? "Planned" : "Working", done: 0 })), programmes: [] },
    sig: { plans: await Plans.readPlans(p.w.root), waits: Rec.loadRequests(p.w.root) },
    t3: snapshot(),
  },
});

test("the coordinator of a started braid put back by the user gets one message; its own move, the PM's, a Go's, a Planned braid and a refresh send none", async () => {
  const p = programme();
  const waker = Wake.lineCoordinatorWaker(p.run);
  const tick = async () => waker(await seen(p), NOW, () => {});
  await tick();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Q.queueCommand(p.w.root, ["1"], p.opts);
  await tick();
  assert.deepEqual(p.sends.map((s) => s.thread), ["co-0001"], "0003 is not started");
  assert.equal(p.sends[0]?.input, "Queue: braid 0001 was put back in the queue of pm/demo (place 2). Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.");
  await tick();
  assert.equal(p.sends.length, 1, "once per joining");

  // Its own coordinator's wait.
  W.waitForCommand(p.w.root, ["4", "--for", "pm"], p.opts);
  await tick();
  Q.unqueueCommand(p.w.root, ["4"], p.opts);
  await tick();
  // The PM's own move.
  Q.queueCommand(p.w.root, ["4"], { ...p.opts, env: { T3CODE_THREAD_ID: PM } });
  await tick();
  Q.unqueueCommand(p.w.root, ["4"], p.opts);
  await tick();
  // A Go.
  hold(p.w.root, "0004");
  await goAct(p, { braid: "0004" });
  p.sends.length = 0;
  await tick();
  assert.equal(p.sends.length, 0);
  // And a user's own again, between two other changes.
  Q.unqueueCommand(p.w.root, ["4"], p.opts);
  await tick();
  Q.queueCommand(p.w.root, ["4"], p.opts);
  Q.queueCommand(p.w.root, ["--order", "4,3,1"], p.opts);
  await tick();
  assert.deepEqual(p.sends.map((s) => s.thread), ["co-0004"]);
});

test("a Go that lands between the board's read of the plan and its look at the branch puts nobody \"back in the queue\" (gbx9)", async () => {
  const p = programme();
  const waker = Wake.lineCoordinatorWaker(p.run);
  hold(p.w.root, "0004");
  Q.queueCommand(p.w.root, ["3"], p.opts);
  // The plan read before the Go; the waker runs after it, as it does after the other wakers' sends.
  const stale = await seen(p);
  await goAct(p, { braid: "0004" });
  Q.unqueueCommand(p.w.root, ["3"], p.opts);
  p.sends.length = 0;
  await waker(stale, NOW, () => {});
  await waker(await seen(p), NOW, () => {});
  assert.deepEqual(p.sends, []);
});

test("a row with no braid is a card of its own at its place; the board's order moves it, and writes a braid waiting outside the line into the line", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Q.queueCommand(p.w.root, ["P5"], p.opts);
  const clock = signals.brokeClock({}, NOW);
  const sig = { now: NOW, requests: new Map(), open: [], waits: [], pauses: new Map(), alarm: clock.alarm, plans: await Plans.readPlans(p.w.root) };
  const board = model.toBoard("r", [], { status: { state: "ok" }, prs: new Map() }, snapshot(), sig);
  assert.deepEqual(board.queueRows, [{ row: "P5", title: "Epsilon", braid: null, programme: "demo", place: 2, of: 2 }]);

  // 0001 and 0004 wait for the PM's go in records from before 0171.
  for (const n of ["0001", "0004"]) {
    Rec.openRequest(p.w.root, { id: n, kind: "question", text: "the PM's go", at: NOW.toISOString(), thread: `co-${n}`, to: "self", doneWhen: Rec.QUEUE_OPEN, queue: { for: "pm", until: null } });
  }
  const a = Moves.laneMoveActions(p.w.root, { gh: p.w.opts.gh });
  // The cards as the board shows them: 0003, P5, then 0001 and 0004 outside the line; 0001 dragged to place 2.
  await a["order"]({ project: "demo", order: ["0003", "0001", "P5", "0004"] });
  assert.deepEqual(p.queueOf(), ["0003", "0001", "P5:-"], "0004 stays outside, where it shows");
  // The other one moved up among the outside braids is written too: it must not jump back.
  await a["order"]({ project: "demo", order: ["0004", "0003", "0001", "P5"] });
  assert.deepEqual(p.queueOf(), ["0004", "0003", "0001", "P5:-"]);
});

test("the CLI's --order still leaves a braid outside the line out", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Rec.openRequest(p.w.root, { id: "0001", kind: "question", text: "the PM's go", at: NOW.toISOString(), thread: "co-0001", to: "self", doneWhen: Rec.QUEUE_OPEN, queue: { for: "pm", until: null } });
  Q.queueCommand(p.w.root, ["--order", "1,3"], p.opts);
  assert.deepEqual(p.queueOf(), ["0003"]);
});

/** Braid 0004 finished, with a merged strand: a Done strand alone must not read as "started". */
const finish = (p: ReturnType<typeof programme>, status: string): void => {
  put(p.w.root, "braids/0004-b0004/brief.md", brief("0004", status));
  put(p.w.root, "braids/0004-b0004/A-a/brief.md", brief("0004/A", "Done"));
  git(p.w.root, "add", "-A");
  git(p.w.root, "commit", "-q", "-m", `0004 ${status}`);
};
const oldWait = (root: string, n: string) => Rec.openRequest(root, { id: n, kind: "question", text: "the PM's go", at: NOW.toISOString(), thread: `co-${n}`, to: "self", doneWhen: Rec.QUEUE_OPEN, queue: { for: "pm", until: null } });
const waiting = (root: string): string[] => Rec.loadRequests(root).filter((r: any) => r.state === "open" && Rec.isQueued(r)).map((r: any) => r.id);

test("a Go and a board drag that write an old record's braid into the line lift the record: one take, and a later Back to the queue is told", async () => {
  const p = programme();
  oldWait(p.w.root, "0001");
  oldWait(p.w.root, "0004");
  const waker = Wake.lineCoordinatorWaker(p.run);
  const tick = async () => waker(await seen(p), NOW, () => {});
  await tick();
  hold(p.w.root, "0001");
  await goAct(p, { braid: "0001" });
  assert.deepEqual([p.queueOf(), waiting(p.w.root)], [["0001"], ["0004"]]);
  await Moves.laneMoveActions(p.w.root, { gh: p.w.opts.gh })["order"]({ project: "demo", order: ["0004", "0001"] });
  assert.deepEqual([p.queueOf(), waiting(p.w.root)], [["0004", "0001"], []]);
  p.sends.length = 0;
  await tick();
  assert.equal(p.sends.length, 0, "0004 was waiting already");

  const pm = { ...p.opts, env: { T3CODE_THREAD_ID: PM }, limited: () => false };
  assert.equal(Q.queueCommand(p.w.root, ["--take"], pm).stdout, "0004\n");
  assert.equal(Q.queueCommand(p.w.root, ["--take"], pm).stdout, "0001\n");
  assert.equal(Q.queueCommand(p.w.root, ["--take"], pm).stdout, "", "neither is taken twice");
  await tick();
  Q.queueCommand(p.w.root, ["1"], p.opts);
  await tick();
  assert.deepEqual(p.sends.map((s) => s.thread), ["co-0001"]);
});

test("a message still waiting to be sent is dropped when the braid is taken, unqueued or held meanwhile", async () => {
  for (const after of [(p: ReturnType<typeof programme>) => Q.queueCommand(p.w.root, ["--take"], { ...p.opts, env: { T3CODE_THREAD_ID: PM }, limited: () => false }), (p: ReturnType<typeof programme>) => Q.unqueueCommand(p.w.root, ["1"], p.opts), (p: ReturnType<typeof programme>) => hold(p.w.root, "0001")]) {
    const p = programme();
    const asked: string[] = [];
    const waker = Wake.lineCoordinatorWaker(async (_root: string, args: string[]) => {
      asked.push(args[2] ?? "");
      return { status: 1, stdout: "", stderr: "queued", queued: true };
    });
    const tick = async () => waker(await seen(p), NOW, () => {});
    await tick();
    Q.queueCommand(p.w.root, ["1"], p.opts);
    await tick();
    assert.equal(asked.length, 1);
    after(p);
    await tick();
    assert.equal(asked.length, 1, "not asked again");
  }
});

test("a held braid that joins the line is told nothing", async () => {
  const p = programme();
  const waker = Wake.lineCoordinatorWaker(p.run);
  const tick = async () => waker(await seen(p), NOW, () => {});
  await tick();
  hold(p.w.root, "0001");
  Q.queueCommand(p.w.root, ["1"], p.opts);
  await tick();
  assert.equal(p.sends.length, 0);
});

test("a Go never queues a finished braid: a held Done or Dropped one has its hold cleared and is told nothing (0097/M, 0190/N)", async () => {
  for (const status of ["Done", "Dropped"]) {
    const p = programme();
    finish(p, status);
    hold(p.w.root, "0004");
    const out = await goAct(p, { braid: "0004" });
    assert.deepEqual([p.queueOf(), out.line], [[], undefined], status);
    assert.equal(out.text, `0004 is ${status.toLowerCase()}: its hold is cleared, nothing to start`);
    assert.deepEqual([heldNow(p), textTo(p, "co-0004")], [[], ""], status);
    // 0190/N: it got "Go on where you left off." before; a finished braid has nothing to go on with.
    assert.deepEqual([p.sends, out.finished], [[], ["0004"]], status);
  }
});

test("a sprinter's braid with no row in the running plan gets no Back to the queue and no front-of-the-line note; a braid with a row keeps both", () => {
  const story = (number: string): any => ({ number, folder: `braids/${number}-x`, brief: { id: number, title: `T ${number}`, status: "In Progress", labels: [], dependencies: [], body: "" }, strands: [] });
  const plans = [{ slug: "demo", branch: "pm/demo", error: null, plan: { title: "Demo", goal: "g", state: "running", thread: PM, hold: null, next: null, digest: null, limit: 3, queue: [], rows: [{ row: "P1", braid: "0404", title: "T 0404", state: "running" }] }, sprinters: [{ braid: "0403", thread: "co-0403", pm: PM, at: NOW.toISOString() }] }];
  const t3 = { ...snapshot(), coordinators: new Map(["0403", "0404"].map((n) => [n, co(n)])), idleCoordinators: new Map() };
  const gh = { status: { state: "ok" }, prs: new Map() };
  const sig = (pauses: Map<string, unknown>): any => ({ now: NOW, requests: new Map(), open: [], waits: [], pauses, alarm: signals.brokeClock({}, NOW).alarm, plans });
  const card = (board: any, id: string) => board.braids.find((b: any) => b.id === id);

  const working = model.toBoard("r", [story("0403"), story("0404")], gh, t3, sig(new Map()));
  assert.equal(card(working, "0403").programme, "demo", "the sprinter's braid is the programme's");
  assert.deepEqual([card(working, "0403").lane, card(working, "0403").requeue], ["In Progress", undefined], "no row: no Back to the queue");
  assert.deepEqual([card(working, "0404").lane, card(working, "0404").requeue], ["In Progress", true], "a row: Back to the queue");

  const holdOf = (braid: string) => ({ braid, reason: "hold", words: "w", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "user", who: "user", waitsFor: null, at: NOW.toISOString() });
  const held = model.toBoard("r", [story("0403"), story("0404")], gh, t3, sig(new Map(["0403", "0404"].map((n) => [n, holdOf(n)]))));
  assert.deepEqual([card(held, "0403").lane, card(held, "0403").heldNote], ["Held", undefined], "no row: no Go note");
  assert.deepEqual([card(held, "0404").lane, card(held, "0404").heldNote], ["Held", { was: "was Working", go: "to the front of the line" }]);
});

/** The board's Queue or To backlog of a Held card (0170/D): the same action the page calls, with `release`. */
const heldAct = (p: ReturnType<typeof programme>, name: string, body: object) =>
  Moves.laneMoveActions(p.w.root, { gh: p.w.opts.gh }, { t3: p.run, snapshot: () => snapshot() })[name]({ release: true, ...body }, boardData);
const heldNow = (p: ReturnType<typeof programme>): string[] => [...Holds.holdsAt(p.w.root, [], []).keys()];
const statusOfBraid = (p: ReturnType<typeof programme>, id: string): string => Life.statusOf("Working", Life.loadLifecycle(p.w.root).get(id), null).status;

test("Queue on a Held card releases the hold and puts the braid at the end of the line, not the front (0170/D)", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  hold(p.w.root, "0001");
  const out = await heldAct(p, "queue", { id: "0001" });
  assert.deepEqual([p.queueOf(), heldNow(p)], [["0003", "0001"], []]);
  assert.match(textTo(p, "co-0001"), /hold is released\. Braid 0001 is back in the queue of pm\/demo at place 2\./);
  assert.match(textTo(p, PM), /braid 0001 is released from the hold/);
  assert.match(out.text, /^0001 released\./);
});

test("Queue on a Held card keeps a place it holds, and moves to the place a drop names (0170/D)", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Q.queueCommand(p.w.root, ["4"], p.opts);
  hold(p.w.root, "0003");
  const before = p.commits();
  await heldAct(p, "queue", { id: "0003" });
  assert.deepEqual([p.queueOf(), p.commits(), heldNow(p)], [["0003", "0004"], before, []]);
  hold(p.w.root, "0004");
  await heldAct(p, "queue", { id: "0004", at: 1 });
  assert.deepEqual([p.queueOf(), heldNow(p)], [["0004", "0003"], []]);
});

test("Queue and To backlog on a Held card change nothing while a remembered 'no such thread' may hide the coordinator they would tell (0097/D)", async () => {
  const p = programme();
  hold(p.w.root, "0004");
  const hidden = { ...snapshot(), coordinators: new Map(), idleCoordinators: new Map(), remembered: new Set(["0004"]) };
  for (const name of ["queue", "backlog"]) {
    const act = Moves.laneMoveActions(p.w.root, { gh: p.w.opts.gh }, { t3: p.run, snapshot: () => hidden })[name];
    await assert.rejects(act({ id: "0004", release: true }, boardData), /nothing was released.*every thread of 0004 .*after the next refresh/, name);
    assert.deepEqual([p.queueOf(), heldNow(p)], [[], ["0004"]], name);
  }
});

test("To backlog on a started held braid: Backlog, no hold, out of the line, its threads told not to resume (0170/D)", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["4"], p.opts);
  hold(p.w.root, "0004");
  const out = await heldAct(p, "backlog", { id: "0004" });
  assert.deepEqual([p.queueOf(), heldNow(p), statusOfBraid(p, "0004")], [[], [], "Backlog"]);
  assert.equal(out.text, "0004 is in the backlog: its hold is released");
  assert.equal(textTo(p, "co-0004"), "Backlog from the user: braid 0004's hold is released and the braid went to the backlog. Don't resume its work: start, launch and merge nothing for it, and end your turn.");
  assert.match(textTo(p, PM), /^Backlog from the user: braid 0004 went from the hold to the backlog and is out of the line\./);
  assert.doesNotMatch(textTo(p, "co-0004") + textTo(p, PM), /Go from/);
});

test("`braid backlog` takes a held started braid in one call, and still refuses a started one that isn't held (0170/D)", async () => {
  const p = programme();
  const call = (id: string) => HeldMoves.backlogAny(p.w.root, [id], { t3: p.run, gh: p.w.opts.gh });
  await assert.rejects(call("0001"), /it has started: a started item doesn.t go back to the backlog .*a held braid does go back/);
  hold(p.w.root, "0001");
  const out = await call("0001");
  assert.match(out.stdout, /^0001 is in the backlog: its hold is released/);
  assert.deepEqual([heldNow(p), statusOfBraid(p, "0001")], [[], "Backlog"]);
});

test("a braid Hold all also holds, or paused for a limit under the hold, is not moved off the hold: nothing changes (0170/D)", async () => {
  const p = programme();
  hold(p.w.root, "0001");
  Holds.holdAll(p.w.root, ["0001"], { words: "w", who: "user", waitsFor: null, thread: "", at: NOW });
  const before = p.commits();
  await assert.rejects(heldAct(p, "queue", { id: "0001" }), /Hold all also holds 0001; Go all first; nothing changed/);
  await assert.rejects(heldAct(p, "backlog", { id: "0001" }), /Hold all also holds 0001/);
  assert.deepEqual([p.commits(), heldNow(p), statusOfBraid(p, "0001"), p.sends.length], [before, ["0001"], "Working", 0]);
});


test("`braid backlog` of a held braid takes `--thread=<id>` as it takes `--thread <id>`, started or not (0170/D)", async () => {
  for (const [id, args] of [["0003", ["3", "--thread=abcdef0123456789"]], ["0004", ["4", "--thread=abcdef0123456789"]], ["0003", ["3", "--thread", "abcdef0123456789"]]] as const) {
    const p = programme();
    Q.queueCommand(p.w.root, [id], p.opts);
    hold(p.w.root, id);
    const out = await HeldMoves.backlogAny(p.w.root, [...args], { t3: p.run, gh: p.w.opts.gh });
    assert.match(out.stdout, new RegExp(`^${id} is in the backlog: its hold is released`));
    assert.deepEqual([p.queueOf(), heldNow(p), statusOfBraid(p, id)], [[], [], "Backlog"]);
    assert.equal(Life.lastMove(Life.loadLifecycle(p.w.root).get(id)).thread, "abcdef0123456789");
  }
});

test("a braid with its own hold whose programme is also held: Queue and To backlog lift its own hold, and nobody is told to go (0170/D, 0180)", async () => {
  const held = () => {
    const p = programme();
    hold(p.w.root, "0001");
    Switch.holdProgramme(p.w.root, "demo", { words: "freeze", who: "user", waitsFor: null, thread: "", at: NOW }, { gh: p.w.opts.gh });
    assert.deepEqual(p.queueOf(), ["0004"], "0001 keeps its own hold: the programme's hold doesn't put it in the line");
    return p;
  };
  const via = async (p: ReturnType<typeof programme>) => Holds.holdsAt(p.w.root, await Plans.readPlans(p.w.root), [], NOW).get("0001")?.via;
  let p = held();
  await heldAct(p, "queue", { id: "0001" });
  assert.deepEqual([p.queueOf(), await via(p), p.sends], [["0004", "0001"], "programme", []], "in the line, held with its programme");
  p = held();
  await heldAct(p, "backlog", { id: "0001" });
  assert.deepEqual([p.queueOf(), statusOfBraid(p, "0001")], [["0004"], "Backlog"]);
});

test("To backlog that can't finish after the backlog is recorded says what was done and what failed (0170/D)", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["4"], p.opts);
  hold(p.w.root, "0004");
  // The programme's line can't be written: the remote takes the backlog event and refuses the plan's branch.
  put(p.w.remote, "hooks/pre-receive", "#!/bin/sh\nwhile read old new ref; do case \"$ref\" in refs/heads/pm/*) exit 1;; esac; done\n");
  chmodSync(join(p.w.remote, "hooks/pre-receive"), 0o755);
  await assert.rejects(heldAct(p, "backlog", { id: "0004" }), /^\w*Error: 0004 is recorded as Backlog, but it could not be taken out of the line, and it is still held: .*Do To backlog again to finish\./);
  assert.deepEqual([heldNow(p), statusOfBraid(p, "0004")], [["0004"], "Backlog"]);
});

test("a To backlog run by `braid backlog` names nobody in its texts; the board's names the user (0170/D)", async () => {
  const p = programme();
  hold(p.w.root, "0004");
  await HeldMoves.backlogFromHeld(p.w.root, "0004", null, null, { t3: p.run, snapshot: snapshot(), data: await boardData(), gh: p.w.opts.gh });
  assert.match(textTo(p, "co-0004"), /^Backlog: braid 0004's hold is released and the braid went to the backlog\. Don't resume/);
  assert.match(textTo(p, PM), /^Backlog: braid 0004 went from the hold to the backlog/);
});

test("a queue write on this machine reaches a running board at once: it watches the pm refs, not only the braids folder", async () => {
  const p = programme();
  const gh = async () => ({ status: 0, stdout: "[]", stderr: "" });
  const t3 = async () => ({ status: 1, stdout: "", stderr: "no t3" });
  // Refreshed by the timer only after ten minutes: what shows before is the watcher's doing.
  const { url, close } = await Board.startBoard(p.w.root, join(p.w.root, "no-web"), gh, t3, 600_000);
  try {
    const slot = async (): Promise<any> => ((await (await fetch(`${url}api/board`)).json()) as any).braids.find((b: any) => b.id === "0004")?.queue;
    assert.ok(!(await slot()));
    Q.queueCommand(p.w.root, ["4"], p.opts);
    const until = Date.now() + 20_000;
    let now = await slot();
    while (!now && Date.now() < until) {
      await new Promise((done) => setTimeout(done, 100));
      now = await slot();
    }
    assert.equal(now?.place, 1);
  } finally {
    await close();
  }
});
