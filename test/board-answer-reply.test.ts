import "./support/git-pin.ts";
// 0097/E: the board replies to an answer once it is recorded and tells the asking thread right after. The agent gets the
// answer once: a refresh during the send adds none, and a board stopped before the send ended leaves it to the next one.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Board: any = await load("../../dist/commands/board.js");
const sends: any = await load("../../dist/board/sends.js");
const { waker }: any = await load("../../dist/board/wake.js");
const { rowOf }: any = await load("../../dist/board/record.js");

const ASKER = "44444444-aaaa-4bbb-8ccc-555555555555";
const NOW = new Date("2026-12-01T12:00:00.000Z");
const later = (ms: number): Date => new Date(NOW.getTime() + ms);
const OK = { status: 0, stdout: "", stderr: "" };
const reads = () => new Map([[ASKER, "completed"]]);
const good = (): any => ({ sig: { pauses: new Map() }, start: { main: "main", expected: null }, github: { status: { state: "ok" }, prs: new Map() }, t3: { states: new Map() } });
const warn = (): void => {};

/** Ends the sends a test left open, so that one failed test doesn't hang the ones after it (`pageWakes` waits for them). */
const ends: (() => void)[] = [];
afterEach(() => ends.splice(0).forEach((end) => end()));

/** A `t3` whose sends stay open until `release` ends the oldest one. */
function slow() {
  const sent: string[] = [];
  const open: ((result: any) => void)[] = [];
  let over = false;
  ends.push(() => {
    over = true;
    open.splice(0).forEach((done) => done(OK));
  });
  const t3 = (_root: string, args: readonly string[]) => {
    if (args[1] !== "send") {
      return Promise.resolve({ ...OK, stdout: "{}" });
    }
    sent.push(args[3] as string);
    return over ? Promise.resolve(OK) : new Promise<any>((done) => open.push(done));
  };
  return { t3, sent, release: (result: any = OK) => (open.shift() ?? assert.fail("no send is open"))(result) };
}

/** A `t3` that takes every send at once. */
function quick() {
  const sent: string[] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    if (args[1] === "send") {
      sent.push(args[3] as string);
    }
    return Promise.resolve({ ...OK, stdout: args[1] === "show" ? "{}" : "" });
  };
  return { t3, sent };
}

function setup(...options: string[]) {
  const w = world();
  const flags = options.flatMap((o) => ["--option", o]);
  const out: string = Cmd.askCommand(w.root, ["--context", "Why.", "0001", "Which rounding rule?", "--thread", ASKER, ...flags], w.opts);
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(out)}`;
  const record = (): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  const refresh = (t3: unknown, ms: number): Promise<unknown> => waker(t3)({ root: w.root, good: good() }, later(ms), warn);
  return { w, code, record, refresh };
}

/** Fails instead of hanging when the reply waits for the send, which these sends never end by themselves. */
const soon = <T>(reply: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("no reply while the send runs")), 30_000)));
  return Promise.race([reply, late]).finally(() => clearTimeout(timer));
};

test("the reply comes once the answer is recorded, while the send still runs; a refresh meanwhile sends nothing", async () => {
  const f = setup();
  const s = slow();
  const out: any = await soon(Board.answerAction(reads, f.w.root, s.t3, () => NOW)({ handle: f.code, text: "Half-up" }));
  assert.deepEqual([out.ok, out.answer, out.telling, out.woken, out.wake], [true, "Half-up", true, false, null]);
  assert.equal(f.record().state, "answered");
  assert.notEqual(Rec.owed(f.record(), "asker"), null, "owed until the send is delivered");
  assert.equal(Rec.answerWoken(f.record()), false);
  const other = quick();
  await f.refresh(other.t3, 30_000);
  assert.equal(other.sent.length, 0, "the refresh leaves the running send alone");
  s.release();
  await Board.pageWakes();
  assert.ok(Rec.answerWoken(f.record()));
  await f.refresh(other.t3, 60_000);
  assert.deepEqual([s.sent.length, other.sent.length], [1, 0]);
});

test("a board stopped between recording and sending: its next start sends the answer, once", async () => {
  const f = setup();
  const stopped = slow();
  await soon(Board.answerAction(reads, f.w.root, stopped.t3, () => NOW)({ handle: f.code, text: "Half-up" }));
  for (let i = 0; i < 1000 && stopped.sent.length < 1; i++) {
    await new Promise((done) => setTimeout(done, 10));
  }
  assert.equal(stopped.sent.length, 1);
  // The next board is a fresh copy of the wake: no memory of the send the stopped one never finished.
  // Not through `load`, which drops the query and so would give the same copy.
  const after: any = await import(new URL("../dist/board/wake.js?after-stop", import.meta.url).href);
  const { t3, sent } = quick();
  const next = (ms: number): Promise<unknown> => after.waker(t3)({ root: f.w.root, good: good() }, later(ms), warn);
  await next(30_000);
  await next(60_000);
  assert.equal(sent.length, 1);
  assert.match(sent[0] ?? "", /answered by the user: Half-up\./);
  assert.ok(Rec.answerWoken(f.record()));
  stopped.release({ status: 1, stdout: "", stderr: "the stopped board's send" });
  await Board.pageWakes();
});

test("a send that fails after the reply reads 'answer not delivered', and Retry sends it", async () => {
  const f = setup();
  const s = slow();
  const out: any = await soon(Board.answerAction(reads, f.w.root, s.t3, () => NOW)({ handle: f.code, text: "Half-up" }));
  assert.equal(out.telling, true);
  s.release(Promise.reject(new Error("t3 is not running")));
  await Board.pageWakes();
  const row = () => rowOf(f.record(), later(1000), { status: { state: "ok" }, threads: new Map() });
  assert.deepEqual([row().undelivered, row().retry], ["send failed", true]);
  const retried = Board.retryAction(reads, f.w.root, s.t3, () => later(2000))({ handle: f.code });
  for (let i = 0; i < 1000 && s.sent.length < 2; i++) {
    await new Promise((done) => setTimeout(done, 10));
  }
  s.release();
  assert.equal((await retried).woken, true);
  assert.deepEqual([s.sent.length, row().undelivered], [2, null]);
});

test("an answer that can't be recorded is refused with the reason: no reply says answered, nothing is sent", async () => {
  const f = setup();
  const s = slow();
  // The record write refuses while a worktree has the record branch checked out.
  git(f.w.root, "worktree", "add", join(f.w.root, "..", "held"), "braid-records");
  const tip = git(f.w.root, "rev-parse", "refs/heads/braid-records");
  await assert.rejects(soon(Board.answerAction(reads, f.w.root, s.t3, () => NOW)({ handle: f.code, text: "Half-up" })), /checked out in the worktree/);
  await Board.pageWakes();
  assert.deepEqual([git(f.w.root, "rev-parse", "refs/heads/braid-records"), f.record().state, s.sent], [tip, "open", []]);
});

test("an answer changed while the first send still runs: the reply doesn't wait, and each answer arrives once, in order", async () => {
  const f = setup("Half-up", "Banker's");
  const s = slow();
  const act = Board.answerAction(reads, f.w.root, s.t3, () => NOW);
  await soon(act({ handle: f.code, text: "a" }));
  const changed: any = await soon(act({ handle: f.code, text: "b", change: Rec.closing(f.record()).at }));
  assert.deepEqual([changed.telling, changed.answer, s.sent.length], [true, "B. Banker's", 1]);
  // A refresh meanwhile waits for the running send too, so it is awaited only after the sends end.
  const refreshed = f.refresh(s.t3, 30_000);
  await new Promise((done) => setTimeout(done, 2000));
  assert.equal(s.sent.length, 1, "neither is sent beside the running one");
  s.release();
  for (let i = 0; i < 1000 && s.sent.length < 2; i++) {
    await new Promise((done) => setTimeout(done, 10));
  }
  s.release();
  await Board.pageWakes();
  await refreshed;
  await f.refresh(s.t3, 60_000);
  assert.equal(s.sent.length, 2);
  assert.match(s.sent[0] ?? "", /Half-up/);
  assert.match(s.sent[1] ?? "", /B\. Banker's/);
});

test("a send still telling the thread reads recorded, not sent", () => {
  const send: any = { project: "p", handle: "calm-otter-7k2m", press: "A", label: "A · Half-up", started: 1000, phase: "sent", note: null, gone: 2000 };
  assert.equal(sends.goneLine({ ...send, telling: true }, undefined), "A · Half-up — recorded");
  assert.equal(sends.goneLine(send, undefined), "A · Half-up — sent");
});
