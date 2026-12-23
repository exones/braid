// 0190/B: an answer reaches an agent once, also when the board stops right after the send; one that comes late says when it was given;
// and the notice gate gives up a thread T3 says doesn't exist, and only that. A fake T3 and an explicit clock throughout.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { noticeGate }: any = await load("../../dist/board/notices.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const { waker, retryWakes }: any = await load("../../dist/board/wake.js");
/** The wake of a board started later: the same code with none of the first one's memory. */
const restarted: any = await import(new URL("../dist/board/wake.js?restarted", import.meta.url).href);

const ASKER = "coord-thread-1111";
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const START = Date.now();
const at = (ms: number): Date => new Date(START + ms);
const GONE = "The thread was not found. Thread ids belong to one environment.";

const good = (paused: string[] = [], states: [string, string][] = []): any => ({
  sig: { pauses: new Map(paused.map((b) => [b, { braid: b }])) },
  start: { main: "main", expected: null },
  github: { status: { state: "ok" }, prs: new Map() },
  t3: { states: new Map(states) },
});

/** A fake `t3`: every send's thread and text; `why(thread)` makes a send fail with that error, null lets it through. */
function fake(why: (thread: string) => string | null = () => null) {
  const sent: string[] = [];
  const tries: string[] = [];
  let hold: Promise<void> | null = null;
  const run = async (_root: string, args: readonly string[], input?: string) => {
    if (args[1] !== "send") {
      return { status: 0, stdout: "{}", stderr: "" };
    }
    tries.push(args[2] as string);
    await hold;
    const error = why(args[2] as string);
    if (error !== null) {
      return { status: 1, stdout: "", stderr: error };
    }
    sent.push((args[3] === "-" ? input : args[3]) as string);
    return { status: 0, stdout: "", stderr: "" };
  };
  return { run, sent, tries, slow: (p: Promise<void>) => (hold = p) };
}

function setup() {
  const w = world();
  const ask = (...flags: string[]): string => {
    const out = Cmd.askCommand(w.root, ["--context", "Why.", "0002", "Which rounding rule?", "--thread", ASKER, ...flags], w.opts);
    return `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(out)}`;
  };
  const answer = (code: string, text: string) => Cmd.answerCommand(w.root, w.root, [code, text], { ...w.opts, env: {} });
  const record = (code: string): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  /** Makes every write to the record refuse, until the returned function is called. */
  const block = (): (() => void) => {
    const wt = join(mkdtempSync(join(scratch, "wt-")), "requests");
    git(w.root, "worktree", "add", "-q", wt, "braid-requests");
    return () => void git(w.root, "worktree", "remove", "--force", wt);
  };
  return { w, ask, answer, record, block };
}

test("a board that stops right after the gate's send doesn't send the answer or the met wake again after a restart", async () => {
  const f = setup();
  const answered = f.ask();
  f.answer(answered, "Half-up.");
  const met = f.ask("--done-when", `time:${at(-MIN).toISOString()}`);
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  await waker(gate.run)({ root: f.w.root, good: good() }, at(0), () => {});
  await gate.flush(at(0));
  assert.equal(t3.sent.length, 1, "one message with both");
  assert.equal(t3.sent[0]?.split("\n").length, 2);
  assert.ok(Rec.answerWoken(f.record(answered)), "the answer's mark is on the record before the next refresh");
  assert.equal(f.record(met).state, "met", "so is the met event");
  const gate2 = noticeGate(t3.run, { flushAfterMs: 0 });
  await restarted.waker(gate2.run)({ root: f.w.root, good: good() }, at(5 * MIN), () => {});
  await gate2.flush(at(5 * MIN));
  assert.equal(t3.sent.length, 1, "the restarted board has nothing to send");
});

test("a mark that can't be written loses nothing: the running board records it later without a send, a restarted one sends again", async () => {
  const f = setup();
  const code = f.ask();
  f.answer(code, "Half-up.");
  const t3 = fake();
  const refresh = async (w: any, gate: any, ms: number) => {
    await w({ root: f.w.root, good: good() }, at(ms), () => {});
    await gate.flush(at(ms));
  };
  const unblock = f.block();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  await refresh(waker(gate.run), gate, 0);
  await refresh(waker(gate.run), gate, 5 * MIN);
  assert.deepEqual([t3.sent.length, Rec.answerWoken(f.record(code))], [1, false], "sent once, not on the record");
  const gate2 = noticeGate(t3.run, { flushAfterMs: 0 });
  await refresh(restarted.waker(gate2.run), gate2, 10 * MIN);
  assert.equal(t3.sent.length, 2, "nothing says it went: twice beats never");
  unblock();
  await refresh(waker(gate.run), gate, 20 * MIN);
  assert.deepEqual([t3.sent.length, Rec.answerWoken(f.record(code))], [2, true]);
});

test("an answer held back for weeks is delivered with its date and says it was held; one that goes at once carries no date", async () => {
  const f = setup();
  const held = f.ask();
  f.answer(held, "Half-up.");
  const t3 = fake();
  const wake = waker(t3.run);
  await wake({ root: f.w.root, good: good(["0002"]) }, at(0), () => {});
  assert.equal(t3.sent.length, 0);
  await wake({ root: f.w.root, good: good() }, at(17 * DAY), () => {});
  const given = Rec.closing(f.record(held)).at;
  assert.equal(
    t3.sent[0],
    `Wake: ${Rec.handleOf(f.record(held))} answered by the user: Half-up. It was given ${given.slice(0, 10)} ${given.slice(11, 16)}Z, held back until now by a hold or pause: if you already acted on it, end the turn; else recap it in one line, then act.`,
  );
  assert.ok(Rec.answerWoken(f.record(held)));
  const prompt = f.ask();
  f.answer(prompt, "Yes.");
  await wake({ root: f.w.root, good: good() }, new Date(), () => {});
  assert.match(t3.sent[1] ?? "", /answered by the user: Yes\. Recap it in one line, then act\.$/);
  // No board ran for nine days: no hold, but the date is there.
  const late = f.ask();
  f.answer(late, "No.");
  await wake({ root: f.w.root, good: good() }, at(9 * DAY), () => {});
  assert.match(t3.sent[2] ?? "", /answered by the user: No\. It was given \d{4}-\d\d-\d\d \d\d:\d\dZ: if you already acted on it, end the turn;/);
});

test("a dismissal and the follower's line held back by a hold carry the date too", async () => {
  const { answerAge, answerWakeMessage, followerMessage }: any = await load("../../dist/board/wake.js");
  const closed = { event: "withdrawn", by: "user", at: "2026-12-05T13:23:00.000Z", text: Rec.DISMISSED };
  const failed = { event: "reminded", by: "board", at: "2026-12-05T13:24:00.000Z", text: "answer not delivered to the PM or coordinator thread", reason: "braid held" };
  const r = { code: "q-abcd", words: "yellow bear", kind: "question", state: "withdrawn", thread: "th-1", events: [closed, failed] };
  const soon = new Date("2026-12-05T13:30:00.000Z");
  assert.equal(answerAge(r, "asker", soon), null, "the asker's wake wasn't held");
  const age = answerAge(r, "follower", soon);
  assert.equal(age, "given 2026-12-05 13:23Z, held back until now by a hold or pause");
  assert.match(followerMessage(r, age), /\(the asker th-1 has it too\); given 2026-12-05 13:23Z, held back/);
  assert.match(answerWakeMessage(r, closed, age), /without an answer \(given 2026-12-05 13:23Z, held back until now by a hold or pause\); if you still need it/);
});

/** Asks the gate for the same notice at `n` refreshes, as a sender with no mark on the record does. */
async function refreshes(gate: any, n: number, text = "Wake: yellow-bear-7f3k answered by the user: Yes.") {
  for (let i = 0; i < n; i++) {
    await gate.run("r", ["thread", "send", "th-gone-1234", text]);
    await gate.flush(at(i * 3 * MIN));
  }
}

test("a thread T3 says was not found is given up after three sends, with one line naming who wasn't told; a direct send that goes ends it", async () => {
  let gone = true;
  const t3 = fake(() => (gone ? GONE : null));
  const log: string[] = [];
  const gate = noticeGate(t3.run, { flushAfterMs: 0, warn: (l: string) => log.push(l) });
  await refreshes(gate, 20);
  assert.equal(t3.tries.length, 3, "no send after the third");
  assert.equal(log.length, 3, "and no line after it");
  assert.match(log[2] ?? "", /^gave up on the thread th-gone-1234 after 3 tries \(The thread was not found\..*\); it wasn't told: Wake: yellow-bear-7f3k answered/);
  const told = await gate.run("r", ["thread", "send", "th-gone-1234", "another"]);
  assert.deepEqual([told.status, told.queued, told.stderr], [1, undefined, GONE], "its senders are told of the failure, never that it went");
  assert.equal((await gate.run("r", ["thread", "send", "th-2", "x"])).queued, true, "other threads go on");
  gone = false;
  assert.equal((await gate.direct("r", ["thread", "send", "th-gone-1234", "Retry"])).status, 0);
  assert.equal((await gate.run("r", ["thread", "send", "th-gone-1234", "later"])).queued, true);
});

test("any other failure is retried for as long as it is asked, also one about the calling thread or another project's", async () => {
  for (const why of ["t3 is down", "The calling thread was not found.", "The source thread was not found.", "Parent thread th-1 was not found.", "Thread th-gone-1234 was not found in project p1.", "file not found"]) {
    const t3 = fake(() => why);
    const gate = noticeGate(t3.run, { flushAfterMs: 0 });
    await refreshes(gate, 20);
    assert.equal(t3.tries.length, 10, `${why}: sent at every second refresh, the ask between is told of the failure`);
  }
});

test("a click (Retry) while the same wake waits in the gate or is being sent makes one message", async () => {
  for (const flying of [false, true]) {
    const f = setup();
    const code = f.ask();
    f.answer(code, "Half-up.");
    const t3 = fake();
    const gate = noticeGate(t3.run, { flushAfterMs: 0 });
    await waker(gate.run)({ root: f.w.root, good: good() }, new Date(), () => {});
    let release = (): void => {};
    let flush: Promise<void> | null = null;
    if (flying) {
      t3.slow(new Promise((done) => (release = done)));
      flush = gate.flush(new Date());
      while (t3.tries.length === 0) {
        await new Promise((done) => setTimeout(done, 5));
      }
    }
    const click = retryWakes(gate.direct, f.w.root, f.record(code), new Date());
    // The click reaches its send while the gate's is still under way.
    await new Promise((done) => setTimeout(done, flying ? 1500 : 0));
    release();
    assert.equal((await click).woken, true);
    await flush;
    await gate.flush(new Date());
    assert.equal(t3.sent.length, 1, flying ? "while it is being sent" : "while it waits");
    assert.ok(Rec.answerWoken(f.record(code)));
  }
});

/** Waits until `ready` holds: a send or a write that another promise makes. */
async function until(ready: () => boolean) {
  for (let i = 0; !ready(); i++) {
    assert.ok(i < 12_000, "waited a minute");
    await new Promise((done) => setTimeout(done, 5));
  }
}

test("Retry on the second answer of a message whose first mark is still being written sends nothing again, and both are marked", async () => {
  const f = setup();
  const [a, b] = [f.ask(), f.ask()];
  f.answer(a, "Half-up.");
  f.answer(b, "Metric.");
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  // The first mark waits: its callback is held until the click has been answered.
  let release = (): void => {};
  const wait = new Promise<void>((done) => (release = done));
  let marks = 0;
  const run = (root: string, args: string[], input?: string, options?: { sent?: () => Promise<void>; check?: unknown }) =>
    gate.run(root, args, input, {
      ...options,
      sent: async () => {
        if (++marks === 1) {
          await wait;
        }
        await options?.sent?.();
      },
    });
  await waker(run)({ root: f.w.root, good: good() }, new Date(), () => {});
  const flush = gate.flush(new Date());
  await until(() => marks === 1);
  const second = [a, b].find((c) => t3.sent[0]?.split("\n")[1]?.includes(Rec.handleOf(f.record(c)))) as string;
  const click = await retryWakes(gate.direct, f.w.root, f.record(second), new Date());
  release();
  await flush;
  assert.equal(click.woken, true);
  assert.equal(t3.sent.length, 1, "one message, with both");
  assert.ok([a, b].every((c) => Rec.answerWoken(f.record(c))));
});

test("a click for a thread the running flush hasn't come to yet goes at once and once; if it fails, the notice is still owed", async () => {
  for (const fails of [false, true]) {
    let release = (): void => {};
    const slow = new Promise<void>((done) => (release = done));
    const sends: string[] = [];
    let failNext = fails;
    const gate = noticeGate(async (_root: string, args: string[], input?: string) => {
      sends.push(`${args[2]}: ${args[3] === "-" ? input : args[3]}`);
      if (args[2] === "th-1") {
        await slow;
      } else {
        // Still under way when the flush comes to this thread.
        await new Promise((done) => setTimeout(done, 100));
        if (failNext) {
          failNext = false;
          return { status: 1, stdout: "", stderr: "t3 is down" };
        }
      }
      return { status: 0, stdout: "", stderr: "" };
    }, { flushAfterMs: 0 });
    await gate.run("r", ["thread", "send", "th-1", "one"]);
    await gate.run("r", ["thread", "send", "th-2", "two"]);
    const flush = gate.flush(new Date());
    await until(() => sends.length === 1);
    const click = gate.direct("r", ["thread", "send", "th-2", "two"]);
    await until(() => sends.length === 2);
    release();
    await flush;
    assert.equal((await click).status, fails ? 1 : 0);
    assert.deepEqual(sends, ["th-1: one", "th-2: two"]);
    if (fails) {
      assert.equal((await gate.run("r", ["thread", "send", "th-2", "two"])).queued, true, "asked again: not answered as sent");
      await gate.flush(new Date());
      assert.equal(sends.length, 3, "and sent");
    }
  }
});

test("a click during a send that fails sends the notice itself, and nothing stays marked as under way", async () => {
  let release = (): void => {};
  const slow = new Promise<void>((done) => (release = done));
  let calls = 0;
  const gate = noticeGate(async () => {
    if (++calls === 1) {
      await slow;
      throw new Error("t3 is down");
    }
    return { status: 0, stdout: "", stderr: "" };
  }, { flushAfterMs: 0 });
  await gate.run("r", ["thread", "send", "th-1", "one"]);
  const flush = gate.flush(new Date());
  await until(() => calls === 1);
  const click = gate.direct("r", ["thread", "send", "th-1", "one"]);
  release();
  await flush;
  assert.deepEqual([(await click).status, calls], [0, 2]);
  assert.equal((await gate.direct("r", ["thread", "send", "th-1", "two"])).status, 0, "a later click isn't held up");
});
