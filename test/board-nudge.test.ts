// 0071/C: a coordinator or PM that is idle with nothing asked gets one nudge from the board when its stall has held ten minutes,
// and the card shows the stall only if it still holds ten minutes after; a stall that ends and comes back is nudged again; a held
// or paused braid or programme is never nudged; two boards on one record send each wake, reminder and nudge once.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { load, world } from "./support/done-fixtures.ts";
import { tagGo, tagHold } from "./support/tagged-holds.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rec: any = await load("../../dist/braids/requests.js");
const { nudger }: any = await load("../../dist/board/nudge.js");
const { waker }: any = await load("../../dist/board/wake.js");
const { reminder }: any = await load("../../dist/board/remind.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const programme: any = await load("../../dist/board/programme.js");
const demo: any = await load("../../dist/board/demo.js");
const { snapshotOf }: any = await load("../../dist/board/t3.js");
const { planOf }: any = await load("../../dist/board/plans.js");
const { withHolds }: any = await load("../../dist/braids/holds.js");
const { loadPauses }: any = await load("../../dist/braids/pauses.js");

const CO7 = "c0007777-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-11-23T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const GH = { status: { state: "ok" }, prs: new Map() };
const base = demo.demoBraids().find((b: any) => b.number === "0007");
/** Braid 0007 without strands, In Progress: its own stall is the one that reads. */
const lone = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: [] };
/** With strands: the coordinator's stall is the braid-level one, when every strand is To Do or Done. */
const braided = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: base.strands.map((s: any, i: number) => ({ ...s, brief: { ...s.brief, status: i === 0 ? "Done" : "To Do" } })) };

const T3 = (opts: { coordinator?: "idle" | "running" | "none"; pm?: string; agent?: boolean } = {}): any => {
  const c = { id: CO7, link: null, provider: null, model: null };
  const co = opts.coordinator ?? "idle";
  return {
    status: { state: "ok" },
    threads: new Map<string, unknown[]>(opts.agent === true ? [["0007", [{ id: "w1", role: "worker", pending: 0, link: null, provider: null }]]] : []),
    coordinators: new Map(co === "running" ? [["0007", c]] : []),
    idleCoordinators: new Map(co === "idle" ? [["0007", c]] : []),
    states: new Map<string, string>([...(co === "none" ? [] : [[CO7, co] as [string, string]]), ...(opts.pm === undefined ? [] : [[PM, opts.pm] as [string, string]])]),
    links: new Map(),
  };
};
const planText = (state: string): string => ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, `state: ${state}`, "rows:", "  - P1 | 0007 | Seven | running", "---", ""].join("\n");
const plans = (state = "running"): any[] => [planOf("p", "pm/p", planText(state))];

/** One refresh of the board at `now`: the signals as read, the card, and the clock written. */
function refresh(root: string, now: Date, b: any, t3: any, extra: object = {}): { sig: any; card: any } {
  const sig = { ...signals.readSignals(root, GH, now), ...extra };
  const card = model.toCard(b, GH, t3, sig);
  sig.commit(card.alarms);
  return { sig, card };
}

function sender() {
  const sent: { thread: string; text: string }[] = [];
  let fail = 0;
  let during: ((text: string) => void) | null = null;
  const t3 = (_root: string, args: readonly string[], input?: string) => {
    assert.deepEqual(args.slice(0, 2), ["thread", "send"]);
    const text = args[3] === "-" ? (input as string) : (args[3] as string);
    if (fail > 0) {
      fail--;
      return Promise.resolve({ status: 1, stdout: "", stderr: "t3 is not running" });
    }
    sent.push({ thread: args[2] as string, text });
    during?.(text);
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  return { t3, sent, failNext: (n: number) => (fail = n), onSend: (f: ((text: string) => void) | null) => (during = f) };
}
const warnings: string[] = [];
const warn = (line: string) => void warnings.push(line);
const brokeOf = (root: string): Record<string, string> => JSON.parse(readFileSync(join(root, ".braid", "broke.json"), "utf8"));
const AFTER = "Stalled after a nudge: the coordinator stopped and nothing was asked";
/** The message of a stall of 0007 first seen at `at(0)`, without its last sentence (who hears it next). */
const NUDGE = /^Nudge from the board: 0007 looks idle: no running agent, no open request or wait, no hold, since \d\d:\d\d\. Go on with the next step, or open a request or wait and end your turn\. Next: the user hears it at \d\d:\d\d\.$/;

for (const [name, b, key] of [["a braid with no strands", lone, "0007"], ["a braid with strands, at its own level", braided, "0007 coordinator"]] as const) {
  test(`${name}: one nudge when the stall has held ten minutes, the card says nothing, and the stall shows ten minutes after the nudge`, async () => {
    const w = world();
    const s = sender();
    const step = nudger(s.t3);
    const t3 = T3();
    const run = async (m: number) => {
      const r = refresh(w.root, at(m), b, t3);
      await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
      return r.card;
    };
    assert.equal((await run(0)).reason, null, "the clock starts");
    await run(9);
    assert.equal(s.sent.length, 0, "not before ten minutes");
    const ten = await run(10);
    assert.equal(ten.reason, null, "the nudge is not on the card, and the stall waits");
    assert.equal(ten.need, null);
    assert.deepEqual(s.sent.map((x) => x.thread), [CO7]);
    assert.match(s.sent[0]?.text ?? "", NUDGE);
    assert.equal(brokeOf(w.root)[`${key} stalled nudged`], at(10).toISOString());
    assert.equal((await run(15)).reason, null);
    assert.equal((await run(19)).reason, null, "not until ten minutes after the nudge");
    const late = await run(20);
    assert.deepEqual([late.lane, late.reason, late.need?.text, late.need?.since], ["In Progress", "stalled", AFTER, at(0).toISOString()]);
    assert.equal(s.sent.length, 1, "one nudge, and nobody to tell: no PM");
  });
}

test("a stall that ends and comes back gets a new nudge; an agent running ends it", async () => {
  const w = world();
  const s = sender();
  const step = nudger(s.t3);
  const run = async (m: number, t3: any) => {
    const r = refresh(w.root, at(m), lone, t3);
    await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.card;
  };
  await run(0, T3());
  await run(10, T3());
  assert.equal(s.sent.length, 1);
  assert.equal((await run(20, T3())).reason, "stalled");
  assert.equal((await run(21, T3({ agent: true }))).reason, null, "an agent runs: the stall ends");
  assert.deepEqual(Object.keys(brokeOf(w.root)), [], "the first-seen and nudged times are dropped together");
  await run(30, T3());
  await run(40, T3());
  assert.equal(s.sent.length, 2, "the later stall is nudged again");
});

test("no idle coordinator thread, nobody to nudge: the stall shows after ten minutes as before", async () => {
  const w = world();
  const s = sender();
  refresh(w.root, at(0), lone, T3({ coordinator: "none" }));
  const r = refresh(w.root, at(10), lone, T3({ coordinator: "none" }));
  await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(10), warn);
  assert.equal(r.card.reason, "stalled");
  assert.equal(r.card.need.text, "Stalled: nobody is working and nothing was asked");
  assert.equal(s.sent.length, 0);
});

test("a PM-run braid: after the nudge fails the PM gets one message, once", async () => {
  const w = world();
  const s = sender();
  const step = nudger(s.t3);
  const extra = { plans: plans() };
  const t3 = T3({ pm: "idle" });
  const run = async (m: number) => {
    const r = refresh(w.root, at(m), braided, t3, extra);
    await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.card;
  };
  await run(0);
  await run(10);
  assert.deepEqual(s.sent.map((x) => x.thread), [CO7], "the coordinator is nudged first");
  await run(19);
  assert.equal(s.sent.length, 1);
  assert.equal((await run(20)).need.text, AFTER);
  assert.deepEqual(s.sent.map((x) => x.thread), [CO7, PM]);
  assert.match(s.sent[1]?.text ?? "", /^From the board: 0007 looks idle: .* since \d\d:\d\d\. The coordinator was told at \d\d:\d\d\. .* Next: the user hears it at \d\d:\d\d\.$/);
  assert.match(s.sent[0]?.text ?? "", /Next: the PM hears it at \d\d:\d\d\.$/);
  await run(30);
  await run(40);
  assert.equal(s.sent.length, 2, "the PM is told once");
  assert.equal(brokeOf(w.root)["0007 coordinator stalled escalated"], at(20).toISOString());
});

test("a held or paused braid is never nudged, and a held programme's braid is held too", async () => {
  const w = world();
  const s = sender();
  const pause = new Map([["0007", { braid: "0007", reason: "hold", by: "user", at: at(0).toISOString(), provider: null, resumeAt: null }]]);
  const heldPlans = plans("held");
  for (const extra of [{ pauses: pause }, { plans: heldPlans, pauses: withHolds(heldPlans, new Map(), at(0)) }]) {
    for (const m of [0, 10, 30]) {
      const r = refresh(w.root, at(m), braided, T3({ pm: "idle" }), extra);
      await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(m), warn);
      assert.notEqual(r.card.need?.kind, "stalled", "no stall of ours");
    }
  }
  assert.equal(s.sent.length, 0);
});

test("the board nudges no Done braid: Done from the record, and from a merged PR", async () => {
  const later = new Date(T0.getTime() - 60_000).toISOString();
  const done = new Map([["0007", { id: "0007", events: [{ kind: "done", at: later, pr: 7, merge: null, thread: null }] }]]);
  const gh = { status: { state: "ok" }, prs: new Map([["0007", { number: 7, url: "u/7", state: "merged", checks: "none", mergedAt: later }]]) };
  for (const [from, b, github, extra] of [["the record", braided, GH, { lifecycle: done }], ["the record, no strands", lone, GH, { lifecycle: done }], ["a merged PR", lone, gh, {}]] as const) {
    const w = world();
    const s = sender();
    for (const m of [0, 10, 30]) {
      const sig = { ...signals.readSignals(w.root, github, at(m)), ...extra };
      const card = model.toCard(b, github, T3(), sig);
      sig.commit(card.alarms);
      await nudger(s.t3)({ root: w.root, good: { sig } }, at(m), warn);
      assert.equal(card.lane, "Done", from);
    }
    assert.equal(s.sent.length, 0, from);
  }
});

// ---- The PM

const card = (id: string, extra: object = {}): any => ({ id, title: `B ${id}`, lane: "In Progress", running: false, activity: null, pause: null, pm: null, need: null, pmAsk: null, asks: [], strands: [], ...extra });
function pmRefresh(root: string, now: Date, pm: string | null, state = "running", extra: object = {}) {
  const read = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, `state: ${state}`, "rows:", "  - P1 | 0001 | One | running", "---", ""].join("\n"));
  const sig = { ...signals.readSignals(root, GH, now), ...extra };
  const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map(pm === null ? [] : [[PM, pm]]), links: new Map() };
  const alarms: unknown[] = [];
  const [p] = programme.toProgrammes("agento", [read], [card("0001")], t3, sig, GH, alarms);
  sig.commit(alarms);
  return { sig, p };
}

test("a programme stall nudges the PM once, then shows the stall after the nudge; a PM thread that is gone shows it as before", async () => {
  const w = world();
  const s = sender();
  const step = nudger(s.t3);
  const run = async (m: number, pm: string | null = "idle") => {
    const r = pmRefresh(w.root, at(m), pm);
    await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.p;
  };
  assert.equal((await run(0)).section, "working");
  assert.equal((await run(10)).section, "working", "the nudge first");
  assert.deepEqual(s.sent.map((x) => x.thread), [PM]);
  assert.match(s.sent[0]?.text ?? "", /^Nudge from the board: the PM of p looks idle: no braid running, no open request, no hold, since \d\d:\d\d\. Go on with the next step, or open a request or wait and end your turn\. Next: the user hears it at \d\d:\d\d\.$/);
  assert.equal((await run(15)).section, "working");
  const late = await run(20);
  assert.deepEqual([late.section, late.need.kind, late.need.text], ["needs", "stalled", "Stalled after a nudge: the PM stopped and none of its braids is working now"]);
  assert.equal(s.sent.length, 1, "once; and the PM is the one stalled, nobody else to tell");
  assert.equal((await run(21, "running")).section, "working");
  assert.deepEqual(Object.keys(brokeOf(w.root)).filter((k) => !/ (nudged|state|quiet)$/.test(k)), [], "the stall ended; the nudge is remembered");
  // A thread that is gone can't be nudged.
  const other = world();
  const lost = async (m: number) => {
    const r = pmRefresh(other.root, at(m), null);
    await step({ root: other.root, good: { sig: r.sig } }, at(m), warn);
    return r.p;
  };
  await lost(30);
  const gone = await lost(40);
  assert.equal(gone.need.text, "Stalled: the PM stopped and none of its braids is working now");
  assert.equal(s.sent.length, 1);
});

test("a PM whose turns keep failing is nudged once more, then reads stalled: a running turn says nothing of how the last one ended", async () => {
  const w = world();
  const s = sender();
  const run = async (m: number, pm: string) => {
    const r = pmRefresh(w.root, at(m), pm);
    await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.p;
  };
  await run(0, "idle");
  await run(10, "idle");
  assert.equal(s.sent.length, 1);
  // The nudged turn fails: news once, nudged again ten minutes on. Every later turn fails too.
  await run(11, "running");
  await run(12, "failed");
  await run(22, "failed");
  assert.equal(s.sent.length, 2);
  await run(23, "running");
  await run(24, "failed");
  await run(35, "failed");
  const late = await run(45, "failed");
  assert.equal(s.sent.length, 2, "no further nudge");
  assert.equal(late.need.kind, "stalled");
});

test("a nudged programme set stopped and later resumed, with nothing else changed, is nudged again", async () => {
  const w = world();
  const s = sender();
  const run = async (m: number, state: string) => {
    const r = pmRefresh(w.root, at(m), "idle", state);
    await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.p;
  };
  await run(0, "running");
  await run(10, "running");
  await run(11, "stopped");
  await run(12, "running");
  await run(22, "running");
  assert.equal(s.sent.length, 2);
});

test("a broke.json written before the lanes changed nudges nobody again (0205/D)", async () => {
  const w = world();
  const s = sender();
  const run = async (m: number) => {
    const r = pmRefresh(w.root, at(m), "idle");
    await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.p;
  };
  await run(0);
  await run(10);
  assert.equal(s.sent.length, 1);
  // What `main` stored of the programme: no version, and the card in the lane that is gone.
  const stored = brokeOf(w.root);
  const key = Object.keys(stored).find((k) => k.endsWith(" state")) as string;
  stored[key] = stored[key]!.replace(/^2:/, "").replace("0001 In Progress", "0001 Waiting");
  writeFileSync(join(w.root, ".braid", "broke.json"), JSON.stringify(stored));
  await run(11);
  await run(22);
  await run(35);
  assert.equal(s.sent.length, 1, "no nudge for the update alone");
  assert.match(brokeOf(w.root)[key] ?? "", /^2:/, "the state is stored in the new shape");
});

test("a held programme is never nudged", async () => {
  const w = world();
  const s = sender();
  for (const m of [0, 10, 30]) {
    const r = pmRefresh(w.root, at(m), "idle", "held");
    await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    assert.equal(r.p.need, null);
  }
  assert.equal(s.sent.length, 0);
});

test("a failed nudge is sent again at the next refresh, once; two boards of one project send it once", async () => {
  const w = world();
  const s = sender();
  refresh(w.root, at(0), lone, T3());
  s.failNext(1);
  warnings.length = 0;
  const a = nudger(s.t3);
  const b = nudger(s.t3);
  let r = refresh(w.root, at(10), lone, T3());
  await a({ root: w.root, good: { sig: r.sig } }, at(10), warn);
  assert.equal(s.sent.length, 0);
  assert.match(warnings.join("\n"), /the nudge of 0007 failed \(t3 is not running\)/);
  r = refresh(w.root, at(11), lone, T3());
  await a({ root: w.root, good: { sig: r.sig } }, at(11), warn);
  // A second board, which read the same stall before the first recorded, finds the nudge on the file and skips it.
  await b({ root: w.root, good: { sig: r.sig } }, at(11), warn);
  assert.equal(s.sent.length, 1);
});

// ---- Two boards, the wake and the reminders; a held programme's request

const ASKER = "22222222-aaaa-4bbb-8ccc-333333333333";
const open = (root: string, id: string, text: string, extra: object = {}): string => Rec.openRequest(root, { id, kind: "question", text, at: at(0).toISOString(), thread: ASKER, doneWhen: `time:${at(5).toISOString()}`, ...extra }).code;
const stateOf = (root: string, code: string): string => Rec.loadRecord(root).requests.find((r: any) => r.code === code).state;
const wakeGood = (extra: object = {}): any => ({ sig: { pauses: new Map(), ...extra }, start: { main: "main", expected: null }, github: { status: { state: "ok" }, prs: new Map() }, t3: { states: new Map() } });

test("a second board that reads the record again right before a send skips a wake the first board recorded meanwhile", async () => {
  const w = world();
  const first = open(w.root, "0001/B", "first?");
  const second = open(w.root, "0001/C", "second?");
  const s = sender();
  // While this board's wake of the first request is on its way, the other board wakes and records the second.
  // (Whichever the board takes first, the other is the one the other board woke.)
  s.onSend((text) => {
    Rec.endRequest(w.root, text.includes(first.slice(2)) ? second : first, { state: "met", who: "board", text: "its time came", at: at(6).toISOString() });
  });
  await waker(s.t3)({ root: w.root, good: wakeGood() }, at(6), warn);
  assert.equal(s.sent.length, 1, "only one: the other was woken by the other board");
  assert.equal(stateOf(w.root, first), "met");
  assert.equal(stateOf(w.root, second), "met");
});

test("a request on a held or paused programme (pm/<slug>) is neither checked nor woken until it resumes", async () => {
  const w = world();
  const code = open(w.root, "pm/p", "Which scope?", { kind: "decision" });
  const s = sender();
  await waker(s.t3)({ root: w.root, good: wakeGood({ plans: plans("held") }) }, at(6), warn);
  assert.equal(s.sent.length, 0);
  assert.equal(stateOf(w.root, code), "open");
  const paused = new Map([["0007", { braid: "0007" }]]);
  await waker(s.t3)({ root: w.root, good: wakeGood({ plans: plans(), pauses: paused }) }, at(6), warn);
  assert.equal(s.sent.length, 0, "every open braid of it is paused");
  await waker(s.t3)({ root: w.root, good: wakeGood({ plans: plans() }) }, at(6), warn);
  assert.equal(s.sent.length, 1, "resumed: woken");
  assert.equal(stateOf(w.root, code), "met");
});

test("a second board that reads the record again right before a reminder skips one the first board recorded meanwhile", async () => {
  const w = world();
  const wait = (n: string, text: string) => open(w.root, `0001/${n}`, text, { to: "0002", doneWhen: "braid:0002" });
  const a = wait("B", "first?");
  const b = wait("C", "second?");
  const s = sender();
  s.onSend((text) => {
    Rec.addEvent(w.root, text.includes(a.slice(2)) ? b : a, { event: "reminded", at: at(60).toISOString(), by: "board", text: "sent to the 0002 coordinator" });
  });
  const g = { sig: { pauses: new Map(), plans: [] }, t3: { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0002", { id: CO7 }]]), states: new Map([[CO7, "idle"]]) } };
  await reminder(s.t3)({ root: w.root, good: g }, at(60), warn);
  assert.equal(s.sent.length, 1, "only one: the other was reminded by the other board");
});

test("0074/F: a strandless braid with a running coordinator never reads stalled; idle, it still does; a braid with strands is unchanged", () => {
  for (const [b, co, held] of [[lone, "running", false], [lone, "idle", true], [braided, "idle", true], [braided, "running", false]] as const) {
    const w = world();
    const t3 = T3({ coordinator: co });
    const card = refresh(w.root, at(0), b, t3).card;
    // An idle coordinator is nudged before the card shows the stall, so the stall clock says whether it holds.
    const key = b === lone ? "0007" : "0007 coordinator";
    const clocks = existsSync(join(w.root, ".braid", "broke.json")) ? brokeOf(w.root) : {};
    assert.equal(`${key} stalled` in clocks, held, `${b === lone ? "strandless" : "with strands"}, coordinator ${co}`);
    assert.equal(card.running, false, "the coordinator is not an agent of the card");
  }
});

test("the limit clash (0080/E): a coordinator whose last run failed on a usage limit counts as paused and isn't nudged", async () => {
  const w = world();
  const s = sender();
  const step = nudger(s.t3);
  const failures = new Map([[CO7, { kind: "limit", short: "Usage limit", full: "You've hit your usage limit" }]]);
  refresh(w.root, at(0), lone, T3());
  const r = refresh(w.root, at(10), lone, T3());
  await step({ root: w.root, good: { sig: { ...r.sig, failures } } }, at(10), warn);
  assert.equal(s.sent.length, 0, "only the resume reaches it");
  await step({ root: w.root, good: { sig: r.sig } }, at(10), warn);
  assert.equal(s.sent.length, 1, "without the limit failure it is nudged as before");
});

test("no reminder while the thread works: it waits, and comes only if the stall is still there", async () => {
  const w = world();
  const s = sender();
  let works = true;
  const step = nudger(s.t3, () => Promise.resolve(works));
  pmRefresh(w.root, at(0), "idle");
  await step({ root: w.root, good: { sig: pmRefresh(w.root, at(10), "idle").sig } }, at(10), warn);
  assert.equal(s.sent.length, 0, "its turn began since the board looked");
  works = false;
  await step({ root: w.root, good: { sig: pmRefresh(w.root, at(11), "idle").sig } }, at(11), warn);
  assert.deepEqual(s.sent.map((x) => x.thread), [PM]);
});

test("a stall after an interrupted run says it was no stop by the user, to the coordinator and to the PM", async () => {
  const cutOff = /The last run was cut off\. That was not the user stopping this work: they would have put it on hold\. Check what is half done and go on\. Next: /;
  for (const b of [lone, braided]) {
    const w = world();
    const s = sender();
    const failures = new Map([[CO7, { kind: "stopped", short: "Stopped", full: "interrupted" }]]);
    refresh(w.root, at(0), b, T3(), { failures });
    const r = refresh(w.root, at(10), b, T3(), { failures });
    await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(10), warn);
    assert.match(s.sent[0]?.text ?? "", cutOff);
  }
  const w = world();
  const s = sender();
  pmRefresh(w.root, at(0), "interrupted");
  const r = pmRefresh(w.root, at(10), "interrupted");
  await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(10), warn);
  assert.match(s.sent[0]?.text ?? "", cutOff);
});

test("0086/C: a programme's hold, recorded or still only in its plan, stops the wake and the reminder of its braid like any hold", async () => {
  const held = (state: string, hold = ""): any[] => [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, `state: ${state}`, ...(hold === "" ? [] : [`hold: ${hold}`]), "rows:", "  - P1 | 0001 | One | running", "---", ""].join("\n"))];
  const recorded = (root: string): Map<string, unknown> => new Map(loadPauses(root).pauses.map((p: any) => [p.braid, p]));
  const remindT3 = { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0002", { id: CO7 }]]), states: new Map([[CO7, "idle"]]) };
  for (const how of ["plan", "record"]) {
    const w = world();
    const code = open(w.root, "0001/B", "first?");
    open(w.root, "0001/C", "waits?", { to: "0002", doneWhen: "braid:0002" });
    const plansOf = how === "plan" ? held("held", "2026-11-23T09:00:00Z wait for the account") : held("running");
    if (how === "record") {
      tagHold(w.root, "p", ["0001"], { words: "wait for the account", who: "user", waitsFor: "the account", thread: PM, at: at(0) });
    }
    const pauses = withHolds(plansOf, recorded(w.root), at(6));
    assert.equal(pauses.get("0001")?.reason, "hold", how);
    const s = sender();
    await waker(s.t3)({ root: w.root, good: wakeGood({ plans: plansOf, pauses }) }, at(6), warn);
    assert.equal(stateOf(w.root, code), "open", `${how}: not woken while held`);
    await reminder(s.t3)({ root: w.root, good: { sig: { pauses, plans: plansOf }, t3: remindT3 } }, at(60), warn);
    assert.equal(s.sent.length, 0, `${how}: neither a wake nor a reminder`);
    // Without the hold both go.
    const free = how === "record" ? new Map() : recorded(w.root);
    if (how === "record") {
      assert.equal(tagGo(w.root, "p").length, 1);
    }
    await waker(s.t3)({ root: w.root, good: wakeGood({ plans: held("running"), pauses: free }) }, at(6), warn);
    assert.equal(stateOf(w.root, code), "met", `${how}: woken after the go`);
  }
});

test("0086/C: a braid held by a programme's record is never nudged", async () => {
  const w = world();
  const s = sender();
  tagHold(w.root, "p", ["0007"], { words: "freeze", who: "pm", waitsFor: null, thread: PM, at: at(0) });
  for (const m of [0, 10, 30]) {
    const sig0 = signals.readSignals(w.root, GH, at(m));
    const r = refresh(w.root, at(m), braided, T3({ pm: "idle" }), { plans: plans(), pauses: withHolds(plans(), sig0.pauses ?? new Map(), at(m)) });
    await nudger(s.t3)({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    assert.notEqual(r.card.need?.kind, "stalled");
  }
  assert.equal(s.sent.length, 0);
});
test("0086/C: a held programme with no open braid leaves its pm/<slug> request open, unwoken", async () => {
  const w = world();
  const code = open(w.root, "pm/p", "Which scope?", { kind: "decision" });
  const s = sender();
  const noBraid = [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: held", "hold: 2026-11-23T09:00:00Z not before the account", "rows:", "  - P1 | - | Later | planned", "---", ""].join("\n"))];
  await waker(s.t3)({ root: w.root, good: wakeGood({ plans: noBraid }) }, at(6), warn);
  assert.equal(s.sent.length, 0);
  assert.equal(stateOf(w.root, code), "open");
});

// 0108: through the notice gate (src/board/notices.ts): sent at the flush, written to the clock file at the next refresh; a failed
// send reaches the sender (warned, nothing written) and is sent again, once.
test("through the gate: the nudge is sent at the flush and recorded at the next refresh, once; a failed send is retried", async () => {
  const { noticeGate }: any = await load("../../dist/board/notices.js");
  const w = world();
  const sent: string[] = [];
  let fail = 1;
  const gate = noticeGate(
    (_root: string, args: readonly string[], input?: string) => {
      if (fail > 0) {
        fail--;
        return Promise.resolve({ status: 1, stdout: "", stderr: "t3 is not running" });
      }
      sent.push(`${args[2]}: ${input}`);
      return Promise.resolve({ status: 0, stdout: "", stderr: "" });
    },
    { flushAfterMs: 0 },
  );
  const step = nudger(gate.run);
  const t3 = T3();
  const run = async (m: number) => {
    const r = refresh(w.root, at(m), lone, t3);
    await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    await gate.flush(at(m));
  };
  await run(0);
  await run(10);
  assert.equal(sent.length, 0, "the first combined send failed");
  await run(11);
  assert.equal(brokeOf(w.root)["0007 stalled nudged"], undefined, "told of the failure: nothing written");
  await run(12);
  assert.equal(sent.length, 1);
  assert.match(sent[0]?.slice(CO7.length + 2) ?? "", NUDGE);
  assert.equal(brokeOf(w.root)["0007 stalled nudged"], at(12).toISOString(), "written right after the message went, so a restart sends nothing again");
  await run(13);
  await run(14);
  assert.equal(sent.length, 1);
});

// ---- 0172: waits, clones and the back-off

/** One refresh of a one-braid programme at `now`: the card of 0001, the PM's state, open waits and the plan's line. */
function pmLook(root: string, now: Date, opts: { pm?: string; card?: object; waits?: unknown[] } = {}) {
  const read = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0001 | One | running", "---", ""].join("\n"));
  const sig = { ...signals.readSignals(root, GH, now), ...(opts.waits === undefined ? {} : { waits: opts.waits }) };
  const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map([[PM, opts.pm ?? "idle"]]), links: new Map() };
  const alarms: unknown[] = [];
  const [p] = programme.toProgrammes("agento", [read], [card("0001", opts.card)], t3, sig, GH, alarms);
  sig.commit(alarms);
  return { sig, p };
}

function pmRunner(w: { root: string }) {
  const s = sender();
  const step = nudger(s.t3);
  const run = async (m: number, opts: Parameters<typeof pmLook>[2] = {}) => {
    const r = pmLook(w.root, at(m), opts);
    await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
    return r.p;
  };
  return { s, run };
}

const wait = (until: string | null, to = "self"): unknown => ({ id: "0001", at: at(0).toISOString(), to, state: "open", thread: null, ...(until === null ? {} : { doneWhen: `time:${until}` }) });

test("an open wait of one of its braids keeps a programme from being nudged, until a queued record's until passes", async () => {
  const w = world();
  const { s, run } = pmRunner(w);
  const timed = [wait(at(120).toISOString())];
  for (const m of [0, 10, 30]) {
    assert.equal((await run(m, { waits: timed })).section, "working");
  }
  const queued = [{ ...(wait(null) as object), queue: { for: "pm", until: at(60).toISOString() } }];
  await run(40, { waits: queued });
  await run(55, { waits: queued });
  assert.equal(s.sent.length, 0);
  await run(61, { waits: queued });
  await run(71, { waits: queued });
  assert.equal(s.sent.length, 1, "past its until the wait is no reason any more");
});

test("after a nudge a PM turn alone doesn't re-arm it; a braid that starts and stops does", async () => {
  const w = world();
  const { s, run } = pmRunner(w);
  await run(0);
  await run(10);
  assert.equal(s.sent.length, 1);
  await run(12, { pm: "running" });
  await run(13);
  await run(30);
  assert.equal((await run(45)).need, null, "no stall again either: nothing changed");
  assert.equal(s.sent.length, 1);
  await run(46, { card: { running: true } });
  await run(50);
  await run(59);
  assert.equal(s.sent.length, 1, "ten minutes anew");
  await run(60);
  assert.equal(s.sent.length, 2);
});

test("a PM turn after a nudge brings no new stall and no new push, before or after the stall showed", async () => {
  for (const turns of [[12, 25], [22, 35]]) {
    const { run } = pmRunner(world());
    await run(0);
    await run(10);
    const shown: string[] = [];
    for (let m = 11; m <= 60; m++) {
      const p = await run(m, turns.includes(m) ? { pm: "running" } : {});
      if (p.need?.kind === "stalled") {
        shown.push(p.need.since as string);
      }
    }
    assert.deepEqual([...new Set(shown)], turns[0] === 12 ? [] : [at(0).toISOString()], `turns at ${turns.join(", ")}`);
  }
});

test("a PM whose nudged turn failed is nudged again", async () => {
  const { s, run } = pmRunner(world());
  await run(0);
  await run(10);
  await run(12, { pm: "running" });
  await run(13, { pm: "failed" });
  await run(23, { pm: "failed" });
  assert.equal(s.sent.length, 2);
});

test("a running worker and coordinator of a checkout whose folder is named unlike the repository are seen", async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "braid-clone-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const dir = join(tmp, "everix4");
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "remote", "add", "origin", "https://github.com/acme/everix.git"]);
  const named = [
    { threadId: "co", title: "🧠 everix 0071 coordinator: One", status: "running" },
    { threadId: "wo", title: "🔨 everix 0072 worker: Two", status: "running" },
  ];
  const t3 = await snapshotOf({
    root: dir,
    named,
    agents: join(dir, "agents"),
    reviews: [],
    now: T0,
    show: () => Promise.resolve({ status: "running", worktreePath: "/elsewhere/everix/0072", branch: null, link: null, pending: 0, provider: null }),
    ask: () => [],
    seen: () => {},
  });
  assert.equal(t3.coordinators.has("0071"), true);
  assert.equal(t3.threads.get("0072")?.[0]?.id, "wo");
});

test("0183/C: a PM idle because the programme or all its questions are snoozed is not nudged and doesn't read stalled", async () => {
  const { newRecord }: any = await load("../../dist/braids/requests.js");
  const own = newRecord({ id: "pm/p", kind: "question", text: "Which first?", at: at(-30).toISOString(), thread: PM, code: "q-snz1", by: "pm" });
  const until = at(24 * 60).toISOString();
  const cases: [string, object][] = [
    ["the programme snoozed", { snoozes: new Map([["pm/p", { at: at(-5).toISOString(), by: "user", until }]]) }],
    ["its only question snoozed", { programmes: [own], snoozes: new Map([[own.code, { at: at(-5).toISOString(), by: "user", until }]]) }],
  ];
  for (const [name, extra] of cases) {
    const w = world();
    const s = sender();
    const step = nudger(s.t3);
    for (const m of [0, 10, 20, 40]) {
      const r = pmRefresh(w.root, at(m), "idle", "running", extra);
      await step({ root: w.root, good: { sig: r.sig } }, at(m), warn);
      assert.notEqual(r.p.need?.kind, "stalled", `${name}: no stall at ${m} min`);
    }
    assert.deepEqual(s.sent, [], `${name}: no nudge`);
  }
});