import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The Held lane (0086/D): where a held or limit-paused braid sits, what it counts, and how its requests show and push.
// Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");
const combined: any = await load("../dist/board/combined.js");
const message: any = await load("../dist/notify/message.js");
const demo: any = await load("../dist/board/demo.js");

const NOW = new Date("2026-11-29T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

const hold = (extra: object = {}): any => ({ braid: "0001", reason: "hold", words: "Freeze for the restart", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "coordinator", who: "user", waitsFor: "the restart", at: ago(40), ...extra });
const limit = (extra: object = {}): any => ({ braid: "0001", provider: "claude", window: "five_hour", label: "Session", usedPercent: 97, resetsAt: ago(-5), resumeAt: ago(-10), task: null, thread: "t", by: "coordinator", at: ago(30), ...extra });
const braid = (status = "In Progress", strands: string[] = []): any => ({
  number: "0001",
  folder: "braids/0001-a",
  brief: { id: "0001", title: "A", status, labels: [], dependencies: [] },
  strands: strands.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/0001-a/${i}`, brief: { id: `0001/${String.fromCharCode(65 + i)}`, title: "S", status: s, labels: [], dependencies: [] } })),
});
const gh = (prs: [string, object][] = []): any => ({ status: { state: "ok" }, prs: new Map(prs) });
const t3 = (): any => ({ status: { state: "ok" }, threads: new Map(), states: new Map([["pm", "idle"]]) });
const pr = (extra: object = {}): any => ({ number: 7, url: "u", state: "open", checks: "passing", head: "abc", base: "main", ...extra });
const sig = (requests: any[] = [], pauses: any[] = [], extra: object = {}): any => ({ now: NOW, requests: new Map(requests.map((r) => [r.id, r])), pauses: new Map(pauses.map((p) => [p.braid, p])), alarm: signals.brokeClock({}, NOW).alarm, ...extra });
const request = (id: string, kind: string, extra: object = {}): any => ({ id, kind, text: `a ${kind}`, at: ago(5), thread: "t", code: `q-${kind.slice(0, 4)}`, state: "open", events: [], ...extra });

test("a held or paused braid is in Held, with its open strands; Done strands stay Done", () => {
  for (const pause of [hold(), limit()]) {
    for (const strands of [[], ["Done", "In Progress", "To Do"]]) {
      const card = model.toCard(braid("In Progress", strands), gh(), t3(), sig([], [pause]));
      assert.equal(card.lane, "Held");
      assert.deepEqual(card.strands.map((s: any) => s.lane), strands.length === 0 ? [] : ["Done", "Held", "Held"]);
    }
    assert.equal(model.toCard(braid("To Do"), gh(), t3(), sig([], [pause])).lane, "Held", "a held braid not started yet");
    assert.equal(model.toCard(braid("Done"), gh(), t3(), sig([], [pause])).lane, "Done");
  }
  const view = model.toCard(braid(), gh(), t3(), sig([], [hold()])).pause;
  assert.deepEqual({ who: view.hold.who, words: view.hold.words, waitsFor: view.hold.waitsFor }, { who: "you", words: "Freeze for the restart", waitsFor: "the restart" });
  assert.equal(model.toCard(braid(), gh(), t3(), sig([], [limit()])).pause.hold, undefined);
});

test("a held braid with a PR to merge or a question sits in Held with its need, question first", () => {
  const review = request("0001/A", "review", { pr: 7 });
  const question = request("0001/B", "question");
  const card = model.toCard(braid("In Progress", ["In Progress", "In Progress"]), gh([["0001/A", pr()]]), t3(), sig([review, question], [hold()]));
  assert.equal(card.lane, "Held");
  assert.equal(card.reason, "question");
  assert.equal(card.need.kind, "question");
  assert.deepEqual(card.need.held, { as: "held", quiet: false });
  assert.equal(card.strands[0].lane, "Held");
  assert.equal(card.strands[0].need.pr, 7);
  assert.equal(card.strands[0].merge.pr, 7);
});

test("a pause whose resume never came still needs the user", () => {
  const overdue = limit({ resumeAt: ago(40), resetsAt: ago(45) });
  for (const strands of [[], ["In Progress"]]) {
    const card = model.toCard(braid("In Progress", strands), gh(), t3(), sig([], [overdue]));
    assert.equal(card.lane, "Waiting", String(strands.length));
    assert.equal(card.reason, "stalled");
  }
});

test("the lane counts leave held and paused braids out of Working", () => {
  const board = model.toBoard("shop", [braid()], gh(), t3(), sig([], [hold()]));
  assert.deepEqual(board.lanes, ["Waiting", "In Review", "In Progress", "Held", "To Do", "Done"]);
  const counts = combined.projectInfo({ name: "shop", repo: "shop", board, readAt: null, failure: null, problems: [] }).counts;
  assert.equal(counts["In Progress"], 0);
  assert.equal(counts.Held, 1);
});

test("a forwarded request on a held braid is in the Questions panel marked held, and pushes only after the resume", () => {
  const forwarded = request("0001", "decision", { to: "user", forwarded: ago(2) });
  const held = model.toBoard("shop", [braid()], gh(), t3(), sig([forwarded], [hold()]));
  assert.equal(held.questions.length, 1);
  assert.equal(held.questions[0].held.as, "held");
  assert.match(held.questions[0].held.note, /^Held by you since .* for “Freeze for the restart” · no push while it lasts · the braid acts on your answer after Go$/);
  assert.deepEqual(message.pushesOf(held), []);
  const paused = model.toBoard("shop", [braid()], gh(), t3(), sig([forwarded], [limit()]));
  assert.match(paused.questions[0].held.note, /^Paused for a limit .*no push while it lasts · the braid acts on your answer after it resumes$/);
  const resumed = model.toBoard("shop", [braid()], gh(), t3(), sig([forwarded]));
  assert.equal(resumed.questions[0].held, null);
  assert.equal(message.pushesOf(resumed).length, 1);
});

test("a forward under a programme, a merge too, stays on the board without a push while the braid is held", () => {
  const plans = [{ slug: "shop", branch: "pm/shop", error: null, plan: { title: "Shop", goal: "g", state: "running", thread: "pm", hold: null, next: null, digest: null, limit: null, rows: [{ braid: "0001", state: "running", title: "A" }] } }];
  for (const r of [request("0001", "question", { to: "user", forwarded: ago(2) }), request("0001", "review", { to: "user", forwarded: ago(2), pr: 7 })]) {
    const of = (pauses: any[]) => model.toBoard("shop", [braid()], gh([["0001", pr()]]), t3(), sig([r], pauses, { plans }));
    const held = of([hold()]);
    assert.equal(held.programmes[0].forwards[0].need.held.quiet, true);
    assert.equal(held.braids[0].lane, "Held");
    assert.equal(held.braids[0].pm.held.as, "held");
    assert.equal(held.programmes[0].running, 0);
    assert.deepEqual(message.pushesOf(held), [], r.kind);
    assert.equal(message.pushesOf(of([])).length, 1, r.kind);
  }
});

test("To Review leaves out a PR the PM is checking and one the coordinator merges", () => {
  const accepted = (base: string, requests: any[] = []) => model.derive("In Progress", [], "0001/A", gh([["0001/A", pr({ base })]]), t3(), sig(requests, [], {}), "abc");
  assert.equal(accepted("main").lane, "In Review");
  assert.equal(accepted("braid/0001-a").lane, "In Progress");
  const checking = accepted("main", [request("0001/A", "review", { to: "pm", pm: "pm", pr: 7, at: ago(1) })]);
  assert.equal(checking.lane, "In Progress");
});

test("the demo board has braids in Held: held by the user, by a PM and paused for a limit", () => {
  const board = model.toBoard("sample", demo.demoBraids(), demo.demoGithub(), demo.demoT3(), demo.demoShown(NOW), demo.DEMO_START);
  const held = board.braids.filter((b: any) => b.lane === "Held");
  assert.deepEqual(held.map((b: any) => b.id), ["0001", "0005", "0025", "0026"]);
  assert.deepEqual(held.map((b: any) => b.pause.hold?.who ?? "limit"), ["you", "the PM of ios-beta", "limit", "limit"]);
  assert.ok(board.questions.some((q: any) => q.id === "0001/B" && q.held?.as === "held"));
});
