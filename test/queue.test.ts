// 0145, 0171: a braid waiting for its PM's go is not Working. Since 0171 `braid wait <n> --for pm` puts it in its programme's line
// (test/line.test.ts); the queued records it wrote before (on braid-records) still read: listed, replaced and lifted as before, an older
// reader takes one for a timed wait (no user need, no reminder), and the board puts its started braid with nothing running in the
// Queued lane after the line, "not in the line" (the PM's eight cases), never stalls or nudges it, reminds the PM once past its until
// time, and its programme counts it queued, apart from running and held.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Wait: any = await load("../../dist/commands/waitfor.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const waits: any = await load("../../dist/board/waits.js");
const { reminder }: any = await load("../../dist/board/remind.js");
const cmd: any = await load("../../dist/commands/coordinate.js");

const CO = "c0001111-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-12-07T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const queue = (root: string, args: string[], now = T0): string => Wait.waitForCommand(root, args, { now: () => now, env: {} });
const open = (root: string) => Rec.loadRequests(root).filter((r: any) => Rec.isQueued(r));

/** A wait for the PM's go in the shape `braid wait --for pm` wrote before 0171: a queued record (`to: self`, a `queue` field) on braid-records. */
const oldWait = (root: string, id: string, text: string, until: string | null, now = T0): any =>
  Rec.openRequest(root, { id, kind: "question", text, at: now.toISOString(), thread: CO, to: "self", doneWhen: until === null ? Rec.QUEUE_OPEN : `time:${until}`, queue: { for: "pm", until } });

test("a wait for the PM's go recorded before 0171 still reads: one open per braid, replacing its own timed wait; braid wait lists it", () => {
  const w = world();
  Cmd.askCommand(w.root, ["0001/A", "idle until the PM's go", "--to", "self", "--done-when", "time:2026-12-07T18:00:00Z", "--thread", CO], { now: () => T0 });
  const first = oldWait(w.root, "0001", "the PM's go for strand 0001/A when a slot frees", "2026-12-08T18:00:00.000Z");
  assert.equal(first.replaced.length, 1, "the timed wait on its strand is replaced");
  const [r] = open(w.root);
  assert.deepEqual([r.id, r.to, r.doneWhen, r.queue, r.thread], ["0001", "self", "time:2026-12-08T18:00:00.000Z", { for: "pm", until: "2026-12-08T18:00:00.000Z" }, CO]);
  oldWait(w.root, "0001", "the PM's go at the build slot", null, at(5));
  assert.equal(open(w.root).length, 1, "one open queue per braid");
  const list = queue(w.root, [], at(65));
  assert.match(list, new RegExp(`^Item +Waits on +Since +Until +Thread +What\n0001 +the PM's go +2026-12-07 10:05Z \\(1h\\) +- +${CO} +the PM's go at the build slot\n1 waiting, 1 for the PM's go\\.\n$`), "the whole thread id");
  assert.match(Cmd.requestsCommand(w.root, [], { gh: w.opts.gh, now: () => at(65) }), /queued for the PM's go {2}the PM's go at the build slot/);
});

test("braid wait --lift closes an old record (by the PM or the coordinator); a lift with nothing open changes nothing; --for pm outside a programme is refused and opens nothing", () => {
  const w = world();
  oldWait(w.root, "0001", "the PM's go", "2026-12-07T12:00:00.000Z");
  assert.match(queue(w.root, ["1", "--lift", "--by", "pm"], at(10)), /^Lifted the wait of 0001 for the PM's go \(by the PM\): \S+\.\n/);
  const r = Rec.loadRecord(w.root).requests.find((x: any) => Rec.isQueued(x));
  assert.deepEqual([r.state, r.events.at(-1).by, r.events.at(-1).text], ["met", "pm", "lifted by the PM"]);
  assert.equal(queue(w.root, ["1", "--lift"]), "0001 has no open wait for the PM's go; nothing changed\n");
  assert.throws(() => queue(w.root, ["1", "words", "--thread", CO]), /usage: braid wait/);
  assert.throws(() => queue(w.root, ["1/A", "words", "--for", "pm", "--thread", CO]), /a braid number, not a strand/);
  assert.throws(() => queue(w.root, ["1", "words", "--for", "pm", "--until", "2h", "--thread", CO]), /keeps no until time: the PM takes it in line order\. For a time, wait on it alone: braid wait 0001 --until <time> --thread <id>; nothing changed/);
  assert.throws(() => queue(w.root, ["1", "words", "--for", "pm"]), /0001 is in no running programme, so it has no line to wait in for the PM's go: wait on a time \(braid wait 0001 --until <time> --thread <id>\) or ask the PM \(braid ask 0001 "<what>" --to pm --thread <id>\); nothing changed/);
  assert.equal(open(w.root).length, 0);
});

test("an older braid reads a queued record as a timed wait: no request to the user, nothing to remind", () => {
  const w = world();
  oldWait(w.root, "0001", "the PM's go", "2026-12-08T18:00:00.000Z");  const [r] = open(w.root);
  // The request reader as it was before 0145 (src/braids/requests.ts isWait, isTimedWait; src/board/waits.ts remindable;
  // src/board/signals.ts: an open request that isn't a wait is the user's), on the record as it is stored.
  const oldIsWait = (x: any) => x.to !== undefined && (/^\d{4}$/.test(x.to) || x.to === "self");
  const oldIsTimedWait = (x: any) => x.to === "self";
  const oldRemindable = (x: any) => x.state === "open" && /^\d{4}/.test(x.id) && ((oldIsWait(x) && !oldIsTimedWait(x)) || (x.to === "pm" && x.forwarded === undefined));
  const stored = JSON.parse(git(w.root, "show", `braid-records:requests/${r.code}.json`));
  const asOld = { id: stored.item, to: stored.to, state: "open" };
  assert.equal(oldIsWait(asOld), true, "a wait, so not the user's need");
  assert.equal(oldRemindable(asOld), false, "nobody reminded");
  assert.equal(Rec.conditionEnding(r, { pr: () => null, now: at(-60) }), null);
});

// The PM's eight cases of 2026-12-07, on made-up braids: two running, one on the PM, four for the PM's go, one held.
const NOW = new Date("2026-12-07T16:40:00Z");
const ago = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const story = (number: string, status = "In Progress"): any => ({ number, folder: `braids/${number}-x`, brief: { id: number, title: `T ${number}`, status, labels: [], dependencies: [], body: "" }, strands: [] });
const goal = (number: string, statuses: string[]): any => ({ ...story(number), strands: statuses.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/${number}-x/${i}`, brief: { id: `${number}/${String.fromCharCode(65 + i)}`, title: "S", status: s, labels: [], dependencies: [], body: "" } })) });
const pr = (number: number, checks = "passing"): any => ({ number, url: "u", state: "open", checks, head: "abc", base: "main" });
const queued = (id: string, minutes: number, until: string | null, text: string): any => Rec.newRecord({ id, kind: "question", text, at: ago(minutes), thread: `co-${id}`, to: "self", doneWhen: until === null ? "queued" : `time:${until}`, queue: { for: "pm", until }, code: `q-q${id}` });
const hold: any = { braid: "0308", reason: "hold", words: "postpone until after the release", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "pm", who: "user", waitsFor: null, at: ago(2 * 1440) };
const BRAIDS = [goal("0301", ["Done", "In Progress"]), story("0302"), story("0303"), goal("0304", ["Done", "In Progress", "To Do"]), story("0305"), story("0306"), story("0307"), story("0308")];
const GH = { status: { state: "ok" }, prs: new Map([["0302", pr(88, "pending")], ["0303", pr(91)], ["0308", pr(74)]]) };
const T3 = (extra: object = {}): any => ({
  status: { state: "ok" },
  threads: new Map([["0301/B", [{ id: "w301", role: "worker", pending: 0, link: null }]]]),
  coordinators: new Map([["0302", { id: "c302", link: null }]]),
  idleCoordinators: new Map(["0303", "0304", "0305", "0306", "0307", "0308"].map((n) => [n, { id: `co-${n}`, link: null }])),
  states: new Map([[PM, "idle"]]),
  ...extra,
});
const WAITS = [queued("0304", 180, "2026-12-08T18:00:00.000Z", "the PM's go for strand 0304/C when a slot frees"), queued("0305", 3 * 1440, "2026-12-12T09:00:00.000Z", "the PM's go for strand 0305/B"), queued("0306", 300, "2026-12-12T09:00:00.000Z", "the PM's go at the build slot"), queued("0307", 1440, "2026-12-12T09:00:00.000Z", "after the demo")];
const HANDOVER = { ...Rec.newRecord({ id: "0303", kind: "review", text: "ready", at: ago(25), thread: "co-0303", to: "pm", pr: 91, code: "q-h303" }), pm: PM };
const plans = [{ slug: "dev-machine", branch: "pm/dev-machine", error: null, plan: { title: "Dev machine", goal: "g", state: "running", thread: PM, hold: null, next: null, digest: null, limit: 3, queue: [], rows: ["0301", "0302", "0304", "0305", "0306", "0307", "0308"].map((b, i) => ({ row: `P${i + 1}`, braid: b, title: `T ${b}`, state: "running" })) }, sprinters: [{ braid: "0303", thread: "co-0303", pm: PM, at: ago(60) }] }];
const sig = (extra: object = {}, seen: Record<string, number> = {}): any => {
  const c = signals.brokeClock(Object.fromEntries(Object.entries(seen).map(([k, m]) => [k, ago(m)])), NOW);
  return { now: NOW, requests: new Map(), open: [HANDOVER], waits: WAITS, pauses: new Map([["0308", hold]]), alarm: c.alarm, plans, ...extra };
};

test("the PM's eight cases: Working holds only what runs; the braids waiting for the PM's go (records from before 0171) are Queued after the line, oldest first, not in the line; the held one Held", () => {
  const board = model.toBoard("atlas", BRAIDS, GH, T3(), sig());
  const row = (id: string) => {
    const c = board.braids.find((b: any) => b.id === id);
    return [c.lane, c.waitsOn?.reason ?? null, c.queue === null ? null : `${c.queue.place}${c.queue.outside === true ? " outside" : ""}`];
  };
  const table: [string, unknown[]][] = [
    ["0301", ["In Progress", null, null]], // a worker of 0301/B runs
    ["0302", ["In Progress", null, null]], // its coordinator watches a follow-up PR, checks pending
    ["0303", ["In Progress", "pm", null]], // a sprinter's PR handed to its PM
    ["0304", ["Queued", null, "4 outside"]], // waiting 3h
    ["0305", ["Queued", null, "1 outside"]], // 3 days
    ["0306", ["Queued", null, "3 outside"]], // 5h
    ["0307", ["Queued", null, "2 outside"]], // 1 day
    ["0308", ["Held", null, null]], // postponed by the user, recorded as a hold; its open PR alone doesn't make Working
  ];
  for (const [id, want] of table) {
    assert.deepEqual(row(id), want, id);
  }
  assert.equal(board.braids.find((b: any) => b.id === "0303").waitsOn.words, "PR #91 handed to the PM");
  assert.deepEqual(board.braids.find((b: any) => b.id === "0304").waits, [], "the queued record is the card's place, not a wait line");
  assert.deepEqual(["0301", "0304"].map((id) => model.progressOf(board.braids.find((b: any) => b.id === id))), ["started 1/2", "started 1/3"]);
  assert.equal(cmd.laneWords(board.braids.find((b: any) => b.id === "0304")), "Queued (not in the line · started 1/3)");
  assert.deepEqual(board.lanes, ["In Progress", "Queued", "Held", "To Do", "Done"]);
});

test("a queued braid keeps its other state: a question to the user marks it and it keeps its place in Queued; a hold wins; something running is Working", () => {
  const question = Rec.newRecord({ id: "0305", kind: "question", text: "Two tabs or three?", at: ago(5), thread: "co-0305", code: "q-u305" });
  const asking = model.toBoard("atlas", BRAIDS, GH, T3(), sig({ open: [HANDOVER, question] })).braids.find((b: any) => b.id === "0305");
  assert.deepEqual([asking.lane, asking.queue?.place, asking.need?.verb], ["Queued", 1, "asked"]);
  const heldToo = model.toBoard("atlas", BRAIDS, GH, T3(), sig({ pauses: new Map([["0304", { ...hold, braid: "0304" }]]) })).braids.find((b: any) => b.id === "0304");
  assert.deepEqual([heldToo.lane, heldToo.waitsOn], ["Held", null]);
  const running = model.toBoard("atlas", BRAIDS, GH, T3({ coordinators: new Map([["0304", { id: "co-0304", link: null }]]) }), sig()).braids.find((b: any) => b.id === "0304");
  assert.deepEqual([running.lane, running.waitsOn], ["In Progress", null], "the go came: its coordinator runs (an old record says nothing then)");
  const unread = model.toBoard("atlas", BRAIDS, GH, T3({ status: { state: "unavailable", reason: "x" } }), sig()).braids.find((b: any) => b.id === "0306");
  assert.equal(unread.lane, "In Progress", "T3 unread: what runs can't be told");
  // The other reasons, first match winning.
  const onBraid = { ...Rec.newRecord({ id: "0306", kind: "question", text: "waits on 0304", at: ago(40), thread: "co-0306", to: "0304", doneWhen: "braid:0304", code: "q-b306" }) };
  const timed = Rec.newRecord({ id: "0307", kind: "question", text: "CI quota resets", at: ago(120), thread: "co-0307", to: "self", doneWhen: `time:${new Date(NOW.getTime() + 60 * 60_000).toISOString()}`, code: "q-t307" });
  const other = model.toBoard("atlas", BRAIDS, GH, T3(), sig({ waits: [onBraid, timed] })).braids;
  assert.deepEqual(["0306", "0307"].map((id) => [other.find((b: any) => b.id === id).lane, other.find((b: any) => b.id === id).waitsOn?.label]), [["In Progress", "braid 0304"], ["In Progress", `until ${new Date(NOW.getTime() + 60 * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`]]);
  const nothing = model.toBoard("atlas", BRAIDS, GH, T3(), sig({ waits: [] })).braids.find((b: any) => b.id === "0306");
  assert.deepEqual([nothing.lane, nothing.waitsOn], ["In Progress", null], "no reason: the stall rules decide, as before");
});

test("a queued braid is never stalled or nudged, however long its clock ran; without its record the same braid is", () => {
  const seen = { "0306 stalled": 70, "0304 coordinator stalled": 70, "0304/B stalled": 70 };
  // No coordinator thread to nudge first, so a stall shows after its ten minutes.
  const t3 = T3({ idleCoordinators: new Map() });
  for (const id of ["0304", "0306"]) {
    const card = model.toBoard("atlas", BRAIDS, GH, t3, sig({}, seen)).braids.find((b: any) => b.id === id);
    assert.deepEqual([card.lane, card.reason, card.need], ["Queued", null, null], id);
    const bare = model.toBoard("atlas", BRAIDS, GH, t3, sig({ waits: [] }, seen)).braids.find((b: any) => b.id === id);
    assert.equal(bare.reason, "stalled", `${id} without its queue`);
  }
  // No stall condition holds, so the board's nudge (which follows a holding stall alarm) never starts.
  const c = signals.brokeClock({}, NOW);
  model.toBoard("atlas", BRAIDS, GH, T3(), { ...sig(), alarm: c.alarm, clock: c });
  const alarms: any[] = [];
  for (const b of BRAIDS.filter((x: any) => ["0304", "0305", "0306", "0307"].includes(x.number))) {
    alarms.push(...model.toCard(b, GH, T3(), sig()).alarms);
  }
  assert.ok(alarms.every((a) => a.reason !== "stalled" || a.holds !== true), JSON.stringify(alarms.filter((a) => a.holds === true)));
});

test("past its until time an old record's braid stays Queued; the board reminds the PM once, never the coordinator, never again", async () => {
  const late = queued("0304", 3 * 1440, ago(30), "the PM's go");
  const card = model.toBoard("atlas", BRAIDS, GH, T3(), sig({ waits: [late] })).braids.find((b: any) => b.id === "0304");
  assert.deepEqual([card.lane, card.queue.outside, card.reason], ["Queued", true, null]);
  // In no running programme an old record keeps its badge, until time and all.
  const alone = model.toBoard("atlas", BRAIDS, GH, T3(), sig({ waits: [late], plans: [] })).braids.find((b: any) => b.id === "0304");
  assert.deepEqual([alone.lane, alone.waitsOn.reason, alone.waitsOn.passed], ["In Progress", "pm-go", true]);

  const w = world();
  oldWait(w.root, "0001", "the PM's go for 0001/B", "2026-12-07T12:00:00.000Z");
  const [r] = open(w.root);
  assert.equal(waits.remindable(r), true);
  const sent: { thread: string; text: string }[] = [];
  const t3 = (_root: string, args: readonly string[]) => (sent.push({ thread: args[2] as string, text: args[3] as string }), Promise.resolve({ status: 0, stdout: "", stderr: "" }));
  const good = { sig: { pauses: new Map(), plans: [{ slug: "p", branch: "pm/p", error: null, plan: { thread: PM, rows: [{ row: "P1", braid: "0001", title: "x", state: "running" }] } }] }, t3: { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: CO, link: null }]]), states: new Map([[PM, "idle"], [CO, "idle"]]) } };
  const step = reminder(t3);
  for (const m of [0, 60, 119]) {
    await step({ root: w.root, good }, at(m), () => undefined);
  }
  assert.equal(sent.length, 0, "nothing before the until time, however long it waited");
  await step({ root: w.root, good }, at(121), () => undefined);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.thread, PM);
  assert.match(sent[0]?.text ?? "", /^Gentle reminder: braid 0001 is still queued for your go, past its until time /);
  for (const m of [122, 300, 2000]) {
    await step({ root: w.root, good }, at(m), () => undefined);
  }
  assert.equal(sent.length, 1, "once");
  assert.equal(open(w.root)[0].events.filter((e: any) => e.event === "reminded").length, 1);
});

test("the programme counts running (waits included), queued and held, a sprinter's item too, and a queued row reads queued; on two projects alike", () => {
  for (const repo of ["atlas", "kiln"]) {
    const board = model.toBoard(repo, BRAIDS, GH, T3(), sig());
    const p = board.programmes[0];
    assert.deepEqual([p.running, p.queued, p.waiting, p.onHold], [3, 4, 1, 1], repo);
    assert.deepEqual(p.rows.map((r: any) => r.state), ["running", "running", "queued", "queued", "queued", "queued", "held"], repo);
    assert.equal(p.rows[2].queue.outside, true);
    assert.deepEqual(p.sprinters.map((s: any) => [s.id, s.state, s.detail]), [["0303", "waiting", "waits on the PM · since 25m"]]);
  }
});
