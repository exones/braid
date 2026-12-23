// The red run of 0194/B: the same cases on any build of braid. CHECKOUT is a checkout with `npm run build` done:
//   CHECKOUT=<path> node --test red.test.mjs
// Where the old code has no way to change an answer, the changed answer is written into the record by hand, as the new code writes it.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const load = (path) => import(pathToFileURL(join(process.env.CHECKOUT, path)).href);
const { acceptCommand, world } = await load("test/support/done-fixtures.ts");
const Cmd = await load("dist/commands/requests.js");
const Rec = await load("dist/braids/requests.js");
const Git = await load("dist/braids/gitbranch.js");
const { waker } = await load("dist/board/wake.js");
const { noticeGate } = await load("dist/board/notices.js");
const { closedBy } = await load("dist/braids/close.js");

const ASKER = "coord-thread-1111";
const at = (ms) => new Date(Date.now() + ms);
const good = { sig: { pauses: new Map() }, start: { main: "main", expected: null }, github: { status: { state: "ok" }, prs: new Map() }, t3: { states: new Map() } };
const DUE = "answer to send to the asking thread";

function setup(kind = "question") {
  const w = world();
  const opts = { ...w.opts, env: {} };
  const code = Rec.openRequest(w.root, { id: "0002", kind, text: "Which rounding rule?", at: at(-60_000).toISOString(), thread: ASKER }).code;
  const record = () => Rec.loadRecord(w.root).requests.find((r) => r.code === code);
  const amend = (text) => {
    const when = at(0).toISOString();
    Git.writeBranch(w.root, Rec.REQUESTS, (view) => {
      const path = `requests/${code}.json`;
      const file = JSON.parse(view.readMany([path])[0]);
      file.events.push({ event: "answered", at: when, by: "user", text }, { event: "reminded", at: when, by: "board", text: DUE });
      return { files: new Map([[path, `${JSON.stringify(file, null, 2)}\n`]]), message: "change" };
    });
  };
  const sent = [];
  const t3 = async (_root, args, input) => (sent.push(args[3] === "-" ? input : args[3]), { status: 0, stdout: "", stderr: "" });
  return { w, opts, code, record, amend, sent, t3, answer: (...args) => Cmd.answerCommand(w.root, w.root, [code, ...args], opts) };
}

for (const [name, kind, close] of [
  ["the user's answer", "question", (f) => f.answer("Half-up")],
  ["the PM's answer", "question", (f) => f.answer("Half-up", "--from", "pm", "--reason", "x")],
  ["an acknowledged FYI", "look", (f) => f.answer("--ack")],
  ["a dismissed request", "question", (f) => f.answer("--dismiss")],
  ["a withdrawn request", "question", (f) => Cmd.withdrawCommand(f.w.root, [f.code, "--why", "x"])],
  ["a met request", "question", (f) => Rec.endRequest(f.w.root, f.code, { state: "met", who: "board", text: "x" })],
]) test(`a new answer to ${name} is recorded`, async () => {
  const f = setup(kind);
  close(f);
  await (Cmd.answerOrChange ?? Cmd.answerCommand)(f.w.root, f.w.root, [f.code, "Up", ...(Cmd.answerOrChange === undefined ? [] : ["--change"])], f.opts);
  assert.equal(f.record().events.findLast((e) => e.event === "answered").text, "Up");
});

test("a thread that was told the old answer is told the changed one", async () => {
  const f = setup();
  f.answer("Half-up");
  await waker(f.t3)({ root: f.w.root, good }, at(0), () => {});
  f.amend("Up");
  await waker(f.t3)({ root: f.w.root, good }, at(60_000), () => {});
  assert.equal(f.sent.length, 2);
  assert.match(f.sent[1], /changed.*Up.*Half-up/);
});

test("the old answer waiting in the notice gate isn't sent after the change, and the new one is", async () => {
  const f = setup();
  const gate = noticeGate(f.t3, { flushAfterMs: 0 });
  f.answer("Half-up");
  await waker(gate.run)({ root: f.w.root, good }, at(0), () => {});
  f.amend("Up");
  await gate.flush(at(1000));
  await waker(gate.run)({ root: f.w.root, good }, at(600_000), () => {});
  await gate.flush(at(600_000));
  assert.equal(f.sent.length, 1);
  assert.match(f.sent[0], /answered by the user: Up/);
});

test("two answers replayed offline: the mark of the older one doesn't hide the newer", () => {
  const opened = { event: "opened", at: "2026-12-23T01:00:00.000Z", by: "coordinator" };
  const file = (...events) => JSON.stringify({ code: "q-abcd", item: "0002", kind: "question", text: "t", thread: ASKER, doneWhen: "answered", events: [opened, ...events] });
  const ours = file({ event: "answered", at: "2026-12-23T02:00:00.000Z", by: "user", text: "B" }, { event: "reminded", at: "2026-12-23T02:20:00.000Z", by: "board", text: Rec.ANSWER_WOKEN });
  const theirs = file({ event: "answered", at: "2026-12-23T02:10:00.000Z", by: "user", text: "C" });
  assert.equal(Rec.answerWoken(Rec.parseRecord("requests/q-abcd.json", Rec.mergeRecord("requests/q-abcd.json", ours, theirs))), false);
});

test("braid accept --merge refuses while the changed answer is owed", async () => {
  const f = setup();
  f.answer("Half-up");
  Rec.markAnswerWoken(f.w.root, f.code, at(0).toISOString());
  f.amend("Up");
  await assert.rejects(acceptCommand(f.w.root, ["0002", "--head", f.w.headOf("braid/0002-story").slice(0, 7), "--merge"], f.w.opts), /hasn't reached/);
});

test("Close changed to Not yet reopens the programme", () => {
  const e = (event, text) => ({ event, at: "2026-12-23T02:00:00.000Z", by: "user", text });
  assert.equal(closedBy("x", [{ id: "pm/x", key: "programme-close", state: "answered", events: [e("answered", "A. Close"), e("answered", "B. Not yet")] }]), null);
});
