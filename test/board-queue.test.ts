// 0196/A: one query says what waits in every thread (src/usage/t3queue.ts); the notice gate keeps one message of its own there
// (src/board/notices.ts); no reminder goes while a thread has messages waiting (src/board/remind.ts); the user's messages are
// moved before the agents' (src/board/userfirst.ts). A made-up database, a fake T3 and made-up messages.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { QUEUE_SQL, readT3Queue, t3QueueSource, queuesWhile }: any = await load("../../dist/usage/t3queue.js");
const { noticeGate, gateMemory }: any = await load("../../dist/board/notices.js");
const { answerWakeMessage, changedWakeMessage, followerMessage }: any = await load("../../dist/board/wake.js");
const { mergeMessage }: any = await load("../../dist/commands/board.js");
const { readSignals }: any = await load("../../dist/board/signals.js");
const { reminder }: any = await load("../../dist/board/remind.js");
const { userFirst, usersMessage }: any = await load("../../dist/board/userfirst.js");
const { routeOf }: any = await load("../../dist/board/pm.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");

const T0 = new Date("2026-12-23T10:00:00.000Z");
const at = (min: number): Date => new Date(T0.getTime() + min * 60_000);

const SCHEMA = `
  CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, ordinal INTEGER NOT NULL, status TEXT NOT NULL, requested_at TEXT NOT NULL, payload_json TEXT NOT NULL);
  CREATE TABLE orchestration_v2_projection_messages (message_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, payload_json TEXT NOT NULL);
  CREATE INDEX orchestration_v2_projection_runs_thread_status_idx ON orchestration_v2_projection_runs(thread_id, status);
  CREATE INDEX orchestration_v2_projection_runs_recovery_idx ON orchestration_v2_projection_runs(status, thread_id)
    WHERE status IN ('queued', 'preparing', 'starting', 'running', 'waiting');`;

let dbs = 0;
function database(rows: { thread: string; run: string; status?: string; position?: number; minute: number; message: Record<string, unknown> }[]): string {
  const path = join(scratch, `t3-queue-${++dbs}.sqlite`);
  rmSync(path, { force: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  rows.forEach((r, i) => {
    db.prepare("INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, ?, ?, ?)").run(r.run, r.thread, i, r.status ?? "queued", at(r.minute).toISOString(), JSON.stringify({ userMessageId: `m-${r.run}`, queuePosition: r.position ?? i }));
    db.prepare("INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?)").run(`m-${r.run}`, r.thread, JSON.stringify(r.message));
  });
  db.close();
  return path;
}

test("one query gives each thread its waiting messages in order, their count, the oldest time and the writer, by T3's partial index", () => {
  const path = database([
    { thread: "th-1", run: "r1", position: 2, minute: 5, message: { createdBy: "user", text: "look at this" } },
    { thread: "th-1", run: "r2", position: 1, minute: 3, message: { createdBy: "agent", senderThreadId: "th-9", text: "done" } },
    { thread: "th-1", run: "r0", status: "completed", minute: 1, message: { createdBy: "user", text: "old" } },
    { thread: "th-2", run: "r3", minute: 4, message: { createdBy: "agent", delegatedCompletion: { taskIds: [] }, text: "report" } },
  ]);
  const { threads } = readT3Queue(path);
  assert.deepEqual([...threads.keys()], ["th-1", "th-2"]);
  const one = threads.get("th-1");
  assert.deepEqual([one.count, one.oldest], [2, at(3).toISOString()]);
  assert.deepEqual(one.messages.map((m: any) => [m.run, m.writer, m.lane, m.text]), [["r2", "agent", "message", "done"], ["r1", "user", "message", "look at this"]]);
  assert.deepEqual(threads.get("th-2").messages.map((m: any) => [m.writer, m.lane]), [["other", "report"]]);
  const db = new DatabaseSync(path);
  const plan = (sql: string): string => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r: any) => r.detail).join("\n");
  assert.match(plan(QUEUE_SQL), /orchestration_v2_projection_runs_recovery_idx/);
  assert.doesNotMatch(plan("SELECT run_id FROM orchestration_v2_projection_runs WHERE status = 'queued'"), /recovery_idx/);
  db.close();
});

test("a missing file or table, or a locked database, is unavailable at once", () => {
  assert.ok(readT3Queue(join(scratch, "none.sqlite")).unavailable);
  const empty = join(scratch, "t3-queue-empty.sqlite");
  new DatabaseSync(empty).close();
  assert.ok(readT3Queue(empty).unavailable);
  const path = database([]);
  const holder = new DatabaseSync(path);
  holder.exec("BEGIN EXCLUSIVE");
  const began = performance.now();
  assert.ok(readT3Queue(path).unavailable);
  const took = performance.now() - began;
  assert.ok(took < 200, `within 200 ms, took ${Math.round(took)}`);
  holder.exec("ROLLBACK");
  holder.close();
});

/** A fake T3: the sends, the `t3_queue` calls, and the messages that wait. */
function fakeT3() {
  const sends: string[] = [];
  const calls: any[] = [];
  const waiting = new Map<string, any[]>();
  let refuseEdit = false;
  let loseAnswer = false;
  let next = 0;
  const run = async (_root: string, args: readonly string[], input?: string) => {
    const runId = `run-${++next}`;
    sends.push(`${args[2]}: ${(args[3] === "-" ? input : args[3]) as string}`);
    waiting.set(args[2] as string, [...(waiting.get(args[2] as string) ?? []), { run: runId, writer: "other", lane: "message", text: "", at: T0.toISOString() }]);
    return { status: 0, stdout: args.includes("--json") ? JSON.stringify({ runId, delivery: "queued" }) : "", stderr: "" };
  };
  const client = {
    call: async () => null,
    callTool: async (_name: string, a: any) => {
      calls.push(a);
      if (a.action === "edit" && refuseEdit) {
        throw new Error("is not queued");
      }
      if (a.action === "edit" && loseAnswer) {
        throw new Error("timed out");
      }
      return {};
    },
  };
  const view = () => new Map([...waiting].map(([thread, messages]) => [thread, { count: messages.length, oldest: T0.toISOString(), messages }]));
  return { run, sends, calls, waiting, client, view, refuse: () => (refuseEdit = true), lose: () => (loseAnswer = true) };
}

const memory = () => {
  const kept = new Map<string, any>();
  return { read: (_root: string, thread: string) => kept.get(thread) ?? null, write: (_root: string, thread: string, m: any) => void kept.set(thread, m) };
};

/** A gate over the fake, and a notice asked and flushed, its marks counted. */
function gateOver(t3: ReturnType<typeof fakeT3>) {
  const gate = noticeGate(t3.run, { flushAfterMs: 0, queue: { view: t3.view, mcp: () => t3.client, memory: memory() } });
  const marks: string[] = [];
  const tell = async (min: number, text: string, about?: string) => {
    await gate.run("r", ["thread", "send", "th-1", text], undefined, { sent: async () => void marks.push(text), ...(about === undefined ? {} : { about }) });
    await gate.flush(at(min));
  };
  return { tell, marks };
}

test("notices to a busy thread minutes apart leave one waiting message with all of them; a newer one about the same request replaces the older", async () => {
  const t3 = fakeT3();
  const { tell, marks } = gateOver(t3);
  await tell(0, "one answered: A", "q-1");
  await tell(5, "two is met", "q-2");
  assert.equal(t3.sends.length, 1, "edited, not sent");
  assert.deepEqual(t3.calls, [{ action: "edit", threadId: "th-1", queuedRunId: "run-1", text: "one answered: A\ntwo is met" }]);
  await tell(10, "one changed: B", "q-1");
  assert.equal(t3.calls.at(-1)?.text, "two is met\none changed: B");
  assert.deepEqual(marks, ["one answered: A", "two is met", "one changed: B"], "marked after an edit as after a send");
});

test("once the message has left the queue, or T3 refuses the edit, the notice is a send; none lost or marked twice", async () => {
  const gone = fakeT3();
  const a = gateOver(gone);
  await a.tell(0, "first");
  gone.waiting.clear();
  await a.tell(5, "second");
  assert.deepEqual([gone.sends, gone.calls], [["th-1: first", "th-1: second"], []]);

  const refused = fakeT3();
  const b = gateOver(refused);
  await b.tell(0, "first");
  refused.refuse();
  await b.tell(5, "second");
  assert.deepEqual(refused.sends, ["th-1: first", "th-1: second"]);
  assert.deepEqual(b.marks, ["first", "second"]);
});

test("notices never get ahead of another message of the board's waiting behind the gate's: a resume stays after its pause", async () => {
  const t3 = fakeT3();
  const { tell } = gateOver(t3);
  await tell(0, "first");
  t3.waiting.get("th-1")?.push(message("agent-1", "agent"), message("note-1", "other", "n", "notification"));
  await tell(5, "second");
  assert.equal(t3.calls.length, 1, "an agent's message or a notification behind it doesn't stop the edit");
  t3.waiting.get("th-1")?.push(message("pause-1", "other", "Pause for the provider"));
  await tell(10, "Resume: continue");
  assert.equal(t3.calls.length, 1, "no edit");
  assert.deepEqual(t3.sends, ["th-1: first", "th-1: Resume: continue"]);
  await tell(15, "third");
  assert.equal(t3.calls.at(-1)?.text, "Resume: continue\nthird", "the newest message is the one edited from then on");
});

test("the gate reads the queue anew before an edit: a pause sent within the shared read's time is not overtaken", async () => {
  const t3 = fakeT3();
  const source = queuesWhile(() => true, t3QueueSource(() => ({ threads: t3.view() }), 60_000));
  const gate = noticeGate(t3.run, { flushAfterMs: 0, queue: { view: source, mcp: () => t3.client, memory: memory() } });
  const tell = async (min: number, text: string) => {
    await gate.run("r", ["thread", "send", "th-1", text]);
    await gate.flush(at(min));
  };
  await tell(0, "first");
  source(true); // the shared read holds the gate's message and no pause
  t3.waiting.set("th-1", [...(t3.waiting.get("th-1") ?? []), message("pause-1", "other", "Pause for the provider")]);
  await tell(5, "Resume: continue");
  assert.deepEqual([t3.calls, t3.sends], [[], ["th-1: first", "th-1: Resume: continue"]]);
});

test("a fresh read that fails answers unknown and keeps the shared read; signed out, nothing is read", () => {
  let fail = false;
  const source = t3QueueSource(() => (fail ? { unavailable: "locked" } : { threads: new Map([["th-1", { count: 1 }]]) }), 60_000);
  assert.equal(source().size, 1);
  fail = true;
  assert.equal(source(true), null);
  assert.equal(source().size, 1, "no reminder goes to a thread that has messages waiting");
  assert.equal(queuesWhile(() => false, source)(), null);
});

test("an edit T3 made whose answer is lost sends the notices a second time, never not at all", async () => {
  const t3 = fakeT3();
  const { tell, marks } = gateOver(t3);
  await tell(0, "first");
  t3.lose();
  await tell(5, "second");
  assert.deepEqual([t3.calls.at(-1)?.text, t3.sends], ["first\nsecond", ["th-1: first", "th-1: second"]]);
  assert.deepEqual(marks, ["first", "second"]);
});

test("the gate's memory outlives a signals commit that started before its write", () => {
  const w = world();
  const read = readSignals(w.root, { status: { state: "ok" }, prs: new Map() }, T0);
  const kept = { run: "run-1", items: [["q-1", "one"]] };
  gateMemory.write(w.root, "th-1", kept);
  read.commit([{ id: "0001", reason: "stalled", holds: true }]);
  assert.deepEqual(gateMemory.read(w.root, "th-1"), kept);
});

const ASKER = "22222222-aaaa-4bbb-8ccc-333333333333";
const CO2 = "c0002222-aaaa-4bbb-8ccc-333333333333";

test("no reminder goes to a thread with a waiting message; it goes once the queue is empty, and as ever when the queues are unknown", async () => {
  for (const known of [true, false]) {
    const w = world();
    const code = /q-[a-z0-9]{4,}|[a-z]+-[a-z]+-([a-z0-9]{4,})/.exec(Cmd.askCommand(w.root, ["0001", "Can search ship first?", "--to", "0002", "--done-when", "braid:0002", "--thread", ASKER], { now: () => T0 }));
    assert.ok(code);
    const sent: string[] = [];
    let count = 1;
    const view = () => new Map([[CO2, { count, oldest: T0.toISOString(), messages: [] }]]);
    const step = reminder(async (_root: string, args: readonly string[]) => (sent.push(args[2] as string), { status: 0, stdout: "", stderr: "" }), known ? view : () => null);
    const good = { sig: { pauses: new Map(), plans: [] }, t3: { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0002", { id: CO2 }]]), states: new Map([[CO2, "idle"]]) } };
    await step({ root: w.root, good }, at(60), () => {});
    assert.equal(sent.length, known ? 0 : 1);
    count = 0;
    await step({ root: w.root, good }, at(61), () => {});
    assert.equal(sent.length, 1);
    assert.equal(Rec.loadRecord(w.root).requests[0].events.filter((e: any) => e.event === "reminded").length, 1);
  }
});

test("a request to the PM still reaches the user after 20 minutes with no reminder sent", () => {
  const r = { to: "pm", pm: "pm-1", kind: "question", at: T0.toISOString(), eta: null, events: [] };
  const t3 = { status: { state: "ok" }, states: new Map([["pm-1", "running"]]) };
  assert.equal(routeOf(r, at(21), t3, false).via, "timeout");
});

const message = (run: string, writer: string, text = "x", lane = "message") => ({ run, writer, text, lane, at: T0.toISOString() });

async function reorders(messages: unknown[]): Promise<any[]> {
  const t3 = fakeT3();
  t3.waiting.set("th-1", messages as any[]);
  const step = userFirst(() => t3.client, t3.view);
  const good = {
    board: { braids: [{ id: "0001", lane: "Working", programme: null, pause: null }], programmes: [] },
    t3: { status: { state: "ok" }, threads: new Map(), states: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: "th-1" }]]) },
    sig: { requests: new Map(), open: [], waits: [] },
  };
  await step({ root: "r", good }, T0, () => {});
  await step({ root: "r", good }, at(1), () => {});
  return t3.calls.map((c) => [c.action, c.queuedRunId, c.beforeRunId]);
}

const asked = { code: "q-ab12", words: "red-fox", text: "t", kind: "question", thread: "th-2", state: "answered" };
const event = (e: Record<string, unknown>) => ({ at: T0.toISOString(), by: "user", ...e });
const answered = event({ event: "answered", text: "B. Yes" });
const dismissed = event({ event: "withdrawn", text: Rec.DISMISSED });
const before = event({ event: "answered", text: "A" });

test("every text the board writes for the user's answer, dismissal or merge is known as the user's", () => {
  const users: string[] = [
    answerWakeMessage(asked, answered),
    answerWakeMessage(asked, dismissed),
    changedWakeMessage(asked, answered, { event: before, told: true }),
    changedWakeMessage(asked, answered, { event: event({ event: "met", by: "board" }), told: false }),
    followerMessage({ ...asked, events: [answered] }),
    followerMessage({ ...asked, state: "withdrawn", events: [dismissed] }),
    mergeMessage(7, "0123abc"),
  ];
  for (const text of users) {
    assert.ok(usersMessage({ writer: "other", text }), text);
  }
  assert.equal(usersMessage({ writer: "other", text: answerWakeMessage(asked, event({ event: "answered", by: "pm", text: "A" })) }), false);
});

test("the user's messages, and the board's with the user's answer or merge, move before the first agent's, once and in their order", async () => {
  const agents = [1, 2, 3, 4, 5].map((n) => message(`a${n}`, "agent"));
  assert.deepEqual(await reorders([...agents, message("u1", "user"), message("u2", "user")]), [["reorder", "u1", "a1"], ["reorder", "u2", "a1"]]);
  const answer = "Wake: x-y-cd34 answered by the user: B. Recap it in one line, then act.";
  assert.deepEqual(
    await reorders([
      message("a1", "agent"),
      message("b2", "other", `Wake: x-y-ab12 is met (its condition holds): t.\n${answer}`),
      message("n1", "other", "Wake: x-y-ef56 answered by the user: A.", "notification"),
    ]),
    [["reorder", "b2", "a1"]],
  );
  // A message of the board's is never moved past another of the board's, whatever it says; the user's own still goes to the front.
  assert.deepEqual(
    await reorders([message("a1", "agent"), message("p1", "other", "Pause for the provider"), message("a2", "agent"), message("b1", "other", answer), message("u1", "user"), message("b2", "other", "Merge #7 at 0123abc, from the board.")]),
    [["reorder", "b1", "a2"], ["reorder", "u1", "a1"], ["reorder", "b2", "a2"]],
  );
  assert.deepEqual(await reorders([message("p1", "other", "Pause for the provider"), message("a1", "agent"), message("b1", "other", answer)]), [["reorder", "b1", "a1"]]);
  assert.deepEqual(await reorders([message("u1", "user"), message("a1", "agent")]), [], "already in front");
});
