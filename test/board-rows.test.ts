// 0205/C: what nobody acted on comes to the Questions panel. A table over the kinds of row (the braid's "What each case of today's
// lane becomes"), with and without a PM: no row before its time, a row at it, counted and pushed once, and gone with its reason. Then:
// nothing shows twice (each case also with the mark its card carries, 0205/D), the notifier (also from a `notified.json` written before), "Leave it", and the demo board.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const { cardSigns }: any = await load("../../dist/board/signs.js");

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
  /** The item the worker or waiting thread is on (the braid unless given), and its role. */
  on?: string;
  role?: string;
  /** Braids whose threads T3 couldn't say in this read. */
  unasked?: string[];
}
const t3Of = (o: Who = {}): any => {
  const co = o.coordinator ?? "idle";
  const c = { id: CO, link: `https://t3.example/thread/${CO}`, provider: "claude", model: o.model ?? "right" };
  const threads = new Map<string, unknown[]>(o.worker === true || o.pending !== undefined ? [[o.on ?? "0007", [{ id: "w1", role: o.role ?? "worker", pending: o.pending ?? 0, link: "https://t3.example/thread/w1", provider: null }]]] : []);
  return {
    status: { state: "ok" },
    threads,
    coordinators: new Map(co === "running" ? [["0007", c]] : []),
    idleCoordinators: new Map(co === "idle" ? [["0007", c]] : []),
    states: new Map<string, string>([...(co === "none" ? [] : [[CO, co] as [string, string]]), ...((o.pm ?? "idle") === "none" ? [] : [[PM, o.pm ?? "idle"] as [string, string]])]),
    links: new Map(),
    ...(o.turns === undefined ? {} : { turns: o.turns }),
    ...(o.unasked === undefined ? {} : { unasked: new Set(o.unasked) }),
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
function live(scene: () => Scene, pm: boolean, w: { root: string } = world(), send: (root: string, args: readonly string[], input?: string) => ReturnType<typeof messages> = messages) {
  const step = nudger(send);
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
/** The mark of card 0007 (0205/D): "waits" for what only the user does, "broke" for an alarm. */
const marked = (b: any): { waits: unknown; broke: unknown[] } => cardSigns(b.braids.find((c: any) => c.id === "0007"), b.questions, b.rows);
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
  { name: "an accepted PR with no request", scene: { braid: stranded, gh: pr("passing"), extra: { lifecycle: acceptedLife } }, ended: { braid: stranded, gh: pr("passing") }, withPm: 60, without: 10, kind: "alarm", text: /^Forgotten merge: PR #7 · \S/, title: /^repo 0007\/A: Forgotten merge: PR #7$/ },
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
      let agentHadIt = false;
      for (let m = 1; m <= (due ?? 100) + 1 && first === null; m += 1) {
        shown = await b.look(m);
        first = itemRows(shown).length > 0 ? m : null;
        agentHadIt ||= first === null && shown.withAgents.length > 0;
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
      // No case is lost (0205/D): before its row an agent had it, and the card carries its mark.
      assert.ok(agentHadIt || !pm || (first ?? 0) <= 10, "with a PM an agent had it before the user; without one its message goes with the row");
      const signs = marked(shown);
      assert.ok(c.kind === "t3" ? signs.waits !== null : signs.broke.length > 0, JSON.stringify(signs));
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
  assert.equal((await b.look(11)).rows.length, 1);
  Rec.openRequest(w.root, { id: "0007/A", kind: "review", text: `review PR #7 at ${HEAD.slice(0, 7)}`, at: iso(11), thread: CO, pr: 7, head: HEAD });
  const handed = await b.look(12);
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

/** A notifier over one `notified.json`, with what it sent and cleared. */
function phone(name: string) {
  const sent: string[] = [];
  const cleared: string[] = [];
  const file = join(scratch, name.replace(/[^A-Za-z0-9]/g, "-"), "notified.json");
  const make = () => notifierMod.notifier({ file, config: () => ({ enabled: true, server: "https://ntfy.example", topic: "t" }), send: async (_c: unknown, p: any) => void sent.push(p.title), clear: async (_c: unknown, q: string) => void cleared.push(q), token: () => null, warn: () => {} });
  let notify = make();
  return {
    file,
    sent,
    cleared,
    restart: () => void (notify = make()),
    /** What this read sent and cleared. */
    async read(b: any): Promise<{ sent: string[]; cleared: string[] }> {
      const [s, c] = [sent.length, cleared.length];
      notify(b);
      await notify.idle();
      return { sent: sent.slice(s), cleared: cleared.slice(c) };
    },
  };
}
const NOTHING = { sent: [], cleared: [] };
/** Pushed once for the same turn or pause, however often its row goes and comes back; the others push again when they are newly in the panel. */
const ONCE = new Set(["a failed pause", "a weekly limit", "a long turn"]);

for (const c of CASES) {
  test(`${c.name} on the phone: an unsure read, a restart, the row away and back, and its end`, async () => {
    let now: Scene = c.scene;
    const b = live(() => now, false);
    const p = phone(c.name);
    const title = (t: string): boolean => c.title.test(t);
    let shown: any = await b.look(0);
    let m = 0;
    for (; itemRows(shown).length === 0; m += 1) {
      shown = await b.look(m + 1);
    }
    await p.read(shown);
    await p.read((shown = await b.look((m += 1))));
    assert.equal(p.sent.filter(title).length, 1, "sent once");
    assert.deepEqual(p.cleared, []);

    now = { ...c.scene, who: { ...c.scene.who, unasked: ["0007"] } };
    assert.deepEqual(await p.read(await b.look((m += 1))), NOTHING, "one unsure read");
    now = c.scene;
    shown = await b.look((m += 1));
    assert.deepEqual(await p.read(shown), NOTHING, "read again");

    p.restart();
    assert.deepEqual(await p.read(shown), NOTHING, "a restart");

    const away = await p.read({ ...shown, rows: [] });
    assert.deepEqual([away.sent, away.cleared.length], [[], 1], "the row leaves: its push is cleared");
    assert.deepEqual(await p.read({ ...shown, rows: [] }), NOTHING, "and only once");
    const back = await p.read(shown);
    const again = c.kind === "t3" ? await p.read(shown) : back;
    assert.equal(again.sent.filter(title).length, ONCE.has(c.name) ? 0 : 1, "the same cause back");

    now = c.ended;
    const gone = await p.read(await b.look((m += 1)));
    assert.deepEqual(gone.sent.filter(title), []);
  });
}

test("a new turn and a new pause push again", async () => {
  let run = "r1";
  const b = live(() => ({ braid: lone, who: { worker: true, turns: new Map([["w1", { run, startedAt: iso(run === "r1" ? 0 : 100), pending: 0, link: null }]]) } }), false);
  const p = phone("turns");
  for (let m = 0; m <= 62; m += 1) {
    await p.read(await b.look(m));
  }
  run = "r2";
  for (let m = 101; m <= 170; m += 1) {
    await p.read(await b.look(m));
  }
  assert.equal(p.sent.filter((t) => /Long turn/.test(t)).length, 2);

  let reset = 4990;
  const w = live(() => ({ braid: lone, extra: { pauses: paused({ window: "seven_day", label: "Weekly", resumeAt: iso(reset + 10), resetsAt: iso(reset) }) } }), false);
  const q = phone("windows");
  await q.read(await w.look(0));
  await q.read(await w.look(1));
  reset = 15_000;
  await q.read(await w.look(2));
  assert.equal(q.sent.filter((t) => /weekly limit/.test(t)).length, 2);
});

test("a pause going from pausing to partial, failed and resumed: the weekly row stays beside the pause's, each pushed once", async () => {
  for (const window of ["seven_day", "five_hour"]) {
    const weeklyOne = window === "seven_day";
    const replies = (outcome: string): object => ({ sent: iso(0), outcome, answered: 0, total: 2, got: [], failed: [], noAnswer: [], reason: outcome === "failed" ? "no send went through" : null });
    let outcome: string | null = "pausing";
    const b = live(() => ({ braid: lone, extra: outcome === null ? {} : { pauses: paused({ window, label: window, resumeAt: iso(5000), resetsAt: iso(4990), replies: replies(outcome) }) } }), false);
    const p = phone(`states ${window}`);
    const weekly = (rows: any[]): number => rows.filter((r: any) => r.kind === "limit").length;
    const pauses = (rows: any[]): number => rows.filter((r: any) => r.chip === "pause").length;
    let shown: any;
    for (const [state, from] of [["pausing", 0], ["partial", 11], ["failed", 60]] as const) {
      outcome = state;
      for (let m = from; m <= from + 30; m += 1) {
        shown = await b.look(m);
        await p.read(shown);
        assert.equal(weekly(shown.rows), weeklyOne ? 1 : 0, `${window} ${state} at ${m}`);
      }
      assert.equal(pauses(shown.rows), state === "pausing" ? 0 : 1, `${window} ${state}`);
    }
    assert.equal(p.sent.filter((t) => /weekly limit/.test(t)).length, weeklyOne ? 1 : 0, window);
    assert.equal(p.sent.filter((t) => /pause failed/.test(t)).length, 1, window);
    assert.ok(!p.cleared.some((q) => /limit-codex/.test(q)), "the weekly push stays");
    outcome = null;
    const after = await b.look(100);
    assert.deepEqual(after.rows.filter((r: any) => r.kind === "limit" || r.chip === "pause"), []);
    assert.equal((await p.read(after)).cleared.length, weeklyOne ? 2 : 1, window);
  }
});

test("two weekly windows of a provider are one row and one push, also when the first one's braid leaves it", async () => {
  const other = { ...lone, number: "0008", brief: { ...lone.brief, id: "0008" } };
  let both = true;
  const window = (braid: string, name: string, reset: number, minute: number) => [...paused({ window: name, label: "Weekly", resumeAt: iso(reset + 10), resetsAt: iso(reset), at: iso(minute) }, braid)];
  const b = live(() => ({ braid: lone, others: [other], extra: { pauses: new Map([...(both ? window("0007", "seven_day", 4990, 0) : []), ...window("0008", "seven_day_opus", 6000, 1)]) } }), false);
  const p = phone("two windows");
  await p.read(await b.look(1));
  assert.equal(p.sent.filter((t) => /weekly limit/.test(t)).length, 1);
  await p.read(await b.look(2));
  both = false;
  p.restart();
  assert.deepEqual(await p.read(await b.look(3)), NOTHING);
});

test("a limit and a pause row keep under the filter of the programme all their braids are in, and of their only braid", () => {
  const two = ["0007", "0008"].map((n) => ({ ...lone, number: n, brief: { ...lone.brief, id: n, status: "In Progress" } }));
  const rowsIn = (programmes: string[], braids: string[]): any[] => {
    const plan = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", ...programmes.map((id, i) => `  - P${i + 1} | ${id} | T | running`), "---", ""].join("\n"));
    const pauses = new Map(braids.flatMap((id) => [...paused({ window: "seven_day", label: "Weekly", resumeAt: iso(5000), resetsAt: iso(4990) }, id)]));
    const sig = { ...signals.readSignals(world().root, GH, at(0)), plans: [plan], pauses };
    const b = model.deriveBoard("repo", two, GH, t3Of(), sig, CTX).board;
    return b.rows.filter((r: any) => r.kind === "limit").map((r: any) => ({ ...r, project: "repo" }));
  };
  const under = (rows: any[], f: object): number => list.filterQuestions(rows, { ...list.NO_FILTER, ...f }).length;
  assert.equal(under(rowsIn(["0007", "0008"], ["0007", "0008"]), { programmes: ["repo/p"] }), 1);
  assert.equal(under(rowsIn(["0007"], ["0007", "0008"]), { programmes: ["repo/p"] }), 0, "not all of them");
  assert.equal(under(rowsIn(["0007"], ["0007"]), { braids: ["repo/0007"] }), 1);
  assert.equal(under(rowsIn(["0007"], ["0007", "0008"]), { braids: ["repo/0007"] }), 0, "two braids");
});

test("a notified.json main wrote, with every key form: each thing is on the board and nothing is pushed again", async () => {
  const braidOf = (n: string, extra: object = {}): any => ({ ...lone, number: n, brief: { ...lone.brief, id: n, status: "In Progress" }, ...extra });
  const ask = (root: string, id: string, fields: object): void => void Rec.openRequest(root, { id, kind: "question", text: "Which one?", at: iso(1), thread: CO, ...fields });
  const w = world();
  ask(w.root, "0011", {});
  ask(w.root, "0012", { kind: "review", text: `review PR #9 at ${HEAD.slice(0, 7)}`, pr: 9, head: HEAD });
  ask(w.root, "0013", { by: "pm", thread: PM });
  Rec.openRequest(w.root, { id: "pm/p", kind: "decision", text: "Which order?", at: iso(1), thread: PM, by: "pm" });
  const plan = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0014 | T | running", "---", ""].join("\n"));
  const quiet = planOf("q", "pm/q", ["---", "programme: q", "title: Q", "goal: G", "thread: pm111111-aaaa-4bbb-8ccc-333333333333", "state: running", "next: the index", "rows:", "  - P1 | - | Index | planned", "---", ""].join("\n"));
  const braids = [braidOf("0001", { brief: { ...lone.brief, id: "0001", status: "Done" } }), braidOf("0011"), braidOf("0012"), braidOf("0013"), braidOf("0008"), braidOf("0009"), lone];
  const t3 = (): any => ({ ...t3Of({ worker: true, turns: turnOf("w1") }), states: new Map([[CO, "idle"], [PM, "idle"], ["pm111111-aaaa-4bbb-8ccc-333333333333", "idle"]]) });
  const pauses = new Map([...paused({ window: "seven_day", label: "Weekly", resumeAt: iso(5000), resetsAt: iso(4990) }, "0008"), ...paused({ resumeAt: iso(300), replies: { sent: iso(0), outcome: "failed", answered: 0, total: 1, got: [], failed: [], noAnswer: [], reason: "no send went through" } }, "0009")]);
  const step = nudger(messages);
  let shown: any;
  for (let m = 0; m <= 95; m += 1) {
    const sig = { ...signals.readSignals(w.root, GH, at(m)), plans: [plan, quiet], pauses };
    const derived = model.deriveBoard("repo", braids, GH, t3(), sig, CTX);
    sig.commit(derived.alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
    shown = derived.board;
  }
  const sentAt = new Date().toISOString();
  // As `main` kept them: a need's value is its item, an event's the time it was sent. The merges and limit event keys have no thing
  // the board derives here: a sent one is only kept.
  const need = (key: string): [string, string] => [key, key.split("|")[0] ?? ""];
  const now = message.pushesOf(shown);
  const keyOf = (re: RegExp): string => {
    const found = now.filter((x: any) => re.test(x.key));
    assert.equal(found.length, 1, `${re}: ${now.map((x: any) => x.key).join(" ")}`);
    return found[0].key;
  };
  const reset = iso(4990);
  const derived: [string, string][] = [
    need(keyOf(/^0011#\S+\|Waiting\|question\|/)),
    need(keyOf(/^0012#\S+\|In Review\|review\|/)),
    need(keyOf(/^0013#\S+\|Waiting\|question\|/)),
    need(keyOf(/^pm\/p#\S+\|Waiting\|decision\|/)),
    [`pm/q|Waiting|stalled|${keyOf(/^pm\/q\|Waiting\|stalled\|/).split("|")[3]}`, "pm/q"],
    ["long:w1|r1", sentAt],
    [`pause:codex:seven_day:${reset}:weekly`, sentAt],
    [`pause:codex:five_hour:${iso(300)}:failed`, sentAt],
    ["0001|done", "0001"],
  ];
  for (const [key] of derived) {
    assert.ok(now.some((x: any) => x.key === key), `${key} is on the board`);
  }
  const events = ["paused", "resumed", `extended:${reset}`].map((e): [string, string] => [`pause:codex:five_hour:${iso(300)}:${e}`, sentAt]);
  const p = phone("main file");
  mkdirSync(dirname(p.file), { recursive: true });
  writeFileSync(p.file, JSON.stringify({ keys: Object.fromEntries([...derived, ...events]) }));
  const first = await p.read(shown);
  // Only what `main` never pushed: the alarms of the braids here, which it kept on the board.
  const pushedBefore = new Set(derived.map(([k]) => k));
  assert.deepEqual(first.sent.sort(), now.filter((x: any) => !pushedBefore.has(x.key)).map((x: any) => x.title).sort());
  assert.ok(now.filter((x: any) => !pushedBefore.has(x.key)).every((x: any) => /: Stalled$/.test(x.title)), first.sent.join(", "));
  assert.deepEqual(first.cleared, []);
  assert.deepEqual(events.map(([k]) => k in notifierMod.readSent(p.file).keys), [true, true, true]);
});

test("the PM's merges written by main push nothing again", async () => {
  const forward = { id: "0007", title: "Seven", head: HEAD, need: { kind: "review", pr: 7, text: "", code: "q-1" } };
  const b = { repo: "repo", github: { state: "ok" }, t3: { state: "ok" }, braids: [], programmes: [{ slug: "p", title: "P", thread: PM, link: null, state: "running", section: "needs", asks: [], forwards: [forward] }], rows: [], questions: [] };
  const p = phone("main merges");
  mkdirSync(dirname(p.file), { recursive: true });
  writeFileSync(p.file, JSON.stringify({ keys: { [`merges#${PM}|0007#7@${HEAD}`]: `merges#${PM}` } }));
  assert.deepEqual(await p.read(b), NOTHING);
});

test("on a Done braid and strand the PM's question to the user pushes once, a coordinator's plain one doesn't", async () => {
  const need = (code: string, extra: object): object => ({ kind: "question", text: "Which one?", verb: "asked", since: iso(0), age: "1 min", pr: null, code, link: null, ...extra });
  const asks = (prefix: string): object[] => [need(`${prefix}-pm`, { by: "pm" }), need(`${prefix}-late`, { via: "timeout" }), need(`${prefix}-co`, {})];
  const card = { id: "0007", title: "Seven", lane: "Done", programme: "p", pr: null, coordinator: null, doneLink: null, asks: asks("a"), strands: [{ id: "0007/A", title: "A", lane: "Done", asks: asks("b") }] };
  const b = { repo: "repo", github: { state: "ok" }, t3: { state: "ok" }, braids: [card], programmes: [{ slug: "p", title: "P", thread: PM, link: null, state: "running", section: "working", asks: [], forwards: [] }], rows: [], questions: [] };
  const p = phone("done asks");
  const first = await p.read(b);
  assert.equal(first.sent.length, 4, first.sent.join(", "));
  assert.deepEqual(message.pushesOf(b).map((x: any) => x.item).sort(), ["0007#a-late", "0007#a-pm", "0007/A#b-late", "0007/A#b-pm"]);
  assert.deepEqual(await p.read(b), NOTHING);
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
  assert.deepEqual([...new Set(b.rows.map((r: any) => r.kind))].sort(), ["alarm", "limit", "pm", "t3"]);
  assert.equal(b.rows.filter((r: any) => /^Forgotten merge: PR #24 · \S/.test(r.text)).length, 1);
  assert.ok(b.withAgents.length > 0);
});

// 0205/F: a merge nobody asked for reaches the user whatever keeps the braid's other alarms quiet.
const accepted = { braid: stranded, gh: pr("passing"), extra: { lifecycle: acceptedLife } };
const snoozedQuestion = { id: "0007/B", code: "q-hush", kind: "question", text: "Which?", at: iso(-1), state: "open", thread: CO, events: [] };
const planWith = (pm: boolean, extra: readonly string[]): any[] => [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", ...(pm ? [`thread: ${PM}`] : []), "state: running", "rows:", "  - P1 | 0007 | Seven | running", ...extra, "---", ""].join("\n"))];
const withExtra = (extra: object): Scene => ({ ...accepted, extra: { ...accepted.extra, ...extra } });
const later = { at: iso(-1), until: iso(5000), by: "user", note: null };
const QUIET_MERGE_GOES_ON: Readonly<Record<string, (pm: boolean) => Scene>> = {
  "a snoozed question of another strand": () => withExtra({ requests: new Map([["0007/B", snoozedQuestion]]), open: [snoozedQuestion], snoozes: new Map([["q-hush", later]]) }),
  "a braid in the line with nothing running": (pm) => withExtra({ plans: planWith(pm, ["queue:", `  - 0007 ${iso(-60)}`]) }),
};

/** What was sent about the merge, as "minute who". */
const merges = (sent: readonly [number, string, string][]): string[] => sent.filter(([, , text]) => /PR #7 accepted/.test(text)).map(([m, thread]) => `${m} ${thread === PM ? "pm" : thread}`);

function recording(scene: () => Scene, pm: boolean) {
  const sent: [number, string, string][] = [];
  let now = 0;
  const b = live(scene, pm, world(), (_root, args, input) => {
    sent.push([now, args[2] as string, input as string]);
    return messages();
  });
  const look = (m: number): Promise<any> => {
    now = m;
    return b.look(m);
  };
  return { look, sent };
}

const mergeRows = (b: any): any[] => b.rows.filter((r: any) => r.chip === "merge");

for (const [name, sceneOf] of Object.entries(QUIET_MERGE_GOES_ON)) {
  for (const pm of [true, false]) {
    test(`an unasked merge with ${name}, ${pm ? "with" : "without"} a PM: told, a row at its time, counted and pushed once`, async () => {
      const b = recording(() => sceneOf(pm), pm);
      await b.look(0);
      let shown = await b.look(1);
      if (pm) {
        shown = await b.look(11);
        assert.deepEqual(mergeRows(shown), []);
        shown = await b.look(59);
        assert.deepEqual(mergeRows(shown), []);
        shown = await b.look(61);
      }
      if (!pm) {
        shown = await b.look(11);
      }
      await b.look(70);
      assert.deepEqual(merges(b.sent), pm ? ["11 pm"] : []);
      assert.equal(mergeRows(shown).length, 1);
      assert.equal(count(shown) - list.shownCount([...shown.questions, ...shown.rows.filter((r: any) => r.chip !== "merge")], list.NO_FILTER), 1, `counted: ${JSON.stringify(shown.rows.map((r: any) => r.text))}`);
      assert.equal(rowPushes(shown, mergeRows(shown)).length, 1);
      assert.ok(!JSON.stringify(marked(shown).waits).includes("Merge PR #7"), JSON.stringify(marked(shown)));
      assert.ok((marked(shown).broke as any[]).some((x) => x.row === mergeRows(shown)[0].name && x.red), JSON.stringify(marked(shown)));
    });
  }
}

const NOTHING_SENT: Readonly<Record<string, object>> = {
  "a snoozed programme": { snoozes: new Map([["pm/p", later]]) },
  "a hold": { pauses: paused({ reason: "hold", by: "user", thread: null, hold: { words: "wait", waitsFor: null } }) },
  "a limit pause": { pauses: paused({ by: "coordinator", resumeAt: iso(5000) }) },
};

for (const [name, quiet] of Object.entries(NOTHING_SENT)) {
  test(`an unasked merge under ${name}: nothing sent, the card keeps a quiet mark; at its end one row, one push, told once`, async () => {
    let on = true;
    const b = recording(() => (on ? withExtra(quiet) : accepted), true);
    let shown = await b.look(0);
    for (const m of [11, 70]) {
      shown = await b.look(m);
    }
    assert.deepEqual(merges(b.sent), []);
    assert.deepEqual(mergeRows(shown), []);
    const mark = (marked(shown).broke as any[]).find((x) => x.title === "Merge PR #7");
    assert.deepEqual(mark === undefined ? null : [mark.red, mark.line, mark.row], [false, null, null], JSON.stringify(marked(shown)));
    on = false;
    const keys = new Set<string>();
    for (const m of [71, 82, 95, 140]) {
      shown = await b.look(m);
      for (const push of rowPushes(shown, mergeRows(shown))) {
        keys.add(push.key);
      }
    }
    assert.equal(mergeRows(shown).length, 1);
    assert.equal(keys.size, 1);
    assert.equal(merges(b.sent).length, 1, merges(b.sent).join(", "));
  });
}

const done = { ...stranded, strands: stranded.strands.map((x: any) => ({ ...x, brief: { ...x.brief, status: "Done" } })) };
const ownPr = { status: { state: "ok" }, prs: new Map([["0007", { number: 7, url: "u/7", state: "open", checks: "passing", base: "main", branch: "braid/7", head: HEAD, failed: [] }]]) };
const ownAccepted = new Map([["0007", { id: "0007", events: [{ kind: "accepted", at: iso(-1), head: HEAD, review: "", thread: null }] }]]);
const UNDER_PAUSE: Readonly<Record<string, Scene>> = {
  "a story": { braid: lone, gh: ownPr, extra: { lifecycle: ownAccepted } },
  "a goal's final PR": { braid: done, gh: ownPr, extra: { lifecycle: ownAccepted } },
  "a strand": accepted,
};
const partial = (): Map<string, any> => paused({ resumeAt: iso(300), replies: { sent: iso(0), outcome: "partial", answered: 1, total: 2, got: [CO], failed: [], noAnswer: [{ item: "0007", thread: "w1", link: null, why: "working" }], reason: null } });
const PAUSES: Readonly<Record<string, () => Map<string, any>>> = { weekly, failed: failedPause, partial, lapsed: () => paused({ resumeAt: iso(-25) }) };

// Whatever need the card ends with, the mark of a quiet merge is on it once. Every need that can stand on top, by quiet cause, by
// item; a pause's need also with that pause as the only quiet cause. Cells that can't occur: a pause's need under a hold (a braid has
// one pause record, a hold replaces the limit pause) and under another limit pause (one record too). Cells whose need doesn't show,
// which each cell checks: a stall (the merge holds it off), failed checks (the merge stands before them; the PR reads failing), and
// a long turn and a broken wait under a hold or a limit pause (a held or paused braid raises neither).
type Item = keyof typeof UNDER_PAUSE;
const NEEDS: Readonly<Record<string, (item: Item, scene: Scene) => Scene>> = {
  none: (_i, s) => ({ ...s, who: { coordinator: "running" } }),
  "a T3 question": (i, s) => ({ ...s, who: { pending: 1, ...(i === "a strand" ? { on: "0007/A" } : i === "a goal's final PR" ? { role: "reviewer" } : {}) } }),
  "a stall": (_i, s) => s,
  "a long turn": (i, s) => ({ ...s, who: i === "a strand" ? { worker: true, on: "0007/A", turns: turnOf("w1") } : { coordinator: "running", turns: turnOf(CO) } }),
  "failed checks": (_i, s) => ({ ...s, gh: { ...s.gh, prs: new Map([...s.gh.prs].map(([k, v]: any) => [k, { ...v, checks: "failing", failed: ["verify"] }])) } }),
  "a broken wait": (_i, s) => ({ ...s, extra: { ...s.extra, waits: [{ id: "0007", code: "q-1", to: "0002", state: "open", at: iso(-5), eta: iso(0), doneWhen: "braid:0002", thread: CO, events: [], text: "w", kind: "question" }] } }),
  ...Object.fromEntries(Object.entries(PAUSES).map(([state, pauses]) => [`a ${state} pause`, (_i: Item, s: Scene) => ({ ...s, extra: { ...s.extra, pauses: pauses() } })])),
};
const isPause = (need: string): boolean => need.endsWith(" pause");
const OWN_PAUSE = "that pause alone";

/** Every need on the card and on its strands, the lines under each included. */
const needsOf = (card: any): any[] => {
  const chain = (n: any): any[] => (n == null ? [] : [n, ...chain(n.also)]);
  return [card.need, card.ownNeed, ...card.strands.map((x: any) => x.need)].flatMap(chain);
};

/** The need a cell is named after is on its card, or, where it doesn't show, isn't. */
function assertScene(need: string, cause: string, shown: any): void {
  const card = shown.braids.find((c: any) => c.id === "0007");
  const needs = needsOf(card);
  const has = (kind: string, text: RegExp = /./): boolean => needs.some((n) => n.kind === kind && text.test(n.text));
  const all = JSON.stringify(needs.map((n) => `${n.kind}: ${n.text}`));
  const paused = cause === "a hold" || cause === "a limit pause";
  if (need === "none") {
    assert.ok(has("review", /Merge PR #7/), all);
  } else if (need === "a T3 question") {
    assert.ok(has("question"), all);
  } else if (need === "a stall") {
    assert.ok(!has("stalled"), all);
  } else if (need === "failed checks") {
    assert.ok([card, ...card.strands].some((x: any) => x.pr?.checks === "failing"), "the PR reads failing");
    assert.ok(!has("checks failed"), all);
  } else if (need === "a long turn") {
    assert.equal(has("long turn"), !paused, all);
  } else if (need === "a broken wait") {
    assert.equal(has("stalled", /waiting on braid 0002/), !paused, all);
  } else {
    const [kind, text] = need === "a lapsed pause" ? ["stalled", /resume was due/] as const : ["limit", need === "a weekly pause" ? /Weekly limit/ : need === "a failed pause" ? /Pause failed/ : /Pause for codex/] as const;
    assert.ok(has(kind, text), all);
    // The pause's own sign stands beside the merge's mark.
    const signs = (marked(shown).broke as any[]).filter((x) => x.title !== "Merge PR #7");
    assert.ok(signs.some((x) => /Weekly limit|Pause failed|Pause for codex|Resume overdue|Stalled|Usage limit/.test(`${x.title} ${x.detail}`)), JSON.stringify(signs));
  }
}

for (const [need, on] of Object.entries(NEEDS)) {
  const causes: Record<string, object> = isPause(need) ? { "a snoozed programme": NOTHING_SENT["a snoozed programme"] as object, [OWN_PAUSE]: {} } : { ...NOTHING_SENT };
  for (const [cause, quiet] of Object.entries(causes)) {
    for (const item of Object.keys(UNDER_PAUSE) as Item[]) {
      test(`an unasked merge of ${item}, ${need} on top, under ${cause}: its mark once, no row`, async () => {
        const scene = on(item, UNDER_PAUSE[item] as Scene);
        const b = recording(() => ({ ...scene, extra: { ...scene.extra, ...quiet } }), true);
        let shown = await b.look(0);
        for (const m of [11, 70]) {
          shown = await b.look(m);
        }
        assertScene(need, cause, shown);
        assert.deepEqual(merges(b.sent), []);
        assert.deepEqual(mergeRows(shown), []);
        const signs = (marked(shown).broke as any[]).filter((x) => x.title === "Merge PR #7");
        assert.deepEqual(signs.map((x) => x.red), [false], JSON.stringify(marked(shown)));
      });
    }
  }
}

for (const [need, on] of Object.entries(NEEDS).filter(([n]) => !isPause(n))) {
  for (const item of Object.keys(UNDER_PAUSE) as Item[]) {
    test(`an unasked merge of ${item}, ${need} on top, with nothing quiet: its row, and no quiet mark`, async () => {
      const scene = on(item, UNDER_PAUSE[item] as Scene);
      const b = recording(() => scene, true);
      let shown = await b.look(0);
      for (const m of [11, 61, 70]) {
        shown = await b.look(m);
      }
      assert.equal(mergeRows(shown).length, 1, JSON.stringify(shown.rows.map((r: any) => r.text)));
      assert.deepEqual((marked(shown).broke as any[]).filter((x) => x.title === "Merge PR #7"), []);
    });
  }
}

for (const [name, quiet] of Object.entries(NOTHING_SENT)) {
  test(`an unasked merge pushed before ${name}: cleared while it lasts, pushed once more at its end, the PM told once`, async () => {
    let on = false;
    const b = recording(() => (on ? withExtra(quiet) : accepted), true);
    const p = phone(`merge ${name}`);
    const title = "repo 0007/A: Forgotten merge: PR #7";
    for (const m of [0, 11, 61, 62]) {
      await p.read(await b.look(m));
    }
    assert.equal(p.sent.filter((t) => t === title).length, 1);
    on = true;
    for (const m of [70, 80]) {
      await p.read(await b.look(m));
    }
    assert.deepEqual(p.cleared.filter((c) => /0007-A-merge/.test(c)), ["braid-repo-0007-A-merge"], p.cleared.join(", "));
    on = false;
    for (const m of [90, 101, 120]) {
      await p.read(await b.look(m));
    }
    assert.equal(p.sent.filter((t) => t === title).length, 2);
    assert.equal(merges(b.sent).length, 1, merges(b.sent).join(", "));
  });
}

// 0205/G: the merge counts as asked for only by a request for that merge. Every kind of request (and none) x open, snoozed and with the
// PM x story, final PR and strand x with and without a PM. Cells that can't occur: "none" has no state (one cell per item and PM), and a
// request can't be with the PM where no PM runs the braid.
const MERGE_REQUESTS: Readonly<Record<string, { readonly asks: boolean; readonly of: object }>> = {
  none: { asks: false, of: {} },
  "a review": { asks: true, of: { kind: "review", pr: 7, head: HEAD, doneWhen: "pr:7" } },
  "an action done when the PR merges": { asks: true, of: { kind: "action", doneWhen: "pr:7" } },
  "a review of another PR": { asks: false, of: { kind: "review", pr: 8, head: HEAD, doneWhen: "pr:8" } },
  "an action done when another PR merges": { asks: false, of: { kind: "action", doneWhen: "pr:8" } },
  "a question": { asks: false, of: { kind: "question" } },
  "a decision": { asks: false, of: { kind: "decision" } },
  "a plan": { asks: false, of: { kind: "plan" } },
  "an action": { asks: false, of: { kind: "action" } },
  "an FYI": { asks: false, of: { kind: "look" } },
  "an FYI done when the PR merges": { asks: false, of: { kind: "look", doneWhen: "pr:7" } },
};

const itemId = (item: Item): string => (item === "a strand" ? "0007/A" : "0007");

/** The item's accepted PR with one request of its own in that state. */
function asking(item: Item, name: string, state: "open" | "snoozed" | "with the PM"): Scene {
  const scene = UNDER_PAUSE[item] as Scene;
  if (name === "none") {
    return scene;
  }
  const r = { id: itemId(item), code: "q-tbl", text: "Which?", at: iso(-1), state: "open", thread: CO, events: [], doneWhen: "answered", ...(MERGE_REQUESTS[name] as { of: object }).of, ...(state === "with the PM" ? { to: "pm", pm: PM } : {}) };
  return { ...scene, extra: { ...scene.extra, requests: new Map([[r.id, r]]), open: [r], ...(state === "snoozed" ? { snoozes: new Map([["q-tbl", later]]) } : {}) } };
}

for (const [name, { asks }] of Object.entries(MERGE_REQUESTS)) {
  for (const state of name === "none" ? ["open"] as const : ["open", "snoozed", "with the PM"] as const) {
    for (const item of Object.keys(UNDER_PAUSE) as Item[]) {
      for (const pm of state === "with the PM" ? [true] : [true, false]) {
        test(`the merge of ${item} beside ${name}, ${state}, ${pm ? "with" : "without"} a PM: ${asks ? "asked for, no row of its own" : "asked by nobody, it reaches the user"}`, async () => {
          const b = recording(() => asking(item, name, state), pm);
          const first = await b.look(0);
          if (name !== "none") {
            const q = first.questions.find((x: any) => x.code === "q-tbl");
            const line = first.braids.find((c: any) => c.id === "0007");
            if (state === "snoozed") {
              assert.ok(q?.snoozed != null, JSON.stringify(q));
            } else if (state === "with the PM") {
              const lines = [line.pm, ...line.strands.map((x: any) => x.pm)].filter((x: any) => x != null);
              assert.ok(lines.some((x: any) => x.kind === (MERGE_REQUESTS[name] as any).of.kind), JSON.stringify(lines));
            } else {
              assert.ok(q !== undefined && q.snoozed === null, JSON.stringify(first.questions));
            }
          }
          let shown = await b.look(1);
          for (const m of [11, 59]) {
            shown = await b.look(m);
            if (pm) {
              assert.deepEqual(mergeRows(shown), []);
            }
          }
          for (const m of [61, 70]) {
            shown = await b.look(m);
          }
          const rows = mergeRows(shown);
          assert.equal(rows.length, asks ? 0 : 1, JSON.stringify(shown.rows.map((r: any) => r.text)));
          assert.deepEqual(merges(b.sent), asks || !pm ? [] : ["11 pm"]);
          assert.equal(count(shown) - list.shownCount([...shown.questions, ...shown.rows.filter((r: any) => r.chip !== "merge")], list.NO_FILTER), asks ? 0 : 1);
          const signs = marked(shown) as any;
          assert.deepEqual(signs.broke.filter((x: any) => x.title === "Merge PR #7"), []);
          if (asks) {
            assert.ok(state !== "snoozed" || signs.waits === null, JSON.stringify(signs.waits));
          } else {
            assert.ok(signs.waits?.codes.includes(rows[0].code) !== true, JSON.stringify(signs.waits));
            assert.ok(signs.broke.some((x: any) => x.row === rows[0].name && x.red), JSON.stringify(signs));
          }
        });
      }
    }
  }
}

for (const [name, quiet] of Object.entries(NOTHING_SENT)) {
  for (const item of Object.keys(UNDER_PAUSE) as Item[]) {
    test(`an unasked merge of ${item} with its own question snoozed, under ${name}: the quiet mark, nothing sent`, async () => {
      const scene = asking(item, "a question", "snoozed");
      // A snoozed programme's entry goes beside the question's own.
      const extra = { ...scene.extra, ...quiet, snoozes: new Map([["q-tbl", later], ...((quiet as { snoozes?: Map<string, unknown> }).snoozes ?? [])]) };
      const b = recording(() => ({ ...scene, extra }), true);
      let shown = await b.look(0);
      for (const m of [11, 70]) {
        shown = await b.look(m);
      }
      assert.deepEqual(merges(b.sent), []);
      assert.deepEqual(mergeRows(shown), []);
      assert.deepEqual((marked(shown).broke as any[]).filter((x) => x.title === "Merge PR #7").map((x) => x.red), [false], JSON.stringify(marked(shown)));
    });
  }
}

test("failing checks of an accepted PR beside a snoozed question of its item: the merge's row and mark show it", async () => {
  const scene = asking("a strand", "a question", "snoozed");
  const b = recording(() => ({ ...scene, gh: pr("failing") }), true);
  let shown = await b.look(0);
  for (const m of [11, 61, 70]) {
    shown = await b.look(m);
  }
  const card = shown.braids.find((c: any) => c.id === "0007");
  assert.equal(mergeRows(shown).length, 1);
  assert.ok((marked(shown).broke as any[]).some((x) => x.row === mergeRows(shown)[0].name && x.red), JSON.stringify(marked(shown)));
  assert.ok(!needsOf(card).some((n) => n.kind === "checks failed"), JSON.stringify(needsOf(card)));
});

test("failed checks a timed wait expects: no row, no count, no push and no mark", async () => {
  const b = live(() => ({ braid: stranded, gh: pr("failing") }), true);
  const Rec: any = await load("../../dist/braids/requests.js");
  await b.look(0);
  Rec.openRequest(b.w.root, { id: "0007/A", kind: "question", text: "PRs 8 and 9 merge first", at: iso(1), thread: CO, to: "self", doneWhen: `time:${iso(500)}` });
  for (const m of [11, 21, 41, 90]) {
    const shown = await b.look(m);
    assert.deepEqual(itemRows(shown), []);
    assert.equal(count(shown), 0);
    assert.deepEqual(rowPushes(shown), []);
    assert.deepEqual(marked(shown).broke, []);
  }
});

// 0227: a merge put off on purpose shows nowhere while its wait is open; the fault starts when the wait ends.
const openWait = (id: string, to: string, doneWhen: string, eta: string | null): any => ({ id, code: "q-off", to, state: "open", at: iso(19), eta, doneWhen, thread: CO, events: [], text: "until the nightly run is green", kind: "question" });
const PLANNED: Readonly<Record<string, { readonly wait: () => any; readonly pms: readonly boolean[] }>> = {
  "a timed wait on the item": { wait: () => openWait("0007/A", "self", `time:${iso(300)}`, null), pms: [true, false] },
  "a timed wait on its braid": { wait: () => openWait("0007", "self", `time:${iso(300)}`, null), pms: [true, false] },
  // Without a PM the test's T3 knows no thread that braid 0002's wait could go to, so that wait is broken there.
  "a wait on another braid": { wait: () => openWait("0007/A", "0002", "braid:0002", iso(500)), pms: [true] },
};

for (const [name, { wait, pms }] of Object.entries(PLANNED)) {
  for (const pm of pms) {
    test(`a merge put off by ${name}, ${pm ? "with" : "without"} a PM: nothing while the wait is open, then told and shown afresh`, async () => {
      let waiting = false;
      const b = recording(() => (waiting ? withExtra({ waits: [wait()] }) : accepted), pm);
      await b.look(0);
      await b.look(11);
      assert.deepEqual(merges(b.sent), pm ? ["11 pm"] : []);
      waiting = true;
      for (const m of [20, 70, 200, 299]) {
        const shown = await b.look(m);
        assert.deepEqual(mergeRows(shown), [], `a row at ${m}`);
        assert.deepEqual(rowPushes(shown, mergeRows(shown)), []);
        assert.ok(!message.pushesOf(shown).some((p: any) => /PR #7/.test(p.title)), `a push at ${m}`);
        assert.doesNotMatch(JSON.stringify(marked(shown)), /PR #7/);
        assert.deepEqual(needsOf(shown.braids.find((c: any) => c.id === "0007")).filter((n) => /PR #7/.test(n.text)), []);
        assert.deepEqual(shown.withAgents.filter((r: any) => /PR #7/.test(r.text)), []);
      }
      // A timed wait ends by its time; a wait on a braid by being met.
      waiting = name !== "a wait on another braid";
      for (const m of [300, 309]) {
        assert.deepEqual(mergeRows(await b.look(m)), []);
      }
      assert.deepEqual(merges(b.sent), pm ? ["11 pm"] : [], "nothing sent anew yet");
      if (pm) {
        await b.look(311);
        assert.deepEqual(merges(b.sent), ["11 pm", "311 pm"]);
        assert.deepEqual(mergeRows(await b.look(359)), []);
      }
      const after = await b.look(pm ? 361 : 311);
      assert.equal(mergeRows(after).length, 1, JSON.stringify(after.rows.map((r: any) => r.text)));
      assert.match(mergeRows(after)[0].detail, /^Accepted \S.*, nobody asked for its merge\. .*Nobody acted\.$|^Accepted \S.*, nobody asked for its merge\. No agent could be told\.$/);
    });
  }
}

const BROKEN: Readonly<Record<string, () => any>> = {
  "past its estimate": () => openWait("0007/A", "0002", "braid:0002", iso(0)),
  "a timed wait whose time passed": () => openWait("0007/A", "self", `time:${iso(0)}`, null),
};
for (const [name, wait] of Object.entries(BROKEN)) {
  test(`a wait ${name} doesn't hide the merge`, async () => {
    const b = recording(() => withExtra({ waits: [wait()] }), true);
    await b.look(0);
    await b.look(11);
    assert.deepEqual(merges(b.sent), ["11 pm"]);
    assert.equal(mergeRows(await b.look(61)).length, 1);
  });
}

test("a forgotten merge is a row of Something broke: its words and buttons, no question by Kind or Asked by, and Leave it works", async () => {
  const b = live(() => accepted, true);
  await b.look(0);
  await b.look(11);
  const shown = await b.look(61);
  const [row] = mergeRows(shown);
  assert.deepEqual([row.kind, row.act, row.chip, row.text, row.leave], ["alarm", "broke", "merge", `Forgotten merge: PR #7 · ${shown.braids.find((c: any) => c.id === "0007").strands[0].title}`, ["0007/A merge left"]]);
  assert.equal(row.pr.number, 7);
  assert.match(row.detail, /^Accepted [^,]+, nobody asked for its merge\. PM told [^.]+\. Nobody acted\.$/);
  assert.deepEqual(list.filterQuestions(shown.rows, { ...list.NO_FILTER, kinds: ["merge"] }), []);
  assert.deepEqual(list.filterQuestions(shown.rows, { ...list.NO_FILTER, askers: ["pm", "coordinator"] }), []);
  const left = await (async () => {
    const file = join(b.w.root, ".braid", "broke.json");
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), [row.leave[0]]: iso(62) }));
    return b.look(63);
  })();
  assert.deepEqual(mergeRows(left), []);
  assert.ok(!message.pushesOf(left).some((p: any) => p.key === row.push.key));
  assert.deepEqual((marked(left).broke as any[]).filter((x) => /PR #7/.test(x.title)).map((x) => [x.red, /^you left it/.test(x.line)]), [[false, true]]);
});
