// 0108: the board's notices to one thread go out as one message per window (src/board/notices.ts), and a held braid's wait for its
// resume, with a fake T3 runner and an explicit clock (no timer: `flushAfterMs: 0`).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { brief, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { noticeGate, NOTICE_WINDOW_MS }: any = await load("../../dist/board/notices.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const { waker }: any = await load("../../dist/board/wake.js");

const MIN = 60_000;
const T0 = new Date("2026-12-03T07:00:00.000Z");
const at = (min: number): Date => new Date(T0.getTime() + min * MIN);

/** A fake runner that records each send as `thread: text` (a message's lines joined with " | ") and fails the first `fails` sends. */
function fake() {
  const sent: string[] = [];
  let fails = 0;
  const run = async (_root: string, args: readonly string[], input?: string) => {
    if (fails > 0) {
      fails--;
      return { status: 1, stdout: "", stderr: "t3 is down" };
    }
    if (args[1] !== "send") {
      return { status: 0, stdout: "", stderr: "" };
    }
    sent.push(`${args[2]}: ${(args[3] === "-" ? input : args[3])?.split("\n").join(" | ")}`);
    return { status: 0, stdout: "", stderr: "" };
  };
  return { run, sent, failNext: (n: number) => (fails = n) };
}

test("a notice with no board message in the window goes at once; followers within it go together at its end, one line each", async () => {
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  const send = (min: number, text: string, thread = "th-1") => gate.run("r", ["thread", "send", thread, text]).then((r: any) => ({ ...r, min }));
  assert.equal((await send(0, "first")).queued, true, "queued until the refresh's flush");
  await gate.flush(at(0));
  assert.deepEqual(t3.sent, ["th-1: first"], "no earlier message: sent at once");
  assert.equal((await send(0, "first")).status, 0, "asked again: answered as sent, no second message");
  // Two more within the window: held, asked again at each refresh, sent together when it ends.
  for (const min of [0.5, 1]) {
    await send(min, "second");
    await send(min, "third");
    await gate.flush(at(min));
  }
  assert.equal(t3.sent.length, 1, "nothing inside the window");
  await send(2, "second");
  await send(2, "third");
  await gate.flush(at(NOTICE_WINDOW_MS / MIN));
  assert.deepEqual(t3.sent, ["th-1: first", "th-1: second | third"]);
  assert.deepEqual([(await send(2, "second")).status, (await send(2, "third")).status], [0, 0], "each sender is told it went, once");
  // Another thread has its own window; one after the window goes at once.
  await send(2, "other", "th-2");
  await gate.flush(at(2));
  assert.equal(t3.sent.at(-1), "th-2: other");
  await send(5, "late");
  await gate.flush(at(5));
  assert.equal(t3.sent.at(-1), "th-1: late");
});

test("a queued notice's `sent` runs once after its send and is never the runner's signal; another call's signal reaches the runner", async () => {
  const calls: { args: readonly string[]; options: any }[] = [];
  const gate = noticeGate(
    async (_root: string, args: readonly string[], _input?: string, options?: unknown) => {
      calls.push({ args, options });
      return { status: 0, stdout: "", stderr: "" };
    },
    { flushAfterMs: 0 },
  );
  let marks = 0;
  await gate.run("r", ["thread", "send", "th-1", "wake"], undefined, { sent: async () => void marks++ });
  assert.equal(marks, 0, "queued: not sent yet");
  await gate.flush(at(0));
  await gate.flush(at(5));
  assert.equal(marks, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.options?.signal, undefined);
  assert.notEqual(typeof calls[0]?.options, "function");
  const { signal } = new AbortController();
  await gate.run("r", ["thread", "show", "th-1"], undefined, { signal });
  assert.equal(calls[1]?.options?.signal, signal);
});

test("a combined send that fails records nothing and is sent, once, at the next refresh", async () => {
  const t3 = fake();
  const warnings: string[] = [];
  const gate = noticeGate(t3.run, { flushAfterMs: 0, warn: (l: string) => warnings.push(l) });
  t3.failNext(1);
  for (const text of ["a", "b"]) {
    await gate.run("r", ["thread", "send", "th-1", text]);
  }
  await gate.flush(at(0));
  assert.deepEqual([t3.sent, warnings.length], [[], 1]);
  for (const text of ["a", "b"]) {
    assert.equal((await gate.run("r", ["thread", "send", "th-1", text])).status, 1, "told of the failure");
  }
  await gate.run("r", ["thread", "send", "th-1", "a"]);
  await gate.run("r", ["thread", "send", "th-1", "b"]);
  await gate.flush(at(1));
  assert.deepEqual(t3.sent, ["th-1: a | b"]);
  assert.equal((await gate.run("r", ["thread", "send", "th-1", "a"])).status, 0);
  assert.equal((await gate.run("r", ["thread", "send", "th-1", "b"])).status, 0);
  assert.equal(t3.sent.length, 1, "delivered once");
});

test("other T3 calls pass through, and a text sent on standard input is the notice", async () => {
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  assert.equal((await gate.run("r", ["thread", "show", "th-1"])).status, 0);
  assert.equal((await gate.run("r", ["thread", "send", "th-1", "-"], "from stdin")).queued, true);
  await gate.flush(T0);
  assert.deepEqual(t3.sent, ["th-1: from stdin"]);
});

const ASKER = "coord-thread-1111";
const PM = "pm-thread-2222";

test("a held braid's answers reach the PM at once in one message; the asking thread gets one holding them all after braid resume", async () => {
  const w = world();
  writeFileSync(join(w.root, "braids", "0001-alpha", "brief.md"), brief("0001", "In Progress", `\n## Autonomy\n\nPM-run (thread ${PM}): security always ask.\n`));
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  const good = (held: boolean): any => ({
    sig: { pauses: new Map(held ? [["0001", { braid: "0001" }]] : []) },
    start: { main: "main", expected: null },
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { states: new Map() },
  });
  const forwarded = (text: string): string => {
    const out = Cmd.askCommand(w.root, ["--context", "Why.", "0001/A", text, "--thread", ASKER, "--to", "pm"], w.opts);
    const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1]}`;
    Cmd.forwardCommand(w.root, [code, "--note", "your call"]);
    Cmd.answerCommand(w.root, w.root, [code, "Half-up."], { ...w.opts, env: {} });
    return code;
  };
  const codes = [forwarded("Which rounding rule?"), forwarded("Which locale?"), forwarded("Which unit?")];
  const refresh = async (held: boolean, when: Date) => {
    await waker(gate.run)({ root: w.root, good: good(held) }, when, () => {});
    await gate.flush(when);
  };
  await refresh(true, T0);
  await refresh(true, at(5));
  const messages = () => (t3.sent as string[]).map((s) => [s.split(": ")[0], s.split(" | ").length]);
  assert.deepEqual(messages(), [[PM, 3]], "held: the PM is told at once (0199), the asking coordinator nothing");
  await refresh(false, at(10)); // the braid resumed: what the asking thread is owed is queued, then sent in one message
  assert.deepEqual(messages(), [[PM, 3], [ASKER, 3]], "and nothing more to the PM");
  await refresh(false, at(11)); // each sender is told it went, and records it
  assert.equal(t3.sent.length, 2, "nothing twice");
  for (const code of codes) {
    const r = Rec.loadRecord(w.root).requests.find((x: any) => x.code === code);
    assert.deepEqual([Rec.answerWoken(r), Rec.answerWoken(r, "follower")], [true, true], "recorded as delivered only after the combined message went");
  }
});

test("a failed combined send is told to every sender in it, at its next ask, then they queue again", async () => {
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  t3.failNext(1);
  for (const text of ["a", "b"]) {
    await gate.run("r", ["thread", "send", "th-1", text]);
  }
  await gate.flush(at(0));
  for (const text of ["a", "b"]) {
    const told = await gate.run("r", ["thread", "send", "th-1", text]);
    assert.deepEqual([told.status, told.queued, told.stderr], [1, undefined, "t3 is down"], "the failure itself, not 'held'");
  }
  assert.equal((await gate.run("r", ["thread", "send", "th-1", "a"])).queued, true, "the ask after the failure queues again");
});

test("direct sends at once, outside the window, and counts as the thread's last message; the fallback and end-of-refresh flushes send one message", async () => {
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0, now: () => T0 });
  assert.equal((await gate.direct("r", ["thread", "send", "th-1", "page answer"])).status, 0);
  assert.deepEqual(t3.sent, ["th-1: page answer"]);
  await gate.run("r", ["thread", "send", "th-1", "wake"]);
  await gate.flush(at(1));
  assert.equal(t3.sent.length, 1, "inside the window after the page's message: held");
  await gate.run("r", ["thread", "send", "th-1", "wake"]);
  await Promise.all([gate.flush(at(2)), gate.flush(at(2))]);
  assert.deepEqual(t3.sent, ["th-1: page answer", "th-1: wake"], "two flushes together: one message");
});

test("a notice that differs only in a percentage is the same notice (the resume ask's usage reading)", async () => {
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  await gate.run("r", ["thread", "send", "pm", "-"], "Resume: claude reads Session 98%. Paused braid: 0070.");
  await gate.flush(at(0));
  assert.equal((await gate.run("r", ["thread", "send", "pm", "-"], "Resume: claude reads Session 41%. Paused braid: 0070.")).status, 0, "told it went; not sent twice");
  assert.equal(t3.sent.length, 1);
});

test("through the gate: a wake whose combined send failed is recorded as not delivered, retried, and delivered once", async () => {
  const w = world();
  writeFileSync(join(w.root, "braids", "0001-alpha", "brief.md"), brief("0001", "In Progress", `\n## Autonomy\n\nPM-run (thread ${PM}): security always ask.\n`));
  const t3 = fake();
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  const good: any = { sig: { pauses: new Map() }, start: { main: "main", expected: null }, github: { status: { state: "ok" }, prs: new Map() }, t3: { states: new Map() } };
  const out = Cmd.askCommand(w.root, ["--context", "Why.", "0002", "Which rounding rule?", "--thread", ASKER], w.opts);
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1]}`;
  Cmd.answerCommand(w.root, w.root, [code, "Half-up."], { ...w.opts, env: {} });
  const record = (): any => Rec.loadRecord(w.root).requests.find((x: any) => x.code === code);
  const reasons = (): string[] => record().events.filter((e: any) => e.text?.startsWith("answer not delivered")).map((e: any) => e.reason);
  const refresh = async (min: number) => {
    await waker(gate.run)({ root: w.root, good }, at(min), () => {});
    await gate.flush(at(min));
  };
  t3.failNext(1);
  await refresh(0);
  assert.deepEqual([t3.sent.length, reasons()], [0, []], "the flush failed; the sender hasn't heard yet");
  await refresh(1);
  assert.deepEqual(reasons(), ["send failed"], "told of the failure: recorded as not delivered, so the card can show it");
  await refresh(2);
  assert.equal(t3.sent.length, 1, "retried and sent");
  await refresh(3);
  assert.equal(Rec.answerWoken(record()), true, "marked woken once it went");
  await refresh(4);
  assert.equal(t3.sent.length, 1, "delivered once");
});
