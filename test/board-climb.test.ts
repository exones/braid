// 0205/B: an alarm goes first to the agent that can act on it. A fault is told to the coordinator at 10 minutes, to the PM at 20 and
// is the user's at 40, each once (src/board/climb.ts, nudge.ts); a gone or unreachable agent is skipped; a fault that ends starts anew;
// a restart repeats nothing; a strand blocked by a request isn't idle; a held, paused, snoozed or queued braid is told nothing.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rec: any = await load("../../dist/braids/requests.js");
const { nudger }: any = await load("../../dist/board/nudge.js");
const { noticeGate }: any = await load("../../dist/board/notices.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const programme: any = await load("../../dist/board/programme.js");
const demo: any = await load("../../dist/board/demo.js");
const { planOf }: any = await load("../../dist/board/plans.js");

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
/** 0007 with its first strand Working, the others not started. */
const stranded = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: base.strands.map((s: any, i: number) => ({ ...s, brief: { ...s.brief, status: i === 0 ? "Working" : "To Do" } })) };
const pr = (checks: string) => ({ status: { state: "ok" }, prs: new Map([["0007/A", { number: 7, url: "u/7", state: "open", checks, base: "main", branch: "braid/7", head: HEAD, failed: ["verify"] }]]) });
const plans = (): any[] => [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0007 | Seven | running", "---", ""].join("\n"))];

interface Who {
  coordinator?: "idle" | "running" | "none";
  pm?: "idle" | "none" | "archived";
  model?: string;
  worker?: boolean;
  turns?: Map<string, unknown>;
  /** Other braids with an idle coordinator. */
  others?: string[];
}
const t3Of = (o: Who = {}): any => {
  const co = o.coordinator ?? "idle";
  const pm = o.pm ?? "idle";
  const c = { id: CO, link: null, provider: "claude", model: o.model ?? "right" };
  return {
    status: { state: "ok" },
    threads: new Map<string, unknown[]>(o.worker === true ? [["0007", [{ id: "w1", role: "worker", pending: 0, link: null, provider: null }]]] : []),
    coordinators: new Map(co === "running" ? [["0007", c]] : []),
    idleCoordinators: new Map([...(co === "idle" ? [["0007", c] as const] : []), ...(o.others ?? []).map((n) => [n, { ...c, id: `c-${n}` }] as const)]),
    states: new Map<string, string>([...(co === "none" ? [] : [[CO, co] as [string, string]]), ...(pm === "none" ? [] : [[PM, pm] as [string, string]])]),
    links: new Map(),
    ...(o.turns === undefined ? {} : { turns: o.turns }),
  };
};

interface Scenario {
  braid: any;
  t3?: Who;
  gh?: any;
  extra?: object;
}

function sender(refuse = false) {
  const sent: { thread: string; text: string }[] = [];
  const t3 = (_root: string, args: readonly string[], input?: string) => {
    if (refuse) {
      return Promise.resolve({ status: 1, stdout: "", stderr: "t3 is not running" });
    }
    sent.push({ thread: args[2] as string, text: input as string });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  return { t3, sent };
}

/** One board's refreshes of a scenario: what was sent at which minute, and the card as last read. */
function board(sc: () => Scenario, o: { pm: boolean; refuse?: boolean; w?: { root: string } } = { pm: true }) {
  const w = o.w ?? world();
  const s = sender(o.refuse);
  const step = nudger(s.t3);
  const log: [number, string][] = [];
  const texts: string[] = [];
  const run = async (m: number): Promise<any> => {
    const { braid, t3: who, gh = GH, extra = {} } = sc();
    const sig = { ...signals.readSignals(w.root, gh, at(m)), ...(o.pm ? { plans: plans() } : {}), ...extra };
    const card = model.toCard(braid, gh, t3Of({ ...who, ...(o.pm ? {} : { pm: "none" }) }), sig, CTX);
    sig.commit(card.alarms);
    const before = s.sent.length;
    await step({ root: w.root, good: { sig } }, at(m), () => {});
    for (const x of s.sent.slice(before)) {
      log.push([m, x.thread === CO ? "coordinator" : x.thread === PM ? "pm" : x.thread]);
      texts.push(x.text);
    }
    return card;
  };
  return { w, run, log, texts };
}

const through = async (b: ReturnType<typeof board>, minutes: readonly number[]): Promise<any> => {
  let card: any;
  for (const m of minutes) {
    card = await b.run(m);
  }
  return card;
};

const paused = (extra: object): Map<string, unknown> => new Map([["0007", { braid: "0007", reason: "limit", by: "coordinator", thread: CO, provider: "codex", window: "five_hour", label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, at: iso(0), ...extra }]]);
const acceptedLife = new Map([["0007/A", { id: "0007/A", events: [{ kind: "accepted", at: iso(-1), head: HEAD, review: "", thread: null }] }]]);

/** The alarms of the brief's table: the scenario, and who is told at which of the minutes 9, 11, 21 and 41, with and without a PM. */
const ALARMS: readonly { name: string; sc: Scenario; withPm: string[]; without: string[]; text: RegExp }[] = [
  { name: "failed checks", sc: { braid: stranded, gh: pr("failing") }, withPm: ["11 coordinator", "21 pm"], without: ["11 coordinator"], text: /0007\/A checks failed on its PR \(verify\)/ },
  { name: "a stall", sc: { braid: lone }, withPm: ["11 coordinator", "21 pm"], without: ["11 coordinator"], text: /0007 looks idle/ },
  { name: "an overdue resume", sc: { braid: lone, extra: { pauses: paused({ resumeAt: iso(-25) }) } }, withPm: ["11 coordinator", "21 pm"], without: ["11 coordinator"], text: /nobody resumed it/ },
  { name: "a broken wait", sc: { braid: lone, extra: { waits: [{ id: "0007", code: "q-1", to: "0002", state: "open", at: iso(-5), eta: iso(0), doneWhen: "braid:0002", thread: CO, events: [], text: "w", kind: "question" }] } }, withPm: ["11 coordinator", "21 pm"], without: ["11 coordinator"], text: /waits on braid 0002/ },
  { name: "an unreadable brief", sc: { braid: { ...lone, unreadable: { file: "brief.md", reason: "line 2" } } }, withPm: ["11 coordinator", "21 pm"], without: ["11 coordinator"], text: /brief that can't be read \(brief\.md: line 2\)/ },
  { name: "a coordinator on another model", sc: { braid: lone, t3: { coordinator: "running", model: "wrong" } }, withPm: ["11 pm"], without: [], text: /runs on the wrong model/ },
  { name: "an accepted PR with no request", sc: { braid: stranded, gh: pr("passing"), extra: { lifecycle: acceptedLife } }, withPm: ["11 pm"], without: [], text: /PR #7 accepted and no request/ },
  { name: "a pause that failed", sc: { braid: lone, extra: { pauses: paused({ by: "board", resumeAt: iso(300), replies: { sent: iso(0), outcome: "failed", answered: 0, total: 1, got: [], failed: [], noAnswer: [], reason: "no send went through" } }) } }, withPm: [], without: [], text: /usage pause that failed/ },
];

for (const alarm of ALARMS) {
  for (const pm of [true, false]) {
    test(`${alarm.name}, ${pm ? "with" : "without"} a PM: each agent hears once, at its time`, async () => {
      const b = board(() => alarm.sc, { pm });
      const card = await through(b, [0, 9]);
      assert.equal(b.log.length, 0, "not before ten minutes");
      // The row's alarm is the one raised, also where no agent is sent anything.
      assert.ok(card.alarms.some((a: any) => a.holds === true && a.fault !== undefined && alarm.text.test(`${a.fault.who} ${a.fault.wrong}`)), "no alarm with this row's text");
      await through(b, [11, 21, 41, 51]);
      assert.deepEqual(b.log.map(([m, who]) => `${m} ${who}`), pm ? alarm.withPm : alarm.without);
      for (const text of b.texts) {
        assert.match(text, alarm.text);
        assert.match(text, /since .*\. .* Next: .*hears it at |since .*\. .*Next: the user has it now\./s);
      }
    });
  }
}

test("a long turn keeps its first hour, then the PM and the user follow; the coordinator's own starts at the PM", async () => {
  const turns = (id: string) => new Map([[id, { run: "r1", startedAt: iso(0), pending: 0, link: null }]]);
  const worker = board(() => ({ braid: lone, t3: { worker: true, turns: turns("w1") } }));
  await through(worker, [0, 59]);
  assert.equal(worker.log.length, 0);
  const card = await through(worker, [61, 71, 91, 101]);
  assert.deepEqual(worker.log.map(([m, who]) => `${m} ${who}`), ["61 coordinator", "71 pm"]);
  assert.match(worker.texts[0] ?? "", /braid long 0007 <duration> "<what>" --thread w1/);
  assert.match(card.need.told, /^Long turn 1 h 41 min ago · the coordinator was told at .* · the PM was told at .* · came to you at /);
  const own = board(() => ({ braid: lone, t3: { coordinator: "running", turns: turns(CO) } }));
  await through(own, [0, 59, 61, 71, 91]);
  assert.deepEqual(own.log.map(([m, who]) => `${m} ${who}`), ["61 pm"]);
  const alone = board(() => ({ braid: lone, t3: { worker: true, turns: turns("w1") } }), { pm: false });
  await through(alone, [0, 61, 91]);
  assert.deepEqual(alone.log.map(([, who]) => who), ["coordinator"]);
});

test("the card says who was told and when it comes to the user", async () => {
  const b = board(() => ({ braid: stranded, gh: pr("failing") }));
  const card = await through(b, [0, 11, 21, 25]);
  const hhmm = (m: number): string => at(m).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  assert.equal(card.strands[0].need.told, `Checks failed 25 min ago · the coordinator was told at ${hhmm(11)} · the PM was told at ${hhmm(21)} · comes to you at ${hhmm(41)}`);
});

test("a gone coordinator: the PM hears it at once; a gone PM: the user; both gone: nobody is told and the card says so", async () => {
  const noCoordinator = board(() => ({ braid: stranded, gh: pr("failing"), t3: { coordinator: "none" } }));
  await through(noCoordinator, [0, 11, 21, 41]);
  assert.deepEqual(noCoordinator.log.map(([m, who]) => `${m} ${who}`), ["11 pm"]);
  const noPm = board(() => ({ braid: stranded, gh: pr("failing"), t3: { pm: "archived" } }));
  const card = await through(noPm, [0, 11, 21, 25]);
  assert.deepEqual(noPm.log.map(([, who]) => who), ["coordinator"]);
  assert.match(card.strands[0].need.told, /· came to you at /);
  const nobody = board(() => ({ braid: stranded, gh: pr("failing"), t3: { coordinator: "none", pm: "none" } }));
  const none = await through(nobody, [0, 11]);
  assert.equal(nobody.log.length, 0);
  assert.match(none.strands[0].need.told, /^Checks failed 11 min ago · came to you at /);
});

test("a send that fails twice hands the alarm to the next in line", async () => {
  const w = world();
  const calls: string[] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    calls.push(args[2] as string);
    return Promise.resolve(args[2] === CO ? { status: 1, stdout: "", stderr: "t3 is not running" } : { status: 0, stdout: "", stderr: "" });
  };
  const step = nudger(t3);
  for (const m of [0, 11, 12, 13, 14]) {
    const sig = { ...signals.readSignals(w.root, pr("failing"), at(m)), plans: plans() };
    const card = model.toCard(stranded, pr("failing"), t3Of(), sig, CTX);
    sig.commit(card.alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
  }
  assert.deepEqual(calls, [CO, CO, PM]);
});

test("a thread T3 says doesn't exist is skipped after one send", async () => {
  const w = world();
  const calls: string[] = [];
  const step = nudger((_root: string, args: readonly string[]) => {
    calls.push(args[2] as string);
    return Promise.resolve(args[2] === CO ? { status: 1, stdout: "", stderr: `Thread ${CO} was not found` } : { status: 0, stdout: "", stderr: "" });
  });
  for (const m of [0, 11, 12]) {
    const sig = { ...signals.readSignals(w.root, pr("failing"), at(m)), plans: plans() };
    sig.commit(model.toCard(stranded, pr("failing"), t3Of(), sig, CTX).alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
  }
  assert.deepEqual(calls, [CO, PM]);
});

test("T3 refusing every send: the user is reached without a message", async () => {
  const b = board(() => ({ braid: stranded, gh: pr("failing") }), { pm: true, refuse: true });
  const card = await through(b, [0, 11, 12, 22, 23, 45]);
  assert.equal(b.log.length, 0);
  assert.match(card.strands[0].need.told, /· came to you at /);
});

for (const [step, ends] of [["the coordinator was told", [11]], ["the PM was told", [11, 21]], ["it came to the user", [11, 21, 41]]] as const) {
  test(`a fault that ends after ${step} stops the climb; the next one starts from the beginning`, async () => {
    let failing = true;
    const b = board(() => ({ braid: stranded, gh: pr(failing ? "failing" : "pending") }));
    await through(b, [0, ...ends]);
    const told = b.log.length;
    failing = false;
    await through(b, [50, 60, 90]);
    assert.equal(b.log.length, told, "nothing more once it ended");
    failing = true;
    await through(b, [100, 109]);
    assert.equal(b.log.length, told, "not before ten minutes again");
    await through(b, [111, 121]);
    assert.deepEqual(b.log.slice(told).map(([m, who]) => `${m} ${who}`), ["111 coordinator", "121 pm"]);
  });
}

test("a board stopped right after the send repeats nothing", async () => {
  const w = world();
  const sent: string[] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    sent.push(args[2] as string);
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  const look = async (m: number): Promise<void> => {
    const gate = noticeGate(t3, { flushAfterMs: 0 });
    const sig = { ...signals.readSignals(w.root, pr("failing"), at(m)), plans: plans() };
    sig.commit(model.toCard(stranded, pr("failing"), t3Of(), sig, CTX).alarms);
    // A new board each time: the only memory is the file.
    await nudger(gate.run)({ root: w.root, good: { sig } }, at(m), () => {});
    await gate.flush(at(m));
  };
  await look(0);
  await look(11);
  await look(12);
  await look(13);
  assert.deepEqual(sent, [CO]);
});

test("a broke.json written by today's main loads: nobody is told yet for failed checks, a stall keeps its marks", async () => {
  const w = world();
  const file = join(w.root, ".braid", "broke.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ "0007/A checks failed": iso(-30), "0007 stalled": iso(-30), "0007 stalled nudged": iso(-20), "0007 stalled escalated": iso(-10) }));
  const checks = board(() => ({ braid: stranded, gh: pr("failing") }), { pm: true, w });
  await checks.run(0);
  assert.deepEqual(checks.log.map(([, who]) => who), ["coordinator"]);
  const stall = board(() => ({ braid: lone }), { pm: true, w });
  await through(stall, [1, 2]);
  assert.equal(stall.log.length, 0, "already nudged and escalated");
  assert.equal(JSON.parse(readFileSync(file, "utf8"))["0007 stalled nudged"], iso(-20));
});

test("a key written to broke.json during a refresh is still there after it", () => {
  const w = world();
  const sig = signals.readSignals(w.root, pr("failing"), at(0));
  signals.writeBroke(w.root, "valve abc", "kept");
  sig.commit(model.toCard(stranded, pr("failing"), t3Of(), sig, CTX).alarms);
  const file = JSON.parse(readFileSync(join(w.root, ".braid", "broke.json"), "utf8"));
  assert.equal(file["valve abc"], "kept");
  assert.equal(file["0007/A checks failed"], iso(0));
});

test("a strand blocked by an open request on its braid is not idle: no stall on the card, no message, no climb", async () => {
  const w = world();
  const working = { ...stranded, strands: stranded.strands.map((s: any) => (s.letter === "A" ? s : { ...s, brief: { ...s.brief, dependencies: ["0007/A"] } })) };
  Rec.openRequest(w.root, { id: "0007", kind: "question", text: "Which one?", at: iso(0), thread: CO, doneWhen: `time:${iso(500)}` });
  const b = board(() => ({ braid: working }), { pm: true, w });
  const card = await through(b, [0, 11, 21, 41]);
  assert.equal(card.strands[0].reason, null);
  assert.notEqual(card.strands[0].need?.kind, "stalled");
  assert.equal(b.log.length, 0);
});

test("five faults under one PM at once come as one message", async () => {
  const five = { ...stranded, strands: [...stranded.strands, { ...stranded.strands[0], letter: "D", brief: { ...stranded.strands[0].brief, id: "0007/D" } }].map((s: any) => ({ ...s, brief: { ...s.brief, status: "Working", dependencies: [] } })) };
  const gh = { status: { state: "ok" }, prs: new Map(five.strands.map((s: any, i: number) => [`0007/${s.letter}`, { number: 10 + i, url: "u", state: "open", checks: "failing", base: "main", branch: "b", head: HEAD }])) };
  assert.ok(five.strands.length >= 5);
  const b = board(() => ({ braid: five, gh, t3: { coordinator: "none" } }));
  await through(b, [0, 11]);
  assert.deepEqual(b.log, [[11, "pm"]]);
  assert.equal((b.texts[0]?.match(/checks failed on its PR/g) ?? []).length, five.strands.length);
});

test("a programme's stall keeps its PM's failed turn while T3 can't be read, so the PM isn't told twice", async () => {
  const w = world();
  const s = sender();
  const step = nudger(s.t3);
  const read = plans()[0];
  const card = { id: "0007", title: "x", lane: "In Progress", running: false, activity: null, pause: null, pm: null, need: null, pmAsk: null, asks: [], strands: [] };
  const look = async (m: number, t3: any): Promise<void> => {
    const sig = signals.readSignals(w.root, GH, at(m));
    const alarms: unknown[] = [];
    programme.toProgrammes("repo", [read], [card], t3, sig, GH, alarms);
    sig.commit(alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
  };
  const pm = (state: string) => ({ status: { state: "ok" }, threads: new Map(), states: new Map([[PM, state]]), links: new Map() });
  await look(0, pm("failed"));
  await look(11, pm("failed"));
  assert.equal(s.sent.length, 1);
  await look(12, { status: { state: "unavailable", reason: "x" }, threads: new Map() });
  await look(13, pm("failed"));
  await look(30, pm("failed"));
  assert.equal(s.sent.length, 1);
});

const hold = (extra: object = {}): Map<string, unknown> => paused({ reason: "hold", by: "user", thread: null, hold: { words: "wait", waitsFor: null }, ...extra });
const snooze = (): Map<string, unknown> => new Map([["pm/p", { at: iso(-30), until: iso(5000), by: "user", note: null }]]);

/** A condition under which a braid's alarms send nothing, laid over a scenario. */
type Lay = (sc: Scenario) => Scenario;
const over = (sc: Scenario, extra: object): Scenario => ({ ...sc, extra: { ...sc.extra, ...extra } });
const question = { id: "0007", code: "q-hush", kind: "question", text: "Which?", at: iso(-1), state: "open", thread: CO, events: [] };
const queuedPlans = (): any[] => [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0007 | Seven | running", "queue:", `  - 0007 ${iso(-60)}`, "---", ""].join("\n"))];

const CONDITIONS: Readonly<Record<string, Lay>> = {
  held: (sc) => over(sc, { pauses: hold() }),
  // The overdue resume and the failed pause are a limit pause's own: theirs stays on the record.
  "a limit pause": (sc) => (sc.extra !== undefined && "pauses" in sc.extra ? sc : over(sc, { pauses: paused({ resumeAt: iso(5000) }) })),
  "a snoozed question": (sc) => over(sc, { requests: new Map([["0007", question]]), open: [question], snoozes: new Map([[question.code, { at: iso(-1), until: iso(5000), by: "user", note: null }]]) }),
  "a snoozed programme": (sc) => over(sc, { snoozes: snooze() }),
  queued: (sc) => over(sc, { plans: queuedPlans() }),
  "not started": (sc) => ({ ...sc, braid: { ...sc.braid, brief: { ...sc.braid.brief, status: "Planned" } } }),
};

const turnOf = (id: string): Map<string, unknown> => new Map([[id, { run: "r1", startedAt: iso(0), pending: 0, link: null }]]);
/** A strand-less wait whose addressee has no coordinator and no PM. */
const goneWait = { id: "0007", code: "q-2", to: "0002", state: "open", at: iso(-5), eta: null, doneWhen: "braid:0002", thread: CO, events: [], text: "w", kind: "question" };
/** Every strand not started: the braid's own stall is the coordinator's. */
const between = { ...stranded, strands: stranded.strands.map((s: any) => ({ ...s, brief: { ...s.brief, status: "To Do" } })) };

/**
 * Every alarm of the braid's table. `first`: the minute its first agent hears. `sent`: the conditions under which it is meant to be
 * sent, each with why.
 */
const TABLE: readonly { name: string; sc: Scenario; first?: number; owed?: boolean; sent?: Readonly<Record<string, string>> }[] = [
  ...ALARMS.map((a) => ({
    name: a.name,
    sc: a.sc,
    ...(a.name === "a pause that failed" ? { owed: true, sent: { "a limit pause": "it is the pause's own" } } : {}),
    ...(a.name === "an overdue resume" ? { sent: { "a limit pause": "it is the pause's own" } } : {}),
    ...(a.name === "a coordinator on another model" ? { sent: { queued: "its coordinator runs: the braid is active" } } : {}),
    ...(a.name === "an unreadable brief" ? { sent: { "not started": "a brief that can't be read says no status" } } : {}),
    // 0205/F: only the merge goes on while a question is snoozed or the braid isn't active.
    ...(a.name === "an accepted PR with no request" ? { sent: { "a snoozed question": "a merge goes on", queued: "a merge goes on", "not started": "a merge goes on" } } : {}),
  })),
  { name: "the braid's own stall", sc: { braid: between } },
  // A PM alive would be reminded instead, so the wait is broken only with its thread gone; the programme stays, to be snoozed.
  { name: "a wait whose addressee is gone", sc: { braid: lone, t3: { pm: "none" }, extra: { waits: [goneWait] } } },
  { name: "a worker's long turn", sc: { braid: lone, t3: { worker: true, turns: turnOf("w1") } }, first: 61, sent: { queued: "its turn runs: the braid is active", "not started": "its turn runs: the braid is active" } },
  { name: "a coordinator's long turn", sc: { braid: lone, t3: { coordinator: "running", turns: turnOf(CO) } }, first: 61, sent: { queued: "its turn runs: the braid is active", "not started": "its turn runs: the braid is active" } },
];

for (const row of TABLE) {
  for (const [condition, lay] of Object.entries(CONDITIONS)) {
    const meant = row.sent?.[condition];
    test(`${row.name} × ${condition}: ${meant === undefined ? "nobody is told while it lasts, and nobody twice" : `sent, since ${meant}`}`, async () => {
      const first = row.first ?? 11;
      const start = (sc: () => Scenario): ReturnType<typeof board> => {
        const w = world();
        if (row.owed === true) {
          signals.writeBroke(w.root, "0007 pause owed", new Date(0).toISOString());
        }
        return board(sc, { pm: true, w });
      };
      // Without the condition the alarm is sent: a row that never sends would prove nothing.
      const control = start(() => row.sc);
      await through(control, [0, first, first + 12]);
      assert.ok(control.log.length > 0, "sent with no condition");
      // The condition comes after the first agent was told, and from the start.
      for (const [from, to] of [[first + 4, first + 90], [0, first + 90]] as const) {
        let on = false;
        const b = start(() => (on ? lay(row.sc) : row.sc));
        const at_ = async (minutes: readonly number[], lasting: boolean): Promise<void> => {
          on = lasting;
          await through(b, minutes);
        };
        if (from > 0) {
          await at_([0, first], false);
        }
        const before = b.log.length;
        await at_([from, from + 1, from + 12, from + 25, to], true);
        const during = b.log.length - before;
        if (meant === undefined) {
          assert.equal(during, 0, `told while it lasts, from ${from}: ${b.log.join(" ")}`);
        } else if (from === 0) {
          assert.ok(during > 0, "sent while it lasts");
        }
        await at_([to + 1, to + 5, to + 12, to + 23, to + 45, to + 90], false);
        const told = b.log.map(([, who]) => who);
        assert.equal(new Set(told).size, told.length, `each agent once: ${b.log.join(" ")}`);
      }
    });
  }
}

test("a gone wait whose addressee is paused, beside a live one, keeps its clock and is told once", async () => {
  const waits = [goneWait, { ...goneWait, code: "q-3", to: "0001" }];
  let held = false;
  const b = board(() => ({ braid: lone, t3: { others: ["0001"] }, extra: { waits, ...(held ? { pauses: new Map([["0002", { braid: "0002", reason: "limit", by: "coordinator", thread: "x", provider: "codex", window: "five_hour", label: null, usedPercent: null, resetsAt: null, resumeAt: iso(5000), task: null, at: iso(0) }]]) } : {}) } }), { pm: false });
  await through(b, [0, 11]);
  held = true;
  await through(b, [15, 30]);
  held = false;
  await through(b, [31, 42, 60]);
  assert.deepEqual(b.log.map(([m, who]) => `${m} ${who}`), ["11 coordinator"]);
});

test("a refresh while the board's pause message is being sent tells nothing beside it; one that failed or had nobody to go to is told", async () => {
  const sc = ALARMS.find((a) => a.name === "a pause that failed")?.sc as Scenario;
  const sending = world();
  signals.writeBroke(sending.root, "0007 pause owed", iso(11));
  const during = board(() => sc, { pm: true, w: sending });
  await through(during, [0, 11, 12]);
  assert.equal(during.log.length, 0);
  signals.writeBroke(sending.root, "0007 pause told pm", iso(12));
  await through(during, [21, 31, 41]);
  assert.equal(during.log.length, 0);
  const failed = world();
  signals.writeBroke(failed.root, "0007 pause owed", new Date(0).toISOString());
  const after = board(() => sc, { pm: false, w: failed });
  await through(after, [0, 11]);
  assert.deepEqual(after.log.map(([, who]) => who), ["coordinator"]);
});

/** A goal in wrap-up: every strand Done, the final PR open, the coordinator running. */
const wrapping = { ...stranded, strands: stranded.strands.map((s: any) => ({ ...s, brief: { ...s.brief, status: "Done" } })) };
const finalPr = (checks: string) => ({ status: { state: "ok" }, prs: new Map([["0007", { number: 9, url: "u/9", state: "open", checks, base: "main", branch: "braid/7", head: HEAD, failed: ["verify"] }]]) });

test("wrap-up: the running coordinator hears its final PR's failed checks first", async () => {
  const b = board(() => ({ braid: wrapping, gh: finalPr("failing"), t3: { coordinator: "running" } }));
  await through(b, [0, 11]);
  assert.deepEqual(b.log.map(([m, who]) => `${m} ${who}`), ["11 coordinator"]);
});

test("wrap-up: a running coordinator isn't idle with green checks", async () => {
  const b = board(() => ({ braid: wrapping, gh: finalPr("passing"), t3: { coordinator: "running" } }));
  await through(b, [0, 11, 21, 41]);
  assert.equal(b.log.length, 0);
});

test("two reviewers over the hour are each told of, in one message, and their keys go when the turns end", async () => {
  const w = world();
  const turns = new Map<string, unknown>([["r1", { run: "a", startedAt: iso(0), pending: 0, link: null }], ["r2", { run: "b", startedAt: iso(0), pending: 0, link: null }]]);
  const s = sender();
  const step = nudger(s.t3);
  const t3 = { ...t3Of(), threads: new Map([["0007", ["r1", "r2"].map((id) => ({ id, role: "reviewer", pending: 0, link: null, provider: null }))]]), turns };
  const look = async (m: number, live: any): Promise<any> => {
    const sig = { ...signals.readSignals(w.root, GH, at(m)), plans: plans() };
    const read = model.deriveBoard("repo", [lone], GH, live, sig, CTX);
    sig.commit(read.alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
    return read;
  };
  await look(0, t3);
  await look(61, t3);
  assert.equal(s.sent.length, 1);
  assert.match(s.sent[0]?.text ?? "", /--thread r1\..*--thread r2\./s);
  const file = (): string[] => Object.keys(signals.readBrokeNow(w.root)).filter((k) => / long( |$)/.test(k));
  assert.equal(file().filter((k) => k.endsWith("told coordinator")).length, 2);
  await look(62, { ...t3, threads: new Map(), turns: new Map() });
  assert.deepEqual(file(), []);
});

test("braid status beside the board neither drops a mark nor restarts a clock", async () => {
  const b = board(() => ({ braid: stranded, gh: pr("failing") }));
  await b.run(0);
  // `braid status` reads, the board reads, tells and writes, and then status commits what it read first.
  const early = { ...signals.readSignals(b.w.root, pr("failing"), at(10)), plans: plans() };
  await b.run(11);
  const before = signals.readBrokeNow(b.w.root);
  early.commit(model.toCard(stranded, pr("failing"), t3Of(), early, CTX).alarms);
  assert.deepEqual(signals.readBrokeNow(b.w.root), before);
  const fresh = world();
  const first = { ...signals.readSignals(fresh.root, pr("failing"), at(1)), plans: plans() };
  const second = { ...signals.readSignals(fresh.root, pr("failing"), at(0)), plans: plans() };
  second.commit(model.toCard(stranded, pr("failing"), t3Of(), second, CTX).alarms);
  first.commit(model.toCard(stranded, pr("failing"), t3Of(), first, CTX).alarms);
  assert.equal(signals.readBrokeNow(fresh.root)["0007/A checks failed"], iso(0));
});

test("a pause that had failed before the update is not sent again; one whose message the board still owes is", async () => {
  const sc: Scenario = ALARMS.find((a) => a.name === "a pause that failed")?.sc as Scenario;
  const updated = board(() => sc, { pm: true });
  await through(updated, [0, 11, 21, 41, 61]);
  assert.equal(updated.log.length, 0);
  const w = world();
  signals.writeBroke(w.root, "0007 pause owed", iso(1));
  const owed = board(() => sc, { pm: true, w });
  await through(owed, [1, 11, 21]);
  assert.deepEqual(owed.log.map(([, who]) => who), ["pm"]);
});

test("a fault that joins after a refused send doesn't hold the first one back", async () => {
  const w = world();
  const calls: [string, string][] = [];
  const gate = noticeGate((_root: string, args: readonly string[], input?: string) => {
    calls.push([args[2] as string, input as string]);
    return Promise.resolve(args[2] === CO ? { status: 1, stdout: "", stderr: "t3 is not running" } : { status: 0, stdout: "", stderr: "" });
  }, { flushAfterMs: 0 });
  const step = nudger(gate.run);
  const two = { ...stranded, strands: stranded.strands.map((s: any, i: number) => (i < 3 ? { ...s, brief: { ...s.brief, status: "Working", dependencies: [] } } : s)) };
  const failing = (letters: string[]) => ({ status: { state: "ok" }, prs: new Map(letters.map((l, i) => [`0007/${l}`, { number: 10 + i, url: "u", state: "open", checks: "failing", base: "main", branch: "b", head: HEAD }])) });
  const look = async (m: number, gh: any): Promise<void> => {
    const sig = { ...signals.readSignals(w.root, gh, at(m)), plans: plans() };
    sig.commit(model.toCard(two, gh, t3Of(), sig, CTX).alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => {});
    await gate.flush(at(m));
  };
  await look(0, failing(["A"]));
  await look(1, failing(["A", "B"]));
  await look(2, failing(["A", "B"]));
  await look(11, failing(["A", "B"]));
  await look(12, failing(["A", "B"]));
  await look(13, failing(["A", "B"]));
  await look(14, failing(["A", "B"]));
  await look(15, failing(["A", "B"]));
  await look(16, failing(["A", "B"]));
  assert.ok(calls.some(([thread]) => thread === PM), `the PM hears it: ${calls.map(([t]) => t.slice(0, 2)).join(",")}`);
});

/** 0007/A's checks fail on the named checks. */
const failingOn = (...failed: string[]): any => {
  const gh = pr("failing");
  return { ...gh, prs: new Map([["0007/A", { ...gh.prs.get("0007/A"), failed }]]) };
};
const timedWait = (w: { root: string }, opened: number, until: number, id = "0007/A"): void => {
  Rec.openRequest(w.root, { id, kind: "question", text: "PRs 8 and 9 merge first", at: iso(opened), thread: CO, to: "self", doneWhen: `time:${iso(until)}` });
};
const sends = (b: ReturnType<typeof board>): string[] => b.log.map(([m, who]) => `${m} ${who}`);
const hhmm = (m: number): string => at(m).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

for (const id of ["0007/A", "0007"]) {
  test(`failed checks: a timed wait on ${id} opened after them keeps the alarm from the PM and the user, and the card says so`, async () => {
    const w = world();
    const b = board(() => ({ braid: stranded, gh: pr("failing") }), { pm: true, w });
    await b.run(0);
    timedWait(w, 1, 500, id);
    const card = await through(b, [2, 11, 21, 41, 90]);
    assert.deepEqual(b.log, []);
    assert.equal(card.strands[0].need, null);
    assert.equal(card.strands[0].expected, `Checks failed: verify · expected until ${hhmm(500)}: PRs 8 and 9 merge first`);
  });
}

test("failed checks: a timed wait opened before them, or one on another strand, says nothing of them", async () => {
  for (const [opened, id] of [[-5, "0007/A"], [1, "0007/B"]] as const) {
    const w = world();
    const b = board(() => ({ braid: stranded, gh: pr("failing") }), { pm: true, w });
    timedWait(w, -10, -9, "0007");
    if (opened < 0) {
      timedWait(w, opened, 500, id);
    }
    await b.run(0);
    if (opened > 0) {
      timedWait(w, opened, 500, id);
    }
    const card = await through(b, [11, 21]);
    assert.deepEqual(sends(b), ["11 coordinator", "21 pm"]);
    assert.equal(card.strands[0].expected, undefined);
  }
});

test("failed checks: the alarm starts again from its beginning when the wait's time has passed, also after a restart", async () => {
  const w = world();
  const sc = (): Scenario => ({ braid: stranded, gh: pr("failing") });
  const first = board(sc, { pm: true, w });
  await first.run(0);
  timedWait(w, 1, 60);
  await through(first, [2, 41]);
  const again = board(sc, { pm: true, w });
  await through(again, [50, 59]);
  assert.deepEqual(again.log, []);
  await through(again, [61, 70]);
  assert.deepEqual(again.log, [], "not before ten minutes again");
  await through(again, [72, 82]);
  assert.deepEqual(sends(again), ["72 coordinator", "82 pm"]);
});

test("failed checks: the alarm starts again when the wait is closed with the checks still red, also after a restart", async () => {
  const w = world();
  const sc = (): Scenario => ({ braid: stranded, gh: pr("failing") });
  const first = board(sc, { pm: true, w });
  await first.run(0);
  timedWait(w, 1, 500);
  await through(first, [2, 41]);
  Rec.closeRequest(w.root, "0007/A", undefined, { state: "withdrawn", who: "coordinator", text: "lifted" });
  const again = board(sc, { pm: true, w });
  await through(again, [50, 59]);
  assert.deepEqual(again.log, [], "not before ten minutes again");
  await through(again, [61, 71]);
  assert.deepEqual(sends(again), ["61 coordinator", "71 pm"]);
});

test("failed checks: another check failing than those red at the wait starts the alarm again, also after a restart; a new wait holds it", async () => {
  const w = world();
  let gh = failingOn("verify");
  const sc = (): Scenario => ({ braid: stranded, gh });
  const first = board(sc, { pm: true, w });
  await first.run(0);
  timedWait(w, 1, 500);
  await through(first, [2, 20]);
  gh = failingOn("verify", "lint");
  const again = board(sc, { pm: true, w });
  await through(again, [30, 39]);
  assert.deepEqual(again.log, []);
  await through(again, [41]);
  assert.deepEqual(sends(again), ["41 coordinator"]);
  timedWait(w, 42, 500);
  const card = await through(again, [43, 51, 90]);
  assert.deepEqual(sends(again), ["41 coordinator"]);
  assert.equal(card.strands[0].need, null);
});

test("failed checks: a re-run of the same check, pending in between, stays expected; after green it is a new failure", async () => {
  const w = world();
  let gh = pr("failing");
  const b = board(() => ({ braid: stranded, gh }), { pm: true, w });
  await b.run(0);
  timedWait(w, 1, 500);
  await b.run(2);
  gh = pr("pending");
  await b.run(5);
  gh = pr("failing");
  await through(b, [8, 30]);
  assert.deepEqual(b.log, []);
  gh = pr("passing");
  await b.run(31);
  gh = pr("failing");
  await through(b, [40, 51]);
  assert.deepEqual(sends(b), ["51 coordinator"]);
});

test("failed checks: a wait opened on a broke.json of today, which has only the alarm's first sighting, counts", async () => {
  const w = world();
  const file = join(w.root, ".braid", "broke.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ "0007/A checks failed": iso(-30) }));
  timedWait(w, -20, 500);
  const b = board(() => ({ braid: stranded, gh: pr("failing") }), { pm: true, w });
  await through(b, [0, 41]);
  assert.deepEqual(b.log, []);
});

test("failed checks: the message to the agent names the command that says they are expected", async () => {
  const b = board(() => ({ braid: stranded, gh: pr("failing") }));
  await through(b, [0, 11, 21]);
  assert.equal(b.texts.length, 2);
  for (const text of b.texts) {
    assert.match(text, /if it is expected, say so: braid wait 0007\/A "<why>" --until <time>\./);
  }
});

/** 0007/A with `verify` red and `lint` as given. */
const lintAt = (lint: "failing" | "passing" | "pending"): any => {
  const gh = failingOn("verify", ...(lint === "failing" ? ["lint"] : []));
  return { ...gh, prs: new Map([["0007/A", { ...gh.prs.get("0007/A"), runs: [{ name: "verify", result: "failing" }, { name: "lint", result: lint }] }]]) };
};

test("failed checks: a check that passed before the wait is a new failure when it fails again; a pending one is not forgotten", async () => {
  for (const [between, expected] of [["passing", false], ["pending", true]] as const) {
    const w = world();
    let gh = lintAt("failing");
    const b = board(() => ({ braid: stranded, gh }), { pm: true, w });
    await b.run(0);
    gh = lintAt(between);
    await b.run(2);
    timedWait(w, 3, 500);
    await b.run(4);
    gh = lintAt("failing");
    const card = await through(b, [10, 19]);
    assert.deepEqual(b.log, []);
    assert.equal(card.strands[0].expected === undefined, !expected);
    await through(b, [21]);
    assert.deepEqual(sends(b), expected ? [] : ["21 coordinator"]);
  }
});
