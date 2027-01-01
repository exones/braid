// 0084/G: every answer's wake ends as sent, or recorded as not delivered with its reason, and later board runs try it again
// while it can still go. A request the PM forwarded also wakes the PM's thread, once.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { brief, git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Board: any = await load("../../dist/commands/board.js");
const Life: any = await load("../../dist/braids/lifecycle.js");
const { setPause }: any = await load("../../dist/braids/pauses.js");
const { pausedNow, waker }: any = await load("../../dist/board/wake.js");
const { rowOf }: any = await load("../../dist/board/record.js");
const { decidedOf }: any = await load("../../dist/board/questions.js");

const ASKER = "coord-thread-1111";
const PM = "pm-thread-2222";
const DAY = 24 * 3600_000;
const later = (ms: number): Date => new Date(Date.now() + ms);

/** A board's good read, as far as the wake reads it. */
const good = (paused: string[] = [], states: [string, string][] = []): any => ({
  sig: { pauses: new Map(paused.map((b) => [b, { braid: b }])) },
  start: { main: "main", expected: null },
  github: { status: { state: "ok" }, prs: new Map() },
  t3: { states: new Map(states) },
});

function setup() {
  const w = world();
  writeFileSync(join(w.root, "braids", "0001-alpha", "brief.md"), brief("0001", "In Progress", `\n## Autonomy\n\nPM-run (thread ${PM}): security always ask.\n`));
  const sent: { thread: string; text: string }[] = [];
  let fails = 0;
  const t3 = (_root: string, args: readonly string[]) => {
    if (args[1] === "show") {
      return Promise.resolve({ status: 0, stdout: "{}", stderr: "" });
    }
    if (fails > 0) {
      fails--;
      return Promise.resolve({ status: 1, stdout: "", stderr: `t3 is not running (try ${fails})` });
    }
    sent.push({ thread: args[2] as string, text: args[3] as string });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  const codeOf = (out: string): string => `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(`no code in: ${out}`)}`;
  const ask = (id: string, ...flags: string[]): string => codeOf(Cmd.askCommand(w.root, ["--context", "Why.", id, "Which rounding rule?", "--thread", ASKER, ...flags], w.opts));
  const forwarded = (...flags: string[]): string => {
    const code = ask("0001/A", "--to", "pm", ...flags);
    Cmd.forwardCommand(w.root, [code, "--note", "your call"]);
    return code;
  };
  /** `braid answer`, as run in `thread` (default: a terminal, no thread). */
  const answer = (args: string[], thread?: string) => Cmd.answerCommand(w.root, w.root, args, { ...w.opts, env: thread === undefined ? {} : { T3CODE_THREAD_ID: thread } });
  /** An answer from the page, with the sends it starts after its reply ended. */
  const press = async (body: object) => {
    const out = await Board.answerAction(() => new Map(), w.root, t3)(body);
    await Board.pageWakes();
    return out;
  };
  const run = (at = new Date(), g = good()) => waker(t3)({ root: w.root, good: g }, at, () => {});
  const record = (code: string): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  const name = (code: string): string => Rec.handleOf(record(code));
  const reasons = (code: string): string[] => record(code).events.filter((e: any) => e.text?.startsWith("answer not delivered")).map((e: any) => e.reason);
  const threads = (): string[] => sent.map((s) => s.thread);
  return { w, sent, threads, ask, forwarded, answer, press, run, record, name, reasons, failNext: (n: number) => (fails = n) };
}

test("forwarded, then answered on the board: one wake to the asker and one to the PM, both marked", async () => {
  const f = setup();
  const code = f.forwarded();
  const out = await f.press({ handle: code, text: "Half-up." });
  await f.run();
  assert.deepEqual([out.telling, out.wake], [true, null]);
  assert.deepEqual(f.threads(), [ASKER, PM]);
  assert.equal(f.sent[1]?.text, `${f.name(code)} answered by the user: Half-up (the asker ${ASKER} has it too)`);
  assert.ok(Rec.answerWoken(f.record(code)) && Rec.answerWoken(f.record(code), "follower"));
});

test("forwarded, then the user's answer recorded with braid answer: one wake each; the thread that records it gets none", async () => {
  const f = setup();
  const code = f.forwarded();
  f.answer([code, "Half-up."]);
  await f.run();
  await f.run();
  assert.deepEqual(f.threads(), [ASKER, PM]);
  const byPm = f.forwarded();
  f.answer([byPm, "Banker's."], PM);
  await f.run();
  assert.deepEqual(f.threads(), [ASKER, PM, ASKER], "the PM recorded it, so only the asker hears of it");
  const own = f.ask("0002");
  f.answer([own, "Yes."], ASKER);
  await f.run();
  assert.equal(f.sent.length, 3);
  assert.ok(Rec.answerWoken(f.record(own)));
});

test("the user's plain yes to a merge its owner makes isn't told to the PM, who hears of the merge; anything else is", async () => {
  const HEAD = "ab12cd34ab12cd34ab12cd34ab12cd34ab12cd34";
  for (const [owner, text, told] of [[ASKER, `Merge #7 at ${HEAD}`, [ASKER]], [ASKER, "Not yet: change the title", [ASKER, PM]], ["another-thread-3333", `Merge #7 at ${HEAD}`, [ASKER, PM]]] as const) {
    const f = setup();
    mkdirSync(join(f.w.root, ".braid"), { recursive: true });
    writeFileSync(join(f.w.root, ".braid", "owners.json"), JSON.stringify({ "0001": owner }));
    const { handle } = Rec.openRequest(f.w.root, { id: "0001", kind: "review", text: "review PR #7", at: new Date().toISOString(), thread: ASKER, pr: 7, head: HEAD, context: "Why.", to: "pm", pm: PM });
    const code = `q-${handle.split("-").at(-1)}`;
    Cmd.forwardCommand(f.w.root, [code, "--note", "fine"]);
    f.answer([code, text, "--from", "user"]);
    await f.run();
    await f.run();
    assert.deepEqual(f.threads(), told, `${owner}: ${text}`);
    assert.ok(Rec.answerWoken(f.record(code), "follower"), "nothing is owed to the PM");
  }
});

test("Dismiss on a forwarded request wakes the asker and the PM; Acknowledge wakes the PM alone", async () => {
  const f = setup();
  const dismissed = f.forwarded();
  await f.press({ handle: dismissed, close: "dismiss" });
  assert.deepEqual(f.threads(), [ASKER, PM]);
  assert.equal(f.sent[1]?.text, `${f.name(dismissed)} dismissed by the user without an answer (the asker ${ASKER} has it too)`);
  const seen = f.forwarded("--kind", "look");
  const out = await f.press({ handle: seen, close: "ack" });
  await f.run();
  assert.deepEqual([out.woken, out.wake], [false, null]);
  assert.deepEqual(f.threads(), [ASKER, PM, PM]);
  assert.equal(f.sent[2]?.text, `${f.name(seen)} acknowledged by the user (the asker ${ASKER} is not woken)`);
});

test("the PM's own request about an item also wakes the coordinator thread that started it", async () => {
  const f = setup();
  Life.recordEvent(f.w.root, "0001", { kind: "started", at: new Date().toISOString(), thread: "braid-coordinator-3333", branch: "braid/0001-alpha" });
  const code = f.ask("0001", "--by", "pm");
  await f.press({ handle: code, text: "Yes" });
  assert.deepEqual(f.threads(), [ASKER, "braid-coordinator-3333"]);
});

test("an answer recorded while no board runs is woken by the next board run, however late", async () => {
  const f = setup();
  const code = f.ask("0002");
  f.answer([code, "Yes."]);
  await f.run(later(9 * DAY));
  assert.deepEqual(f.threads(), [ASKER]);
  assert.ok(Rec.answerWoken(f.record(code)));
});

test("a failed send is recorded once with its reason, tried again for a day by any later board, then left recorded", async () => {
  const f = setup();
  const code = f.ask("0002");
  f.failNext(3);
  const out = await f.press({ handle: code, text: "Yes" });
  assert.equal(out.telling, true);
  assert.deepEqual(f.reasons(code), ["send failed"]);
  await f.run(later(3600_000));
  assert.deepEqual(f.reasons(code), ["send failed"], "the same cause is written once");
  f.failNext(0);
  await f.run(later(2 * DAY));
  assert.deepEqual([f.sent.length, f.reasons(code).length], [0, 1], "past the retry window: not tried, and still on the record");
  const again = f.ask("0002");
  f.failNext(1);
  await f.press({ handle: again, text: "No" });
  await f.run(later(3600_000));
  assert.equal(f.sent.filter((s) => s.text.includes(f.name(again))).length, 1, "a board run later sends what the page couldn't");
  assert.ok(Rec.answerWoken(f.record(again)));
});

test("a paused braid's answer is recorded as held back and sent once it resumes; an archived thread's once T3 shows it back", async () => {
  const f = setup();
  const held = f.ask("0001/A");
  f.answer([held, "Yes."]);
  await f.run(new Date(), good(["0001"]));
  assert.deepEqual(f.reasons(held), ["braid held"]);
  await f.run(later(3 * DAY));
  assert.deepEqual(f.threads(), [ASKER]);
  const gone = f.ask("0002");
  f.answer([gone, "No."]);
  await f.run(new Date(), good([], [[ASKER, "archived"]]));
  await f.run();
  assert.deepEqual([f.sent.length, f.reasons(gone)], [1, ["thread archived"]]);
  await f.run(later(3 * DAY), good([], [[ASKER, "completed"]]));
  assert.equal(f.sent.length, 2);
});

test("braid ask takes the host's thread; without one it warns, naming the request and the fix, a timed wait aside", () => {
  const f = setup();
  const warned: string[] = [];
  const ask = (env: NodeJS.ProcessEnv, ...args: string[]) => Cmd.askCommand(f.w.root, ["--context", "Why.", ...args], { ...f.w.opts, env, warn: (l: string) => warned.push(l) });
  const threads = () => Rec.loadRequests(f.w.root).map((r: any) => r.thread);
  ask({ T3CODE_THREAD_ID: "host-thread-4444" }, "0002", "From the host?");
  assert.deepEqual([threads(), warned], [["host-thread-4444"], []]);
  ask({ T3CODE_THREAD_ID: "host-thread-4444" }, "0002", "Named?", "--thread", ASKER);
  assert.ok(threads().includes(ASKER), "--thread wins");
  ask({}, "0002", "Wait", "--to", "self", "--done-when", "time:2030-01-01T00:00:00Z");
  assert.deepEqual(warned, []);
  ask({}, "0001", "Anyone?");
  assert.equal(warned.length, 1);
  assert.match(warned[0] ?? "", /^WARNING: [a-z]+-[a-z]+-[a-z0-9]{4} \(0001\) names no asking thread.*braid withdraw .*braid ask 0001 .*--thread <your thread id>/);
});

test("an answer, Acknowledge or Dismiss on a request with no asking thread is recorded as not delivered, and the board shows it", async () => {
  const f = setup();
  const open = (...flags: string[]): string => {
    const out = Cmd.askCommand(f.w.root, ["--context", "Why.", "0002", "Anyone?", ...flags], { ...f.w.opts, env: {}, warn: () => {} });
    return `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,}) /.exec(out)?.[1] ?? assert.fail(out)}`;
  };
  const answered = open();
  const dismissed = open();
  const seen = open("--kind", "look");
  f.answer([answered, "Yes."]);
  const pressed = await f.press({ handle: dismissed, close: "dismiss" });
  await f.press({ handle: seen, close: "ack" });
  await f.run();
  await f.run();
  assert.equal(pressed.wake, "no asking thread");
  for (const code of [answered, dismissed, seen]) {
    assert.deepEqual(f.reasons(code), ["no asking thread"]);
    assert.equal(rowOf(f.record(code), new Date(), { status: { state: "ok" }, threads: new Map() }).undelivered, "no asking thread");
  }
  const decided = decidedOf([], [], { closed: Rec.loadRecord(f.w.root).requests, now: new Date() });
  assert.deepEqual(decided.map((d: any) => d.undelivered), ["no asking thread", "no asking thread", "no asking thread"]);
  assert.deepEqual(f.sent, []);
});

test("an older braid's answer first seen too late is recorded as not delivered", async () => {
  const f = setup();
  const old = f.ask("0002");
  // As a braid without the "to send" mark records it.
  Rec.endRequest(f.w.root, old, { state: "answered", who: "pm", text: "B.", reason: "the goal" });
  await f.run(later(2 * DAY));
  await f.run(later(3 * DAY));
  assert.deepEqual([f.sent.length, f.reasons(old)], [0, ["too late"]]);
});

test("a timed-out send, and one that fails with paths in its words, record only a fixed reason; the words go to the board's log", async () => {
  const f = setup();
  const home = "C:\\Users\\someone\\.t3\\bin\\t3.cmd";
  const killed = Object.assign(new Error(`Command failed: cmd.exe /d /s /c "${home} thread send coord-thread-1111 Wake"`), { killed: true, signal: "SIGTERM" });
  const results = [{ status: null, stdout: "", stderr: "", error: killed }, { status: 1, stdout: "", stderr: `no t3 at ${home} on host build-box` }];
  const logged: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  for (const result of results) {
    const code = f.ask("0002");
    process.stderr.write = ((line: string) => (logged.push(String(line)), true)) as typeof process.stderr.write;
    try {
      await Board.answerAction(() => new Map(), f.w.root, () => Promise.resolve(result))({ handle: code, text: "Yes" });
      await Board.pageWakes();
    } finally {
      process.stderr.write = write;
    }
    assert.deepEqual(f.reasons(code), [result.error === undefined ? "send failed" : "send timed out"]);
    assert.doesNotMatch(JSON.stringify(f.record(code)), /someone|build-box|t3\.cmd/);
  }
  assert.match(logged.join(), /someone/, "the words are in the board's own log");
  await f.run(new Date(), good());
  assert.doesNotMatch(git(f.w.root, "log", "-p", "braid-records"), /someone|build-box/);
});

test("the PM's own question about a braid with strands reaches its coordinator: by thread title, else by who started a strand, else recorded", async () => {
  const f = setup();
  const started = (id: string, thread: string, at: string) => Life.recordEvent(f.w.root, id, { kind: "started", at, thread, branch: `braid/${id}` });
  const none = f.ask("0001", "--by", "pm");
  await f.press({ handle: none, text: "Yes" });
  await f.run();
  await f.run();
  assert.deepEqual([f.threads(), f.reasons(none)], [[ASKER], ["no coordinator thread"]]);
  // A braid with strands has no start of its own: only its strands are started.
  started("0001/A", "braid-coordinator-3333", new Date().toISOString());
  await f.run(later(3600_000));
  assert.deepEqual(f.threads(), [ASKER, "braid-coordinator-3333"], "found within a day");
  const byRecord = f.ask("0001", "--by", "pm");
  f.answer([byRecord, "Yes"]);
  await f.run();
  assert.deepEqual(f.threads().slice(2), [ASKER, "braid-coordinator-3333"]);
  const byTitle = f.ask("0001", "--by", "pm");
  f.answer([byTitle, "Yes"]);
  await f.run(new Date(), { ...good(), t3: { states: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: "titled-coordinator-4444" }]]) } });
  assert.deepEqual(f.threads().slice(4), [ASKER, "titled-coordinator-4444"]);
});
// 0199: a hold keeps the held braid's own agents still; the PM hears the user's answer whatever is held or paused.

const COORD = "braid-coordinator-3333";
const HOLD = { provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "user-thread-1", reason: "hold", words: "wait", by: "pm", who: "user" };

/** `setup` with braid 0001 started by a coordinator, so the PM's own request about it has a follower. */
function held0001() {
  const f = setup();
  Life.recordEvent(f.w.root, "0001", { kind: "started", at: new Date().toISOString(), thread: COORD, branch: "braid/0001-alpha" });
  return { ...f, pmAsk: () => f.ask("0001", "--by", "pm", "--thread", PM), hold: (more: object = {}) => setPause(f.w.root, { ...HOLD, braid: "0001", at: new Date().toISOString(), ...more }) };
}

test("the PM's own request answered from the page on a held braid, or under Hold all, reaches the PM at once; the coordinator hears it when the hold ends, once", async () => {
  for (const more of [{}, { all: new Date().toISOString() }]) {
    const f = held0001();
    f.hold(more);
    assert.equal(await pausedNow(f.w.root, { id: "0001" }), true, "the hold is one the board reads");
    const code = f.pmAsk();
    await f.press({ handle: code, text: "Go on." });
    assert.deepEqual(f.threads(), [PM]);
    await f.run(new Date(), good(["0001"]));
    assert.deepEqual([f.threads(), f.reasons(code)], [[PM], ["braid held"]]);
    assert.equal(Rec.undelivered(f.record(code)), "to the coordinator thread: braid held; the PM was told, the coordinator hears it when the braid resumes");
    await f.run();
    await f.run();
    assert.deepEqual(f.threads(), [PM, COORD]);
  }
});

test("a forwarded request on a held braid, answered or dismissed: the refresh tells the PM at once, the coordinator on resume, once", async () => {
  const f = setup();
  const code = f.forwarded();
  f.answer([code, "Half-up."]);
  await f.run(new Date(), good(["0001"]));
  await f.run(new Date(), good(["0001"]));
  assert.deepEqual(f.threads(), [PM]);
  assert.equal(f.sent[0]?.text, `${f.name(code)} answered by the user: Half-up (the asker ${ASKER} does not have it yet (its braid is held or paused))`);
  assert.equal(Rec.undelivered(f.record(code)), "braid held; the PM was told, the asking thread hears it when the braid resumes");
  await f.run();
  await f.run();
  assert.deepEqual(f.threads(), [PM, ASKER]);

  setPause(f.w.root, { ...HOLD, braid: "0001", at: new Date().toISOString() });
  const dismissed = f.forwarded();
  const out = await f.press({ handle: dismissed, close: "dismiss" });
  assert.match(out.wake, /^braid held/, "the asking thread's send is what the page is told of");
  assert.deepEqual(f.threads(), [PM, ASKER, PM]);
});

test("a held programme's own request reaches the PM from a refresh", async () => {
  const f = setup();
  git(f.w.root, "switch", "-q", "-c", "pm/demo");
  mkdirSync(join(f.w.root, "pm"), { recursive: true });
  writeFileSync(join(f.w.root, "pm", "demo.md"), ["---", "programme: demo", "title: Demo", "goal: g", "state: running", `thread: ${PM}`, "rows:", "  - P1 | 0001 | Alpha | running", "---", ""].join("\n"));
  git(f.w.root, "add", "pm/demo.md");
  git(f.w.root, "commit", "-q", "-m", "docs(pm): plan");
  git(f.w.root, "switch", "-q", "-");
  const code = f.ask("pm/demo", "--thread", PM);
  f.answer([code, "Yes."]);
  const held = good(["0001"]);
  held.sig.plans = [{ slug: "demo", plan: { state: "running", hold: null, thread: PM, rows: [{ braid: "0001", state: "running" }] } }];
  await f.run(new Date(), held);
  assert.deepEqual(f.threads(), [PM]);
});

test("an answer an older board recorded as held back for the PM goes at the next refresh, once, as a late one", async () => {
  const f = held0001();
  const code = f.pmAsk();
  f.answer([code, "Go on."]);
  await Rec.markAnswerFailedAsync(f.w.root, code, new Date().toISOString(), "asker", "braid held");
  await f.run(new Date(), good(["0001"]));
  await f.run(new Date(), good(["0001"]));
  assert.deepEqual(f.threads(), [PM]);
  assert.match(f.sent[0]?.text ?? "", /answered by the user: Go on\. It was given .*held back until now by a hold or pause/);
});

test("a coordinator's request asked from the PM's own thread counts as the PM's: sent while its braid is held", async () => {
  const f = setup();
  const code = f.ask("0001/A", "--to", "pm", "--thread", PM);
  f.answer([code, "Half-up."]);
  await f.run(new Date(), good(["0001"]));
  assert.deepEqual(f.threads(), [PM]);
  assert.ok(Rec.answerWoken(f.record(code)));
});
