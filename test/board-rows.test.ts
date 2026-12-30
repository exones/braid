// 0205/C: what nobody acted on comes to the Questions panel. A table over the kinds of row (the braid's "What each case of today's
// lane becomes"), with and without a PM: no row before its time, a row at it, counted and pushed once, and gone with its reason. Then:
// nothing shows twice, the notifier (also from a `notified.json` written before), "Leave it", and the demo board.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rec: any = await load("../../dist/braids/requests.js");
const { nudger }: any = await load("../../dist/board/nudge.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const demo: any = await load("../../dist/board/demo.js");
const { planOf }: any = await load("../../dist/board/plans.js");
const { loadTree }: any = await load("../../dist/braids/store.js");
const list: any = await load("../../dist/board/question-list.js");
const message: any = await load("../../dist/notify/message.js");
const notifierMod: any = await load("../../dist/notify/notifier.js");
const board: any = await load("../../dist/commands/board.js");

const CO = "c0007777-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-11-23T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const iso = (minutes: number): string => at(minutes).toISOString();
const HEAD = "a".repeat(40);
const GH = { status: { state: "ok" }, prs: new Map() };
const CTX = { main: "main", expected: { provider: "claude", model: "right" } };
const base = demo.demoBraids().find((b: any) => b.number === "0007");
const lone = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: [] };
const stranded = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: base.strands.map((s: any, i: number) => ({ ...s, brief: { ...s.brief, status: i === 0 ? "Working" : "To Do" } })) };
const pr = (checks: string) => ({ status: { state: "ok" }, prs: new Map([["0007/A", { number: 7, url: "u/7", state: "open", checks, base: "main", branch: "braid/7", head: HEAD, failed: ["verify"] }]]) });
const plans = (): any[] => [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0007 | Seven | running", "---", ""].join("\n"))];
const paused = (extra: object, braid = "0007"): Map<string, any> => new Map([[braid, { braid, reason: "limit", by: "board", thread: CO, provider: "codex", window: "five_hour", label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, at: iso(0), ...extra }]]);
const failedPause = (): Map<string, any> => paused({ resumeAt: iso(300), replies: { sent: iso(0), outcome: "failed", answered: 0, total: 1, got: [], failed: [], noAnswer: [], reason: "no send went through" } });
const weekly = (): Map<string, any> => paused({ window: "seven_day", label: "Weekly", resumeAt: iso(5000), resetsAt: iso(4990), replies: { sent: iso(0), outcome: "paused", answered: 1, total: 1, got: [CO], failed: [], noAnswer: [], reason: null } });
const acceptedLife = new Map([["0007/A", { id: "0007/A", events: [{ kind: "accepted", at: iso(-1), head: HEAD, review: "", thread: null }] }]]);
const turnOf = (id: string): Map<string, unknown> => new Map([[id, { run: "r1", startedAt: iso(0), pending: 0, link: null }]]);

interface Who {
  coordinator?: "idle" | "running" | "none";
  pm?: "idle" | "none";
  model?: string;
  worker?: boolean;
  turns?: Map<string, unknown>;
  pending?: number;
}
const t3Of = (o: Who = {}): any => {
  const co = o.coordinator ?? "idle";
  const c = { id: CO, link: `https://t3.example/thread/${CO}`, provider: "claude", model: o.model ?? "right" };
  const threads = new Map<string, unknown[]>(o.worker === true || o.pending !== undefined ? [["0007", [{ id: "w1", role: "worker", pending: o.pending ?? 0, link: "https://t3.example/thread/w1", provider: null }]]] : []);
  return {
    status: { state: "ok" },
    threads,
    coordinators: new Map(co === "running" ? [["0007", c]] : []),
    idleCoordinators: new Map(co === "idle" ? [["0007", c]] : []),
    states: new Map<string, string>([...(co === "none" ? [] : [[CO, co] as [string, string]]), ...((o.pm ?? "idle") === "none" ? [] : [[PM, o.pm ?? "idle"] as [string, string]])]),
    links: new Map(),
    ...(o.turns === undefined ? {} : { turns: o.turns }),
  };
};

interface Scene {
  braid: any;
  /** Braids beside it. */
  others?: any[];
  who?: Who;
  gh?: any;
  extra?: object;
}

const messages = () => Promise.resolve({ status: 0, stdout: "", stderr: "" });

/** One board of a project: each look derives the board at a minute, keeps its clocks and sends the agents' messages. */
function live(scene: () => Scene, pm: boolean, w: { root: string } = world()) {
  const step = nudger(messages);
  const look = async (m: number): Promise<any> => {
    const { braid, others = [], who, gh = GH, extra = {} } = scene();
    const sig = { ...signals.readSignals(w.root, gh, at(m)), ...(pm ? { plans: plans() } : {}), ...extra };
    const { board: b, alarms } = model.deriveBoard("repo", [braid, ...others], gh, t3Of({ ...who, ...(pm ? {} : { pm: "none" }) }), sig, CTX);
    sig.commit(alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
    return b;
  };
  return { w, look };
}

const count = (b: any): number => list.shownCount([...b.questions, ...b.rows], list.NO_FILTER);
/** The braid's rows: with a PM, its own silence is a row too (its own test below). */
const itemRows = (b: any): any[] => b.rows.filter((r: any) => r.kind !== "pm");
const rowPushes = (b: any, rows: any[] = b.rows): any[] => message.pushesOf(b).filter((p: any) => p.kind === "need" && rows.some((r: any) => r.push.key === p.key));

interface Case {
  readonly name: string;
  readonly scene: Scene;
  /** The reason is gone. */
  readonly ended: Scene;
  /** The minute the row is the user's, with and without a PM; null: no row at all. */
  readonly withPm: number | null;
  readonly without: number | null;
  readonly kind: string;
  readonly text: RegExp;
  readonly title: RegExp;
}

const fine = { braid: { ...lone, brief: { ...lone.brief, status: "Done" } } };
const CASES: readonly Case[] = [
  { name: "failed checks", scene: { braid: stranded, gh: pr("failing") }, ended: { braid: stranded, gh: pr("pending") }, withPm: 40, without: 10, kind: "alarm", text: /^Checks failed: verify$/, title: /^repo 0007\/A: Checks failed$/ },
  { name: "a stall", scene: { braid: lone }, ended: fine, withPm: 40, without: 20, kind: "alarm", text: /No agent is working on it/, title: /^repo 0007: Stalled$/ },
  { name: "an overdue resume", scene: { braid: lone, extra: { pauses: paused({ by: "coordinator", resumeAt: iso(-25) }) } }, ended: fine, withPm: 40, without: 10, kind: "alarm", text: /Resume overdue/, title: /^repo 0007: Resume overdue$/ },
  { name: "a broken wait", scene: { braid: lone, extra: { waits: [{ id: "0007", code: "q-1", to: "0002", state: "open", at: iso(-5), eta: iso(0), doneWhen: "braid:0002", thread: CO, events: [], text: "w", kind: "question" }] } }, ended: fine, withPm: 40, without: 10, kind: "alarm", text: /waits on braid 0002/i, title: /^repo 0007: Wait broken$/ },
  { name: "an unreadable brief", scene: { braid: { ...lone, unreadable: { file: "brief.md", reason: "secret-line" } } }, ended: fine, withPm: 40, without: 10, kind: "alarm", text: /The brief can't be read/, title: /^repo 0007: Brief unreadable$/ },
  { name: "a coordinator on another model", scene: { braid: lone, who: { coordinator: "running", model: "wrong" } }, ended: { braid: lone, who: { coordinator: "running" } }, withPm: 40, without: 10, kind: "alarm", text: /wrong model/, title: /^repo 0007: Wrong model$/ },
  { name: "an accepted PR with no request", scene: { braid: stranded, gh: pr("passing"), extra: { lifecycle: acceptedLife } }, ended: { braid: stranded, gh: pr("passing") }, withPm: 60, without: 0, kind: "merge", text: /^Merge PR #7: /, title: /^repo 0007\/A: Merge PR #7$/ },
  { name: "a failed pause", scene: { braid: lone, extra: { pauses: failedPause() } }, ended: fine, withPm: 40, without: 10, kind: "alarm", text: /./, title: /^repo codex: pause failed$/ },
  { name: "a weekly limit", scene: { braid: lone, extra: { pauses: weekly() } }, ended: { braid: lone }, withPm: 0, without: 0, kind: "limit", text: /Weekly limit used up/, title: /^repo codex: weekly limit$/ },
  { name: "a thread waiting in T3", scene: { braid: lone, who: { pending: 1 } }, ended: { braid: lone, who: { worker: true } }, withPm: 0, without: 0, kind: "t3", text: /A worker waits for you in T3/, title: /^repo 0007: Waits in T3$/ },
  { name: "a long turn", scene: { braid: lone, who: { worker: true, turns: turnOf("w1") } }, ended: { braid: lone, who: { worker: true } }, withPm: 90, without: 60, kind: "alarm", text: /Long turn/, title: /^repo 0007: Long turn$/ },
];

for (const c of CASES) {
  for (const pm of [true, false]) {
    const due = pm ? c.withPm : c.without;
    test(`${c.name}, ${pm ? "with" : "without"} a PM: ${due === null ? "no row" : `a row from minute ${due}, gone with its reason`}`, async () => {
      let over = false;
      const b = live(() => (over ? c.ended : c.scene), pm);
      let shown: any = await b.look(0);
      let first: number | null = itemRows(shown).length > 0 ? 0 : null;
      for (let m = 1; m <= (due ?? 100) + 1 && first === null; m += 1) {
        shown = await b.look(m);
        first = itemRows(shown).length > 0 ? m : null;
      }
      if (due === null) {
        assert.equal(first, null);
        return;
      }
      assert.ok(first !== null && first >= due && first <= due + 1, `first row at minute ${first}, due at ${due}`);
      const rows = itemRows(shown);
      assert.deepEqual(rows.map((r: any) => r.kind), [c.kind], JSON.stringify(rows.map((r: any) => r.text)));
      assert.match(rows[0].text, c.text);
      assert.equal(count(shown), shown.questions.length + shown.rows.length, "counted");
      const pushes = rowPushes(shown, rows);
      assert.equal(pushes.length, 1);
      assert.match(pushes[0].title, c.title);
      assert.doesNotMatch(`${pushes[0].title}\n${pushes[0].body}`, /secret-line|\/Users\/|[A-Z]:\\/);
      over = true;
      const after = await b.look((first ?? 0) + 2);
      assert.deepEqual(itemRows(after), [], "the row goes with its reason");
      assert.deepEqual(after.withAgents, []);
      assert.ok(!message.pushesOf(after).some((p: any) => p.key === pushes[0].key), "its push goes too");
    });
  }
}

test("a silent PM: its row once it was told and did nothing, counted and pushed; gone when it works", async () => {
  let pmState: "idle" | "running" = "idle";
  const quiet = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "next: the search index", "rows:", "  - P1 | - | Index | planned", "---", ""].join("\n"));
  const w = world();
  const step = nudger(messages);
  const look = async (m: number): Promise<any> => {
    const sig = { ...signals.readSignals(w.root, GH, at(m)), plans: [quiet] };
    const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map([[PM, pmState]]), links: new Map([[PM, `https://t3.example/thread/${PM}`]]) };
    const { board: b, alarms } = model.deriveBoard("repo", [], GH, t3, sig, CTX);
    sig.commit(alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
    return b;
  };
  for (let m = 0; m <= 19; m += 1) {
    assert.deepEqual((await look(m)).rows, [], `no row at minute ${m}`);
  }
  await look(20);
  const b = await look(21);
  assert.deepEqual(b.rows.map((r: any) => [r.kind, r.text, r.detail]), [["pm", "The PM is silent", "Nobody else can be told."]]);
  assert.equal(count(b), 1);
  assert.deepEqual(rowPushes(b).map((p) => p.title), ["repo p: The PM is silent"]);
  pmState = "running";
  assert.deepEqual((await look(22)).rows, []);
});

test("an alarm an agent still has is under With agents: in no count and no push, until it is the user's", async () => {
  const b = live(() => ({ braid: stranded, gh: pr("failing") }), true);
  await b.look(0);
  const early = await b.look(9);
  assert.deepEqual([early.rows, early.withAgents], [[], []], "nobody was told yet");
  await b.look(11);
  await b.look(21);
  const held = await b.look(25);
  assert.deepEqual(itemRows(held), []);
  assert.equal(held.withAgents.length, 1);
  assert.match(held.withAgents[0].text, /^0007\/A .*: checks failed$/);
  assert.match(held.withAgents[0].line, /^25 min · the PM was told at .* · to you at /);
  assert.equal(count(held), held.questions.length + held.rows.length);
  assert.deepEqual(rowPushes(held, itemRows(held)), []);
  assert.ok(!message.pushesOf(held).some((p: any) => /Checks/.test(p.title)));
  const later = await b.look(41);
  assert.deepEqual([later.withAgents, itemRows(later).map((r: any) => r.kind)], [[], ["alarm"]]);
  assert.equal(count(later), later.questions.length + later.rows.length);
  assert.equal(rowPushes(later, itemRows(later)).length, 1);
});

test("a T3 wait says since when the board first saw it, anew after it ended", async () => {
  let pending = 1;
  const b = live(() => ({ braid: lone, who: pending > 0 ? { pending } : { worker: true } }), false);
  await b.look(0);
  const since = async (m: number): Promise<string[]> => itemRows(await b.look(m)).filter((r: any) => r.kind === "t3").map((r: any) => r.since);
  assert.deepEqual(await since(5), [iso(0)]);
  pending = 0;
  assert.deepEqual(await since(6), []);
  pending = 1;
  await b.look(8);
  assert.deepEqual(await since(9), [iso(8)]);
});

test("nothing shows twice: a request for the merge takes the row's place, a T3 request hides the T3 row, one weekly limit is one row", async () => {
  const w = world();
  const b = live(() => ({ braid: stranded, gh: pr("passing"), extra: { lifecycle: acceptedLife } }), false, w);
  await b.look(0);
  assert.equal((await b.look(1)).rows.length, 1);
  Rec.openRequest(w.root, { id: "0007/A", kind: "review", text: `review PR #7 at ${HEAD.slice(0, 7)}`, at: iso(1), thread: CO, pr: 7, head: HEAD });
  const handed = await b.look(2);
  assert.deepEqual(handed.rows, []);
  assert.equal(handed.questions.filter((q: any) => q.id === "0007/A").length, 1);

  const t = live(() => ({ braid: lone, who: { pending: 1 } }), false);
  Rec.openRequest(t.w.root, { id: "0007", kind: "action", text: "A worker waits for your approval in T3", at: iso(0), thread: "w1", doneWhen: "t3:w1" });
  const both = await t.look(1);
  assert.deepEqual(both.rows, []);
  assert.equal(both.questions.length, 1);

  const three = ["0007", "0008", "0009"].map((n) => ({ ...lone, number: n, brief: { ...lone.brief, id: n, status: "In Progress" } }));
  const sig = { ...signals.readSignals(world().root, GH, at(0)), pauses: new Map(three.flatMap((x) => [...paused({ window: "seven_day", label: "Weekly", resumeAt: iso(5000), resetsAt: iso(4990) }, x.number)])) };
  const all = model.deriveBoard("repo", three, GH, t3Of(), sig, CTX).board;
  assert.deepEqual(all.rows.filter((r: any) => r.kind === "limit").map((r: any) => [r.id, r.detail.includes("0007, 0008, 0009")]), [["codex", true]]);
});

test("the notifier: a new row pushes once and its push clears with it; a T3 wait is sent only when the next read still has it", async () => {
  const sent: string[] = [];
  const cleared: string[] = [];
  const file = join(scratch, "n1", "notified.json");
  const notify = notifierMod.notifier({ file, config: () => ({ enabled: true, server: "https://ntfy.example", topic: "t" }), send: async (_c: unknown, p: any) => void sent.push(p.title), clear: async (_c: unknown, s: string) => void cleared.push(s), token: () => null, warn: () => {} });
  let failing = true;
  const b = live(() => ({ braid: stranded, gh: pr(failing ? "failing" : "pending"), who: {} }), false);
  const look = async (m: number): Promise<void> => {
    notify(await b.look(m));
    await notify.idle();
  };
  await look(0);
  await look(11);
  await look(12);
  assert.deepEqual(sent.filter((t) => /Checks/.test(t)), ["repo 0007/A: Checks failed"]);
  failing = false;
  await look(13);
  assert.equal(cleared.length, 1);
  assert.match(cleared[0] ?? "", /^braid-repo-0007/);

  sent.length = 0;
  const t3 = live(() => ({ braid: lone, who: { pending: 1 } }), false);
  notify(await t3.look(0));
  await notify.idle();
  assert.deepEqual(sent, []);
  notify(await t3.look(1));
  await notify.idle();
  assert.deepEqual(sent, ["repo 0007: Waits in T3"]);
});

test("a notified.json written before: a long turn, a weekly limit, a failed pause and a silent PM push nothing twice", async () => {
  const w = world();
  const other = { ...lone, number: "0008", brief: { ...lone.brief, id: "0008" } };
  const b = live(() => ({ braid: lone, others: [other], who: { worker: true, turns: turnOf("w1") }, extra: { pauses: paused({ window: "seven_day", label: "Weekly", resumeAt: iso(5000), resetsAt: iso(4990) }, "0008") } }), false, w);
  for (let m = 0; m <= 72; m += 1) {
    await b.look(m);
  }
  const shown = await b.look(73);
  assert.deepEqual(shown.rows.map((r: any) => r.kind).sort(), ["alarm", "limit"]);
  const file = join(scratch, "n2", "notified.json");
  mkdirSync(dirname(file), { recursive: true });
  const sentAt = new Date().toISOString();
  const resets = iso(4990);
  writeFileSync(file, JSON.stringify({ keys: { "long:w1|r1": sentAt, [`pause:codex:seven_day:${resets}:weekly`]: sentAt, [`pause:codex:five_hour:${iso(300)}:failed`]: sentAt, [`pm/p|Waiting|stalled|${iso(10)}`]: "pm/p", "0001|done": "0001", [`0007/B|Waiting|question|${iso(1)}`]: "0007/B" } }));
  const sent: string[] = [];
  const notify = notifierMod.notifier({ file, config: () => ({ enabled: true, server: "https://ntfy.example", topic: "t" }), send: async (_c: unknown, p: any) => void sent.push(p.title), clear: async () => {}, token: () => null, warn: () => {} });
  notify(shown);
  await notify.idle();
  assert.deepEqual(sent.filter((t) => !/Done/.test(t)), []);
});

test("\"Leave it\" takes the alarm out of the panel, the count and the pushes, over a reload and a restart; a new fault shows again", async () => {
  const w = world();
  let minute = 0;
  let checks = "failing";
  const source = () => ({
    repo: "demo",
    braids: () => [stranded],
    github: () => pr(checks),
    t3: () => Promise.resolve(t3Of({ pm: "none" })),
    signals: () => signals.readSignals(w.root, pr(checks), at(minute)),
    plans: () => Promise.resolve([]),
    tree: () => loadTree,
    watch: null,
    start: () => CTX,
    inbox: () => ({ entries: [], ideas: [], base: "origin/main" }),
    project: () => w.root,
    action: (name: string) => (name === "alarm-leave" ? board.leaveAction(w.root, () => at(minute)) : undefined),
  });
  let server = await board.startBoardWith(source(), join(scratch, "no-web"));
  const get = async (): Promise<any> => (await fetch(`${new URL(server.url).origin}/api/board?project=demo&fresh=1`)).json();
  const shown = async (): Promise<number> => (await get()).rows.filter((r: any) => r.kind === "alarm").length;
  try {
    assert.equal(await shown(), 0, "nothing yet");
    minute = 11;
    const data = await get();
    assert.equal(data.rows.filter((r: any) => r.kind === "alarm").length, 1);
    const res = await fetch(`${new URL(server.url).origin}/api/action/alarm-leave`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": server.token }, body: JSON.stringify({ project: "demo", name: data.rows[0].name }) });
    assert.equal(res.status, 200, await res.text());
    assert.equal(await shown(), 0, "over a reload");
    assert.deepEqual(rowPushes(await get()), []);
    await server.close();
    server = await board.startBoardWith(source(), join(scratch, "no-web"));
    minute = 60;
    assert.equal(await shown(), 0, "over a restart");
    checks = "passing";
    await get();
    checks = "failing";
    minute = 70;
    await get();
    minute = 81;
    assert.equal(await shown(), 1, "a new fault shows again");
    const gone = await fetch(`${new URL(server.url).origin}/api/action/alarm-leave`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": server.token }, body: JSON.stringify({ project: "demo", name: "nothing" }) });
    assert.equal(gone.status, 400);
  } finally {
    await server.close();
  }
});

test("braid board --demo shows every kind of row, and alarms with agents", async () => {
  const src = board.demoRowsSources();
  const [braids, gh, t3, sig, p] = await Promise.all([src.braids(), src.github(), src.t3(), src.signals(), src.plans()]);
  const b = model.toBoard("demo", braids, gh, t3, { ...sig, plans: p }, demo.DEMO_START);
  assert.deepEqual([...new Set(b.rows.map((r: any) => r.kind))].sort(), ["alarm", "limit", "merge", "pm", "t3"]);
  assert.ok(b.withAgents.length > 0);
});
