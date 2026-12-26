import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { after, test } from "node:test";
import { Worker } from "node:worker_threads";
import { load } from "./support/start-fixtures.ts";

// Messages between agent threads (0132/D): from T3 messages that carry a sending thread and from braid requests; the kind is a
// label set from the message's shape, the text is never stored, a request and the T3 message that carries it are one row, and
// the woken cost is the receiver's calls from the message until its run ends. Real T3 is never read: the database is a fixture.
const { handleOf } = (await load("../../dist/braids/words.js")) as { handleOf: (q: { code: string; words?: string }) => string };
const { carriersOf, classify, collectMessages } = (await load("../../dist/trace/messages.js")) as {
  carriersOf: (t3: DatabaseSync, requests: readonly object[]) => Map<string, object>;
  classify: (text: string) => string;
  collectMessages: (db: DatabaseSync, config: object, opts: object) => { status: string; reason?: string; t3: number; requests: number; carried: number };
};
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string, now?: Date) => DatabaseSync };

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-msg-"));
const open: DatabaseSync[] = [];
after(() => {
  for (const d of open) {
    try {
      d.close();
    } catch {
      // already closed
    }
  }
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

const NOW = new Date("2026-12-05T12:00:00.000Z");
const CONFIG = { enabled: true, path: "", keepDays: 180, since: "2026-12-01T00:00:00.000Z" };
const at = (min: number) => new Date(NOW.getTime() - 3_600_000 + min * 60_000).toISOString();
const ms = (min: number) => Date.parse(at(min));

const TEXTS = {
  ask: "SECRET-ASK Should we merge the strand now?",
  answer: "From the PM, SECRET-ANSWER: decided, go ahead with option A.",
  report: "**0132/D: events** — done. SECRET-REPORT PR: https://example.test/pr/1",
  holdGo: "Hold from the board: SECRET-HOLD the weekly window is near its limit.",
  nudge: "Any update on the review?",
  handoff: "Write your hand-off now: SECRET-HANDOFF context is large.",
  other: "Thanks, noted. SECRET-OTHER we can talk about it tomorrow.",
} as const;

function fixture() {
  const base = mkdtempSync(join(scratch, "f-"));
  const t3 = new DatabaseSync(join(base, "t3.sqlite"));
  open.push(t3);
  t3.exec("CREATE TABLE orchestration_v2_projection_messages (message_id TEXT, thread_id TEXT, run_id TEXT, role TEXT, created_at TEXT, payload_json TEXT)");
  t3.exec("CREATE TABLE orchestration_v2_projection_runs (run_id TEXT, completed_at TEXT)");
  const db = openTrace(join(base, "trace.sqlite"));
  open.push(db);
  const thread = db.prepare("INSERT INTO threads (thread, sessions, role, tied, first_seen, last_seen, project, braid) VALUES (?, '', ?, 'launch', 0, 0, 'braid', ?)");
  thread.run("mcp:pm1", "pm", null);
  thread.run("mcp:coord1", "coordinator", "0132");
  thread.run("mcp:worker1", "worker", "0132");
  const say = (id: string, to: string, run: string | null, min: number, text: string, sender: string | null, source = "mcp") =>
    t3.prepare("INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?, 'user', ?, ?)").run(id, to, run, at(min), JSON.stringify({ id, threadId: to, text, createdBy: sender === null ? "user" : "agent", creationSource: source, ...(sender === null ? {} : { senderThreadId: sender }) }));
  const run = (id: string, endMin: number | null) => t3.prepare("INSERT INTO orchestration_v2_projection_runs VALUES (?, ?)").run(id, endMin === null ? null : at(endMin));
  const call = db.prepare("INSERT INTO calls (id, source, granularity, thread, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning) VALUES (?, 'claude', 'call', ?, 'claude-opus-5-5', ?, ?, ?, ?, ?, ?, 0)");
  return { t3, db, path: join(base, "t3.sqlite"), say, run, call };
}
const collect = (f: ReturnType<typeof fixture>, extra: object = {}) => collectMessages(f.db, CONFIG, { t3Path: f.path, now: NOW, root: null, ...extra });
const all = (db: DatabaseSync, sql: string) => db.prepare(sql).all() as Record<string, any>[];

test("classify gives each message shape its label", () => {
  assert.equal(classify(TEXTS.ask), "ask");
  assert.equal(classify(TEXTS.answer), "answer");
  assert.equal(classify(TEXTS.report), "report");
  assert.equal(classify(TEXTS.holdGo), "hold-go");
  assert.equal(classify("Wake: yellow bear is met. Go on where you left off."), "hold-go");
  assert.equal(classify(TEXTS.nudge), "nudge");
  assert.equal(classify(TEXTS.handoff), "handoff");
  assert.equal(classify("Fresh session for the coordinator of 0132"), "handoff");
  assert.equal(classify(TEXTS.other), "other");
  assert.equal(classify("From the coordinator: is the plan ok?"), "ask");
  assert.equal(classify("Coordinator on 0046/F: the strand is merged"), "report");
  // The shapes that were `other` (0132/K).
  assert.equal(classify("Act as the review sub-agent for 0132/K. Brief follows."), "handoff");
  assert.equal(classify("Use the braid skill and plan this goal."), "handoff");
  assert.equal(classify("0132 (Metrics: what the work costs), phase two is merged."), "report");
  assert.equal(classify("**0132/D** events are in review."), "report");
  assert.equal(classify("From the acme-v9 PM (thread 1): go ahead."), "answer");
  assert.equal(classify("Skill news from the PM: the braid skill changed."), "answer");
  assert.equal(classify("Thanks, noted."), "other");
});

test("messages with a sending thread give one row each with kind, roles and length, and no text", () => {
  const f = fixture();
  f.say("m1", "mcp:pm1", "r1", 1, TEXTS.ask, "coord1");
  f.say("m2", "mcp:coord1", "r2", 2, TEXTS.answer, "pm1");
  f.say("m3", "mcp:pm1", "r3", 3, TEXTS.report, "coord1");
  f.say("m4", "mcp:worker1", "r4", 4, TEXTS.holdGo, "coord1");
  f.say("m5", "mcp:worker1", "r5", 5, TEXTS.nudge, "coord1");
  f.say("m6", "mcp:coord1", "r6", 6, TEXTS.handoff, "pm1");
  f.say("m7", "mcp:coord1", "r7", 7, TEXTS.other, "pm1");
  f.say("m8", "mcp:coord1", "r8", 8, "typed by the user", null, "web"); // the user's: no sending thread
  const r = collect(f);
  assert.equal(r.status, "ok");
  assert.equal(r.t3, 7, "the user's message has no sender thread and is not a message between agents");
  const rows = all(f.db, "SELECT at, sender_thread, sender_role, receiver_thread, receiver_role, channel, kind, length FROM messages ORDER BY at");
  assert.deepEqual(rows.map((x) => x.kind), ["ask", "answer", "report", "hold-go", "nudge", "handoff", "other"]);
  assert.deepEqual(rows.map((x) => `${x.sender_role}>${x.receiver_role}`), ["coordinator>pm", "pm>coordinator", "coordinator>pm", "coordinator>worker", "coordinator>worker", "pm>coordinator", "pm>coordinator"]);
  assert.equal(rows[0]?.sender_thread, "mcp:coord1", "a sending thread resolves to the launched thread row");
  assert.equal(rows[0]?.length, TEXTS.ask.length);
  assert.ok(rows.every((x) => x.channel === "t3"));
  // Nothing of any text is in any table: a stored value that holds words fails.
  const stored = ["messages", "events", "threads", "meta"].flatMap((t) => all(f.db, `SELECT * FROM ${t}`)).flatMap((row) => Object.values(row)).filter((v): v is string => typeof v === "string");
  for (const v of stored) {
    assert.ok(!/SECRET|Should we merge|Any update/.test(v), `a stored value holds message text: ${v}`);
  }
  for (const row of all(f.db, "SELECT * FROM messages")) {
    for (const v of Object.values(row)) {
      assert.ok(typeof v !== "string" || /^[\w:.\-/]+$/.test(v), `a messages value looks like text: ${String(v)}`);
    }
  }
  // The check itself: a classifier that stored the first line would be caught.
  assert.ok(!/^[\w:.\-/]+$/.test(TEXTS.ask.split("\n")[0] ?? ""), "a first line is text and fails the check");
});

test("the woken cost is the receiver's calls from the message to its run's end; a running run is read again later", () => {
  const f = fixture();
  f.say("m1", "mcp:coord1", "r1", 10, TEXTS.answer, "pm1");
  f.run("r1", 20);
  f.say("m2", "mcp:worker1", "r2", 30, TEXTS.holdGo, "coord1");
  f.run("r2", null);
  // coord1's calls: one before the message, two in its run, one after the run.
  f.call.run("c0", "mcp:coord1", ms(9), 1, 0, 0, 0, 1);
  f.call.run("c1", "mcp:coord1", ms(12), 10, 100, 5, 0, 20);
  f.call.run("c2", "mcp:coord1", ms(19), 20, 200, 0, 7, 30);
  f.call.run("c3", "mcp:coord1", ms(25), 99, 99, 99, 99, 99);
  f.call.run("w1", "mcp:worker1", ms(31), 3, 30, 0, 0, 4);
  collect(f);
  const first = all(f.db, "SELECT id, receiver_role, woken_calls, woken_input, woken_cache_read, woken_cache_write_5m, woken_cache_write_1h, woken_output, run_end FROM messages ORDER BY at");
  assert.equal(first[0]?.woken_calls, 2);
  assert.equal(first[0]?.woken_input, 30);
  assert.equal(first[0]?.woken_cache_read, 300);
  assert.equal(first[0]?.woken_cache_write_5m, 5);
  assert.equal(first[0]?.woken_cache_write_1h, 7);
  assert.equal(first[0]?.woken_output, 50);
  assert.equal(first[0]?.run_end, ms(20));
  assert.equal(first[1]?.woken_calls, null, "a run still going has no cost yet");
  assert.equal(first[1]?.run_end, null);
  // The run ends: the next collect fills the cost, and collecting again changes nothing else.
  f.t3.prepare("UPDATE orchestration_v2_projection_runs SET completed_at = ? WHERE run_id = 'r2'").run(at(40));
  collect(f);
  collect(f);
  const again = all(f.db, "SELECT woken_calls, woken_output, run_end FROM messages ORDER BY at");
  assert.equal(again.length, 2, "collecting again adds no second row");
  assert.deepEqual([again[1]?.woken_calls, again[1]?.woken_output, again[1]?.run_end], [1, 4, ms(40)]);
});

test("a request and the T3 message that carries it are one row, counted once", () => {
  const f = fixture();
  const request = {
    code: "q-7f3k",
    id: "0132/D",
    words: "yellow bear",
    by: "coordinator",
    kind: "question",
    text: "SECRET-REQUEST which way?",
    at: at(5),
    thread: "coord1",
    to: "pm",
    pm: "pm1",
    doneWhen: "answered",
    eta: null,
    state: "answered",
    events: [
      { event: "opened", at: at(5), by: "coordinator" },
      { event: "answered", at: at(15), by: "pm", text: "SECRET-ANSWER take A" },
      { event: "forwarded", at: at(25), by: "pm", text: "SECRET-NOTE" },
    ],
  };
  // The board's wake of the PM names the request (no sender thread), a coordinator's wake names its answer; one more T3 message names it too.
  f.say("c1", "mcp:pm1", "r1", 6, "Request yellow bear (q-7f3k) is waiting for you", null);
  f.run("r1", 12);
  f.say("c2", "mcp:coord1", "r2", 16, "Answer to yellow bear: take A", "pm1");
  f.run("r2", 18);
  f.say("m9", "mcp:pm1", "r9", 40, TEXTS.nudge, "coord1");
  f.call.run("p1", "mcp:pm1", ms(8), 10, 0, 0, 0, 5);
  f.call.run("k1", "mcp:coord1", ms(17), 4, 0, 0, 0, 6);
  const r = collect(f, { requests: [request] });
  assert.equal(r.requests, 3, "the opening, the answer and the forward");
  assert.equal(r.carried, 2, "two T3 messages carry a request event");
  assert.equal(r.t3, 1, "the other T3 message is its own row; the carriers are not counted twice");
  const rows = all(f.db, "SELECT channel, kind, sender_role, receiver_role, receiver_thread, braid, strand, woken_calls, woken_output, length FROM messages ORDER BY at");
  assert.deepEqual(rows.map((x) => `${x.channel}/${x.kind}/${x.sender_role}>${x.receiver_role}`), ["request/ask/coordinator>pm", "request/answer/pm>coordinator", "request/ask/pm>user", "t3/nudge/coordinator>pm"]);
  assert.equal(rows[0]?.receiver_thread, "mcp:pm1");
  assert.equal(rows[0]?.woken_calls, 1, "the request's cost is the run its carrier woke");
  assert.equal(rows[0]?.woken_output, 5);
  assert.equal(rows[1]?.woken_output, 6);
  assert.deepEqual([rows[0]?.braid, rows[0]?.strand], ["0132", "D"]);
  assert.equal(rows[2]?.woken_calls, null, "a forward to the user wakes no agent run");
  const text = JSON.stringify(all(f.db, "SELECT * FROM messages"));
  assert.ok(!/SECRET|which way|take A/.test(text));
  // Collecting again adds no rows.
  collect(f, { requests: [request] });
  assert.equal(all(f.db, "SELECT COUNT(*) AS n FROM messages")[0]?.n, 4);
});

test("a T3 database that can't be read is skipped with its reason", () => {
  const f = fixture();
  const r = collectMessages(f.db, CONFIG, { t3Path: join(scratch, "missing.sqlite"), now: NOW, root: null });
  assert.equal(r.status, "skipped");
  const broken = mkdtempSync(join(scratch, "b-"));
  const other = new DatabaseSync(join(broken, "t3.sqlite"));
  other.exec("CREATE TABLE something_else (x)");
  other.close();
  assert.equal(collectMessages(f.db, CONFIG, { t3Path: join(broken, "t3.sqlite"), now: NOW, root: null }).status, "skipped");
});

test("the woken cost also finds the calls of the provider sessions behind a long-lived thread", () => {
  const f = fixture();
  f.t3.exec("CREATE TABLE orchestration_v2_projection_provider_threads (provider_thread_id TEXT, thread_id TEXT, payload_json TEXT)");
  // The coordinator's T3 thread ran in two provider sessions; the trace has the calls under session rows, not under the launched thread.
  for (const session of ["sess-a", "sess-b"]) {
    f.t3.prepare("INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, 'mcp:long1', ?)").run(`p-${session}`, JSON.stringify({ nativeThreadRef: { nativeId: session } }));
  }
  f.db.prepare("INSERT INTO threads (thread, sessions, role, tied, first_seen, last_seen) VALUES ('claude:sess-b', 'sess-b', 'coordinator', 'inferred', 0, 0)").run();
  f.say("m1", "mcp:long1", "r1", 10, TEXTS.answer, "pm1");
  f.run("r1", 20);
  const call = f.db.prepare("INSERT INTO calls (id, source, granularity, session, thread, model, at, input, output) VALUES (?, 'claude', 'call', ?, ?, 'claude-opus-5-5', ?, ?, ?)");
  call.run("a1", "sess-a", "claude:sess-a", ms(12), 5, 6);
  call.run("b1", "sess-b", "claude:sess-b", ms(15), 7, 8);
  call.run("x1", "sess-other", "claude:sess-other", ms(15), 100, 100);
  collect(f);
  const row = all(f.db, "SELECT receiver_role, receiver_thread, woken_calls, woken_input, woken_output FROM messages")[0];
  assert.deepEqual([row?.receiver_role, row?.receiver_thread, row?.woken_calls, row?.woken_input, row?.woken_output], ["coordinator", "claude:sess-b", 2, 12, 14]);
});

test("a message's project is its sender's thread's, else its receiver's, and an older row with none is filled at the next collect", () => {
  const f = fixture();
  f.db.exec("INSERT INTO threads (thread, sessions, role, tied, first_seen, last_seen, project) VALUES ('mcp:other1', '', 'worker', 'launch', 0, 0, 'other-project')");
  f.say("m1", "mcp:pm1", "r1", 1, TEXTS.ask, "coord1");
  f.say("m2", "mcp:other1", "r2", 2, TEXTS.report, "nobody"); // the sender is no known thread: the receiver's project
  collect(f);
  const projects = all(f.db, "SELECT project FROM messages ORDER BY at").map((x) => x.project);
  assert.deepEqual(projects, ["braid", "other-project"]);
  // A row an earlier braid wrote with no project (an old message, outside the re-read window) is filled by the next collect.
  f.db.exec(`INSERT INTO messages (id, at, sender_thread, receiver_thread, channel, kind, length) VALUES (7, ${ms(30)}, 'mcp:coord1', 'mcp:pm1', 't3', 'ask', 3)`);
  collect(f);
  assert.equal(all(f.db, "SELECT project FROM messages WHERE id = 7")[0]?.project, "braid");
});

const { claimsOf, threadsOf } = (await load("../../dist/trace/claims.js")) as {
  claimsOf: (db: DatabaseSync, q: object, threads: object) => { byMessage: Map<number, { calls: number }> };
  threadsOf: (db: DatabaseSync) => object;
};
const receiverMeta = (db: DatabaseSync) => (db.prepare("SELECT value FROM meta WHERE key = 'receiver_sessions'").get() as { value: string } | undefined)?.value;
const costsOf = (db: DatabaseSync) => all(db, "SELECT receiver_thread, run_end, woken_calls, woken_input, woken_cache_read, woken_cache_write_5m, woken_cache_write_1h, woken_output, woken_reasoning FROM messages ORDER BY at, id");

test("every row's cost stays a full costing's: a run still open, one that ends later, and one that gets late calls", () => {
  const f = fixture();
  f.say("m1", "mcp:coord1", "r1", 10, TEXTS.answer, "pm1");
  f.run("r1", 20);
  f.say("m2", "mcp:coord1", "r2", 30, TEXTS.answer, "pm1");
  f.run("r2", null);
  f.say("m3", "mcp:worker1", "r3", 12, TEXTS.holdGo, "coord1");
  f.run("r3", 40);
  f.call.run("c1", "mcp:coord1", ms(12), 10, 100, 5, 0, 20);
  f.call.run("w1", "mcp:worker1", ms(31), 3, 30, 0, 0, 4);
  collect(f);
  // r2 ends; calls of r1 and r3 arrive late, at the edges of their spans.
  f.t3.prepare("UPDATE orchestration_v2_projection_runs SET completed_at = ? WHERE run_id = 'r2'").run(at(35));
  f.call.run("c2", "mcp:coord1", ms(10), 1, 0, 0, 0, 1);
  f.call.run("c3", "mcp:coord1", ms(20) + 5_000, 2, 0, 0, 0, 2);
  f.call.run("c4", "mcp:coord1", ms(20) + 5_001, 100, 0, 0, 0, 100);
  f.call.run("c5", "mcp:coord1", ms(33), 7, 0, 0, 0, 7);
  f.call.run("w2", "mcp:worker1", ms(12) - 1, 50, 0, 0, 0, 50);
  collect(f);
  const full = (thread: string, from: number, to: number) => f.db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(input), 0) AS input, COALESCE(SUM(output), 0) AS output FROM calls WHERE thread = ? AND at >= ? AND at <= ?").get(thread, ms(from), ms(to) + 5_000) as { n: number; input: number; output: number };
  const want = [full("mcp:coord1", 10, 20), full("mcp:worker1", 12, 40), full("mcp:coord1", 30, 35)];
  assert.deepEqual(costsOf(f.db).map((r) => ({ n: r.woken_calls, input: r.woken_input, output: r.woken_output })), want.map((w) => ({ ...w })));
  assert.deepEqual(want.map((w) => w.n), [3, 1, 1], "the check compares calls");
});

test("a damaged receiver_sessions entry doesn't stop a collect and is written anew", () => {
  const f = fixture();
  f.say("m1", "mcp:coord1", "r1", 10, TEXTS.answer, "pm1");
  f.run("r1", 20);
  f.call.run("c1", "mcp:coord1", ms(12), 1, 0, 0, 0, 1);
  collect(f);
  const good = receiverMeta(f.db);
  for (const bad of ["null", '"text"', "[1]", '{"mcp:coord1":5}', "not json"]) {
    f.db.prepare("UPDATE meta SET value = ? WHERE key = 'receiver_sessions'").run(bad);
    assert.equal(collect(f).status, "ok", bad);
    assert.equal(receiverMeta(f.db), good, bad);
  }
});

test("a message to one T3 thread claims no call of another that a row lists with it", () => {
  const f = fixture();
  f.t3.exec("CREATE TABLE orchestration_v2_projection_provider_threads (provider_thread_id TEXT, thread_id TEXT, payload_json TEXT)");
  for (const [thread, session] of [["mcp:rev-a", "sess-a"], ["mcp:rev-b", "sess-b"]] as const) {
    f.t3.prepare("INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?, ?)").run(`p-${session}`, thread, JSON.stringify({ nativeThreadRef: { nativeId: session } }));
  }
  // Two reviewers of the same title: the collectors added the second's session to the first's row.
  const row = f.db.prepare("INSERT INTO threads (thread, sessions, role, tied, first_seen, last_seen) VALUES (?, ?, 'reviewer', 'launch', 0, 0)");
  row.run("mcp:rev-a", "sess-a,sess-b");
  row.run("mcp:rev-b", "sess-b");
  f.say("m1", "mcp:rev-a", "r1", 10, TEXTS.answer, "pm1");
  f.run("r1", 40);
  f.say("m2", "mcp:rev-b", "r2", 11, TEXTS.answer, "pm1");
  f.run("r2", 20);
  const call = f.db.prepare("INSERT INTO calls (id, source, granularity, session, thread, model, at, input, output) VALUES (?, 'claude', 'call', ?, ?, 'claude-opus-5-5', ?, 1, 1)");
  call.run("a1", "sess-a", "mcp:rev-a", ms(15));
  call.run("b1", "sess-b", "mcp:rev-a", ms(16));
  call.run("b2", "sess-b", "mcp:rev-b", ms(30)); // after rev-b's run: nobody's message to rev-b covers it
  collect(f);
  const claims = claimsOf(f.db, { since: new Date(ms(0)), until: new Date(ms(60)) }, threadsOf(f.db));
  const ids = all(f.db, "SELECT id, receiver_thread FROM messages ORDER BY at");
  assert.deepEqual(ids.map((m) => claims.byMessage.get(m.id as number)?.calls ?? 0), [1, 1], "rev-a's message claims its own call only, rev-b's claims b1");
});

test("an event written during a collect is stored", async () => {
  const f = fixture();
  const path = f.db.location() as string;
  // Enough messages over enough calls that costing them under the write lock takes several seconds.
  f.db.exec("BEGIN");
  f.t3.exec("BEGIN");
  for (let i = 0; i < 5000; i++) {
    f.call.run(`c${i}`, "mcp:coord1", ms(1) + i, 1, 1, 1, 1, 1);
  }
  for (let i = 0; i < 4000; i++) {
    f.say(`m${i}`, "mcp:coord1", `r${i}`, 1, TEXTS.answer, "pm1");
    f.run(`r${i}`, 20);
  }
  f.db.exec("COMMIT");
  f.t3.exec("COMMIT");
  // A writer beside the collect, giving up after 1 s.
  const stop = new Int32Array(new SharedArrayBuffer(4));
  const writer = new Worker(
    `const { DatabaseSync } = require("node:sqlite");
     const { parentPort, workerData } = require("node:worker_threads");
     const db = new DatabaseSync(workerData.path, { timeout: 1000 });
     let written = 0; let refused = 0;
     parentPort.postMessage("ready");
     while (Atomics.load(workerData.stop, 0) === 0) {
       try { db.prepare("INSERT INTO events (at, kind) VALUES (?, 'mark:beside')").run(Date.now()); written++; } catch { refused++; }
       Atomics.wait(workerData.stop, 0, 0, 20);
     }
     db.close();
     parentPort.postMessage({ written, refused });`,
    { eval: true, workerData: { path, stop } },
  );
  await once(writer, "message");
  collect(f);
  const done = once(writer, "message");
  Atomics.store(stop, 0, 1);
  const [result] = (await done) as [{ written: number; refused: number }];
  assert.equal(result.refused, 0);
  assert.ok(result.written > 0);
});

test("the one pass finds the carriers one LIKE search per request and name found", () => {
  const f = fixture();
  const request = (code: string, words: string, min: number) => ({ code, words, at: at(min) });
  const requests = [request("q-7f3k", "yellow bear", 10), request("q-50%x", "red_fox", 10), request("q-o'b1", 'say "hi"', 10), request("q-late", "Éclair", 10), request("q-many", "blue owl", 10), request("q-many", "blue owl", 15)];
  const say = (id: string, min: number, text: string) => f.say(id, "mcp:pm1", null, min, text, null);
  say("early", 8, "yellow bear, before the range"); // more than 1 minute before the request
  say("edge", 9, "yellow bear, 1 minute before");
  say("case", 11, "YELLOW BEAR and Q-7F3K");
  say("percent", 12, "see q-50%x");
  say("percent-no", 12, "see q-50 and x"); // `%` is a letter here, not a wildcard
  say("under", 12, "red_fox");
  say("under-no", 12, "redxfox"); // nor is `_`
  say("quote", 13, "q-o'b1");
  say("double", 13, 'say "hi"'); // escaped in the raw JSON, so the name with a quote is not found
  say("accent", 14, "éclair"); // only ASCII letters ignore their case
  say("accent-same", 14, "Éclair");
  // Six for one name, inserted out of time order: the sixth by time is not among the first five.
  for (const min of [26, 21, 25, 22, 24, 23]) {
    say(`owl${min}`, min, "blue owl");
  }
  // A message that can't be read counts towards the five.
  f.t3.prepare("INSERT INTO orchestration_v2_projection_messages VALUES ('bad', 'mcp:pm1', NULL, 'user', ?, 'q-late{')").run(at(30));
  const like = f.t3.prepare("SELECT message_id AS id, payload_json AS p FROM orchestration_v2_projection_messages WHERE role = 'user' AND created_at >= ? AND payload_json LIKE ? ESCAPE '\\' ORDER BY created_at LIMIT 5");
  const expected = new Set<string>();
  for (const q of requests) {
    for (const name of [q.code, handleOf(q), q.words]) {
      for (const r of like.all(new Date(Date.parse(q.at) - 60_000).toISOString(), `%${name.replace(/[\\%_]/g, "\\$&")}%`) as { id: string }[]) {
        expected.add(r.id);
      }
    }
  }
  expected.delete("bad");
  const found = [...carriersOf(f.t3, requests).keys()];
  assert.deepEqual([...found].sort(), [...expected].sort());
  assert.deepEqual([...found].sort(), ["accent-same", "case", "edge", "owl21", "owl22", "owl23", "owl24", "owl25", "percent", "quote", "under"]);
  assert.equal(carriersOf(f.t3, []).size, 0);
});

test("many large messages are never all in memory", async () => {
  const f = fixture();
  const large = "x".repeat(1024 * 1024);
  f.t3.exec("BEGIN");
  for (let i = 0; i < 120; i++) {
    f.say(`none${i}`, "mcp:pm1", null, 1, large, null); // names no request
    f.say(`sent${i}`, "mcp:pm1", null, 2, large, "coord1"); // between agents: a label and a length are kept
  }
  f.t3.exec("COMMIT");
  // 240 MB of text in a process that may hold 96 MB: reading all rows at once, or keeping the texts, runs out of memory.
  const worker = new Worker(
    `const { workerData: d, parentPort } = require("node:worker_threads");
     const { DatabaseSync } = require("node:sqlite");
     import(d.messages).then(({ collectMessages }) => {
       const db = new DatabaseSync(d.trace);
       const r = collectMessages(db, d.config, { t3Path: d.t3, now: new Date(d.now), requests: d.requests });
       db.close();
       parentPort.postMessage(r);
     });`,
    {
      eval: true,
      resourceLimits: { maxOldGenerationSizeMb: 96 },
      workerData: { messages: new URL("../dist/trace/messages.js", import.meta.url).href, trace: f.db.location(), t3: f.path, config: CONFIG, now: NOW.toISOString(), requests: [{ code: "q-none", id: "0132", at: at(0), thread: null, events: [], text: "" }] },
    },
  );
  const [r] = (await once(worker, "message")) as [{ status: string; t3: number }];
  assert.deepEqual([r.status, r.t3], ["ok", 120]);
});
