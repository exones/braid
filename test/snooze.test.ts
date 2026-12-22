// 0183/C: a snooze is the user's, until a time, of one question or a whole programme. Its record is `snoozes/` on braid-requests:
// read in another checkout after a fetch, both devices' events kept with the newest counting, kept when an older braid writes, and a
// file that can't be read (or comes from a newer braid) shows the question. Times mean 09:00 local, over a weekend and a clock change.
// The board tells each asker once, over a failed send and a restart; `braid snooze` and the board's action refuse what isn't one.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, scratch, world } from "./support/done-fixtures.ts";

// The times below are Berlin's (a clock change on 25 Oct 2026); Node reads TZ at each date call.
process.env.TZ = "Europe/Berlin";

/* eslint-disable @typescript-eslint/no-explicit-any */
const S: any = await load("../../dist/braids/snooze.js");
const Snoozes: any = await load("../../dist/braids/snoozes.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Branch: any = await load("../../dist/braids/gitbranch.js");
const Tell: any = await load("../../dist/board/snoozetell.js");
const Cmd: any = await load("../../dist/commands/snooze.js");
const Req: any = await load("../../dist/commands/requests.js");
const Line: any = await load("../../dist/commands/snoozed-line.js");
const { planOf }: any = await load("../../dist/board/plans.js");

const ASKER = "22222222-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const OTHER = "c0003333-aaaa-4bbb-8ccc-333333333333";
const NOW = new Date("2026-12-21T10:00:00.000Z");
const hours = (h: number, from = NOW): Date => new Date(from.getTime() + h * 3_600_000);

test("the snooze file: read back as written; bad JSON, another file's name or a newer version read as nothing", () => {
  const f = { of: "q-ab12", events: [{ at: NOW.toISOString(), by: "user", until: hours(24).toISOString(), via: "board" }] };
  const text = S.serialiseSnoozeFile(f);
  assert.deepEqual(S.parseSnoozeFile("snoozes/q-ab12.json", text), f);
  assert.equal(S.snoozePath("pm/release-notes"), "snoozes/pm-release-notes.json");
  assert.deepEqual(S.parseSnoozeFile("snoozes/pm-p.json", S.serialiseSnoozeFile({ of: "pm/p", events: [] }))?.of, "pm/p");
  assert.equal(S.parseSnoozeFile("snoozes/q-ab12.json", "{not json"), null);
  assert.equal(S.parseSnoozeFile("snoozes/q-zz99.json", text), null, "a file whose name isn't its own");
  assert.equal(S.parseSnoozeFile("snoozes/q-ab12.json", text.replace('"version": 1', '"version": 2')), null, "a newer braid's");
});

test("two devices: both events are kept, in time order, and the newest counts", () => {
  const a = S.serialiseSnoozeFile({ of: "q-ab12", events: [{ at: hours(0).toISOString(), by: "user", until: hours(24).toISOString(), via: "board" }] });
  const b = S.serialiseSnoozeFile({ of: "q-ab12", events: [{ at: hours(1).toISOString(), by: "user", until: null, via: "cli" }] });
  for (const merged of [S.mergeSnoozeFile("snoozes/q-ab12.json", a, b), S.mergeSnoozeFile("snoozes/q-ab12.json", b, a)]) {
    const f = S.parseSnoozeFile("snoozes/q-ab12.json", merged);
    assert.deepEqual(f.events.map((e: any) => e.until), [hours(24).toISOString(), null]);
    assert.equal(S.lastOf(f).until, null, "the bring-back, newer, counts");
  }
});

test("the menu's times are 09:00 local: tomorrow, 3 days and next week (the next Monday), over a weekend and a clock change", () => {
  // Friday 23 Oct 2026, 15:00 in Berlin; summer time ends on Sunday 25 Oct.
  const fri = new Date("2026-10-23T13:00:00.000Z");
  const local = (d: Date) => [d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }), d.getHours(), d.getMinutes()];
  assert.deepEqual(local(S.choiceUntil("tomorrow", fri)), ["Sat 24 Oct", 9, 0]);
  assert.equal(S.choiceUntil("tomorrow", fri).toISOString(), "2026-10-24T07:00:00.000Z", "summer time");
  assert.deepEqual(local(S.choiceUntil("3d", fri)), ["Mon 26 Oct", 9, 0]);
  assert.equal(S.choiceUntil("3d", fri).toISOString(), "2026-10-26T08:00:00.000Z", "winter time: 25 hours more, still 09:00");
  assert.deepEqual(local(S.choiceUntil("next-week", fri)), ["Mon 26 Oct", 9, 0]);
  const sun = new Date("2026-10-25T20:00:00.000Z");
  assert.deepEqual(local(S.choiceUntil("next-week", sun)), ["Mon 26 Oct", 9, 0], "on a Sunday: the next day");
  const mon = new Date("2026-10-26T06:00:00.000Z");
  assert.deepEqual(local(S.choiceUntil("next-week", mon)), ["Mon 2 Nov", 9, 0], "on a Monday: a week on");
  assert.equal(S.untilWords("2026-10-26T08:00:00.000Z"), "Mon 26 Oct, 09:00");
});

test("braid snooze's --until: words, durations, dates and ISO times; a past time, one over a year away or no time is refused", () => {
  const fri = new Date("2026-10-23T13:00:00.000Z");
  const iso = (raw: string) => S.parseUntil(raw, fri)?.toISOString() ?? null;
  assert.equal(iso("tomorrow"), "2026-10-24T07:00:00.000Z");
  assert.equal(iso("next-week"), "2026-10-26T08:00:00.000Z");
  assert.equal(iso("next week"), "2026-10-26T08:00:00.000Z");
  assert.equal(iso("3d"), "2026-10-26T08:00:00.000Z");
  assert.equal(iso("5h"), "2026-10-23T18:00:00.000Z");
  assert.equal(iso("2026-10-30"), "2026-10-30T08:00:00.000Z");
  assert.equal(iso("2026-10-30 14:30"), "2026-10-30T13:30:00.000Z");
  assert.equal(iso("2026-10-30T14:30"), "2026-10-30T13:30:00.000Z");
  assert.equal(iso("2026-10-30T14:30:00Z"), "2026-10-30T14:30:00.000Z");
  for (const bad of ["soon", "2026-02-30", "2026-10-30 25:00", "", "0d"]) {
    assert.equal(bad === "0d" ? S.untilProblem(S.parseUntil(bad, fri) ?? new Date(Number.NaN), fri) !== null : iso(bad) === null, true, bad);
  }
  assert.equal(S.untilProblem(hours(-1), NOW), "it is in the past");
  assert.equal(S.untilProblem(hours(24 * 367), NOW), "it is more than a year away");
  assert.equal(S.untilProblem(hours(24 * 365), NOW), null);
  assert.throws(() => Cmd.untilFrom("2026-10-01", fri, "braid snooze"), /can't be a snooze's end: it is in the past; nothing changed/);
  assert.throws(() => Cmd.untilFrom("2028-01-01", fri, "braid snooze"), /more than a year away/);
  assert.throws(() => Cmd.untilFrom("soon", fri, "braid snooze"), /is no time/);
});

test("the asker's message is the brief's words", () => {
  assert.equal(S.snoozeMessage("still-meadow-f007", "2026-12-28T08:00:00.000Z"), "still-meadow-f007 snoozed by the user until Mon 28 Dec, 09:00. This is no answer: don't act on it and don't ask again. End your turn; the board shows it to the user again then.");
});

// --- The record, on two clones of one test repository (never the user's).

const fetched = (root: string): void => void git(root, "fetch", "-q", "origin", "+refs/heads/braid-requests:refs/remotes/origin/braid-requests");
const lastIn = (root: string, of: string): any => Snoozes.loadSnoozes(root).last.get(of) ?? null;
const open = (root: string, extra: object = {}): { code: string; handle: string } => Rec.openRequest(root, { id: "0001", kind: "question", text: "Which index first?", at: hours(-1).toISOString(), thread: ASKER, ...extra });

test("a snooze made in one checkout is read in another after a fetch; a bring-back too", () => {
  const w = world();
  const q = open(w.root);
  Snoozes.writeSnooze(w.root, q.code, hours(24).toISOString(), NOW.toISOString(), "board");
  fetched(w.worker);
  assert.equal(lastIn(w.worker, q.code)?.until, hours(24).toISOString());
  Snoozes.writeSnooze(w.worker, q.code, null, hours(1).toISOString(), "cli");
  fetched(w.root);
  assert.equal(lastIn(w.root, q.code)?.until, null);
});

test("two devices offline: both events are kept and the newest counts on both", () => {
  const w = world();
  const q = open(w.root);
  fetched(w.worker);
  const remote = git(w.worker, "remote", "get-url", "origin").trim();
  git(w.worker, "remote", "set-url", "origin", join(mkdtempSync(join(scratch, "gone-")), "none.git"));
  const offline = Snoozes.writeSnooze(w.worker, q.code, hours(48).toISOString(), hours(2).toISOString(), "board");
  assert.equal(offline.pushed, false, "stays local while offline");
  Snoozes.writeSnooze(w.root, q.code, hours(24).toISOString(), hours(1).toISOString(), "board");
  git(w.worker, "remote", "set-url", "origin", remote);
  // The next write of the offline device sends its local commit on top of the other's.
  Snoozes.writeSnooze(w.worker, "pm/other", hours(5).toISOString(), hours(3).toISOString(), "cli");
  fetched(w.root);
  for (const root of [w.root, w.worker]) {
    const f = Snoozes.loadSnoozes(root).files.get(q.code);
    assert.deepEqual(f.events.map((e: any) => e.until), [hours(24).toISOString(), hours(48).toISOString()], root === w.root ? "root" : "worker");
    assert.equal(lastIn(root, q.code).until, hours(48).toISOString(), "the newest counts");
  }
});

test("an older braid's write keeps snoozes/; a file that can't be read, or a newer braid's, is left out (its question shows)", () => {
  const w = world();
  const q = open(w.root);
  Snoozes.writeSnooze(w.root, q.code, hours(24).toISOString(), NOW.toISOString(), "board");
  // An older braid knows only requests/ (and holds/): it commits on top of the branch's tree with its own folders.
  const OLDER = { ...Rec.REQUESTS, folders: ["requests", "holds"], merge: undefined };
  Branch.writeBranch(w.worker, OLDER, () => ({ files: new Map([["requests/q-old1.json", "{}\n"]]), message: "docs(requests): an older braid" }));
  fetched(w.root);
  assert.equal(lastIn(w.root, q.code)?.until, hours(24).toISOString(), "kept");
  Branch.writeBranch(w.root, Rec.REQUESTS, () => ({ files: new Map([["snoozes/q-bad1.json", "{not json"], ["snoozes/q-new1.json", JSON.stringify({ version: 2, of: "q-new1", events: [{ at: NOW.toISOString(), by: "user", until: hours(9).toISOString() }] })]]), message: "x" }));
  const read = Snoozes.loadSnoozes(w.root);
  assert.deepEqual([read.last.has("q-bad1"), read.last.has("q-new1"), read.last.has(q.code)], [false, false, true]);
  // The record's own reader still reads its requests (the snooze files are no requests).
  assert.ok(Rec.loadRecord(w.root).requests.some((r: any) => r.code === q.code));
});

// --- Telling the askers.

const record = (code: string, extra: object = {}): any => ({ ...Rec.newRecord({ id: "0001", kind: "question", text: "x", at: NOW.toISOString(), thread: ASKER, code }), ...extra });
const file = (of: string, until: string | null, told: [string, string][] = [], at = NOW.toISOString()): any => ({ of, events: [{ at, by: "user", until, via: "board" }, ...told.map(([thread, f]) => ({ at, by: "board", told: thread, for: f }))] });
const PLAN = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: g", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0001 | One | running", "---", ""].join("\n"));

test("who is told: the asker; the PM too when it forwarded it; nobody for a T3 approval; a programme's PM and each other asker once", () => {
  const until = hours(24).toISOString();
  const plain = record("q-aa01");
  const fwd = record("q-aa02", { forwarded: NOW.toISOString(), pm: PM, to: "user" });
  const t3 = record("q-aa03", { kind: "action", doneWhen: "t3:thread-t3-12345678" });
  const files = new Map([["q-aa01", file("q-aa01", until)], ["q-aa02", file("q-aa02", until)], ["q-aa03", file("q-aa03", until)]]);
  const tells = Tell.owedTells(files, [plain, fwd, t3], [], NOW);
  assert.deepEqual(tells.map((t: any) => [t.of, t.thread]), [["q-aa01", ASKER], ["q-aa02", ASKER], ["q-aa02", PM]]);
  assert.equal(tells[0].message, S.snoozeMessage(Rec.handleOf(plain), until));
  // The programme: its PM once, and each other thread with a question open once, naming its questions.
  const other = record("q-aa04", { thread: OTHER });
  const two = record("q-aa05", { thread: OTHER });
  const own = { ...record("q-aa06", { thread: PM, by: "pm" }), id: "pm/p" };
  const pm = Tell.owedTells(new Map([["pm/p", file("pm/p", until)]]), [other, two, own, t3], [PLAN], NOW);
  assert.deepEqual(pm.map((t: any) => t.thread), [PM, OTHER]);
  assert.equal(pm[0].message, S.programmeSnoozeMessage("p", until));
  assert.equal(pm[1].message, S.snoozeMessage(`${Rec.handleOf(other)}, ${Rec.handleOf(two)}`, until));
  // Told already, a bring-back or a snooze over: nothing.
  assert.deepEqual(Tell.owedTells(new Map([["q-aa01", file("q-aa01", until, [[ASKER, NOW.toISOString()]])]]), [plain], [], NOW), []);
  assert.deepEqual(Tell.owedTells(new Map([["q-aa01", file("q-aa01", null)]]), [plain], [], NOW), []);
  assert.deepEqual(Tell.owedTells(new Map([["q-aa01", file("q-aa01", until)]]), [plain], [], hours(25)), []);
  // A new snooze of the same question is a new event: told again.
  const again = { of: "q-aa01", events: [...file("q-aa01", until, [[ASKER, NOW.toISOString()]]).events, { at: hours(1).toISOString(), by: "user", until: hours(30).toISOString(), via: "board" }] };
  assert.deepEqual(Tell.owedTells(new Map([["q-aa01", again]]), [plain], [], hours(2)).map((t: any) => t.thread), [ASKER]);
});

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

test("the board tells the asker once: a failed send is tried again, a restarted board sends nothing new, a second board reads the told", async () => {
  const w = world();
  const q = open(w.root);
  Snoozes.writeSnooze(w.root, q.code, hours(24).toISOString(), NOW.toISOString(), "board");
  const good = { board: { questions: [{ code: q.code }] }, t3: { status: { state: "ok" }, states: new Map() }, sig: { plans: [] } };
  const warnings: string[] = [];
  const warn = (line: string) => void warnings.push(line);
  const s = sender();
  s.failNext(1);
  await Tell.snoozeTeller(s.t3)({ root: w.root, good }, hours(0.1), warn);
  assert.equal(s.sent.length, 0, "the send failed");
  assert.match(warnings[0] ?? "", /the snooze message of q-\w+ failed \(t3 is not running\); retrying at each refresh/);
  const teller = Tell.snoozeTeller(s.t3);
  await teller({ root: w.root, good }, hours(0.2), warn);
  await teller({ root: w.root, good }, hours(0.3), warn);
  assert.deepEqual(s.sent, [{ thread: ASKER, text: S.snoozeMessage(q.handle, hours(24).toISOString()) }], "sent once");
  // A restarted board (a new teller) and a second board on another clone read the told event: nothing sent again.
  await Tell.snoozeTeller(s.t3)({ root: w.root, good }, hours(0.4), warn);
  fetched(w.worker);
  await Tell.snoozeTeller(s.t3)({ root: w.worker, good }, hours(0.5), warn);
  assert.equal(s.sent.length, 1, "never twice");
  // T3 down: nothing tried; a bring-back: nothing sent.
  Snoozes.writeSnooze(w.root, q.code, null, hours(1).toISOString(), "board");
  await Tell.snoozeTeller(s.t3)({ root: w.root, good }, hours(1.1), warn);
  assert.equal(s.sent.length, 1, "nothing when brought back");
});

test("the board tells the asker once when the told record fails: kept in memory, recorded at the next refresh without sending", async () => {
  const w = world();
  const q = open(w.root);
  Snoozes.writeSnooze(w.root, q.code, hours(24).toISOString(), NOW.toISOString(), "board");
  const good = { board: { questions: [{ code: q.code }] }, t3: { status: { state: "ok" }, states: new Map() }, sig: { plans: [] } };
  const warnings: string[] = [];
  const s = sender();
  const teller = Tell.snoozeTeller(s.t3);
  // The record can't be written: a file stands where the state folder (and its lock) goes.
  const state = join(w.root, ".braid");
  renameSync(state, `${state}-aside`);
  writeFileSync(state, "");
  await teller({ root: w.root, good }, hours(0.1), (l: string) => void warnings.push(l));
  assert.equal(s.sent.length, 1);
  assert.match(warnings.join("\n"), /the snooze message of q-\w+ couldn't be recorded/, "the record failed");
  rmSync(state, { force: true });
  renameSync(`${state}-aside`, state);
  await teller({ root: w.root, good }, hours(0.2), (l: string) => void warnings.push(l));
  assert.equal(s.sent.length, 1, "not sent again");
  const f = Snoozes.loadSnoozes(w.root).files.get(q.code);
  assert.deepEqual(f.events.filter((e: any) => e.by === "board").map((e: any) => e.told), [ASKER]);
});

// --- braid snooze, the board's action, and the line of ask/forward/handover.

function withPlan(root: string): void {
  const dir = join(mkdtempSync(join(scratch, "pm-")), "pm");
  git(root, "worktree", "add", "-q", "-b", "pm/p", dir, "origin/main");
  mkdirSync(join(dir, "pm"), { recursive: true });
  const text = ["---", "programme: p", "title: P", "goal: g", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0001 | One | running", "---", ""].join("\n");
  writeFileSync(join(dir, "pm", "p.md"), text);
  git(dir, "add", "pm/p.md");
  git(dir, "commit", "-q", "-m", "plan");
  git(dir, "push", "-q", "-u", "origin", "pm/p");
}

test("braid snooze: a question or a programme until a time, and --lift; refuses what isn't one", () => {
  const w = world();
  const q = open(w.root);
  const now = () => NOW;
  const out = Cmd.snoozeCommand(w.root, [q.handle, "--until", "tomorrow"], { now });
  assert.match(out, new RegExp(`^${q.handle} snoozed until Tue 22 Dec, 09:00 \\(2026-12-22T08:00:00.000Z\\): it stays out of the board's list, counts and pushes; the board tells its asker once\n$`));
  assert.equal(lastIn(w.root, q.code)?.via, "cli");
  assert.equal(Cmd.snoozeCommand(w.root, [q.code, "--lift"], { now }), `${q.handle} brought back: it shows again at once; nobody is sent anything\n`);
  assert.equal(lastIn(w.root, q.code)?.until, null);
  assert.throws(() => Cmd.snoozeCommand(w.root, [q.handle], { now }), /usage: braid snooze/);
  assert.throws(() => Cmd.snoozeCommand(w.root, [q.handle, "--lift", "--until", "3d"], { now }), /usage: braid snooze/);
  assert.throws(() => Cmd.snoozeCommand(w.root, [q.handle, "--until", "2026-12-01"], { now }), /in the past; nothing changed/);
  assert.throws(() => Cmd.snoozeCommand(w.root, ["pm/nope", "--until", "3d"], { now }), /pm\/nope is not a programme of this project; nothing changed/);
  withPlan(w.root);
  assert.match(Cmd.snoozeCommand(w.root, ["pm/p", "--until", "next-week"], { now }), /^pm\/p snoozed until Mon 28 Dec, 09:00 .*its questions, and any opened until then, stay out .* the board tells its PM and each asking thread once\n$/);
});

test("the board's snooze action: a question or a programme, until an ISO time or lifted; refusals say why and change nothing", async () => {
  const w = world();
  const q = open(w.root);
  withPlan(w.root);
  const act = Cmd.snoozeAction(w.root, () => NOW);
  assert.deepEqual(await act({ handle: q.handle, until: hours(24).toISOString() }), { ok: true, of: q.handle, until: hours(24).toISOString(), warning: null });
  assert.equal(lastIn(w.root, q.code)?.via, "board");
  assert.deepEqual(await act({ programme: "p", lift: true }), { ok: true, of: "pm/p", until: null, warning: null });
  const before = git(w.root, "rev-parse", "braid-requests").trim();
  await assert.rejects(act({ handle: q.handle, until: hours(-1).toISOString() }), /Snooze: it is in the past; nothing changed/);
  await assert.rejects(act({ handle: q.handle, until: hours(24 * 400).toISOString() }), /more than a year away/);
  await assert.rejects(act({ programme: "nope", until: hours(5).toISOString() }), /pm\/nope is not a programme/);
  await assert.rejects(act({ programme: "../x", until: hours(5).toISOString() }), /snooze needs/);
  await assert.rejects(act({ handle: q.handle }), /snooze needs/);
  await assert.rejects(act({ handle: "no-such-zz99", until: hours(5).toISOString() }), /Snooze/);
  assert.equal(git(w.root, "rev-parse", "braid-requests").trim(), before, "nothing written");
});

test("braid ask and forward (and handover, through the same line) say when the programme is snoozed, and until when", () => {
  const w = world();
  withPlan(w.root);
  const at = new Date();
  const ctx = ["--context", "Project agento, programme p. Braid 0001 builds the search index; this asks which index to build first, as the plan needs it before 0001 can start. Checked the plan and the brief."];
  assert.equal(Line.programmeSnoozedLine(w.root, "pm/p", at), "", "not snoozed: no line");
  Snoozes.writeSnooze(w.root, "pm/p", hours(48, at).toISOString(), at.toISOString(), "board");
  const line = `pm/p is snoozed by the user until ${S.untilWords(hours(48, at).toISOString())}: the board keeps this request out of the user's view until then. It is no answer: end your turn and don't ask again\n`;
  assert.ok(Req.askCommand(w.root, ["pm/p", "And then?", "--thread", PM, ...ctx], { now: () => at }).includes(line), "a PM's ask");
  assert.ok(Req.askCommand(w.root, ["0001", "Which index?", "--thread", ASKER, ...ctx], { now: () => at }).includes(line), "a coordinator's ask in the programme");
  const toPm = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "Which host?", at: at.toISOString(), thread: ASKER, to: "pm" });
  assert.ok(Req.forwardCommand(w.root, [toPm.code], { now: () => at }).includes(line), "the forward");
  Snoozes.writeSnooze(w.root, "pm/p", null, hours(1, at).toISOString(), "board");
  assert.equal(Line.programmeSnoozedLine(w.root, "0001", at), "", "brought back: no line");
  Snoozes.writeSnooze(w.root, "pm/p", hours(1, at).toISOString(), hours(2, at).toISOString(), "board");
  assert.equal(Line.programmeSnoozedLine(w.root, "pm/p", hours(1.5, at)), "", "a snooze over: no line");
});
