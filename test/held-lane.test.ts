import "./support/git-pin.ts";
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
  brief: { id: "0001", title: "A", status, labels: [], dependencies: [], body: "" },
  strands: strands.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/0001-a/${i}`, brief: { id: `0001/${String.fromCharCode(65 + i)}`, title: "S", status: s, labels: [], dependencies: [], body: "" } })),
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
    assert.equal(card.lane, "Held", String(strands.length));
    assert.equal(card.reason, "stalled");
  }
});

test("the lane counts leave held and paused braids out of Working", () => {
  const board = model.toBoard("shop", [braid()], gh(), t3(), sig([], [hold()]));
  assert.deepEqual(board.lanes, ["In Progress", "Queued", "Held", "To Do", "Done"]);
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
  assert.equal(accepted("main").lane, "In Progress");
  assert.equal(accepted("braid/0001-a").lane, "In Progress");
  const checking = accepted("main", [request("0001/A", "review", { to: "pm", pm: "pm", pr: 7, at: ago(1) })]);
  assert.equal(checking.lane, "In Progress");
});

test("the demo board has braids in Held: held by the user, by a PM and paused for a limit", () => {
  const board = model.toBoard("sample", demo.demoBraids(), demo.demoGithub(), demo.demoT3(), demo.demoShown(NOW), demo.DEMO_START);
  const held = board.braids.filter((b: any) => b.lane === "Held");
  assert.deepEqual(held.map((b: any) => b.id), ["0001", "0005", "0025", "0026", "0027", "0038"]);
  assert.deepEqual(held.map((b: any) => b.pause.hold?.who ?? "limit"), ["you", "the PM of ios-beta", "limit", "limit", "limit", "the PM"]);
  // 0038 is held on its own by the PM since 0180/B (its record names no programme), so it stays held when working-product is released.
  assert.ok(board.questions.some((q: any) => q.id === "0001/B" && q.held?.as === "held"));
});

const board = (extra: object = {}): any => limit({ by: "board", ...extra });
const BROKEN = [
  ["weekly", board({ window: "seven_day", label: "Weekly", resumeAt: ago(-600), resetsAt: ago(-590) }), /^Weekly limit: /],
  ["failed", board({ replies: { sent: ago(20), outcome: "failed", answered: 0, total: 1, got: [], failed: ["a"], noAnswer: [], reason: "no send went through" } }), /^Pause failed for /],
  ["partial", board({ replies: { sent: ago(20), outcome: "partial", answered: 1, total: 2, got: ["a"], failed: [], noAnswer: [], reason: null } }), /^Pause for claude: /],
  ["overdue", limit({ resumeAt: ago(40), resetsAt: ago(45) }), /resume was due/],
] as const;
const needTexts = (need: any): string[] => (need === null || need === undefined ? [] : [need.text, ...needTexts(need.also)]);

test("a broken pause keeps its alarm, beside a question and instead of or beside a handover", () => {
  for (const [name, pause, alarm] of BROKEN) {
    for (const kind of ["question", "review"]) {
      // A story, a goal's own number and a goal's strand ask.
      for (const [strands, id] of [[[], "0001"], [["In Progress"], "0001"], [["In Progress"], "0001/A"]] as const) {
        // A limit alarm is the braid's own: a strand's handover beside it stays a handover under the braid's alarm.
        const r = request(id, kind, kind === "review" ? { pr: 7 } : {});
        const card = model.toCard(braid("In Progress", [...strands]), gh([[id, pr()]]), t3(), sig([r], [pause]));
        const where = `${name} ${kind} on ${id} with ${strands.length} strands`;
        assert.equal(card.lane, "Held", where);
        const said = [card, ...card.strands].flatMap((c: any) => needTexts(c.need));
        assert.ok(said.some((s) => alarm.test(s)), `${where}: ${said.join(" | ")}`);
        if (kind === "question") {
          assert.ok(said.includes("a question"), where);
        }
      }
    }
  }
});

test("a Held card shows what it asks and, with a PR to merge, the review mark, beside its pause icon", async () => {
  const marks: any = await load("../dist/board/marks.js");
  for (const details of [true, false]) {
    const own = model.toCard(braid("In Progress", ["In Progress"]), gh([["0001/A", pr()]]), t3(), sig([request("0001", "question"), request("0001/A", "review", { pr: 7 })], [hold()]));
    const m = marks.cardMarks(own, details);
    assert.equal(own.lane, "Held");
    assert.deepEqual(m.reasons.map((r: any) => r.kind), ["question"]);
    assert.equal(m.review, "PR #7 to review");
    assert.notEqual(m.paused, null);
    const story = model.toCard(braid(), gh([["0001", pr()]]), t3(), sig([request("0001", "review", { pr: 7 })], [hold()]));
    const s = marks.cardMarks(story, details);
    assert.match(s.review, details ? /^PR #7 to review$/ : /^Merge PR #7 /);
    assert.notEqual(s.paused, null);
    assert.equal(marks.cardMarks(model.toCard(braid(), gh(), t3(), sig([], [hold()])), details).review, null);
  }
});

test("a paused braid with an alarm doesn't count as running in its programme, unless its pause missed a busy agent", () => {
  const plans = [{ slug: "shop", branch: "pm/shop", error: null, plan: { title: "Shop", goal: "g", state: "running", thread: "pm", hold: null, next: null, digest: null, limit: null, rows: [{ braid: "0001", state: "running", title: "A" }] } }];
  const idle = { ...t3(), idleCoordinators: new Map([["0001", { id: "c" }]]) };
  const working = { ...t3(), coordinators: new Map([["0001", { id: "c" }]]) };
  const running = (pause: any, threads: any) => {
    const b = model.toBoard("shop", [braid()], gh(), threads, sig([], [pause], { plans }));
    assert.equal(b.braids[0].lane, "Held");
    return b.programmes[0].running;
  };
  assert.equal(running(BROKEN[0][1], idle), 0);
  assert.equal(running(BROKEN[0][1], working), 0);
  assert.equal(running(BROKEN[2][1], idle), 0);
  assert.equal(running(BROKEN[2][1], working), 1);
});

test("an overdue resume keeps its alarm whatever is open, for a story and a goal", () => {
  const overdue = limit({ resumeAt: ago(40), resetsAt: ago(45) });
  const withPm = (id: string, kind: string) => request(id, kind, { to: "pm", pm: "pm", ...(kind === "review" ? { pr: 7 } : {}) });
  const wait = (id: string) => ({ ...request(id, "question", { to: "0002" }), kind: "question" });
  for (const [strands, id] of [[[], "0001"], [["In Progress"], "0001/A"], [["In Progress"], "0001"]] as const) {
    const open: [string, any[], any, any][] = [
      ["nothing", [], gh(), {}],
      ["a question with the PM", [withPm(id, "question")], gh(), {}],
      ["a handover with the PM", [withPm(id, "review")], gh([[id, pr()]]), {}],
      ["a wait on another braid", [], gh(), { waits: [wait(id)] }],
      ["pending checks", [], gh([[id, pr({ checks: "pending" })]]), {}],
    ];
    for (const [name, requests, prs, extra] of open) {
      const card = model.toCard(braid("In Progress", [...strands]), prs, t3(), sig(requests, [overdue], extra));
      const where = `${name} on ${id} with ${strands.length} strands`;
      assert.equal(card.lane, "Held", where);
      assert.ok(needTexts(card.need).some((s) => /resume was due/.test(s)), `${where}: ${needTexts(card.need).join(" | ")}`);
    }
    // While something of the braid works, the pause isn't dead: Held, no alarm.
    const busy = { ...t3(), coordinators: new Map([["0001", { id: "c" }]]) };
    assert.equal(model.toCard(braid("In Progress", [...strands]), gh(), busy, sig([withPm(id, "question")], [overdue])).lane, "Held");
  }
});

test("a goal in wrap-up with an overdue resume is Held while its coordinator works, marked when nobody does", () => {
  const overdue = limit({ resumeAt: ago(40), resetsAt: ago(45) });
  const busy = { ...t3(), coordinators: new Map([["0001", { id: "c" }]]) };
  const withPm = (kind: string) => request("0001", kind, { to: "pm", pm: "pm", ...(kind === "review" ? { pr: 7 } : {}) });
  // Every strand Done and the final PR open.
  for (const [name, requests, checks] of [["nothing", [], "passing"], ["a question with the PM", [withPm("question")], "passing"], ["a handover with the PM", [withPm("review")], "passing"], ["pending checks", [], "pending"]] as const) {
    const of = (threads: any) => model.toCard(braid("In Progress", ["Done"]), gh([["0001", pr({ checks })]]), threads, sig([...requests], [overdue]));
    assert.equal(of(busy).lane, "Held", `${name}, coordinator working`);
    assert.equal(of(t3()).lane, "Held", `${name}, nobody working`);
    assert.ok(needTexts(of(t3()).need).some((s) => /resume was due/.test(s)), name);
  }
});

const ONE_ROW = [{ slug: "shop", branch: "pm/shop", error: null, plan: { title: "Shop", goal: "g", state: "running", thread: "pm", hold: null, next: null, digest: null, limit: null, rows: [{ braid: "0001", state: "running", title: "A" }] } }];

test("a failed pause under a question or failed checks keeps its slot and its threads (0205/D)", async () => {
  const { tidyState } = await load("../dist/board/tidy.js");
  const busy = { ...t3(), coordinators: new Map([["0001", { id: "c" }]]) };
  const failed = BROKEN[1][1];
  for (const [name, requests, prs] of [
    ["a question", [request("0001", "question")], gh()],
    ["failed checks", [], gh([["0001", pr({ checks: "failing" })]])],
  ] as const) {
    const b = model.toBoard("shop", [braid()], prs, busy, sig([...requests], [failed], { plans: ONE_ROW }));
    assert.equal(b.braids[0].lane, "Held", name);
    assert.equal(b.programmes[0].running, 1, name);
    assert.equal(tidyState(b.braids[0]), null, name);
  }
});

test("a braid of the line that waits for you keeps its slot and place under a weekly limit (0205/D)", async () => {
  const taken: any = await load("../dist/pace/taken.js");
  const plans = [{ ...ONE_ROW[0], plan: { ...ONE_ROW[0]!.plan, queue: [{ braid: "0001", since: ago(10) }] } }];
  const limits = { providers: [{ instanceId: "claude", state: "paused", roles: ["coordinator"] }] };
  const idle = { ...t3(), idleCoordinators: new Map([["0001", { id: "c" }]]), idle: new Map([["0001", [{ id: "w", role: "worker", provider: "claude", pending: 0, link: null }]]]), lastRuns: new Map([["w", ago(5)]].map(([k, v]) => [k, Date.parse(v as string)])) };
  const of = (requests: any[], view: any) => {
    const braids = [{ ...braid(), committed: Math.floor(Date.parse(ago(5)) / 1000) }];
    const signals_ = sig(requests, [], { plans, open: requests });
    const b = model.toBoard("shop", braids, gh(), idle, signals_, undefined, undefined, [], view);
    const places = taken.takenIn("shop", { braids, github: gh(), t3: idle, sig: signals_, board: b }, [], [], NOW.getTime(), () => []);
    return { lane: b.braids[0].lane, running: b.programmes[0].running, queued: b.programmes[0].queued, places: places.map((p: any) => p.id) };
  };
  const asked = [request("0001", "question")];
  assert.deepEqual(of(asked, null), { lane: "Queued", running: 1, queued: 0, places: ["0001"] });
  assert.deepEqual(of(asked, limits), { lane: "Held", running: 1, queued: 0, places: ["0001"] });
  assert.deepEqual(of([], limits), { lane: "Held", running: 0, queued: 0, places: [] });
});

// Every pause state x what stands on top x the braid or a strand, for the four readers of slots, threads and places (0205/D). The
// expected cells are what a build of main (2057d99d) gave for this same code; the branch differs in none of them.
const STATES: readonly [string, any][] = [["ordinary", limit()], ...BROKEN.map(([name, pause]) => [name, pause] as [string, any])];
const TOPS = ["nothing", "nothing, PR open", "question", "question, PR open", "handover", "failed checks"] as const;
const SUBJECTS = ["story", "goal's own", "goal's strand"] as const;

const cellOf = async (subject: (typeof SUBJECTS)[number], pause: any, top: (typeof TOPS)[number], busy: boolean): Promise<string> => {
  const { tidyState } = await load("../dist/board/tidy.js");
  const taken: any = await load("../dist/pace/taken.js");
  const story = subject === "story";
  const id = subject === "goal's strand" ? "0001/B" : "0001";
  const worked = story ? "0001" : "0001/B";
  const braids = [{ ...braid("In Progress", story ? [] : ["Done", "In Progress", "To Do"]), committed: Math.floor(Date.parse(ago(5)) / 1000) }];
  const checks = top === "failed checks" ? "failing" : "passing";
  const open = top === "handover" || top === "failed checks" || top.endsWith("PR open");
  // The braid's own handover or checks are those of a story's PR and of a goal's final PR.
  const prs = gh([...(story ? [] : [["0001/A", pr({ number: 6, state: "merged", mergedAt: ago(1) })] as [string, object]]), ...(open ? [[id, pr({ checks })] as [string, object]] : [])]);
  const requests = top.startsWith("question") ? [request(id, "question")] : top === "handover" ? [request(id, "review", { pr: 7 })] : [];
  const worker = { id: "w", role: "worker", provider: "claude", pending: 0, link: null };
  const threads = { ...t3(), ...(busy ? { coordinators: new Map([["0001", { id: "c" }]]) } : { idleCoordinators: new Map([["0001", { id: "c" }]]) }), idle: new Map([[worked, [worker]]]), lastRuns: new Map([["w", Date.parse(ago(5))]]) };
  const signals_ = sig(requests, [pause], { plans: ONE_ROW, open: requests });
  const board = model.toBoard("shop", braids, prs, threads, signals_);
  const good = { braids, github: prs, t3: threads, sig: signals_, board };
  const places = taken.takenIn("shop", good, [], [], NOW.getTime(), () => []).map((p: any) => p.id);
  const between = story ? [] : taken.betweenStrands("shop", good, [], NOW.getTime()).map((p: any) => p.id);
  const short = (x: string): string => x.replace(/0001\//g, "").replace(/0001/g, "own");
  return short(`${board.programmes[0].running} ${tidyState(board.braids[0]) ?? "-"} ${places.join(" ") || "-"} ${between.join(" ") || "-"}`);
};

// A row: story, the goal's own number, the goal's strand, each with an idle and with a working coordinator. A cell: the programme's
// slots, the tidy state, the items with a place, the strand between two.
const MAIN: Readonly<Record<string, string>> = {
  "ordinary | nothing": "0 Held own - | 0 Held own - | 0 Held B - | 0 Held B - | 0 Held B - | 0 Held B -",
  "ordinary | nothing, PR open": "0 Held own - | 0 Held own - | 0 Held B - | 0 Held B - | 0 Held B - | 0 Held B -",
  "ordinary | question": "0 Held own - | 0 Held own - | 0 Held B - | 0 Held B - | 0 Held B - | 0 Held B -",
  "ordinary | question, PR open": "0 Held own - | 0 Held own - | 0 Held B - | 0 Held B - | 0 Held B - | 0 Held B -",
  "ordinary | handover": "0 Held own - | 0 Held own - | 0 Held B - | 0 Held B - | 0 Held B - | 0 Held B -",
  "ordinary | failed checks": "0 Held own - | 0 Held own - | 0 Held B - | 0 Held B - | 0 Held B - | 0 Held B -",
  "weekly | nothing": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "weekly | nothing, PR open": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "weekly | question": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "weekly | question, PR open": "0 - - - | 0 - - - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "weekly | handover": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "weekly | failed checks": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "failed | nothing": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "failed | nothing, PR open": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "failed | question": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "failed | question, PR open": "0 - - - | 1 - - - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "failed | handover": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "failed | failed checks": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "partial | nothing": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "partial | nothing, PR open": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "partial | question": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "partial | question, PR open": "0 - - - | 1 - - - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "partial | handover": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "partial | failed checks": "0 - own - | 1 - own - | 0 - B C | 1 - B C | 0 - B C | 1 - B C",
  "overdue | nothing": "0 - own - | 0 Held own - | 0 - B C | 0 Held B - | 0 - B C | 0 Held B -",
  "overdue | nothing, PR open": "0 - own - | 0 Held own - | 0 - B C | 0 Held B - | 0 - B C | 0 Held B -",
  "overdue | question": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "overdue | question, PR open": "0 - - - | 0 - - - | 0 - B C | 0 - B C | 0 - - C | 0 - - C",
  "overdue | handover": "0 - own - | 0 - own - | 0 - B C | 0 - B C | 0 - B C | 0 - B C",
  "overdue | failed checks": "0 - own - | 0 Held own - | 0 - B C | 0 Held B - | 0 - B C | 0 Held B -",
};

test("each pause state x what stands on top x where: slots, threads and places as on main (0205/D)", async () => {
  const got: Record<string, string> = {};
  for (const [state, pause] of STATES) {
    for (const top of TOPS) {
      const cells: string[] = [];
      for (const subject of SUBJECTS) {
        for (const busy of [false, true]) {
          cells.push(await cellOf(subject, pause, top, busy));
        }
      }
      got[`${state} | ${top}`] = cells.join(" | ");
    }
  }
  assert.deepEqual(got, MAIN);
});

// Wrap-up: a goal with every strand Done and its final PR open. Who is there: the coordinator or a reviewer, running or idle.
const PRESENT = ["coordinator running", "coordinator idle", "reviewer running", "reviewer idle"] as const;

const wrapOf = async (pause: any, present: (typeof PRESENT)[number], asked: boolean): Promise<string> => {
  const { tidyState } = await load("../dist/board/tidy.js");
  const taken: any = await load("../dist/pace/taken.js");
  const braids = [{ ...braid("In Progress", ["Done", "Done"]), committed: Math.floor(Date.parse(ago(5)) / 1000) }];
  const prs = gh([["0001/A", pr({ number: 5, state: "merged", mergedAt: ago(2) })], ["0001/B", pr({ number: 6, state: "merged", mergedAt: ago(1) })], ["0001", pr()]]);
  const requests = asked ? [request("0001", "question", { to: "pm", pm: "pm" })] : [];
  const reviewer = { id: "r", role: "reviewer", provider: "claude", pending: 0, link: null };
  const there: Record<(typeof PRESENT)[number], object> = {
    "coordinator running": { coordinators: new Map([["0001", { id: "c" }]]) },
    "coordinator idle": { idleCoordinators: new Map([["0001", { id: "c" }]]) },
    "reviewer running": { threads: new Map([["0001", [reviewer]]]) },
    "reviewer idle": { idle: new Map([["0001", [reviewer]]]), lastRuns: new Map([["r", Date.parse(ago(5))]]) },
  };
  const threads = { ...t3(), ...there[present] };
  const signals_ = sig(requests, [pause], { plans: ONE_ROW, open: requests });
  const board = model.toBoard("shop", braids, prs, threads, signals_);
  const good = { braids, github: prs, t3: threads, sig: signals_, board };
  const places = taken.takenIn("shop", good, [], [], NOW.getTime(), () => []).map((p: any) => p.id);
  const between = taken.betweenStrands("shop", good, [], NOW.getTime()).map((p: any) => p.id);
  const short = (x: string): string => x.replace(/0001\//g, "").replace(/0001/g, "own");
  return short(`${board.programmes[0].running} ${tidyState(board.braids[0]) ?? "-"} ${places.join(" ") || "-"} ${between.join(" ") || "-"}`);
};

// A row: the four of PRESENT, each with nothing asked and then with a request with the PM. A cell as in MAIN, from the same build of main.
const WRAP: Readonly<Record<string, string>> = {
  ordinary: "0 Held - - | 0 Held - - | 0 Held - - | 0 Held - - | 0 Held - - | 0 Held - - | 0 Held - - | 0 Held - -",
  weekly: "0 - - - | 0 - - - | 0 - - - | 0 - - - | 0 - - - | 0 - - - | 0 - - - | 0 - - -",
  failed: "1 - - - | 1 - - - | 0 - - - | 0 - - - | 1 - - - | 1 - - - | 0 - - - | 0 - - -",
  partial: "1 - - - | 1 - - - | 0 - - - | 0 - - - | 1 - - - | 1 - - - | 0 - - - | 0 - - -",
  overdue: "0 Held - - | 0 Held - - | 0 - - - | 0 - - - | 0 Held - - | 0 Held - - | 0 - - - | 0 - - -",
};

test("each pause state on a goal in wrap-up: slots, threads and places as on main (0205/D)", async () => {
  const got: Record<string, string> = {};
  for (const [state, pause] of STATES) {
    const cells: string[] = [];
    for (const present of PRESENT) {
      for (const asked of [false, true]) {
        cells.push(await wrapOf(pause, present, asked));
      }
    }
    got[state] = cells.join(" | ");
  }
  assert.deepEqual(got, WRAP);
});
