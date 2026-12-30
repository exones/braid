// 0071/B: `braid eta` sets and moves an estimate on an open request and refuses a closed one; the running board reminds a
// wait's addressee at most hourly and not before its estimate, escalates a missed estimate to the PM once per estimate, and
// skips the user and held or paused braids; a card with an open wait never reads stalled, a missed estimate or a gone
// addressee does.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const { reminder }: any = await load("../../dist/board/remind.js");
const { clock }: any = await load("../../dist/board/pause.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const demo: any = await load("../../dist/board/demo.js");

const ASKER = "22222222-aaaa-4bbb-8ccc-333333333333";
const CO2 = "c0002222-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-11-23T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const codeOf = (out: string): string => `q-${/^(?:[a-z]+-[a-z]+-|q-)([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(`no code in: ${out}`)}`;
const recordOf = (root: string, code: string): any => Rec.loadRecord(root).requests.find((r: any) => r.code === code);
const nameOf = (root: string, code: string): string => Rec.handleOf(recordOf(root, code));
const FIRST = "Gentle reminder: I'm still waiting for you.";

/** A wait of 0001 on 0002, opened at T0. */
const waitOn2 = (root: string): string => codeOf(Cmd.askCommand(root, ["0001", "Can search ship before reports?", "--to", "0002", "--done-when", "braid:0002", "--thread", ASKER], { now: () => T0 }));
const eta = (root: string, args: string[], now: Date): string => Cmd.etaCommand(root, args, { now: () => now });

test("braid eta sets an estimate, a later call moves it, each an eta event with its why; `braid requests` shows them", () => {
  const w = world();
  const code = waitOn2(w.root);
  const out = eta(w.root, [code, "40m", "after strand 0002/C merges"], at(10));
  assert.equal(out, `${nameOf(w.root, code)} (0001, to braid 0002): expected by ${clock(at(50).toISOString(), at(10))} (in 40 min; ${Cmd.zoneOf(at(50))})\n`);
  let r = recordOf(w.root, code);
  assert.equal(r.eta, at(50).toISOString());
  assert.deepEqual(r.events.at(-1), { event: "eta", at: at(10).toISOString(), by: "coordinator", text: at(50).toISOString(), reason: "after strand 0002/C merges" });
  const moved = eta(w.root, [code, "1h30m"], at(20));
  assert.match(moved, new RegExp(`expected by ${clock(at(110).toISOString(), at(20))} \\(in 1h 30m; local time, UTC[+-]\\d\\d:\\d\\d\\); was ${clock(at(50).toISOString(), at(20))}`));
  r = recordOf(w.root, code);
  assert.equal(r.eta, at(110).toISOString(), "the newest eta event wins");
  assert.equal(r.events.filter((e: any) => e.event === "eta").length, 2);
  const history = Cmd.requestsCommand(w.root, [code]);
  assert.match(history, /eta 2026-11-23T11:50:00.000Z/);
  assert.match(history, /eta +the 0002 coordinator: 2026-11-23T10:50:00.000Z \(reason: after strand 0002\/C merges\)/);
  const list = Cmd.requestsCommand(w.root, [], { gh: w.opts.gh, now: () => at(20) });
  assert.match(list, new RegExp(`expected by ${clock(at(110).toISOString(), at(20))} {2}Can search ship`));
});

test("braid eta takes a time of day (tomorrow once passed) or an ISO time, and refuses a closed request, a past or unreadable time", () => {
  const w = world();
  const code = waitOn2(w.root);
  const now = at(0);
  const local = new Date(now);
  local.setHours(now.getHours() + 2, 15, 0, 0);
  const hhmm = `${String(local.getHours()).padStart(2, "0")}:15`;
  eta(w.root, [code, hhmm], now);
  assert.equal(recordOf(w.root, code).eta, local.toISOString());
  const earlier = new Date(now);
  earlier.setHours(now.getHours() - 1, 0, 0, 0);
  eta(w.root, [code, `${String(earlier.getHours()).padStart(2, "0")}:00`], now);
  assert.equal(Date.parse(recordOf(w.root, code).eta) - earlier.getTime(), 86_400_000, "a time already past today is tomorrow's");
  eta(w.root, [code, "2026-11-24T09:00:00Z"], now);
  assert.equal(recordOf(w.root, code).eta, "2026-11-24T09:00:00.000Z");
  assert.throws(() => eta(w.root, [code, "soon"], now), /soon is not a duration or a time to come/);
  assert.throws(() => eta(w.root, [code, "2026-11-01T09:00:00Z"], now), /not a duration or a time to come/);
  assert.throws(() => eta(w.root, [code], now), /usage: braid eta/);
  Cmd.withdrawCommand(w.root, [code, "--why", "not needed"]);
  const before = recordOf(w.root, code).events.length;
  assert.throws(() => eta(w.root, [code, "2h"], now), new RegExp(`${nameOf(w.root, code)} is withdrawn \\(closed .*\\); an estimate is only for an open request; nothing changed`));
  assert.equal(recordOf(w.root, code).events.length, before);
  assert.throws(() => eta(w.root, ["q-zzzz", "2h"], now), /no request q-zzzz/);
});

/** A board's good read as the reminder step reads it. */
function good(opts: { coordinators?: Record<string, string>; pm?: boolean; paused?: string[]; t3ok?: boolean } = {}): any {
  const states = new Map<string, string>([[ASKER, "idle"], ...Object.values(opts.coordinators ?? {}).map((t) => [t, "idle"] as [string, string]), ...(opts.pm === true ? [[PM, "idle"] as [string, string]] : [])]);
  return {
    sig: {
      pauses: new Map((opts.paused ?? []).map((b) => [b, { braid: b }])),
      plans: opts.pm === true ? [{ slug: "p", branch: "pm/p", error: null, plan: { thread: PM, rows: [{ row: "P1", braid: "0001", title: "x", state: "running" }] } }] : [],
    },
    t3: { status: { state: opts.t3ok === false ? "unavailable" : "ok", reason: "x" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map(Object.entries(opts.coordinators ?? {}).map(([n, id]) => [n, { id, link: null, provider: null, model: null }])), states },
  };
}

function sender() {
  const sent: { thread: string; text: string }[] = [];
  let fail = 0;
  const t3 = (_root: string, args: readonly string[]) => {
    assert.deepEqual(args.slice(0, 2), ["thread", "send"]);
    if (fail > 0) {
      fail--;
      return Promise.resolve({ status: 1, stdout: "", stderr: "t3 is not running" });
    }
    sent.push({ thread: args[2] as string, text: args[3] as string });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  return { t3, sent, failNext: (n: number) => (fail = n) };
}
const warnings: string[] = [];
const warn = (line: string) => void warnings.push(line);
const reminded = (root: string, code: string) => recordOf(root, code).events.filter((e: any) => e.event === "reminded");

test("the addressee is reminded an hour after the wait opened, then 3 hours after that, each recorded as reminded by the board", async () => {
  const w = world();
  const code = waitOn2(w.root);
  const s = sender();
  const step = reminder(s.t3);
  const g = good({ coordinators: { "0002": CO2 } });
  await step({ root: w.root, good: g }, at(59), warn);
  assert.equal(s.sent.length, 0, "not before an hour");
  await step({ root: w.root, good: g }, at(60), warn);
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0]?.thread, CO2);
  assert.ok(s.sent[0]?.text.startsWith(FIRST), s.sent[0]?.text);
  assert.equal(s.sent[0]?.text, `${FIRST} ${nameOf(w.root, code)} from the 0001 coordinator (item 0001): Can search ship before reports? Done when braid 0002 is merged into main. Say when you expect it: braid eta ${nameOf(w.root, code)} 2h 'why' (a duration, or a time such as 16:30).`);
  assert.deepEqual(reminded(w.root, code), [{ event: "reminded", at: at(60).toISOString(), by: "board", text: "sent to the 0002 coordinator" }]);
  await step({ root: w.root, good: g }, at(100), warn);
  await reminder(s.t3)({ root: w.root, good: g }, at(110), warn);
  await step({ root: w.root, good: g }, at(239), warn);
  assert.equal(s.sent.length, 1, "within three hours nothing more, also from a restarted board");
  await step({ root: w.root, good: g }, at(240), warn);
  assert.equal(s.sent.length, 2);
  assert.equal(reminded(w.root, code).length, 2);
});

test("not before the estimate; once it has passed, reminded at growing gaps, the PM told once per estimate, a new estimate starts again", async () => {
  const w = world();
  const code = waitOn2(w.root);
  eta(w.root, [code, "3h", "after 0002/C"], at(10)); // expected at(190)
  const s = sender();
  const step = reminder(s.t3);
  const g = good({ coordinators: { "0002": CO2 }, pm: true });
  await step({ root: w.root, good: g }, at(120), warn);
  assert.equal(s.sent.length, 0, "the estimate holds reminders off");
  await step({ root: w.root, good: g }, at(190), warn);
  const missed = clock(at(190).toISOString(), at(190));
  assert.deepEqual(s.sent.map((x) => x.thread), [PM, CO2]);
  assert.equal(s.sent[0]?.text, `From the board: 0001 waits on braid 0002 (${nameOf(w.root, code)}: Can search ship before reports?) past its estimate ${missed}. The 0002 coordinator keeps getting reminders. See braid requests ${nameOf(w.root, code)}.`);
  assert.match(s.sent[1]?.text ?? "", new RegExp(`Your estimate ${missed} has passed; set a new one: braid eta ${nameOf(w.root, code)} 2h 'why'\\.$`));
  assert.deepEqual(reminded(w.root, code).map((e: any) => [e.text, e.reason]), [["sent to the PM", `missed its estimate ${missed}`], ["sent to the 0002 coordinator", undefined]]);
  await step({ root: w.root, good: g }, at(370), warn);
  assert.deepEqual(s.sent.map((x) => x.thread), [PM, CO2, CO2], "the PM once; the coordinator again three hours later");
  eta(w.root, [code, "1h"], at(380)); // expected at(440)
  await step({ root: w.root, good: g }, at(439), warn);
  assert.equal(s.sent.length, 3);
  await step({ root: w.root, good: g }, at(440), warn);
  assert.deepEqual(s.sent.slice(3).map((x) => x.thread), [PM, CO2], "a second miss escalates again");
});

test("a waited-on braid with no coordinator: the PM of a PM-run braid is reminded; with neither, nobody", async () => {
  const w = world();
  const code = waitOn2(w.root);
  const s = sender();
  await reminder(s.t3)({ root: w.root, good: good({ pm: true }) }, at(60), warn);
  assert.equal(s.sent[0]?.thread, PM);
  assert.match(s.sent[0]?.text ?? "", new RegExp(`^${FIRST} ${nameOf(w.root, code)} from the 0001 coordinator \\(item 0001\\) to braid 0002, which has no coordinator yet: `));
  assert.deepEqual(reminded(w.root, code).map((e: any) => e.text), ["sent to the PM"]);
  const w2 = world();
  waitOn2(w2.root);
  const s2 = sender();
  await reminder(s2.t3)({ root: w2.root, good: good() }, at(60), warn);
  await reminder(s2.t3)({ root: w2.root, good: good({ coordinators: { "0002": CO2 }, t3ok: false }) }, at(60), warn);
  assert.equal(s2.sent.length, 0, "gone: no thread to send to; T3 unread: nothing told");
});

test("never a held or paused braid, asking or waited on, and never the user; a request to the PM reminds the PM", async () => {
  const w = world();
  waitOn2(w.root);
  codeOf(Cmd.askCommand(w.root, ["--context", "Why.", "0001/A", "Which rounding?", "--thread", ASKER], { now: () => T0 }));
  const s = sender();
  await reminder(s.t3)({ root: w.root, good: good({ coordinators: { "0002": CO2 }, paused: ["0001"] }) }, at(200), warn);
  await reminder(s.t3)({ root: w.root, good: good({ coordinators: { "0002": CO2 }, paused: ["0002"] }) }, at(200), warn);
  assert.equal(s.sent.length, 0, "held or paused asker or addressee, and the user's question, get nothing");
  const toPm = Rec.openRequest(w.root, { id: "0002", kind: "question", text: "Approve the layout?", at: T0.toISOString(), thread: ASKER, to: "pm", pm: PM }).code;
  await reminder(s.t3)({ root: w.root, good: good({ coordinators: { "0002": CO2 }, pm: true }) }, at(200), warn);
  assert.deepEqual(s.sent.map((x) => x.thread).sort(), [CO2, PM].sort());
  assert.deepEqual(reminded(w.root, toPm).map((e: any) => e.text), ["sent to the PM"]);
});

test("a failed send records nothing and is sent at the next refresh, once", async () => {
  const w = world();
  const code = waitOn2(w.root);
  const s = sender();
  const step = reminder(s.t3);
  s.failNext(1);
  warnings.length = 0;
  await step({ root: w.root, good: good({ coordinators: { "0002": CO2 } }) }, at(60), warn);
  assert.equal(reminded(w.root, code).length, 0);
  assert.match(warnings.join("\n"), new RegExp(`the reminder of ${code} \\(0001\\) failed \\(t3 is not running\\)`));
  await step({ root: w.root, good: good({ coordinators: { "0002": CO2 } }) }, at(61), warn);
  await step({ root: w.root, good: good({ coordinators: { "0002": CO2 } }) }, at(62), warn);
  assert.equal(s.sent.length, 1);
  assert.equal(reminded(w.root, code).length, 1);
});

// The cards: demo braid 0007 (three strands) and a lone braid, with an open wait of their own.
const NOW = new Date("2026-11-15T12:00:00Z");
const ago = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const base = demo.demoBraids().find((b: any) => b.number === "0007");
const braid = (strands = true) => ({ ...base, brief: { ...base.brief, status: "In Progress" }, strands: strands ? base.strands.map((s: any, i: number) => ({ ...s, brief: { ...s.brief, status: i === 0 ? "Done" : i === 1 ? "In Progress" : "To Do" } })) : [] });
const GH = { status: { state: "ok" }, prs: new Map() };
const T3 = (coordinator2 = true, ok = true) => ({ status: ok ? { state: "ok" } : { state: "unavailable", reason: "x" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map(coordinator2 ? [["0002", { id: CO2, link: null, provider: null, model: null }]] : []), states: new Map(coordinator2 ? [[CO2, "idle"]] : []) });
const wait = (extra: object = {}) => ({ ...Rec.newRecord({ id: "0007/B", kind: "question", text: "Can search ship?", at: ago(90), thread: ASKER, to: "0002", doneWhen: "braid:0002", code: "q-w001" }), ...extra });
function sig(waits: object[], held: Record<string, number> = {}, pauses: string[] = []) {
  const c = signals.brokeClock(Object.fromEntries(Object.entries(held).map(([k, m]) => [k, ago(m)])), NOW);
  return { now: NOW, requests: new Map(), waits, alarm: c.alarm, pauses: new Map(pauses.map((b) => [b, { braid: b, reason: "hold", by: "user", at: ago(5), provider: null, resumeAt: null }])), clock: c };
}

test("a card with an open wait never reads stalled, the braid's nor its strands', however long its clock ran", () => {
  for (const b of [braid(), braid(false)]) {
    const held = { "0007 coordinator stalled": 60, "0007 stalled": 60, "0007/B stalled": 60 };
    const c = model.toCard(b, GH, T3(), sig([wait()], held));
    assert.notEqual(c.reason, "stalled", `${b.strands.length} strands: ${c.need?.text}`);
    assert.ok(c.strands.every((s: any) => s.reason !== "stalled"));
    const without = model.toCard(b, GH, T3(), sig([], held));
    assert.equal(without.reason, "stalled", "the same card without the wait is stalled");
  }
});

test("a wait past its estimate reads stalled at once, with the estimate; a new estimate clears it", () => {
  for (const b of [braid(), braid(false)]) {
    const missed = model.toCard(b, GH, T3(), sig([wait({ eta: ago(20) })]));
    assert.deepEqual([missed.lane, missed.reason, missed.need?.text, missed.need?.since], ["In Progress", "stalled", `Stalled: waiting on braid 0002 past its estimate ${clock(ago(20), NOW)}`, ago(20)]);
    assert.equal(model.toCard(b, GH, T3(), sig([wait({ eta: ago(-30) })])).lane, "In Progress", "an estimate still to come: waits on another braid, badge (0145)");
    assert.equal(model.toCard(b, GH, T3(), sig([wait({ eta: ago(20) })], {}, ["0007"])).reason, null, "held: no stall");
    assert.equal(model.toCard(b, GH, T3(), sig([wait({ eta: ago(20) })], {}, ["0002"])).reason, null, "the braid it waits on is held: no stall");
  }
});

test("a braid with an open question and a missed estimate or a gone addressee shows the question first and the red line under it", () => {
  for (const [t3, extra, text] of [
    [T3(), { eta: ago(20) }, `Stalled: waiting on braid 0002 past its estimate ${clock(ago(20), NOW)}`],
    [T3(false), {}, "Stalled: waiting on braid 0002, whose coordinator is gone"],
  ] as const) {
    const question = Rec.newRecord({ id: "0007", kind: "question", text: "Which rounding rule?", at: ago(5), thread: ASKER, code: "q-q001" });
    const s: any = sig([wait(extra)], { "0007 wait stalled": 12 });
    s.requests = new Map([["0007", question]]);
    const c = model.toCard(braid(false), GH, t3, s);
    assert.equal(c.need?.code, "q-q001", "the question first");
    assert.equal(c.need?.also?.text, text, "the red line under it");
    assert.equal(c.need?.also?.kind, "stalled");
  }
});

test("a wait whose addressee is gone reads stalled after ten minutes, naming the braid", () => {
  for (const b of [braid(), braid(false)]) {
    const first = sig([wait()]);
    const firstCard = model.toCard(b, GH, T3(false), first);
    first.clock.settle(firstCard.alarms);
    assert.equal(firstCard.lane, "In Progress", "not at once: waits on another braid, badge (0145)");
    assert.ok(Object.hasOwn(first.clock.seen(), "0007 wait stalled"), "its clock starts");
    const gone = model.toCard(b, GH, T3(false), sig([wait()], { "0007 wait stalled": 12 }));
    assert.deepEqual([gone.lane, gone.reason, gone.need?.text, gone.need?.since], ["In Progress", "stalled", "Stalled: waiting on braid 0002, whose coordinator is gone", ago(12)]);
    const back = sig([wait()], { "0007 wait stalled": 12 });
    const backCard = model.toCard(b, GH, T3(true), back);
    back.clock.settle(backCard.alarms);
    assert.equal(backCard.lane, "In Progress", "a coordinator thread again, idle: the badge (0145)");
    assert.ok(!Object.hasOwn(back.clock.seen(), "0007 wait stalled"), "clock cleared");
    assert.equal(model.toCard(b, GH, T3(false, false), sig([wait()], { "0007 wait stalled": 12 })).reason, null, "T3 unread: can't be told");
  }
});

test("braid eta works through the CLI: sets the estimate on an open request", async () => {
  const { spawnSync } = await import("node:child_process");
  const w = world();
  const code = waitOn2(w.root);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), "eta", code, "2h", "after 0002/C"], { encoding: "utf8", cwd: w.root });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith(`${nameOf(w.root, code)} (0001, to braid 0002): expected by `), r.stdout);
  assert.match(r.stdout, /\(in 2h; local time, UTC[+-]\d\d:\d\d\)/);
  assert.ok(recordOf(w.root, code).eta, "the estimate is set");
});

test("the limit clash (0080/E): an addressee whose last run failed on a usage limit counts as paused and isn't reminded", async () => {
  const w = world();
  waitOn2(w.root);
  const s = sender();
  const g = good({ coordinators: { "0002": CO2 } });
  const limited = { ...g, sig: { ...g.sig, failures: new Map([[CO2, { kind: "limit", short: "Usage limit", full: "You've hit your usage limit" }]]) } };
  await reminder(s.t3)({ root: w.root, good: limited }, at(60), warn);
  assert.equal(s.sent.length, 0, "only the resume reaches it");
  const other = { ...g, sig: { ...g.sig, failures: new Map([[CO2, { kind: "provider", short: "Provider rate limit", full: "429" }]]) } };
  await reminder(s.t3)({ root: w.root, good: other }, at(60), warn);
  assert.equal(s.sent.length, 1, "a provider's 429 is not the account's limit: reminded as before");
});

// 0108: through the notice gate (src/board/notices.ts): the reminder goes at the refresh's flush and is recorded at the next ask;
// a failed send reaches the sender (warned, nothing recorded) and is sent again, once.
test("through the gate: the reminder is sent at the flush, recorded at the next refresh, once; a failed send is retried and recorded once", async () => {
  const { noticeGate }: any = await load("../../dist/board/notices.js");
  const w = world();
  const code = waitOn2(w.root);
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
  const step = reminder(gate.run);
  const g = good({ coordinators: { "0002": CO2 } });
  const run = async (m: number) => {
    await step({ root: w.root, good: g }, at(m), warn);
    await gate.flush(at(m));
  };
  await run(60);
  assert.deepEqual([sent.length, reminded(w.root, code).length], [0, 0], "the first combined send failed: nothing sent, nothing recorded");
  await run(61);
  assert.equal(reminded(w.root, code).length, 0, "the sender was told of the failure and recorded nothing");
  assert.ok(warnings.some((l) => l.includes("the reminder of") && l.includes("t3 is not running")), "warned");
  await run(62);
  assert.equal(sent.length, 1, "sent once");
  assert.ok(sent[0]?.startsWith(`${CO2}: ${FIRST}`));
  await run(63);
  assert.equal(reminded(w.root, code).length, 1, "recorded once, after the message went");
  await run(64);
  assert.deepEqual([sent.length, reminded(w.root, code).length], [1, 1]);
});

test("0183/C: a request the user snoozed reminds nobody until its time; a programme's snooze leaves the agents' waits reminded", async () => {
  const w = world();
  const wait = waitOn2(w.root);
  const toPm = Rec.openRequest(w.root, { id: "0002", kind: "question", text: "Approve the layout?", at: T0.toISOString(), thread: ASKER, to: "pm", pm: PM }).code;
  const until = at(300).toISOString();
  const g = good({ coordinators: { "0002": CO2 }, pm: true });
  const snoozed = (snoozes: [string, string][]) => ({ ...g, sig: { ...g.sig, snoozes: new Map(snoozes.map(([of, u]) => [of, { at: T0.toISOString(), by: "user", until: u }])) } });
  const s = sender();
  // The PM-run plan of good() runs 0001: its programme `p` snoozed.
  await reminder(s.t3)({ root: w.root, good: snoozed([[toPm, until], ["pm/p", until]]) }, at(200), warn);
  assert.deepEqual(s.sent.map((x) => x.thread), [CO2], "the snoozed request to the PM is skipped; 0001's wait on 0002 is still reminded under its programme's snooze");
  assert.equal(reminded(w.root, wait).length, 1);
  await reminder(s.t3)({ root: w.root, good: snoozed([[toPm, until]]) }, at(301), warn);
  assert.deepEqual(s.sent.map((x) => x.thread), [CO2, PM], "its time passed: reminded");
});
test("braid eta names the time zone it read a bare time in, and its usage says so (0187/C, 8ci8)", () => {
  assert.match(Cmd.zoneOf(new Date("2026-06-01T10:00:00Z")), /^local time, UTC[+-]\d\d:\d\d$/);
  assert.throws(() => Cmd.etaCommand("/nowhere", ["x"]), /a time with no zone is this machine's local time/);
});
