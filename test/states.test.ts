import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The board's states (0162/D, "Already decided" 1 to 6, 18, 19): one test per transition, from the records, the plan file and the
// stored status to the card's lane and what it says. Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");
const marks: any = await load("../dist/board/marks.js");
const message: any = await load("../dist/notify/message.js");
const coordinate: any = await load("../dist/commands/coordinate.js");
const questionList: any = await load("../dist/board/question-list.js");
const Rec: any = await load("../dist/braids/requests.js");

const NOW = new Date("2026-12-15T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

const braid = (number: string, status: string, strands: string[] = []): any => ({
  number,
  folder: `braids/${number}-x`,
  brief: { id: number, title: `Braid ${number}`, status, labels: [], dependencies: [], body: "" },
  strands: strands.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/${number}-x/${i}`, brief: { id: `${number}/${String.fromCharCode(65 + i)}`, title: "S", status: s, labels: [], dependencies: [], body: "" } })),
});
const gh = (prs: [string, object][] = []): any => ({ status: { state: "ok" }, prs: new Map(prs) });
const t3 = (extra: object = {}): any => ({ status: { state: "ok" }, threads: new Map(), states: new Map(), ...extra });
const pr = (extra: object = {}): any => ({ number: 7, url: "u", state: "open", checks: "passing", head: "abc", base: "main", ...extra });
const hold = (number: string, extra: object = {}): any => ({ braid: number, reason: "hold", words: "not now", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "coordinator", who: "user", at: ago(30), ...extra });
const request = (id: string, kind: string, extra: object = {}): any => Rec.newRecord({ id, kind, text: `a ${kind}`, at: ago(5), thread: "t", code: `q-${kind.slice(0, 4)}`, ...extra });
const plan = (queue: string[], rows: string[] = queue, state = "running"): any => ({
  slug: "prog",
  branch: "pm/prog",
  error: null,
  plan: { programme: "prog", title: "P", goal: "G", thread: null, limit: null, state, hold: null, next: null, digest: null, rows: rows.map((b, i) => ({ row: `P${i + 1}`, braid: b, title: "T", state: "queued" })), queue: queue.map((b) => ({ braid: b, since: ago(10) })) },
});
const sig = (extra: object = {}): any => ({ now: NOW, requests: new Map(), alarm: signals.brokeClock({}, NOW).alarm, ...extra });
const life = (id: string, ...events: object[]): [string, any] => [id, { id, events }];
const card = (b: any, g = gh(), t = t3(), s = sig()): any => model.toCard(b, g, t, s);
const laneOf = (b: any, g = gh(), t = t3(), s = sig()): [string, string | null] => {
  const c = card(b, g, t, s);
  return [c.lane, c.section];
};

test("plan approved: Planned stays Not started, in the Planned section; to backlog: the Backlog section", () => {
  assert.deepEqual(laneOf(braid("0001", "Planned")), ["To Do", "Planned"]);
  assert.deepEqual(laneOf(braid("0001", "Backlog")), ["To Do", "Backlog"]);
  // The record moves it before the brief catches up (decision 15): a `backlog` event over a stored Planned, a `planned` event over a stored Backlog.
  assert.deepEqual(laneOf(braid("0001", "Planned"), gh(), t3(), sig({ lifecycle: new Map([life("0001", { kind: "backlog", at: ago(5), thread: null })]) })), ["To Do", "Backlog"]);
  assert.deepEqual(laneOf(braid("0001", "Backlog"), gh(), t3(), sig({ lifecycle: new Map([life("0001", { kind: "planned", at: ago(5), thread: null })]) })), ["To Do", "Planned"]);
  // The older stored words read the same: Outline is Backlog, To Do is Planned.
  assert.deepEqual([laneOf(braid("0001", "Outline"))[1], laneOf(braid("0001", "To Do"))[1]], ["Backlog", "Planned"]);
});

test("queue: a Planned braid in its programme's line is Queued, numbered from the plan file; unqueue: back in Not started", () => {
  const line = plan(["0002", "0001", "0003"]);
  const first = card(braid("0002", "Planned"), gh(), t3(), sig({ plans: [line] }));
  const second = card(braid("0001", "Planned"), gh(), t3(), sig({ plans: [line] }));
  assert.deepEqual([first.lane, first.queue.place, first.queue.of, first.queue.programme], ["Queued", 1, 3, "prog"]);
  assert.deepEqual([second.lane, second.queue.place], ["Queued", 2]);
  // Unqueue writes the list without it: Planned again, no place.
  const after = card(braid("0001", "Planned"), gh(), t3(), sig({ plans: [plan(["0002", "0003"], ["0002", "0001", "0003"])] }));
  assert.deepEqual([after.lane, after.section, after.queue], ["To Do", "Planned", null]);
  // A Backlog item isn't Queued whatever the list says, and a plan that is over holds no line.
  assert.equal(card(braid("0001", "Backlog"), gh(), t3(), sig({ plans: [line] })).lane, "To Do");
  assert.equal(card(braid("0001", "Planned"), gh(), t3(), sig({ plans: [plan(["0001"], ["0001"], "done")] })).lane, "To Do");
  assert.deepEqual(questionList.laneCards([{ lane: "Queued", queue: { place: 3 } }, { lane: "Queued", queue: { place: 1 } }, { lane: "Queued", queue: null }], "Queued").map((c: any) => c.queue?.place ?? null), [1, 3, null], "the lane lists the line in order");
});

test("start: a started braid is Working; a started braid still in the line is Queued while nothing of it runs (0171), and a question or a handover marks it, the card saying which", () => {
  const started = sig({ lifecycle: new Map([life("0001", { kind: "started", at: ago(20), thread: null, branch: "braid/0001-x" })]), plans: [plan(["0001"])] });
  const listed = card(braid("0001", "Planned"), gh(), t3(), started);
  assert.deepEqual([listed.lane, listed.status, listed.queue.place], ["Queued", "Working", 1], "started and still listed, nothing of it runs: it waits in the line (0171, decision 2)");
  const working = card(braid("0001", "Planned"), gh(), t3(), sig({ lifecycle: started.lifecycle }));
  assert.equal(working.lane, "In Progress", "started and out of the line: Working");
  assert.equal(working.status, "Working");
  const asking = card(braid("0001", "Working"), gh(), t3(), sig({ requests: new Map([["0001", request("0001", "question")]]), open: [request("0001", "question")] }));
  assert.deepEqual([asking.lane, asking.need.kind, asking.reason], ["In Progress", "question", "question"]);
  const handover = request("0001", "review", { pr: 7, head: "abc" });
  const merging = card(braid("0001", "Working"), gh([["0001", pr()]]), t3(), sig({ requests: new Map([["0001", handover]]), open: [handover] }));
  assert.deepEqual([merging.lane, merging.need.kind, merging.need.text], ["In Progress", "review", "Merge PR #7"], "a PR to merge waits for you, not a lane of its own");
  assert.equal(model.LANES.includes("In Review"), false);
  assert.equal(marks.cardMarks(merging).review, "PR #7 to review", "the card's eye still says which");
  // answer: the request closes, the braid is Working again.
  assert.equal(card(braid("0001", "Working"), gh(), t3()).lane, "In Progress");
});

test("merge: a merged PR is Done, and a dropped item is Done marked dropped with its why", () => {
  assert.equal(card(braid("0001", "Working"), gh([["0001", pr({ state: "merged", mergedAt: ago(3) })]])).lane, "Done");
  const dropped = card(braid("0001", "Dropped"), gh(), t3(), sig({ lifecycle: new Map([life("0001", { kind: "dropped", at: ago(60), why: "replaced by 0002", thread: null })]) }));
  assert.deepEqual([dropped.lane, dropped.dropped, dropped.doneAt], ["Done", { why: "replaced by 0002", at: ago(60) }, ago(60)]);
  assert.equal(card(braid("0001", "Done"), gh([["0001", pr({ state: "merged" })]])).dropped, null, "a merged item isn't dropped");
  // The record wins over a brief that is behind (decision 15).
  assert.equal(card(braid("0001", "Planned"), gh(), t3(), sig({ lifecycle: new Map([life("0001", { kind: "dropped", at: ago(5), why: "no", thread: null })]) })).lane, "Done");
});

test("a dropped strand is no done work: the braid's done and total leave it out", () => {
  const c = card(braid("0001", "Working", ["Done", "Dropped", "Working"]));
  assert.deepEqual([c.done, c.total, c.strands.map((s: any) => s.lane), c.strands[1].dropped !== null], [1, 2, ["Done", "Done", "In Progress"], true]);
});

test("a braid stored Planned whose only done strand is Dropped has not started: Not started, or Queued in the line, or held from Queued", () => {
  const b = braid("0001", "Planned", ["Dropped", "Planned"]);
  assert.equal(card(b).lane, "To Do");
  const line = sig({ plans: [plan(["0001"])] });
  assert.deepEqual([card(b, gh(), t3(), line).lane, card(b, gh(), t3(), line).queue.place], ["Queued", 1]);
  const held = card(b, gh(), t3(), { ...line, pauses: new Map([["0001", hold("0001")]]) });
  assert.deepEqual([held.lane, held.heldFrom], ["Held", "Queued"]);
  assert.equal(card(braid("0001", "Planned", ["Done", "Planned"])).lane, "In Progress", "a strand really Done still starts it");
});

test("hold or limit on Queued or Working is Held and release gives it back where it was", () => {
  const line = sig({ plans: [plan(["0001"])] });
  const queued = card(braid("0001", "Planned"), gh(), t3(), line);
  const heldQueued = card(braid("0001", "Planned"), gh(), t3(), { ...line, pauses: new Map([["0001", hold("0001")]]) });
  assert.deepEqual([queued.lane, heldQueued.lane, heldQueued.heldFrom, heldQueued.queue.place], ["Queued", "Held", "Queued", 1]);
  assert.equal(card(braid("0001", "Planned"), gh(), t3(), line).lane, "Queued", "release: the record is gone, the line still lists it, it is Queued again");
  const heldWorking = card(braid("0001", "Working"), gh(), t3(), sig({ pauses: new Map([["0001", hold("0001")]]) }));
  assert.deepEqual([heldWorking.lane, heldWorking.heldFrom], ["Held", "In Progress"]);
  assert.equal(card(braid("0001", "Working")).lane, "In Progress", "release: Working again");
  const heldIdea = card(braid("0001", "Planned"), gh(), t3(), sig({ pauses: new Map([["0001", hold("0001")]]) }));
  assert.deepEqual([heldIdea.lane, heldIdea.heldFrom], ["Held", "To Do"]);
  // A usage limit on the coordinator's provider holds the line until the pause ends.
  const view = (state: string): any => ({ limits: {}, readAt: ago(0), providers: [{ instanceId: "prov", state, roles: ["coordinator"], agents: [] }, { instanceId: "other", state: "paused", roles: ["worker.task"], agents: [] }], note: null });
  const board = (state: string) => model.toBoard("r", [braid("0001", "Planned")], gh(), t3(), line, model.NO_START, undefined, [], view(state)).braids[0];
  const limited = board("paused");
  assert.deepEqual([limited.lane, limited.heldFrom, limited.heldByLimit, limited.queue.place], ["Held", "Queued", "prov", 1]);
  assert.equal(board("ok").lane, "Queued", "the provider is back: the line again");
});

test("an open record of today's `braid wait --for pm` (the 0145 queued record) reads as the waits badge on a Working card, not a lane", () => {
  const until = new Date(NOW.getTime() + 3 * 3_600_000).toISOString();
  const wait = Rec.newRecord({ id: "0001", kind: "question", text: "the PM's go when a slot frees", at: ago(40), thread: "co", to: "self", doneWhen: `time:${until}`, queue: { for: "pm", until }, code: "q-oldq" });
  const c = card(braid("0001", "Working"), gh(), t3(), sig({ waits: [wait] }));
  assert.deepEqual([c.lane, c.waitsOn.reason, c.waitsOn.label, c.waitsOn.until, c.reason, c.need], ["In Progress", "pm-go", "PM's go", until, null, null]);
  const onBraid = Rec.newRecord({ id: "0001", kind: "question", text: "after 0002", at: ago(40), thread: "co", to: "0002", doneWhen: "braid:0002", code: "q-onbr" });
  assert.equal(card(braid("0001", "Working"), gh(), t3(), sig({ waits: [onBraid] })).waitsOn.label, "braid 0002");
  // Something runs: no badge. Nothing waits: no badge, and the braid still stalls on its clock (the stall rules are unchanged).
  assert.equal(card(braid("0001", "Working"), gh(), t3({ coordinators: new Map([["0001", { id: "co", link: null }]]) }), sig({ waits: [wait] })).waitsOn, null);
  const none = card(braid("0001", "Working"), gh(), t3({ idleCoordinators: new Map() }), sig({ alarm: () => ago(30) }));
  assert.deepEqual([none.waitsOn, none.reason], [null, "stalled"]);
});

test("every reader follows a held Queued braid: braid status, the programme's counts, the pushes and the marked cards", () => {
  const line = sig({ plans: [plan(["0001", "0002"])] });
  const withHold = { ...line, pauses: new Map([["0001", hold("0001")]]) };
  const board = model.toBoard("r", [braid("0001", "Planned"), braid("0002", "Planned"), braid("0003", "Working")], gh(), t3(), { ...withHold, plans: [plan(["0001", "0002"], ["0001", "0002", "0003"])] }, model.NO_START);
  const [held, next] = board.braids;
  assert.deepEqual([held.lane, next.lane, next.queue.place], ["Held", "Queued", 2], "the held one keeps its place in the line");
  assert.equal(coordinate.laneWords(held), "Held (from Queued)");
  assert.equal(coordinate.laneWords(next), "Queued (#2 of 2)");
  assert.equal(coordinate.laneWords(card(braid("0001", "Dropped"), gh(), t3(), sig({ lifecycle: new Map([life("0001", { kind: "dropped", at: ago(5), why: "x", thread: null })]) }))), "Done (dropped)");
  const p = board.programmes[0];
  assert.deepEqual([p.queued, p.onHold, p.waiting, p.rows.map((r: any) => r.state)], [1, 1, 0, ["held", "queued", "running"]]);
  assert.deepEqual(message.pushesOf(board), [], "a held or queued braid pushes nothing");
  assert.equal(board.braids.filter(questionList.needsSomeone).length, 0, "neither needs anyone");
  const merging = request("0003", "review", { pr: 9, head: "abc" });
  const askBoard = model.toBoard("r", [braid("0003", "Working")], gh([["0003", pr({ number: 9 })]]), t3(), sig({ requests: new Map([["0003", merging]]), open: [merging] }), model.NO_START);
  assert.equal(askBoard.braids.filter(questionList.needsSomeone).length, 1, "a PR to merge marks its card");
  assert.deepEqual(message.pushesOf(askBoard).map((x: any) => x.title), ["r 0003: Merge PR #9"]);
});
