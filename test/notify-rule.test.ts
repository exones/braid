import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// 0069/B: one rule (`forUser`) says which needs push the user and which thread each push opens, from the request record.
// Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");
const message: any = await load("../dist/notify/message.js");
const { planOf }: any = await load("../dist/board/plans.js");

const NOW = new Date("2026-11-22T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const PM = "11111111-aaaa-4bbb-8ccc-222222222222";
const ASKER = "22222222-aaaa-4bbb-8ccc-333333333333";
const COORD = "33333333-aaaa-4bbb-8ccc-444444444444";
const base = "http://127.0.0.1:3773/env1/";
const url = (thread: string) => `t3code://threads/env1/${thread}`;

const t3 = (extra: object = {}, listed: string[] = [PM, ASKER]): any => ({
  status: { state: "ok" },
  threads: new Map(),
  states: new Map([[PM, "idle"]]),
  links: new Map(listed.map((id) => [id, base + id])),
  ...extra,
});
const PR = { number: 7, url: "u", state: "open", checks: "passing", base: "main", branch: "braid/0001-a", head: "a".repeat(40) };
const gh = (pr: object | null = null): any => ({ status: { state: "ok" }, prs: new Map(pr === null ? [] : [["0001", pr]]) });
const request = (kind: string, minutes: number, extra: object = {}): any => ({ id: "0001", kind, text: `a ${kind} text`, at: ago(minutes), thread: ASKER, ...extra });
const braid = (status = "In Progress", number = "0001"): any => ({ number, folder: `braids/${number}-a`, brief: { id: number, title: `B${number}`, status, labels: [], dependencies: [], body: "" }, strands: [] });
const plan = (): any =>
  planOf("working-product", "pm/working-product", `---\nprogramme: working-product\ntitle: W\ngoal: G\nthread: ${PM}\nstate: running\nrows:\n  - P1 | 0001 | One | running\n---\n`);

function boardOf(requests: any[], opts: { github?: any; t3?: any; plans?: any[]; braids?: any[]; coordinator?: boolean } = {}): any {
  const clock = signals.brokeClock({}, NOW);
  const sig = { now: NOW, requests: new Map(requests.map((r) => [r.id, r])), alarm: clock.alarm, plans: opts.plans ?? [] };
  const threads = opts.t3 ?? t3(opts.coordinator === true ? { coordinators: new Map([["0001", { link: base + COORD, provider: null, model: null }]]) } : {});
  return model.toBoard("agento", opts.braids ?? [braid()], opts.github ?? gh(), threads, sig);
}
const pushes = (b: any): any[] => message.pushesOf(b);

test("a request to the user pushes and opens its asking thread, any kind", () => {
  for (const kind of ["question", "decision", "plan", "action"]) {
    const [p, ...rest] = pushes(boardOf([request(kind, 3)]));
    assert.equal(rest.length, 0);
    assert.equal(p.title, `agento 0001: ${{ question: "Question", decision: "Decision", plan: "Plan to approve", action: "Action for you" }[kind as "question"]}`);
    assert.equal(p.thread, url(ASKER), kind);
  }
  const [r] = pushes(boardOf([request("review", 3, { pr: 7 })], { github: gh(PR) }));
  assert.deepEqual([r.title, r.thread], ["agento 0001: Merge PR #7", url(ASKER)]);
  const [u] = pushes(boardOf([request("question", 3, { to: "user" })]));
  assert.equal(u.thread, url(ASKER), "to: user is the same");
});

test("the thread is the request's, else the braid's coordinator, else one built from its id, else the board", () => {
  // No thread on the request: the braid's coordinator.
  const [a] = pushes(boardOf([request("question", 3, { thread: null })], { coordinator: true }));
  assert.equal(a.thread, url(COORD));
  // The request's thread isn't listed in T3: built from the id with the environment of a listed thread.
  const [b] = pushes(boardOf([request("question", 3, { thread: "unlisted-thread" })]));
  assert.equal(b.thread, url("unlisted-thread"));
  // Nothing to open: the push still goes, and says where to go.
  const [c] = pushes(boardOf([request("question", 3, { thread: null })], { t3: t3({}, []) }));
  assert.equal(c.thread, null);
  assert.match(c.body, /\nOpen the board$/);
  for (const p of [a, b]) {
    assert.doesNotMatch(p.body, /Open the board/);
  }
});

test("a request to the PM is no push while the PM handles it; escalated, it opens the asking thread", () => {
  assert.deepEqual(pushes(boardOf([request("question", 3, { to: "pm", pm: PM })])), []);
  const [t] = pushes(boardOf([request("question", 30, { to: "pm", pm: PM })]));
  assert.deepEqual([t.title, t.thread], ["agento 0001: Escalated to you", url(ASKER)]);
  const gone = pushes(boardOf([request("question", 3, { to: "pm", pm: PM })], { t3: t3({ states: new Map([[PM, "archived"]]) }) }));
  assert.deepEqual([gone[0].title, gone[0].thread], ["agento 0001: Escalated to you", url(ASKER)]);
});

test("a request the PM forwarded is the PM asking: 🧭, high, the PM's thread (a braid no programme lists)", () => {
  const [p, ...rest] = pushes(boardOf([request("question", 5, { to: "user", pm: PM, forwarded: ago(1), note: "your call" })]));
  assert.equal(rest.length, 0);
  assert.deepEqual([p.title, p.tags, p.priority, p.thread], ["agento 0001: the PM asks", ["compass"], "high", url(PM)]);
  assert.equal(p.body, "B0001\nblocks 0001 · decide\nThe PM asks you: a question text — your call");
});

test("the PM's own request and a programme's stall push, opening the PM's thread", () => {
  const clock = signals.brokeClock({ "agento/working-product pm stalled": ago(30), "agento/working-product pm stalled nudged": ago(15) }, NOW);
  const sig = { now: NOW, requests: new Map(), alarm: clock.alarm, climb: clock.climb, plans: [plan()] };
  const board = model.toBoard("agento", [braid()], gh(), t3(), sig);
  const [stall] = pushes(board);
  assert.deepEqual([stall.title, stall.tags, stall.thread], ["agento working-product: The PM is silent", ["hourglass"], url(PM)]);
  const asked = { ...sig, programmes: [{ id: "pm/working-product", kind: "action", by: "pm", text: "protect main", at: ago(1), thread: PM }], asks: new Map([["0001", { id: "0001", kind: "question", by: "pm", text: "which?", at: ago(1), thread: PM }]]) };
  const out = pushes(model.toBoard("agento", [braid()], gh(), t3(), asked));
  assert.deepEqual(out.map((p) => [p.item, p.title, p.thread]), [
    ["pm/working-product", "agento working-product: the PM asks", url(PM)],
    ["0001", "agento 0001: the PM asks", url(PM)],
  ]);
});

test("0069/F: a programme request with no thread opens the plan's PM thread; with none known it ends Open the board", () => {
  const clock = signals.brokeClock({}, NOW);
  const sig = { now: NOW, requests: new Map(), alarm: clock.alarm, plans: [plan()], programmes: [{ id: "pm/working-product", kind: "action", by: "pm", text: "protect main", at: ago(1), thread: null }] };
  const [p] = pushes(model.toBoard("agento", [braid()], gh(), t3(), sig));
  assert.deepEqual([p.item, p.thread], ["pm/working-product", url(PM)]);
  const unlisted = pushes(model.toBoard("agento", [braid()], gh(), t3({}, []), sig))[0];
  assert.equal(unlisted.thread, null);
  assert.match(unlisted.body, /\nOpen the board$/);
});

test("0069/F: a Done push of a braid no programme runs opens its coordinator thread; none known ends Open the board", () => {
  const merged = { ...PR, state: "merged", base: "main" };
  const done = (coordinator: boolean) => pushes(boardOf([], { github: gh(merged), braids: [braid("Done")], coordinator })).filter((x) => x.kind === "done")[0];
  assert.equal(done(true).thread, url(COORD));
  assert.equal(done(false).thread, null);
  assert.match(done(false).body, /\nOpen the board$/);
});

test("0069/F: a Done push opens the idle coordinator's thread too, the card still shows none", () => {
  const merged = { ...PR, state: "merged", base: "main" };
  const idle = t3({ idleCoordinators: new Map([["0001", { link: base + COORD, provider: null, model: null }]]) });
  const board = boardOf([], { github: gh(merged), braids: [braid("Done")], t3: idle });
  const [p] = pushes(board).filter((x) => x.kind === "done");
  assert.deepEqual([p.key, p.sequence, p.thread], ["0001|done", null, url(COORD)]);
  assert.equal(board.braids[0].coordinator, null);
});

test("nothing else pushes: an alarm with an agent, a pending question more than its row, a Done waiting for its merge, a strand PR with no request, a Done braid a programme runs", () => {
  // A broke alarm: checks failing on an open PR (held 20 min), and a stalled braid.
  const clock = signals.brokeClock({ "0001 checks failed": ago(20), "0001 stalled": ago(30) }, NOW);
  const failing = model.toBoard("agento", [braid()], gh({ ...PR, checks: "failing", failed: ["verify"] }), t3(), { now: NOW, requests: new Map(), alarm: clock.alarm });
  assert.equal(failing.braids[0].need.kind, "checks failed");
  assert.deepEqual(pushes(failing), []);
  const stalled = model.toBoard("agento", [braid()], gh(), t3(), { now: NOW, requests: new Map(), alarm: signals.brokeClock({ "0001 stalled": ago(30) }, NOW).alarm });
  assert.equal(stalled.braids[0].need.kind, "stalled");
  assert.deepEqual(pushes(stalled), []);
  // An agent's pending question in T3.
  const asking = t3({ threads: new Map([["0001", [{ role: "worker", pending: 1, link: base + "w" }]]]) });
  const q = model.toBoard("agento", [braid()], gh(), asking, { now: NOW, requests: new Map(), alarm: () => null });
  assert.equal(q.braids[0].need.kind, "question");
  // With no request yet it is the panel's T3 row, pushed once a second read has it.
  assert.deepEqual(pushes(q).map((p) => [p.title, p.settle]), [["agento 0001: Waits in T3", true]]);
  // A story stamped Done, its PR open, no request: waiting for the handover.
  const waiting = model.toBoard("agento", [braid("Done")], gh(PR), t3(), { now: NOW, requests: new Map(), alarm: () => null });
  assert.equal(waiting.braids[0].lane, "In Progress");
  assert.deepEqual(pushes(waiting), []);
  // A strand PR to merge (it waits for you) with no request.
  const strand = { ...braid(), strands: [{ letter: "A", folder: "braids/0001-a/A-s", brief: { id: "0001/A", title: "S", status: "Done", labels: [], dependencies: [], body: "" } }] };
  const strandBoard = model.toBoard("agento", [strand], { status: { state: "ok" }, prs: new Map([["0001/A", PR]]) }, t3(), { now: NOW, requests: new Map(), alarm: () => null });
  assert.equal(strandBoard.braids[0].strands[0].lane, "In Progress");
  assert.deepEqual(pushes(strandBoard), []);
  // A braid Done: pushes unless a programme runs it.
  assert.equal(pushes(boardOf([], { braids: [braid("Done")] })).length, 1);
  assert.deepEqual(pushes(boardOf([], { braids: [braid("Done")], plans: [plan()] })), []);
});

test("under a PM a forwarded request is the PM asking: the panel says so, the card keeps its lane and one push opens the PM's thread", () => {
  const forwarded = request("question", 5, { to: "user", pm: PM, forwarded: ago(1), note: "your call" });
  const b = boardOf([forwarded], { plans: [plan()] });
  const [card] = b.braids;
  assert.equal(card.lane, "In Progress", "the card stays in the lane of its work");
  assert.equal(card.need, null);
  assert.equal(card.pm.text, "Waiting on the user, through the PM: a question text");
  assert.equal(card.pm.forwarded, true);
  const [prog] = b.programmes;
  assert.equal(prog.section, "needs");
  assert.equal(prog.forwards.length, 1);
  assert.equal(prog.forwards[0].id, "0001");
  assert.equal(prog.forwards[0].need.text, "The PM asks you: a question text — your call");
  assert.equal(prog.handling.length, 0, "the PM isn't handling it, the user is asked");
  const out = pushes(b);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].title, out[0].tags, out[0].priority, out[0].thread, out[0].item], ["agento 0001: the PM asks", ["compass"], "high", url(PM), "0001"]);
  // The same request without a programme marks the braid's card, as before.
  const alone = boardOf([forwarded]);
  assert.equal(alone.braids[0].lane, "In Progress");
  assert.equal(alone.braids[0].need.via, "forwarded");
  assert.equal(pushes(alone).length, 1);
});

test("under a PM an escalation by timeout or a gone PM thread still marks the card", () => {
  const timeout = boardOf([request("question", 30, { to: "pm", pm: PM })], { plans: [plan()] });
  assert.equal(timeout.braids[0].lane, "In Progress");
  assert.equal(timeout.braids[0].need.via, "timeout");
  assert.equal(timeout.programmes[0].forwards.length, 0);
  assert.deepEqual(pushes(timeout).map((p) => [p.title, p.thread]), [["agento 0001: Escalated to you", url(ASKER)]]);
  const gone = boardOf([request("question", 3, { to: "pm", pm: PM })], { plans: [plan()], t3: t3({ states: new Map([[PM, "failed"]]) }) });
  assert.equal(gone.braids[0].lane, "In Progress");
  assert.equal(gone.braids[0].need.via, "gone");
  assert.equal(pushes(gone).length, 1);
});

test("under a PM merges forwarded to the user are one push opening the PM's thread; the cards keep their lanes and the panel lists them", () => {
  const two = planOf("working-product", "pm/working-product", `---\nprogramme: working-product\ntitle: W\ngoal: G\nthread: ${PM}\nstate: running\nrows:\n  - P1 | 0001 | One | running\n  - P1 | 0002 | Two | running\n---\n`);
  const head = "a".repeat(40);
  const forwarded = (id: string, pr: number) => ({ ...request("review", 5, { to: "user", pm: PM, forwarded: ago(1), pr, head }), id });
  const github: any = { status: { state: "ok" }, prs: new Map([["0001", { ...PR, number: 7, head }], ["0002", { ...PR, number: 8, head, branch: "braid/0002-b" }]]) };
  const b = boardOf([forwarded("0001", 7), forwarded("0002", 8)], { plans: [two], github, braids: [braid("Done", "0001"), braid("Done", "0002")] });
  assert.deepEqual(b.braids.map((c: any) => [c.lane, c.need?.since ?? null]), [["In Progress", null], ["In Progress", null]], "the cards keep the lane the open PM-less PR gives them");
  assert.ok(b.braids.every((c: any) => c.pm?.forwarded === true && c.pm.text.startsWith("Waiting on the user, through the PM:")));
  const [prog] = b.programmes;
  assert.deepEqual(prog.forwards.map((f: any) => [f.id, f.title, f.need.text, f.head]), [["0001", "B0001", "The PM asks you: merge PR #7", head], ["0002", "B0002", "The PM asks you: merge PR #8", head]]);
  const out = pushes(b);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].title, out[0].body, out[0].tags, out[0].priority, out[0].thread], ["agento: 2 merges wait for you", "0001 B0001\nPR #7 at aaaaaaa · blocks 0001\n\n0002 B0002\nPR #8 at aaaaaaa · blocks 0002", ["eyes"], "high", url(PM)]);
  // One merge: the single title.
  const one = pushes(boardOf([forwarded("0001", 7)], { plans: [two], github, braids: [braid("Done", "0001")] }));
  assert.equal(one[0].title, "agento 0001: merge PR #7");
  assert.equal(one[0].sequence, out[0].sequence);
  assert.notEqual(one[0].key, pushes(boardOf([{ ...forwarded("0001", 7), head: "b".repeat(40) }], { plans: [two], github: gh({ ...PR, head: "b".repeat(40) }), braids: [braid("Done", "0001")] }))[0].key, "a moved head changes the key");
  // The PR lookup misses: the merge still reaches the user.
  const missed = pushes(boardOf([forwarded("0001", 7)], { plans: [two], braids: [braid("Done", "0001")] }));
  assert.equal(missed.length, 1);
  assert.equal(missed[0].title, "agento 0001: merge PR #7");
  // Without a PM the coordinator's handover keeps its own push, and its key still names the lane.
  const alone = pushes(boardOf([forwarded("0001", 7)], { github }));
  assert.deepEqual([alone[0].title, alone[0].key.split("|")[1]], ["agento 0001: the PM asks", "In Review"]);
});

// 0072/C: a push and a programme's card carry the whole question.

const marks: any = await load("../dist/board/marks.js");
const named = (id: string, code: string, words: string, kind: string, minutes: number, extra: object = {}): any => ({ ...request(kind, minutes, extra), id, code, words });
const strands = (): any => ({
  ...braid(),
  strands: [
    { letter: "A", brief: { id: "0001/A", title: "Export presets", status: "In Progress", labels: [], dependencies: [], body: "" } },
    { letter: "B", brief: { id: "0001/B", title: "Share presets", status: "To Do", labels: [], dependencies: ["0001/A"], body: "" } },
  ],
});

test("a need push says the handle, what it unblocks and decide or do; an escalation says so in its title only", () => {
  const body = (r: any, extra: object = {}) => pushes(boardOf([r], { braids: [strands()], ...extra }))[0];
  assert.equal(body(named("0001/A", "q-5asx", "yellow bear", "question", 3)).body, "yellow-bear-5asx · Export presets\nblocks 0001/A, 0001/B · decide\na question text");
  assert.equal(body(named("0001/B", "q-q2ra", "calm heron", "action", 3)).body, "calm-heron-q2ra · Share presets\nblocks 0001/B · do\nThe coordinator asks you to: a action text");
  const escalated = body(named("0001/A", "q-vvb7", "amber fox", "question", 30, { to: "pm", pm: PM }));
  assert.equal(escalated.title, "agento 0001/A: Escalated to you");
  assert.equal(escalated.body, "amber-fox-vvb7 · Export presets\nblocks 0001/A, 0001/B · decide\na question text (the PM hasn't answered for 30 min)");
});

test("the PM's requests push what they unblock, a programme's with the act word beside its handle", () => {
  const sig = {
    now: NOW,
    requests: new Map(),
    alarm: () => null,
    plans: [plan()],
    programmes: [named("pm/working-product", "q-h7p2", "tidy lynx", "action", 1, { by: "pm", thread: PM })],
    asks: new Map([["0001/A", named("0001/A", "q-4f2a", "quiet otter", "question", 1, { by: "pm", thread: PM })]]),
  };
  const out = pushes(model.toBoard("agento", [strands()], gh(), t3(), sig));
  assert.deepEqual(out.map((p) => p.body), [
    "tidy-lynx-h7p2 · do\nThe PM asks you to: a action text",
    "quiet-otter-4f2a · Export presets\nblocks 0001/A, 0001/B · decide\nThe PM asks you: a question text",
  ]);
});

test("a forwarded merge's push names the handle, braid, PR, head, what it blocks and the PM's note; an unchanged one keeps its key", () => {
  const head = "4f16c7f" + "0".repeat(33);
  const merge = (note?: string) => named("0001", "q-4f2a", "quiet otter", "review", 5, { to: "user", pm: PM, forwarded: ago(1), pr: 7, head, ...(note === undefined ? {} : { note }) });
  const of = (note?: string) => pushes(boardOf([merge(note)], { plans: [plan()], github: gh({ ...PR, head }) }))[0];
  assert.equal(of("live check passed").body, "quiet-otter-4f2a · 0001 B0001\nPR #7 at 4f16c7f · blocks 0001\nPM: live check passed");
  assert.equal(of().body, "quiet-otter-4f2a · 0001 B0001\nPR #7 at 4f16c7f · blocks 0001");
  assert.equal(of("live check passed").key, of().key, "the text alone doesn't send it again");
});

test("a programme lists its braids' requests that are the user's and is in Needs you while one is open", () => {
  const programmeOf = (requests: any[], extra: object = {}) => boardOf(requests, { plans: [plan()], braids: [strands()], ...extra });
  const quiet = programmeOf([named("0001/A", "q-vvb7", "amber fox", "question", 3, { to: "pm", pm: PM })], { t3: t3({ states: new Map([[PM, "running"]]) }) });
  assert.deepEqual([quiet.programmes[0].requests, quiet.programmes[0].section], [[], "working"], "the PM still handles it");
  for (const extra of [{ to: "pm", pm: PM }, {}]) {
    const board = programmeOf([named("0001/A", "q-vvb7", "amber fox", "question", 30, extra)]);
    const [p] = board.programmes;
    assert.equal(p.section, "needs");
    assert.deepEqual(p.requests.map((r: any) => [r.id, r.need.handle, r.need.blocks, r.need.act]), [["0001/A", "amber-fox-vvb7", ["0001/A", "0001/B"], "decide"]]);
    assert.deepEqual(p.forwards, []);
    assert.equal(pushes(board).length, 1, "the card's push only, none from the panel");
  }
  // A forwarded one stays in forwards, once, with what it unblocks.
  const [forwarded] = programmeOf([named("0001/A", "q-vvb7", "amber fox", "question", 5, { to: "user", pm: PM, forwarded: ago(1), note: "your call" })]).programmes;
  assert.deepEqual([forwarded.requests, forwarded.forwards.map((f: any) => [f.need.blocks, f.note])], [[], [[["0001/A", "0001/B"], "your call"]]]);
  // A story's own request and the PM's on the same item both show.
  const sig = { now: NOW, requests: new Map([["0001", named("0001", "q-aaaa", "red fox", "decision", 3)]]), asks: new Map([["0001", named("0001", "q-bbbb", "blue owl", "action", 1, { by: "pm", thread: PM })]]), alarm: () => null, plans: [plan()] };
  const [both] = model.toBoard("agento", [braid()], gh(), t3(), sig).programmes;
  assert.deepEqual(both.requests.map((r: any) => r.need.code), ["q-bbbb", "q-aaaa"], "newest first");
});

test("a programme's need box leads with who asks", () => {
  assert.deepEqual(marks.leadOf({ text: "Escalated to you: keep it?" }), { lead: "Escalated to you:", rest: "keep it?" });
  assert.deepEqual(marks.leadOf({ text: "The coordinator asks you to: add the secret" }), { lead: "The coordinator asks you to:", rest: "add the secret" });
  assert.deepEqual(marks.leadOf({ text: "Which rule?" }), { lead: "The coordinator asks you:", rest: "Which rule?" });
  assert.deepEqual(marks.leadOf({ text: "The PM asks you: merge PR #7", by: "pm" }), { lead: "The PM asks you:", rest: "merge PR #7" });
});

test("an FYI's push is titled FYI, never Needs You: the coordinator's, an escalated one, the PM's own (0149)", () => {
  const [c] = pushes(boardOf([request("look", 3)]));
  assert.deepEqual([c.title, c.priority], ["agento 0001: FYI", "default"]);
  const [e] = pushes(boardOf([request("look", 30, { to: "pm", pm: PM })]));
  assert.deepEqual([e.title, e.priority], ["agento 0001: FYI", "high"], "escalated: still FYI in the title, high as before");
  const clock = signals.brokeClock({}, NOW);
  const sig = { now: NOW, requests: new Map(), asks: new Map([["0001", { id: "0001", kind: "look", by: "pm", text: "backoff caps at 30 s", at: ago(1), thread: PM }]]), alarm: clock.alarm, plans: [] };
  const own = pushes(model.toBoard("agento", [braid()], gh(), t3(), sig));
  assert.deepEqual(own.map((p: any) => [p.title, p.priority]), [["agento 0001: FYI from the PM", "default"]]);
  // Its body asks nothing either: no "The PM asks you:" on an FYI, the PM's own, an escalated or a forwarded one.
  const [f] = pushes(boardOf([request("look", 5, { to: "user", pm: PM, forwarded: ago(1) })]));
  for (const p of [c, e, f, own[0]]) {
    assert.doesNotMatch(p.body, /The PM asks you|Escalated to you|Forwarded by the PM/);
  }
  // A question of the PM keeps its title.
  const asks = { ...sig, asks: new Map([["0001", { id: "0001", kind: "question", by: "pm", text: "which?", at: ago(1), thread: PM }]]) };
  assert.equal(pushes(model.toBoard("agento", [braid()], gh(), t3(), asks))[0].title, "agento 0001: the PM asks");
});
