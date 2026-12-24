// 0194/B: an answer changed or given late reaches the asking thread once, as the newest answer, saying what it replaces when the thread
// had that; whatever the old answer's wake was doing at that moment. A fake T3 and an explicit clock throughout.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { noticeGate, GONE_TRIES }: any = await load("../../dist/board/notices.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Git: any = await load("../../dist/braids/gitbranch.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Wake: any = await load("../../dist/board/wake.js");
/** The wake of a board started later: the same code with none of the first one's memory. */
const restarted: any = await import(new URL("../dist/board/wake.js?restarted", import.meta.url).href);

const ASKER = "coord-thread-1111";
const PM = "pm-thread-2222";
const MIN = 60_000;
const START = Date.now();
const at = (ms: number): Date => new Date(START + ms);
const good = (paused: string[] = [], states: [string, string][] = []): any => ({
  sig: { pauses: new Map(paused.map((b) => [b, { braid: b }])) },
  start: { main: "main", expected: null },
  github: { status: { state: "ok" }, prs: new Map() },
  t3: { states: new Map(states) },
});

/** A fake `t3`: every message that arrived, by thread; `slow` holds the sends until its promise settles, `why` makes them fail. */
function fake() {
  const sent: { thread: string; text: string }[] = [];
  const f = { sent, tries: 0, slow: null as Promise<void> | null, why: null as string | null, run: async (_root: string, args: readonly string[], input?: string) => {
    if (args[1] !== "send") {
      return { status: 0, stdout: "{}", stderr: "" };
    }
    f.tries++;
    await f.slow;
    if (f.why !== null) {
      return { status: 1, stdout: "", stderr: f.why };
    }
    sent.push({ thread: args[2] as string, text: (args[3] === "-" ? input : args[3]) as string });
    return { status: 0, stdout: "", stderr: "" };
  } };
  return f;
}

function setup() {
  const w = world();
  const opts = { ...w.opts, env: {} };
  const out = Cmd.askCommand(w.root, ["--context", "Why.", "0002", "Which rounding rule?", "--thread", ASKER], opts);
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(out)}`;
  const record = (): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  const answer = (...args: string[]): Promise<string> => Cmd.answerOrChange(w.root, w.root, [code, ...args], opts);
  const change = (text: string): Promise<string> => answer(text, "--change");
  const t3 = fake();
  const wake = (send: unknown, ms: number, read = good(), from = Wake): Promise<void> => from.waker(send)({ root: w.root, good: read }, at(ms), () => {});
  return { w, opts, name: Rec.handleOf(record()), code, record, answer, change, t3, wake, texts: () => t3.sent.filter((m) => m.thread === ASKER).map((m) => m.text) };
}
const UNDO = "Stop work that rests on the old answer and undo only what is still yours and unmerged. For anything merged, deleted or sent, say what happened and what putting it right would take, and wait for the user's word.";
const T = "\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}Z";
/** A text as a pattern, with `<time>` for any time. */
const like = (text: string): RegExp => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("<time>", T)}$`);

test("a thread that had the old answer gets one message: the new one, the old one and what to do", async () => {
  const f = setup();
  await f.answer("Half-up");
  await f.wake(f.t3.run, 0);
  await f.change("Banker's | \"even\" & <up>");
  await f.wake(f.t3.run, MIN);
  await f.wake(f.t3.run, 2 * MIN);
  await f.wake(f.t3.run, 3 * MIN, good(), restarted);
  assert.equal(f.texts().length, 2, "the answer, then its change, each once");
  const text = f.texts()[1] ?? "";
  assert.match(text, new RegExp(`^Wake: the answer to ${f.name} changed\\. The user now answers: Banker's`));
  assert.match(text, new RegExp(`Before, at ${T}, the user answered: Half-up\\. `));
  assert.ok(text.endsWith(UNDO), text);
  assert.ok(text.includes(`now answers: Banker's | "even" & <up>. `) && !text.includes("\n"), "as written, on one line");
  assert.ok(Rec.answerWoken(f.record()));
});

test("an answer replayed with a later withdrawal from another machine still reaches the agent, once; the request stays withdrawn", async () => {
  const f = setup();
  await f.answer("Half-up");
  const path = `requests/${f.code}.json`;
  // Every time from the answer's own, however long the setup took.
  const after = (minutes: number): number => Date.parse(Rec.closing(Rec.heard(f.record())).at) + minutes * MIN - START;
  const withdrawn = at(after(1)).toISOString();
  Git.writeBranch(f.w.root, Rec.REQUESTS, (view: any) => {
    const ours = view.readMany([path])[0];
    const file = JSON.parse(ours);
    file.events = [file.events[0], { event: "withdrawn", at: withdrawn, by: "coordinator", text: "settled" }];
    return { files: new Map([[path, Rec.mergeRecord(path, ours, JSON.stringify(file))]]), message: "replay" };
  });
  assert.equal(f.record().state, "withdrawn");
  f.t3.why = "t3 is not running";
  await f.wake(f.t3.run, after(2));
  assert.equal(Rec.owed(f.record(), "asker").failed.reason, Rec.REASONS.failed, "a failed try is on the record, with Retry");
  f.t3.why = null;
  await f.wake(f.t3.run, after(3));
  await f.wake(f.t3.run, after(4), good(), restarted);
  assert.equal(f.texts().length, 1);
  assert.match(f.texts()[0] ?? "", new RegExp(`^Wake: ${f.name} answered by the user: Half-up\\. `));
  assert.deepEqual([f.record().state, Rec.answerWoken(f.record()), Rec.undelivered(f.record())], ["withdrawn", true, null]);
});

test("the gate never takes one answer for another: a changed percentage, or the same message for a later answer", async () => {
  const f = setup();
  const gate = noticeGate(f.t3.run, { flushAfterMs: 0 });
  const send = (text: string, key: string): Promise<any> => gate.run(f.w.root, ["thread", "send", ASKER, text], undefined, { check: { key, due: async () => true, lost: () => {} } });
  let ms = 0;
  for (const [text, key] of [["now 10%", "a"], ["now 20%", "b"], ["now 20%", "c"]] as const) {
    assert.equal((await send(text, key)).queued, true, `${key} isn't taken as sent`);
    await gate.flush(at((ms += 3 * MIN)));
  }
  assert.deepEqual(f.texts(), ["now 10%", "now 20%", "now 20%"]);
  assert.equal((await send("now 20%", "c")).status, 0);
  assert.equal(f.texts().length, 3, "the same answer again is known as sent");
  // Through the record: 10% to 20%.
  const g = setup();
  const other = noticeGate(g.t3.run, { flushAfterMs: 0 });
  await g.answer("10%");
  await g.wake(other.run, 0);
  await other.flush(at(0));
  await g.change("20%");
  await g.wake(other.run, 3 * MIN);
  await other.flush(at(3 * MIN));
  assert.equal(g.texts().length, 2);
  assert.match(g.texts()[1] ?? "", /now answers: 20%\..*answered: 10%\./);
});

test("the board stops between the change and its wake: the next one sends it, once, saying what it replaces", async () => {
  const f = setup();
  await f.answer("Half-up");
  await f.wake(f.t3.run, 0);
  await f.change("Banker's");
  await f.wake(f.t3.run, MIN, good(), restarted);
  await f.wake(f.t3.run, 2 * MIN, good(), restarted);
  assert.equal(f.texts().length, 2);
  assert.match(f.texts()[1] ?? "", new RegExp(`^Wake: the answer to ${f.name} changed\\. The user now answers: Banker's\\. Before, at ${T}, the user answered: Half-up\\. `));
});

test("the old answer still waiting in the notice gate is dropped: the thread gets the new one alone, as a first answer", async () => {
  const f = setup();
  const gate = noticeGate(f.t3.run, { flushAfterMs: 0 });
  await f.answer("Half-up");
  await f.wake(gate.run, 0);
  await f.change("Banker's");
  await gate.flush(at(1000));
  assert.deepEqual(f.texts(), [], "the old one no longer holds");
  await f.wake(gate.run, 2000);
  await gate.flush(at(2000));
  await f.wake(gate.run, 10 * MIN);
  await gate.flush(at(10 * MIN));
  assert.equal(f.texts().length, 1);
  assert.match(f.texts()[0] ?? "", new RegExp(`^Wake: ${f.name} answered by the user: Banker's\\. `));
});

for (const failed of [false, true]) test(`the old answer is being sent when the change is recorded and ${failed ? "fails: only the new one arrives" : "goes out: the change arrives after it"}`, async () => {
  const f = setup();
  const gate = noticeGate(f.t3.run, { flushAfterMs: 0, now: () => at(2000) });
  await f.answer("Half-up");
  await f.wake(gate.run, 0);
  let release = (): void => {};
  f.t3.slow = new Promise((done) => (release = done));
  f.t3.why = failed ? "t3 is not running" : null;
  const flushing = gate.flush(at(1000));
  while (f.t3.tries === 0) {
    await new Promise((done) => setTimeout(done, 20));
  }
  await f.change("Banker's");
  const page = Wake.wakePageAnswer(gate.direct, f.w.root, f.record(), at(2000));
  await new Promise((done) => setTimeout(done, 200));
  assert.deepEqual(f.texts(), [], "the page's wake waits for the send under way");
  release();
  await flushing;
  f.t3.why = null;
  await page;
  // Refreshes send whatever is still owed, once.
  for (const ms of [10 * MIN, 20 * MIN, 30 * MIN]) {
    await f.wake(gate.run, ms);
    await gate.flush(at(ms));
  }
  const texts = f.texts();
  assert.equal(texts.length, failed ? 1 : 2, texts.join("\n"));
  assert.match(texts.at(-1) ?? "", failed ? new RegExp(`^Wake: ${f.name} answered by the user: Banker's`) : new RegExp(`^Wake: the answer to ${f.name} changed\\. The user now answers: Banker's\\. Before, at ${T}, the user answered: Half-up`));
  assert.ok(Rec.answerWoken(f.record()));
});

test("a braid held over an answer and its change gets one message at the release, with the newest answer", async () => {
  const f = setup();
  await f.answer("Half-up");
  await f.wake(f.t3.run, 0, good(["0002"]));
  await f.change("Banker's");
  await f.wake(f.t3.run, MIN, good(["0002"]));
  assert.deepEqual(f.texts(), []);
  await f.change("Up");
  await f.wake(f.t3.run, 2 * MIN, good(["0002"]));
  await f.wake(f.t3.run, 3 * MIN);
  await f.wake(f.t3.run, 4 * MIN);
  assert.equal(f.texts().length, 1);
  assert.match(f.texts()[0] ?? "", new RegExp(`^Wake: ${f.name} answered by the user: Up\\. `));
});

test("changed and changed back before the thread heard of it: it isn't told that its answer changed", async () => {
  const f = setup();
  await f.answer("Half-up");
  await f.wake(f.t3.run, 0);
  await f.change("Banker's");
  await f.change("Half-up");
  await f.wake(f.t3.run, MIN);
  assert.equal(f.texts().length, 2);
  assert.match(f.texts()[1] ?? "", new RegExp(`^Wake: ${f.name} answered by the user: Half-up\\. It was .*if you already acted on it, end the turn`));
});

test("a late answer says the request was withdrawn; one to a dismissed request says it was dismissed", async () => {
  const f = setup();
  Cmd.withdrawCommand(f.w.root, [f.code, "--why", "settled in chat"]);
  await f.wake(f.t3.run, 0);
  await f.change("Banker's");
  await f.wake(f.t3.run, MIN);
  assert.equal(f.texts().length, 1);
  assert.match(f.texts()[0] ?? "", like(`Wake: ${f.name} answered late by the user: Banker's. The request was withdrawn at <time>: settled in chat, before this answer. Recap it in one line, then act on it. ${UNDO.slice(UNDO.indexOf("For anything"))}`));
  const g = setup();
  await g.answer("--dismiss");
  await g.wake(g.t3.run, 0);
  await g.change("Banker's");
  await g.wake(g.t3.run, MIN);
  assert.equal(g.texts().length, 2);
  assert.match(g.texts()[1] ?? "", new RegExp(`Before, at ${T}, it was dismissed by the user without an answer\\. Stop work`));
});

test("a thread that is gone or archived: the change is on the record as not delivered, with the reason", async () => {
  const f = setup();
  await f.answer("Half-up");
  await f.wake(f.t3.run, 0);
  await f.change("Banker's");
  await f.wake(f.t3.run, MIN, good([], [[ASKER, "archived"]]));
  assert.equal(f.texts().length, 1);
  assert.deepEqual([Rec.closing(f.record()).text, Rec.owed(f.record(), "asker").failed.reason], ["Banker's", Rec.REASONS.archived]);
  assert.match(Rec.undelivered(f.record()) ?? "", /archived/);
  assert.ok(Rec.retryable(f.record()));
  f.t3.why = "The thread was not found. Thread ids belong to one environment.";
  const gate = noticeGate(f.t3.run, { flushAfterMs: 0 });
  for (let i = 0; i <= GONE_TRIES; i++) {
    await f.wake(gate.run, (10 + 10 * i) * MIN, good([], [[ASKER, "completed"]]));
    await gate.flush(at((10 + 10 * i) * MIN));
  }
  assert.equal(f.texts().length, 1);
  assert.equal(Rec.owed(f.record(), "asker").failed.reason, Rec.REASONS.failed);
});

test("the user's change of a PM's answer is told to the PM too, from the plan that runs the braid", async () => {
  const f = setup();
  git(f.w.root, "checkout", "-q", "-b", "pm/some-work", "origin/main");
  mkdirSync(join(f.w.root, "pm"), { recursive: true });
  writeFileSync(join(f.w.root, "pm/some-work.md"), ["---", "programme: some-work", "title: W", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0002 | Two | running", "---", ""].join("\n"));
  git(f.w.root, "add", "-A");
  git(f.w.root, "commit", "-q", "-m", "plan");
  git(f.w.root, "checkout", "-q", "main");
  await f.answer("Half-up", "--from", "pm", "--reason", "cheaper");
  await f.wake(f.t3.run, 0);
  assert.deepEqual(f.t3.sent.map((m) => m.thread), [ASKER], "its own answer isn't told to the PM");
  await f.change("Banker's");
  await f.wake(f.t3.run, MIN);
  await f.wake(f.t3.run, 2 * MIN);
  assert.deepEqual(f.t3.sent.map((m) => m.thread), [ASKER, ASKER, PM]);
  assert.match(f.t3.sent[1]?.text ?? "", /Before, at .*, the PM answered: Half-up \(reason: cheaper\)\. /);
  assert.match(f.t3.sent[2]?.text ?? "", new RegExp(`^${f.name} answered by the user: Banker's, changed from the answer the PM gave at ${T}: Half-up \\(reason: cheaper\\) \\(the asker ${ASKER} has it too\\)$`));
});

// 0194/C: a wake carries the answer and its reason as the user wrote them. The fake reads the message where the real `t3` does:
// on standard input after `-`, else the argument (`fake` above).
test("an answer with quotes and shell characters reaches the thread unchanged, alone and combined, and once", async () => {
  const f = setup();
  const gate = noticeGate(f.t3.run, { flushAfterMs: 0 });
  const odd = 'keep > 5 & "a" < b | 100% ^sure!';
  await f.answer(odd);
  await f.wake(gate.run, 0);
  await gate.flush(at(0));
  await f.wake(gate.run, MIN);
  await gate.flush(at(MIN));
  assert.equal(f.texts().length, 1, "alone, once");
  assert.ok(f.texts()[0]?.includes(`answered by the user: ${odd}`), f.texts().join());
  const second = Cmd.askCommand(f.w.root, ["--context", "Why.", "0002", "Which limit?", "--thread", ASKER], f.opts);
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(second)?.[1] ?? assert.fail(second)}`;
  await f.change(`${odd} (changed)`);
  await Cmd.answerOrChange(f.w.root, f.w.root, [code, odd], f.opts);
  for (const minute of [5, 6, 10]) {
    await f.wake(gate.run, minute * MIN);
    await gate.flush(at(minute * MIN));
  }
  assert.equal(f.texts().length, 2, "both in one message, sent once");
  const combined = f.texts()[1] ?? "";
  assert.equal(combined.split("\n").length, 2, combined);
  assert.ok(combined.includes(`now answers: ${odd} (changed)`) && combined.includes(`answered: ${odd}`), combined);
  assert.ok(combined.includes(`answered by the user: ${odd}`), combined);
});
