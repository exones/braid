// 0190/M: the two rules together. A wake to a coordinator that must stay put says so (0190/L), and a changed or late answer is
// told as one (0194/B): the message a release lets through carries both, and it passes the notice gate's check. A fake T3 throughout.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { brief, git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { noticeGate }: any = await load("../../dist/board/notices.js");
const { waker }: any = await load("../../dist/board/wake.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const { holdBraid }: any = await load("../../dist/braids/holds.js");
const { releaseCommand }: any = await load("../../dist/commands/pauses.js");
const { loadBraids }: any = await load("../../dist/braids/store.js");
const { recordEvent }: any = await load("../../dist/braids/lifecycle.js");

const ASKER = "coord-thread-1111";
const PM = "pm-thread-2222";
const MIN = 60_000;
// The old wake said "It is back in the queue of …", naming no braid.
const IN_LINE = "Braid 0002 is back in the queue of pm/some-work at place 1. Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.";

/** Braid 0002, started and with nothing running, in a running programme's plan: a release puts it back in the line. */
function setup() {
  const w = world();
  writeFileSync(join(w.root, "braids", "0002-story", "brief.md"), brief("0002", "In Progress"));
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "started");
  git(w.root, "checkout", "-q", "-b", "pm/some-work", "origin/main");
  mkdirSync(join(w.root, "pm"), { recursive: true });
  writeFileSync(join(w.root, "pm/some-work.md"), ["---", "programme: some-work", "title: W", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "rows:", "  - P1 | 0002 | Two | running", "---", ""].join("\n"));
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "plan");
  git(w.root, "push", "-q", "-u", "origin", "pm/some-work");
  git(w.root, "checkout", "-q", "main");
  recordEvent(w.root, "0002", { kind: "started", at: new Date().toISOString(), thread: null, branch: "braid/0002-story" });

  const opts = { ...w.opts, env: {} };
  const out = Cmd.askCommand(w.root, ["--context", "Why.", "0002", "Which rounding rule?", "--thread", ASKER], opts);
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(out)}`;
  const record = (): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  const answer = (...args: string[]): Promise<string> => Cmd.answerOrChange(w.root, w.root, [code, ...args], opts);

  const sent: { thread: string; text: string }[] = [];
  const t3 = async (_root: string, args: readonly string[], input?: string) => {
    if (args[1] !== "send") {
      return { status: 0, stdout: args[1] === "list" ? "[]" : "{}", stderr: "" };
    }
    sent.push({ thread: args[2] as string, text: (args[3] === undefined || args[3] === "-" ? input : args[3]) as string });
    return { status: 0, stdout: "{}", stderr: "" };
  };
  const gate = noticeGate(t3, { flushAfterMs: 0 });
  const start = Date.now();
  let ms = 0;
  /** One refresh of the board and the gate's send, past the thread's window each time. */
  const refresh = async (paused: string[] = []): Promise<void> => {
    const at = new Date(start + (ms += 3 * MIN));
    const good = {
      braids: loadBraids(w.root),
      sig: { pauses: new Map(paused.map((b) => [b, { braid: b }])) },
      start: { main: "main", expected: null },
      github: { status: { state: "ok" }, prs: new Map() },
      t3: { states: new Map() },
    };
    await waker(gate.run)({ root: w.root, good }, at, () => {});
    await gate.flush(at);
  };
  const hold = (): unknown => holdBraid(w.root, "0002", { words: "stop", who: "user", waitsFor: null, thread: "", at: new Date() });
  const release = (): Promise<unknown> => releaseCommand(w.root, ["0002"], { t3, gh: () => ({ status: 1, stdout: "", stderr: "offline" }) });
  /** The wakes a thread got; the release's own go texts are not wakes. */
  const wakes = (thread = ASKER): string[] => sent.filter((m) => m.thread === thread && !m.text.startsWith("Go from")).map((m) => m.text);
  return { w, code, name: Rec.handleOf(record()), record, answer, refresh, hold, release, wakes };
}

test("a changed answer to a request of a held braid, released into its line, is sent once with the change and the note", async () => {
  const f = setup();
  await f.answer("Half-up", "--from", "pm", "--reason", "cheaper");
  await f.refresh();
  f.hold();
  await f.answer("Banker's", "--change");
  await f.refresh(["0002"]);
  assert.equal(f.wakes().length, 1, "nothing goes while the braid is held");
  await f.release();
  await f.refresh();
  await f.refresh();
  assert.equal(f.wakes().length, 2);
  const text = f.wakes()[1] ?? "";
  assert.ok(text.startsWith(`Wake: the answer to ${f.name} changed. The user now answers: Banker's (given `), text);
  assert.ok(text.endsWith(`wait for the user's word. ${IN_LINE}`), text);
  assert.ok(Rec.answerWoken(f.record()));
  // The PM follows the change of its own answer: it is no coordinator that stays put.
  assert.equal(f.wakes(PM).length, 1);
  assert.match(f.wakes(PM)[0] ?? "", /changed from the answer the PM gave/);
  assert.doesNotMatch(f.wakes(PM)[0] ?? "", /queue/);
});

test("a late answer to a request of a held braid, released into its line, is sent once with the note", async () => {
  const f = setup();
  Cmd.withdrawCommand(f.w.root, [f.code, "--why", "settled in chat"]);
  f.hold();
  await f.answer("Banker's", "--change");
  await f.refresh(["0002"]);
  await f.release();
  await f.refresh();
  await f.refresh();
  assert.equal(f.wakes().length, 1);
  const text = f.wakes()[0] ?? "";
  assert.ok(text.startsWith(`Wake: ${f.name} answered late by the user: Banker's (given `), text);
  assert.ok(text.endsWith(`wait for the user's word. ${IN_LINE}`), text);
});

test("an answer a hold kept back and changed after the release, before it was sent, still carries the note", async () => {
  const f = setup();
  await f.answer("Half-up");
  f.hold();
  await f.refresh(["0002"]);
  await f.release();
  await f.answer("Banker's", "--change");
  await f.refresh();
  await f.refresh();
  assert.equal(f.wakes().length, 1);
  const text = f.wakes()[0] ?? "";
  assert.ok(text.startsWith(`Wake: ${f.name} answered by the user: Banker's. `), text);
  assert.ok(text.endsWith(IN_LINE), text);
});
