// 0196/B: the board moves a swamped thread's messages to a worklist file (src/board/sweep-queue.ts, src/board/worklist.ts) and
// `braid worklist` reads it. A made-up T3 database that the fake T3 changes as T3 does, and made-up messages; one test per failure mode.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, test } from "node:test";
import { brief, git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { readT3Queue, readT3Runs }: any = await load("../../dist/usage/t3queue.js");
const { queueSweeper, braidOf, markSwamped }: any = await load("../../dist/board/sweep-queue.js");
const W: any = await load("../../dist/board/worklist.js");
const { worklistCommand }: any = await load("../../dist/commands/worklist.js");
const { userFirst, usersMessage }: any = await load("../../dist/board/userfirst.js");
const { noticeGate }: any = await load("../../dist/board/notices.js");
const { reminder }: any = await load("../../dist/board/remind.js");
const { askCommand }: any = await load("../../dist/commands/requests.js");
const { McpError }: any = await load("../../dist/t3mcp/client.js");

const T0 = new Date("2026-12-23T10:00:00.000Z");
const at = (min: number): Date => new Date(T0.getTime() + min * 60_000);
const TH = "mcp:thread-00000001";

const opened: DatabaseSync[] = [];
afterEach(() => opened.splice(0).forEach((db) => db.close())); // Windows removes no open file

/** A T3 with one database: what is sent, cancelled, edited or moved is in it at once. */
function fakeT3() {
  const path = join(mkdtempSync(join(scratch, "wl-")), "t3.sqlite");
  const db = new DatabaseSync(path);
  opened.push(db);
  db.exec(`
    CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, ordinal INTEGER NOT NULL, status TEXT NOT NULL, requested_at TEXT NOT NULL, payload_json TEXT NOT NULL);
    CREATE TABLE orchestration_v2_projection_messages (message_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, payload_json TEXT NOT NULL);
    CREATE INDEX orchestration_v2_projection_runs_recovery_idx ON orchestration_v2_projection_runs(status, thread_id)
      WHERE status IN ('queued', 'preparing', 'starting', 'running', 'waiting');`);
  let n = 0;
  const add = (run: string, message: Record<string, unknown>, o: { minute?: number; position?: number; run?: Record<string, unknown> } = {}) => {
    n += 1;
    db.prepare("INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, 'queued', ?, ?)").run(run, TH, n, at(o.minute ?? 0).toISOString(), JSON.stringify({ userMessageId: `m-${run}`, queuePosition: o.position ?? n * 10, explicitQueue: true, startedAt: null, ...o.run }));
    db.prepare("INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?)").run(`m-${run}`, TH, JSON.stringify({ attachments: [], creationSource: "mcp", role: "user", streaming: false, ...message }));
  };
  const agent = (run: string, o: Parameters<typeof add>[2] = {}, more: Record<string, unknown> = {}) => add(run, { createdBy: "agent", senderThreadId: "mcp:sender", text: `state of ${run}`, ...more }, o);
  const status = (run: string): string => (db.prepare("SELECT status FROM orchestration_v2_projection_runs WHERE run_id = ?").get(run) as any).status;
  const set = (run: string, to: string) => {
    db.prepare("UPDATE orchestration_v2_projection_runs SET status = ?, payload_json = json_set(payload_json, '$.startedAt', ?) WHERE run_id = ?").run(to, to === "cancelled" ? null : at(1).toISOString(), run);
  };
  const text = (run: string, to: string | null) => db.prepare("UPDATE orchestration_v2_projection_messages SET payload_json = json_set(payload_json, '$.text', ?) WHERE message_id = ?").run(to, `m-${run}`);
  const place = (run: string): number => (db.prepare("SELECT json_extract(payload_json, '$.queuePosition') AS p FROM orchestration_v2_projection_runs WHERE run_id = ?").get(run) as any).p;
  const calls: any[] = [];
  /** Asked before each call; what it returns is thrown: before the call takes effect, or after it with `late`. */
  const hook: { on: (name: string, a: any) => { error: Error; late?: boolean } | undefined } = { on: () => undefined };
  const client = {
    call: async () => null,
    callTool: async (name: string, a: any) => {
      calls.push({ name, ...a });
      const fault = hook.on(name, a);
      if (fault !== undefined && fault.late !== true) {
        throw fault.error;
      }
      let out: any = {};
      if (name === "t3_thread_send") {
        out = { runId: `board-${n + 1}`, status: "queued" };
        add(out.runId, { createdBy: "agent", text: a.message });
      } else if (status(a.queuedRunId) !== "queued") {
        throw new McpError("error", `T3 MCP tool t3_queue: Run ${a.queuedRunId} is not queued`, "orchestration_error");
      } else if (a.action === "cancel") {
        set(a.queuedRunId, "cancelled");
      } else if (a.action === "edit") {
        text(a.queuedRunId, a.text);
      } else if (a.action === "reorder") {
        db.prepare("UPDATE orchestration_v2_projection_runs SET payload_json = json_set(payload_json, '$.queuePosition', ?) WHERE run_id = ?").run(place(a.beforeRunId) - 0.5, a.queuedRunId);
      }
      if (fault !== undefined) {
        throw fault.error;
      }
      return out;
    },
  };
  const view = () => {
    const r = readT3Queue(path);
    return "threads" in r ? r.threads : null;
  };
  const runs = (ids: string[]) => readT3Runs(path, ids).runs ?? null;
  const waiting = (): string[] => (view().get(TH)?.messages ?? []).map((m: any) => m.run);
  return { db, add, agent, status, set, text, calls, hook, client, view, runs, waiting, cancels: () => calls.filter((c) => c.action === "cancel").map((c) => c.queuedRunId), sends: () => calls.filter((c) => c.name === "t3_thread_send").length };
}

const good = (o: { state?: string; pause?: unknown } = {}): any => ({
  board: { braids: [{ id: "0001", lane: "Working", programme: null, pause: o.pause ?? null }], programmes: [] },
  t3: { status: { state: "ok" }, threads: new Map(), states: new Map([[TH, o.state ?? "running"]]), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: TH }]]) },
  sig: { requests: new Map(), open: [], waits: [] },
});

/** A board over the fake; `restart` is another board with the same files. */
function boardOver(t3: ReturnType<typeof fakeT3>, options: { store?: any; runs?: any; queue?: any } = {}) {
  const home: string = options.store?.home ?? mkdtempSync(join(scratch, "home-"));
  const store = options.store ?? W.worklistStore({ home });
  const pushes: any[] = [];
  const warns: string[] = [];
  const start = (o: typeof options = {}) => queueSweeper({ mcp: () => t3.client, queue: o.queue ?? options.queue ?? t3.view, runs: o.runs ?? options.runs ?? t3.runs, store: o.store ?? store, push: (_root: string, p: any) => pushes.push(p) });
  let step = start();
  return {
    home,
    store,
    pushes,
    warns,
    restart: (o: typeof options = {}) => void (step = start(o)),
    refresh: (min: number, g = good()) => step({ root: "r", good: g }, at(min), (l: string) => void warns.push(l)),
    states: (): Record<string, string> => Object.fromEntries([...store.read(TH).entries.values()].map((e: any) => [e.run, e.state])),
    file: () => join(home, "worklists", `${W.threadFile(TH)}.jsonl`),
  };
}

const ids = (n: number, from = 1): string[] => Array.from({ length: n }, (_, i) => `a${i + from}`);

/** Each message is in exactly one place: the queue, with the agent, or open in the file. */
function accounted(t3: ReturnType<typeof fakeT3>, b: ReturnType<typeof boardOver>, runs: readonly string[]): void {
  const states = b.states();
  for (const run of runs) {
    const [inT3, inFile] = [t3.status(run), states[run]];
    if (inT3 === "cancelled") {
      assert.equal(inFile, "open", `${run} is cancelled in T3, so it must be open in the file`);
    } else {
      assert.notEqual(inFile, "open", `${run} is ${inT3} in T3, so the file must not list it too`);
    }
  }
}

const notes = (t3: ReturnType<typeof fakeT3>): string[] => t3.waiting().filter((r) => r.startsWith("board-"));
const OWN = { T3CODE_THREAD_ID: TH };
const notHeld = () => false;

test("above the threshold every plain agent's message is in the file and gone from the queue; every other kind stays; at 10 nothing happens", async () => {
  const t3 = fakeT3();
  t3.add("user", { createdBy: "user", text: "look at this" });
  t3.add("hold", { createdBy: "agent", text: "Hold from the user" });
  t3.add("report", { createdBy: "agent", delegatedCompletion: { taskIds: [] }, text: "report" });
  t3.add("note", { createdBy: "agent", notification: { kind: "x" }, text: "note" });
  t3.add("scheduled", { createdBy: "agent", scheduledTaskId: "s", text: "scheduled" });
  t3.agent("file", {}, { attachments: [{ id: "x" }] });
  t3.agent("output", { run: { outputSchema: { type: "object" } } });
  t3.agent("news", {}, { somethingNew: { a: 1 } });
  t3.agent("mine", {}, { createdBy: "user" });
  const stay = ["user", "hold", "report", "note", "scheduled", "file", "output", "news", "mine"];
  ids(10).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  await b.refresh(0);
  assert.deepEqual([t3.sends(), t3.cancels(), b.states()], [0, [], {}]);
  ids(2, 11).forEach((r) => t3.agent(r));
  await b.refresh(1);
  assert.deepEqual(t3.waiting().filter((r) => !r.startsWith("board-")).sort(), [...stay].sort());
  assert.deepEqual(Object.keys(b.states()).sort(), ids(12).sort());
  accounted(t3, b, ids(12));
  assert.equal(b.store.read(TH).entries.get("a3").text, "state of a3");
  assert.equal(notes(t3).length, 1);
  assert.ok(b.warns.some((w) => w.includes("stays in the queue and wasn't moved to the worklist")));
  await b.refresh(2);
  assert.equal(t3.sends(), 1, "nothing more is sent");
});

test("at most 25 cancels per refresh and 4 at once; the rest follow with the same boundary", async () => {
  const t3 = fakeT3();
  ids(30).forEach((r) => t3.agent(r));
  let [now, most] = [0, 0];
  const call = t3.client.callTool;
  t3.client.callTool = async (name: string, a: any) => {
    most = Math.max(most, ++now);
    await new Promise((done) => setImmediate(done));
    try {
      return await call(name, a);
    } finally {
      now -= 1;
    }
  };
  const b = boardOver(t3);
  await b.refresh(0);
  assert.deepEqual([t3.cancels().length, most], [25, 4]);
  assert.equal(Object.values(b.states()).filter((s) => s === "taking").length, 5);
  t3.agent("late");
  await b.refresh(1);
  assert.equal(t3.status("late"), "queued", "it is behind the boundary");
  assert.equal(t3.sends(), 1);
  accounted(t3, b, [...ids(30), "late"]);
});

test("stop after the message and before saving: the next board sweeps with a new boundary and one message stays, the older", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  b.restart({ store: { ...b.store, change: async () => Promise.reject(new Error("stopped")) } });
  await b.refresh(0);
  assert.deepEqual([t3.cancels(), t3.sends()], [[], 1]);
  const [older] = notes(t3);
  t3.agent("between");
  b.restart();
  await b.refresh(1);
  assert.deepEqual(notes(t3), [older]);
  assert.equal(t3.sends(), 2);
  accounted(t3, b, [...ids(12), "between"]);
  assert.equal(t3.status("between"), "cancelled", "swept too: the older message ends up in front");
});

test("the worklist message isn't found: nothing is swept, the same one is looked for first, and after three times the log names it", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  let hidden = true;
  const queue = () => {
    const v = t3.view();
    const q = v.get(TH);
    return hidden ? new Map([[TH, { ...q, messages: q.messages.filter((m: any) => !m.run.startsWith("board-")) }]]) : v;
  };
  const b = boardOver(t3, { queue });
  await b.refresh(0);
  await b.refresh(1);
  assert.deepEqual([t3.sends(), t3.cancels(), b.warns], [1, [], []]);
  await b.refresh(2);
  assert.match(b.warns.join(), /can't be found in the queue after 3 tries/);
  hidden = false;
  await b.refresh(3);
  assert.equal(t3.sends(), 1, "the same message is the boundary");
  accounted(t3, b, ids(12));
  assert.equal(Object.keys(b.states()).length, 12);

  // One that started at once leaves nothing to sweep before it; only then another goes.
  const early = fakeT3();
  ids(12).forEach((r) => early.agent(r));
  const startFirst = () => {
    if (early.sends() === 1) {
      notes(early).forEach((r) => early.set(r, "running"));
    }
    return early.view();
  };
  const c = boardOver(early, { queue: startFirst });
  await c.refresh(0);
  assert.deepEqual([early.sends(), early.cancels()], [1, []]);
  await c.refresh(1);
  assert.equal(early.sends(), 2);
  assert.equal(Object.keys(c.states()).length, 12);
  accounted(early, c, ids(12));
});

test("a send whose answer is lost leads to no second message", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  t3.hook.on = (name) => (name === "t3_thread_send" ? { error: new McpError("unreachable", "no answer"), late: true } : undefined);
  await b.refresh(0);
  assert.equal(t3.cancels().length, 0);
  await b.refresh(1);
  assert.deepEqual([t3.sends(), notes(t3).length, Object.keys(b.states()).length], [1, 1, 12]);
  accounted(t3, b, ids(12));
});

test("the agent starts the message in the middle of a sweep: the command says more is coming, and what opens after its look gets a message", async () => {
  const t3 = fakeT3();
  ids(30).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  await b.refresh(0);
  t3.set(notes(t3)[0] as string, "running");
  const out = worklistCommand("r", [], { store: b.store, env: OWN, now: () => at(0.5), held: notHeld });
  assert.match(out, /25 open/);
  assert.match(out, /5 more are on their way: run it once more\./);
  assert.doesNotMatch(out, /state of a30\b/);
  await b.refresh(1);
  accounted(t3, b, ids(30));
  assert.equal(notes(t3).length, 1, "the last five opened after the look");
  await b.refresh(2);
  assert.equal(t3.sends(), 2);
});

test("only the place in the lane of messages counts, not the time and not the other lanes", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r, i) => t3.agent(r, { minute: 60 - i, position: 1000 - i }));
  t3.add("report", { createdBy: "agent", delegatedCompletion: { taskIds: [] }, text: "report" }, { minute: 1, position: 1 });
  t3.add("note", { createdBy: "agent", notification: { kind: "x" }, text: "n" }, { minute: 90, position: 2 });
  const b = boardOver(t3);
  t3.hook.on = (name) => {
    if (name === "t3_thread_send") {
      t3.agent("behind", { minute: 0, position: 99_999 }); // the oldest, and behind the boundary
    }
    return undefined;
  };
  t3.db.exec("CREATE TRIGGER place AFTER INSERT ON orchestration_v2_projection_runs WHEN new.run_id LIKE 'board-%' BEGIN UPDATE orchestration_v2_projection_runs SET payload_json = json_set(payload_json, '$.queuePosition', 5000) WHERE run_id = new.run_id; END");
  await b.refresh(0);
  assert.deepEqual(["behind", "report", "note"].map(t3.status), ["queued", "queued", "queued"]);
  accounted(t3, b, [...ids(12), "behind"]);
  assert.equal(Object.keys(b.states()).length, 12);
});

test("stop after writing and before the cancel: the next board goes on with the same entries", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  t3.hook.on = (name) => (name === "t3_queue" ? { error: new McpError("unreachable", "gone") } : undefined);
  await b.refresh(0);
  assert.deepEqual(Object.values(b.states()), Array(12).fill("taking"));
  accounted(t3, b, ids(12));
  assert.match(worklistCommand("r", [], { store: b.store, env: OWN, held: notHeld }), /0 open[\s\S]*12 more are on their way/);
  t3.hook.on = () => undefined;
  b.restart();
  await b.refresh(1);
  accounted(t3, b, ids(12));
  assert.deepEqual([t3.sends(), Object.values(b.states()).filter((s) => s === "open").length], [1, 12]);
});

test("stop after the cancel and before `open`, or the cancel's answer lost: open once, whoever asks next", async () => {
  for (const lost of [false, true]) {
    const t3 = fakeT3();
    ids(12).forEach((r) => t3.agent(r));
    let reads = 0;
    const b = boardOver(t3, { runs: (r: string[]) => (++reads === 2 ? null : t3.runs(r)) });
    if (lost) {
      t3.hook.on = (name) => (name === "t3_queue" ? { error: new McpError("error", "unexpected answer (HTTP 200)"), late: true } : undefined);
    }
    await b.refresh(0);
    assert.deepEqual([t3.status("a1"), b.states().a1], ["cancelled", "taking"]);
    t3.hook.on = () => undefined;
    b.restart({ runs: t3.runs });
    await b.refresh(1);
    accounted(t3, b, ids(12));
    assert.equal(Object.keys(b.states()).length, 12);
  }
});

test("a cancel that went through but was answered with a failure opens the entry in the same refresh, never as withdrawn", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  t3.hook.on = (name) => (name === "t3_queue" ? { error: new McpError("error", "no structured result", "orchestration_error"), late: true } : undefined);
  await b.refresh(0);
  assert.deepEqual(Object.values(b.states()), Array(12).fill("open"));
});

test("a saved message T3 no longer has at all is opened, not kept as on its way", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3, { runs: () => null });
  await b.refresh(0);
  t3.db.exec("DELETE FROM orchestration_v2_projection_runs WHERE run_id = 'a1'");
  b.restart({ runs: t3.runs });
  await b.refresh(1);
  assert.deepEqual(Object.values(b.states()), Array(12).fill("open"));
});

/** A board of its own on `t3`, whose calls to T3 go through `around`. */
const boardWith = (t3: ReturnType<typeof fakeT3>, home: string, around: (call: () => Promise<any>, name: string) => Promise<any>) =>
  boardOver({ ...t3, client: { ...t3.client, callTool: (name: string, a: any) => around(() => t3.client.callTool(name, a), name) } }, { store: W.worklistStore({ home }) });

test("two boards on one thread: while one sweeps, the other does nothing", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const home = mkdtempSync(join(scratch, "home-"));
  const others: string[] = [];
  const b = boardWith(t3, home, (call, name) => (others.push(name), call()));
  let first = true;
  const a = boardWith(t3, home, async (call, name) => {
    if (name === "t3_queue" && first) {
      first = false;
      await b.refresh(0);
    }
    return call();
  });
  await a.refresh(0);
  assert.deepEqual([first, others], [false, []]);
  accounted(t3, a, ids(12));
  assert.deepEqual([t3.sends(), Object.values(a.states()).filter((s) => s === "open").length], [1, 12]);
});

test("two boards sweeping at once all the same: the one whose cancels are refused hides nothing the other cancelled", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const home = mkdtempSync(join(scratch, "home-"));
  let endA = (): void => {};
  const aEnded = new Promise<void>((done) => (endA = done));
  let cancelledAll = (): void => {};
  const bCancelled = new Promise<void>((done) => (cancelledAll = done));
  let n = 0;
  // B cancels all twelve, and is held before it can say so in the file.
  const b = boardWith(t3, home, async (call, name) => {
    const out = await call();
    if (name === "t3_queue" && ++n === 12) {
      cancelledAll();
      await aEnded;
    }
    return out;
  });
  let bRuns: Promise<void> | null = null;
  // A has noted its ids and is about to cancel when its lock goes to B.
  const a = boardWith(t3, home, async (call, name) => {
    if (name === "t3_queue") {
      if (bRuns === null) {
        rmSync(`${a.file()}.sweep.lock`);
        bRuns = b.refresh(0);
      }
      await bCancelled;
    }
    return call();
  });
  await a.refresh(0);
  endA();
  await bRuns;
  assert.equal(n, 12);
  assert.deepEqual(Object.values(a.states()), Array(12).fill("open"));
  accounted(t3, a, ids(12));
});

test("a board whose sweep lock was taken over cancels and judges no more; the next sweep goes on", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  const lock = `${b.file()}.sweep.lock`;
  t3.hook.on = (name) => void (name === "t3_queue" && writeFileSync(lock, "another board"));
  await b.refresh(0);
  assert.deepEqual([t3.cancels().length, Object.values(b.states())], [4, Array(12).fill("taking")]);
  assert.match(b.warns.join(), /lost the lock/);
  t3.hook.on = () => undefined;
  rmSync(lock);
  await b.refresh(1);
  accounted(t3, b, ids(12));
  assert.equal(t3.sends(), 1);
});

test("a sweep lock in use means nothing is done this refresh; one a dead process left is taken over", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  const lock = `${b.file()}.sweep.lock`;
  mkdirSync(dirname(lock), { recursive: true });
  writeFileSync(lock, "another process");
  await b.refresh(0);
  assert.deepEqual([t3.calls, b.warns], [[], []]);
  const old = new Date(Date.now() - 60_000);
  utimesSync(lock, old, old);
  await b.refresh(1);
  accounted(t3, b, ids(12));
  assert.equal(Object.keys(b.states()).length, 12);
});

test("at each cancel the message is saved as taking and its id is in the second file", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  const seen: unknown[] = [];
  t3.hook.on = (name, a) => {
    if (name === "t3_queue") {
      seen.push([b.store.read(TH).entries.get(a.queuedRunId)?.state, b.store.cancelled(TH).runs.has(a.queuedRunId)]);
    }
    return undefined;
  };
  await b.refresh(0);
  assert.deepEqual(seen, Array(12).fill(["taking", true]));
});

test("the second file gone in the middle of a refresh: what this sweep cancelled is still listed", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  t3.hook.on = (name) => void (name === "t3_queue" && rmSync(b.file().replace(/\.jsonl$/, ".cancelled.jsonl"), { force: true }));
  await b.refresh(0);
  assert.deepEqual(Object.values(b.states()), Array(12).fill("open"));
});

test("a state of T3's that braid doesn't know: listed, and later sweeps go on", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  t3.hook.on = (name, a) => (name === "t3_queue" && a.queuedRunId === "a1" ? (t3.set("a1", "parked"), undefined) : undefined);
  await b.refresh(0);
  assert.equal(b.states().a1, "open");
  assert.match(b.warns.join(), /state as parked/);
  ids(12, 13).forEach((r) => t3.agent(r));
  await b.refresh(1);
  accounted(t3, b, ids(23, 2));
});

test("started between the save and the cancel: delivered; edited: the new text; cancelled by its sender: withdrawn, or open when the board's cancel was out", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  let reads = 0;
  const b = boardOver(t3, { runs: (r: string[]) => (++reads === 1 && t3.set("a4", "cancelled"), t3.runs(r)) });
  t3.hook.on = (name, a) => {
    if (name === "t3_queue" && a.queuedRunId === "a1") {
      t3.set("a1", "running");
    } else if (name === "t3_queue" && a.queuedRunId === "a2") {
      t3.text("a2", "newer words");
    } else if (name === "t3_queue" && a.queuedRunId === "a3") {
      t3.set("a3", "cancelled"); // refused then, as after a cancel of the board's
    }
    return undefined;
  };
  await b.refresh(0);
  assert.deepEqual(["a1", "a2", "a3", "a4"].map((r) => b.states()[r]), ["delivered", "open", "open", "withdrawn"]);
  assert.equal(b.store.read(TH).entries.get("a2").text, "newer words");
  accounted(t3, b, ids(12).filter((r) => r !== "a4"));
  const out = worklistCommand("r", [], { store: b.store, env: OWN, held: notHeld });
  assert.match(out, /newer words/);
  assert.doesNotMatch(out, /state of a[124]\b/);
});

test("a torn last line is skipped and named, spoils no other, and what it held comes back", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  await b.refresh(0);
  appendFileSync(b.file(), '{"kind":"state","run":"a1","sta');
  ids(12, 13).forEach((r) => t3.agent(r));
  await b.refresh(1);
  assert.match(b.warns.join(), /1 line that can't be read/);
  assert.deepEqual([b.store.read(TH).broken.length, b.store.read(TH).notes.size], [1, 2], "the first line after the torn one is read");
  accounted(t3, b, ids(24));
  // An entry's own line torn: written again from T3.
  const lines = readFileSync(b.file(), "utf8").split("\n");
  const i = lines.findIndex((l) => l.includes('"entry"') && l.includes('"a5"'));
  lines[i] = (lines[i] as string).slice(0, 40);
  writeFileSync(b.file(), lines.join("\n"));
  await b.refresh(2);
  accounted(t3, b, ids(24));
  assert.equal(b.store.read(TH).entries.get("a5").restored, true);
});

test("the file gone: written again from T3 as restored; a text gone there too is told to the user once", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  await b.refresh(0);
  rmSync(b.file());
  t3.text("a4", null);
  await b.refresh(1);
  accounted(t3, b, ids(12).filter((r) => r !== "a4"));
  assert.match(worklistCommand("r", ["--thread", TH], { store: b.store, env: {}, held: notHeld }), /restored, may be done, sent/);
  await b.refresh(2);
  assert.deepEqual(b.pushes.map((p) => p.title), ["0001: 1 message lost"]);
  assert.doesNotMatch(b.pushes[0].body, /state of/);
});

test("the disk full: nothing is cancelled, one worklist message waits however long it lasts, and the sweep follows", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  let full = true;
  const store = W.worklistStore({
    home: mkdtempSync(join(scratch, "home-")),
    write: (fd: number, data: Buffer, offset: number, length: number, position: number) => {
      if (full) {
        writeSync(fd, data, offset, Math.min(length, 30), position);
        throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
      }
      return writeSync(fd, data, offset, length, position);
    },
  });
  const b = boardOver(t3, { store });
  for (let i = 0; i < 5; i++) {
    await b.refresh(i);
  }
  assert.deepEqual([t3.cancels(), t3.sends(), b.states()], [[], 1, {}]);
  assert.match(b.warns.join(), /ENOSPC/);
  full = false;
  await b.refresh(6);
  accounted(t3, b, ids(12));
  assert.deepEqual([t3.sends(), Object.keys(b.states()).length, b.store.read(TH).broken], [1, 12, []]);
});

test("the lock held by another process: nothing is cancelled until it is free", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3, { store: W.worklistStore({ home: mkdtempSync(join(scratch, "home-")), waitMs: 50 }) });
  mkdirSync(dirname(b.file()), { recursive: true });
  writeFileSync(`${b.file()}.lock`, "another process");
  await b.refresh(0);
  assert.deepEqual([t3.cancels(), b.states()], [[], {}]);
  assert.match(b.warns.join(), /the worklist is locked/);
  rmSync(`${b.file()}.lock`);
  await b.refresh(1);
  accounted(t3, b, ids(12));
  assert.deepEqual([t3.sends(), Object.keys(b.states()).length], [1, 12]);
});

test("the database locked or changed: nothing is sent, saved or cancelled", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  t3.db.exec("BEGIN EXCLUSIVE");
  await b.refresh(0);
  t3.db.exec("ROLLBACK");
  t3.db.exec("ALTER TABLE orchestration_v2_projection_messages RENAME TO elsewhere");
  await b.refresh(1);
  t3.db.exec("ALTER TABLE elsewhere RENAME TO orchestration_v2_projection_messages");
  assert.deepEqual([t3.calls, existsSync(b.file())], [[], false]);
  // Readable for the queue, but not for what became of the messages: saved, and not cancelled.
  b.restart({ runs: () => null });
  await b.refresh(2);
  assert.deepEqual(t3.cancels(), []);
  accounted(t3, b, ids(12));
});

test("steady inflow for 20 refreshes: each sweep ends, touches nothing behind its boundary and leaves the oldest unread worklist message in front", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  let n = 12;
  let late: string[] = [];
  t3.hook.on = (name, a) => {
    // Two of the five arrive between the boundary and the cancels.
    if (name === "t3_queue" && a.queuedRunId.startsWith("a") && late.length === 0) {
      late = [`a${++n}`, `a${++n}`];
      late.forEach((r) => t3.agent(r));
    }
    return undefined;
  };
  let oldest: string | undefined;
  let sweeps = 0;
  for (let i = 0; i < 20; i++) {
    late = [];
    await b.refresh(i);
    assert.deepEqual(late.map(t3.status), late.map(() => "queued"), "behind the boundary");
    assert.equal(Object.values(b.states()).includes("taking"), false, "ended");
    oldest ??= notes(t3)[0];
    assert.deepEqual(notes(t3), [oldest]);
    if (late.length > 0) {
      sweeps += 1;
      assert.equal(t3.waiting()[0], oldest, "in front of every agent's message");
    }
    for (let k = late.length; k < 5; k++) {
      t3.agent(`a${++n}`);
    }
  }
  assert.ok(sweeps >= 5, `${sweeps} sweeps`);
  accounted(t3, b, ids(n));
  assert.ok(t3.waiting().length < 20);
});

test("the user's messages, the notices and the sweep in one refresh work together", async () => {
  const t3 = fakeT3();
  const kept = new Map<string, any>();
  const memory = { read: (_r: string, th: string) => kept.get(th) ?? null, write: (_r: string, th: string, m: any) => void kept.set(th, m) };
  const run = async (_root: string, args: readonly string[], input?: string) => {
    const out = await t3.client.callTool("t3_thread_send", { threadId: args[2], message: args[3] === "-" ? input : args[3] });
    return { status: 0, stdout: JSON.stringify(out), stderr: "" };
  };
  const gate = noticeGate(run, { flushAfterMs: 0, queue: { view: t3.view, mcp: () => t3.client, memory } });
  const tell = async (min: number, text: string) => {
    await gate.run("r", ["thread", "send", TH, text]);
    await gate.flush(at(min));
  };
  await tell(0, "first notice");
  ids(12).forEach((r) => t3.agent(r));
  t3.add("user", { createdBy: "user", text: "look at this" });
  const b = boardOver(t3);
  const first = userFirst(() => t3.client, t3.view);
  const refresh = async (min: number) => {
    await first({ root: "r", good: good() }, at(min), (l: string) => void b.warns.push(l));
    await b.refresh(min);
  };
  await refresh(5);
  await tell(5, "second notice");
  await refresh(6);
  await tell(10, "third notice");
  assert.deepEqual(b.warns, []);
  accounted(t3, b, ids(12));
  const texts = t3.view().get(TH).messages.map((m: any) => m.text);
  assert.deepEqual(texts, ["first notice\nsecond notice\nthird notice", "look at this", W.WORKLIST_MESSAGE], "two messages of the board's: its notices and the worklist message");
  t3.add("pause", { createdBy: "agent", text: "Pause for a provider" });
  await tell(15, "fourth notice");
  assert.deepEqual(t3.view().get(TH).messages.slice(-2).map((m: any) => m.text), ["Pause for a provider", "fourth notice"], "never ahead of a pause");
  assert.equal(usersMessage({ writer: "other", text: W.WORKLIST_MESSAGE }), false);
});

test("entries never looked at: told again after an idle hour, not while the thread works or is held", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  await b.refresh(0);
  notes(t3).forEach((r) => t3.set(r, "failed")); // its turn failed: the agent never looked
  await b.refresh(1);
  await b.refresh(61, good({ state: "running" }));
  await b.refresh(62, good({ state: "idle", pause: { braid: "0001" } }));
  assert.equal(t3.sends(), 1);
  await b.refresh(63, good({ state: "idle" }));
  assert.equal(t3.sends(), 2);
});

test("entries seen and left: one more message after an idle hour, then none; a look from another thread doesn't count", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  const idle = good({ state: "idle" });
  const look = (min: number, env: Record<string, string>) => worklistCommand("r", ["--thread", TH], { store: b.store, env, now: () => at(min), held: notHeld });
  const start = () => notes(t3).forEach((r) => t3.set(r, "completed"));
  await b.refresh(0);
  start();
  look(1, { T3CODE_THREAD_ID: "mcp:someone-else" });
  look(1, {});
  assert.equal(b.store.read(TH).seen.at, null);
  look(5, OWN);
  await b.refresh(60, idle);
  assert.equal(t3.sends(), 1);
  await b.refresh(66, idle);
  assert.equal(t3.sends(), 2);
  start();
  look(67, OWN);
  for (const min of [140, 240, 340]) {
    await b.refresh(min, idle);
  }
  assert.equal(t3.sends(), 2, "then none");
});

test("open work that stays high for an hour is pushed once and marked; none while it falls; none again before it was short", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r, { minute: 0 }));
  const b = boardOver(t3);
  const done = (runs: string[], min: number) => worklistCommand("r", ["done", ...runs, "--thread", TH], { store: b.store, env: {}, now: () => at(min) });
  const mark = (min: number): string | null => W.threadMarks(b.store, TH, t3.view().get(TH), at(min)).swamped;
  await b.refresh(0);
  await b.refresh(59);
  assert.equal(b.pushes.length, 0);
  done(["a1"], 59);
  await b.refresh(60);
  assert.deepEqual([b.pushes.length, mark(60)], [0, null], "it fell from 12 to 11");
  ids(3, 13).forEach((r) => t3.agent(r, { minute: 100 }));
  b.restart();
  await b.refresh(119);
  assert.equal(b.pushes.length, 0);
  await b.refresh(120);
  assert.equal(b.pushes.length, 1);
  assert.match(b.pushes[0].body, /^The 0001 coordinator has 14 open, 3 new and 0 done in the last hour, the oldest since /);
  assert.match(mark(120) ?? "", /^Too much for one thread: 14 open, 3 new/);
  const g = good();
  assert.match(markSwamped(g.board, g.t3, g.sig, () => ({ swamped: mark(120), mail: null })).braids[0].swamped, /14 open/);
  done(ids(8, 2), 121);
  await b.refresh(121);
  assert.notEqual(mark(121), null, "6 open isn't short: a third of 10 is 3");
  ids(6, 16).forEach((r) => t3.agent(r, { minute: 122 }));
  for (const min of [122, 190, 260]) {
    await b.refresh(min);
  }
  assert.equal(b.pushes.length, 1);
  done(W.inState(b.store.read(TH), "open").map((e: any) => e.id), 261);
  ids(21).filter((r) => t3.status(r) === "queued").forEach((r) => t3.set(r, "completed"));
  await b.refresh(262);
  assert.equal(mark(262), null);
  ids(12, 30).forEach((r) => t3.agent(r, { minute: 263 }));
  await b.refresh(263);
  await b.refresh(323);
  assert.equal(b.pushes.length, 2);
  assert.notEqual(b.pushes[0].key, b.pushes[1].key);
});

test("the queue unreadable for a moment doesn't start the alarm's hour anew", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r, {}, { attachments: [{ id: "x" }] })); // never swept: they are open work in the queue
  let blind = false;
  const b = boardOver(t3, { queue: (fresh?: boolean) => (blind && fresh !== true ? null : t3.view()) });
  await b.refresh(0);
  blind = true;
  await b.refresh(30);
  blind = false;
  await b.refresh(60);
  assert.equal(b.pushes.length, 1);
});

test("the board's reminder to a thread waits while it is swamped", async () => {
  const w = world();
  askCommand(w.root, ["0001", "Can search ship first?", "--to", "0002", "--done-when", "braid:0002", "--thread", "22222222-aaaa-4bbb-8ccc-333333333333"], { now: () => T0 });
  const to = "c0002222-aaaa-4bbb-8ccc-333333333333";
  let swamped = true;
  let sent = 0;
  const step = reminder(async () => (sent++, { status: 0, stdout: "", stderr: "" }), () => new Map(), (thread: string) => thread === to && swamped);
  const g = { sig: { pauses: new Map(), plans: [] }, t3: { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0002", { id: to }]]), states: new Map([[to, "idle"]]) } };
  await step({ root: w.root, good: g }, at(60), () => {});
  assert.equal(sent, 0);
  swamped = false;
  await step({ root: w.root, good: g }, at(61), () => {});
  assert.equal(sent, 1);
});

test("braid worklist lists by braid, newest first, older ones marked, whether it is held, and marks what is done", () => {
  const store = W.worklistStore({ home: mkdtempSync(join(scratch, "home-")) });
  const entry = (run: string, braid: string | null, min: number, text = `text ${run}`) => ({ kind: "entry", run, thread: "mcp:s", braid, sent: at(min).toISOString(), at: at(9).toISOString(), text, state: "open" });
  store.changeNow(TH, () => [{ kind: "note", run: "w", at: at(9).toISOString(), role: "pm", who: "p" }, entry("x1", "0002", 1), entry("x2", "0003", 3), entry("x3", "0002", 2), entry("x4", null, 0), entry("x5", "0002", 0, "y".repeat(24_100))]);
  const run = (args: string[], more = {}): string => worklistCommand("r", args, { store, env: OWN, now: () => at(10), held: (_r: string, who: any) => who.who === "p", ...more });
  const out = run([]);
  assert.match(out, /First look for a hold or a Go in all of it, the older and the shortened ones too, and follow the newest/);
  assert.match(out, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d: 5 open\nTaken from the queue: 5 at \d{4}-\d\d-\d\d \d\d:\d\d:\d\d\nThis thread is held: read and note, act on nothing until Go\./);
  assert.deepEqual([...out.matchAll(/^Braid (\d+)|^(No braid)|text (x\d)/gm)].map((m) => m[1] ?? m[2] ?? m[3]), ["0003", "x2", "0002", "x3", "x1", "No braid", "x4"]);
  assert.equal([...out.matchAll(/\] older, sent/g)].length, 2);
  assert.match(out, new RegExp(`\\n    y{160}…\\n    \\(shortened, 24100 characters; the whole text: braid worklist ${W.shortId("x5")}\\)`));
  assert.match(run([W.shortId("x5")]), /yyyy/);
  assert.equal(run(["done", W.shortId("x1"), "x2"]), "2 entries marked done; 3 still open\n");
  assert.equal(run(["done", "x1"]), "0 entries marked done; 3 still open\n");
  assert.doesNotMatch(run([]), /text x1/);
  assert.match(run(["--all"]), /older, done, sent/);
  assert.throws(() => run(["done", "nope"]), /no entry nope/);
  assert.throws(() => run([], { env: {} }), /needs --thread/);
  assert.match(run([], { held: () => null }), /Whether this thread is held can't be read/);
});

test("a hold among the shortened entries of a long list still shows its first line", () => {
  const store = W.worklistStore({ home: mkdtempSync(join(scratch, "home-")) });
  const entry = (run: string, min: number, text: string) => ({ kind: "entry", run, thread: "mcp:s", braid: "0002", sent: at(min).toISOString(), at: at(60).toISOString(), text, state: "open" });
  const news = Array.from({ length: 30 }, (_, i) => entry(`n${i}`, 10 + i, `news ${i}\n${"z".repeat(990)}`));
  store.changeNow(TH, () => [entry("hold", 1, `\nHold: stop at the next border\n${"why ".repeat(300)}`), ...news]);
  const out: string = worklistCommand("r", [], { store, env: OWN, held: notHeld });
  assert.ok(out.includes(`    Hold: stop at the next border\n    (shortened, 1231 characters; the whole text: braid worklist ${W.shortId("hold")})`), out.slice(-600));
  assert.doesNotMatch(out, /why why/);
});

test("the command marks entries done while the board writes: no line of either is lost", async () => {
  const home = mkdtempSync(join(scratch, "home-"));
  const store = W.worklistStore({ home, waitMs: 20_000 });
  const entry = (run: string, state: string) => ({ kind: "entry", run, thread: null, braid: null, sent: T0.toISOString(), at: T0.toISOString(), text: run, state });
  await store.change(TH, () => ids(10).map((r) => entry(r, "open")));
  const command = JSON.stringify(new URL("../dist/commands/worklist.js", import.meta.url).href);
  // Not `--input-type=module`: the lock's helper thread inherits it and can't start.
  const code = `import(${command}).then(({ worklistCommand }) => {
    for (let i = 1; i <= 10; i++) worklistCommand("r", ["done", "a" + i, "--thread", ${JSON.stringify(TH)}], { home: process.argv[1], env: {} });
  });`;
  const child = spawn(process.execPath, ["-e", code, home], { stdio: ["ignore", "ignore", "inherit"] });
  const ended = new Promise((done) => child.once("close", done));
  for (let i = 1; i <= 10; i++) {
    await store.change(TH, () => [entry(`b${i}`, "taking")]);
    await store.change(TH, () => [{ kind: "state", run: `b${i}`, state: "open", at: T0.toISOString() }]);
  }
  assert.equal(await ended, 0);
  const list = store.read(TH);
  assert.deepEqual([W.inState(list, "done").length, W.inState(list, "open").length, list.broken], [10, 10, []]);
});

test("the threshold is the machine's: 10 when absent, off sweeps nothing, a damaged file is named and reads as off", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  // Before any board has run: not even ~/.braid is there.
  const fresh = join(mkdtempSync(join(scratch, "home-")), ".braid");
  worklistCommand("r", ["threshold", "off"], { home: fresh, env: {} });
  assert.equal(W.readThreshold(fresh).limit, null);
  const threshold = (...args: string[]): string => worklistCommand("r", ["threshold", ...args], { store: b.store, env: {} });
  assert.match(threshold(), /when more than 10 wait \(the default, for every project on this machine\)/);
  assert.match(threshold("off"), /The worklist is off/);
  await b.refresh(0);
  writeFileSync(W.thresholdFile(b.home), '{"threshold": "many"}');
  await b.refresh(1);
  assert.equal(t3.calls.length, 0);
  assert.match(b.warns.join(), /worklist\.json can't be read/);
  assert.match(threshold(), /can't be read/);
  assert.throws(() => threshold("0"), /from 1 to 1000, or off/);
  assert.match(threshold("11"), /more than 11 wait/);
  await b.refresh(2);
  accounted(t3, b, ids(12));
  assert.equal(Object.keys(b.states()).length, 12);
});

test("entries over 7 days are removed once a day, an open one never, and nothing comes back", async () => {
  const t3 = fakeT3();
  ids(12).forEach((r) => t3.agent(r));
  const b = boardOver(t3);
  await b.refresh(0);
  worklistCommand("r", ["done", "a1", "a2", "--thread", TH], { store: b.store, env: {}, now: () => at(1) });
  const day = 24 * 60;
  await b.refresh(6 * day);
  assert.equal(Object.keys(b.states()).length, 12);
  await b.refresh(8 * day);
  assert.deepEqual(Object.keys(b.states()).sort(), ids(10, 3).sort());
  await b.refresh(8 * day + 1);
  assert.equal(Object.keys(b.states()).length, 10, "not restored from T3");
  assert.deepEqual(readdirSync(dirname(b.file())).filter((f) => !f.endsWith(".jsonl")), [], "no lock or temporary file is left");
});

test("a message's braid is its sender's, for a PM else the first braid of the project it names", () => {
  const g = { board: { braids: [{ id: "0002" }, { id: "0007" }] }, t3: { coordinators: new Map([["0002", { id: "mcp:c2" }]]), threads: new Map([["0007/A", [{ id: "mcp:w7" }]]]) } };
  const of = (sender: string, text: string, w: any = { kind: "pm", who: "p" }) => braidOf({ sender, text }, w, g);
  assert.deepEqual([of("mcp%3Ac2", "about 0007"), of("mcp:w7", "x"), of("mcp:z", "at 1015 on 2026-12-23: 0007 is done"), of("mcp:z", "x"), of("mcp:z", "0002", { kind: "coordinator", who: "0009" })], ["0002", "0007", "0007", null, "0009"]);
});

test("whether a thread is held is read from the repository", () => {
  const w = world();
  const store = W.worklistStore({ home: mkdtempSync(join(scratch, "home-")) });
  store.changeNow(TH, () => [{ kind: "note", run: "w", at: T0.toISOString(), role: "coordinator", who: "0001" }]);
  assert.doesNotMatch(worklistCommand(w.root, ["--thread", TH], { store, env: {} }), /held/);
});

// 0196/C: news that needs no answer.

const { newsCommand }: any = await load("../../dist/commands/news.js");
const { newsBox }: any = await load("../../dist/board/news.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const { waker, wakePageAnswer }: any = await load("../../dist/board/wake.js");
const { t3Requests }: any = await load("../../dist/board/t3-requests.js");
const { autonomyWaker }: any = await load("../../dist/board/autonomywake.js");
const Plans: any = await load("../../dist/board/plans.js");
const Auto: any = await load("../../dist/board/autonomy.js");
const Prog: any = await load("../../dist/commands/programme.js");

/** A repository whose braid 0001 is PM-run by `TH`, and 0002 by no one. */
function pmWorld() {
  const w = world();
  writeFileSync(join(w.root, "braids", "0001-alpha", "brief.md"), brief("0001", "In Progress", `\n## Autonomy\n\nPM-run (thread ${TH}): made up.\n`));
  return w;
}
const leave = (store: any, about: string, braid: string | null, min: number, text = `news ${about} at ${min}`) => store.changeNow(TH, (had: any) => W.newsLines(had, { thread: null, braid, about, text }, at(min)));
const texts = (list: any): string[] => W.openNews(list).map((e: any) => e.text).sort();
/** The board's watch step, with `TH` as a live programme's PM. */
const pmGood = (): any => ({ board: { braids: [], programmes: [{ slug: "demo", thread: TH, section: "running", braids: [], branch: "pm/demo" }] }, t3: { status: { state: "ok" }, states: new Map() }, sig: {} });
async function box(store: any, on = () => true) {
  const news = newsBox(store, on);
  await news.watch({ root: "r", good: pmGood() }, T0, () => {});
  return news;
}
/** A notice gate with news over a runner that records what it sends. */
async function gateOver(store: any, more: Record<string, unknown> = {}) {
  const sent: { thread: string; text: string }[] = [];
  const run = async (_root: string, args: readonly string[], input?: string) => {
    if (args[1] === "send") {
      sent.push({ thread: args[2] as string, text: (args[3] === "-" ? input : args[3]) as string });
    }
    return { status: 0, stdout: "{}", stderr: "" };
  };
  const gate = noticeGate(run, { news: await box(store), flushAfterMs: 0, ...more });
  return { gate, sent, run: gate.run };
}
const newStore = () => W.worklistStore({ home: mkdtempSync(join(scratch, "home-")) });

test("braid news: one open entry per braid, the newest; two braids leave two; no PM refuses; it wakes nobody and says how much the PM has", () => {
  const w = pmWorld();
  const store = newStore();
  const run = (...args: string[]) => newsCommand(w.root, w.root, args, { store, env: {}, queue: () => null });
  const out: string = run("0001", "made-up: first");
  run("0001", "made-up: second");
  assert.match(out, /nobody is woken\. The PM has 0 open, .*and 1 news\. No running programme here names that thread/);
  assert.deepEqual(texts(store.read(TH)), ["made-up: second"]);
  leave(store, "0002", "0002", 0, "made-up: other braid");
  assert.deepEqual(texts(store.read(TH)), ["made-up: other braid", "made-up: second"]);
  assert.throws(() => run("0002", "x"), /names no PM/);
  assert.throws(() => run("0001"), /usage/);
  assert.equal(W.openWork(store.read(TH), undefined, at(1)).open, 0, "news is no open work");
});

test("two writers of news at once leave one open entry per braid", async () => {
  const home = mkdtempSync(join(scratch, "home-"));
  const lib = JSON.stringify(new URL("../dist/board/worklist.js", import.meta.url).href);
  // Not `--input-type=module`: the lock's helper thread inherits it and can't start.
  const code = `import(${lib}).then((W) => {
    const store = W.worklistStore({ home: process.argv[1] });
    for (let i = 0; i < 10; i++) store.changeNow(${JSON.stringify(TH)}, (had) => W.newsLines(had, { thread: null, braid: "0001", about: "0001", text: process.argv[2] + i }, new Date()));
  });`;
  const ends = ["a", "b"].map((n) => {
    const child = spawn(process.execPath, ["-e", code, home, n], { stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    child.stderr.on("data", (d) => (said += String(d)));
    return new Promise((done) => child.once("close", (status) => done(`${status} ${said}`)));
  });
  assert.deepEqual(await Promise.all(ends), ["0 ", "0 "]);
  const list = W.worklistStore({ home }).read(TH);
  assert.deepEqual([W.openNews(list).length, list.entries.size, list.broken], [1, 20, []]);
});

test("news alone wakes nobody for 2 hours, then one message goes when the thread is idle, and no second", async () => {
  const t3 = fakeT3();
  const b = boardOver(t3);
  leave(b.store, "0001", "0001", 0);
  const idle = good({ state: "idle" });
  await b.refresh(1, idle);
  await b.refresh(100, idle);
  leave(b.store, "0001", "0001", 110, "newer: the wait goes on");
  await b.refresh(119, idle);
  await b.refresh(121, good({ state: "running" }));
  assert.equal(t3.sends(), 0);
  await b.refresh(122, idle);
  assert.equal(t3.sends(), 1);
  assert.equal(t3.calls[0].message, W.NEWS_MESSAGE);
  assert.equal(W.isWorklistText(W.NEWS_MESSAGE) && W.isWorklistText(W.WORKLIST_MESSAGE), true);
  await b.refresh(123, idle);
  leave(b.store, "0002", "0002", 124);
  await b.refresh(300, idle);
  assert.equal(t3.sends(), 1, "one waits: no second");
  t3.set(t3.waiting()[0] as string, "completed");
  await b.refresh(301, idle);
  assert.equal(t3.sends(), 2, "the newer news was never named");
  t3.set(t3.waiting()[0] as string, "completed");
  await b.refresh(600, idle);
  assert.equal(t3.sends(), 2, "named news isn't told again");
});

test("news the thread has looked at needs no message; braid worklist lists it last under its own heading", async () => {
  const t3 = fakeT3();
  const b = boardOver(t3);
  await b.store.change(TH, () => [{ kind: "entry", run: "m1", thread: null, braid: "0009", sent: T0.toISOString(), at: T0.toISOString(), text: "a swept message", state: "open" }, { kind: "seen", at: T0.toISOString() }]);
  leave(b.store, "0001", "0001", 1, "made-up news");
  const out: string = worklistCommand("r", [], { store: b.store, env: OWN, held: notHeld, now: () => at(2) });
  assert.match(out, /: 1 open, 1 news\n/);
  assert.ok(out.indexOf("News (needs no answer)") > out.indexOf("a swept message"), out);
  assert.match(out, /braid 0001, sent .*\n {4}made-up news/);
  assert.equal(W.unnamedNews(b.store.read(TH)).length, 0);
  await b.refresh(600, good({ state: "idle" }));
  assert.equal(t3.calls.filter((c) => c.message === W.NEWS_MESSAGE).length, 0);
});

test("the board's next message to the thread ends with the news, which then gets no message of its own", async () => {
  const store = newStore();
  leave(store, "0001", "0001", 0);
  leave(store, "0002", "0002", 0);
  const g = await gateOver(store);
  await g.run("r", ["thread", "send", TH, "a notice"]);
  await g.gate.flush(at(1));
  assert.deepEqual(g.sent.map((s) => s.text), ["a notice\nand 2 news: braid worklist"]);
  assert.equal(W.unnamedNews(store.read(TH)).length, 0);
  await g.run("r", ["thread", "send", TH, "another"]);
  await g.gate.flush(at(10));
  assert.equal(g.sent[1]?.text, "another");
  // News is left only for a PM thread the sweep watches: a coordinator's go or stay-put text is always a message.
  await g.run("r", ["thread", "send", "mcp:coordinator", "stay put"], undefined, { news: { about: "x", braid: "0001" } });
  await g.gate.flush(at(20));
  assert.deepEqual([g.sent[2]?.thread, g.sent[2]?.text], ["mcp:coordinator", "stay put"]);
});

test("a message of the board's that carries the user's answer passes the worklist messages, and no other of the board's", async () => {
  for (const note of [W.WORKLIST_MESSAGE, W.NEWS_MESSAGE]) {
    // The last case: ten agents' messages, so no sweep, the worklist message, then the answer passed on by the board.
    const t10 = fakeT3();
    ids(10).forEach((r) => t10.agent(r));
    t10.add("note", { createdBy: "agent", text: note });
    t10.add("wake", { createdBy: "agent", text: "Wake: a-b-1234 answered by the user: yes. Recap it in one line, then act." });
    await userFirst(() => t10.client, t10.view)({ root: "r", good: good() }, T0, () => {});
    assert.deepEqual(t10.waiting(), ["wake", ...ids(10), "note"]);
    for (const pause of [false, true]) {
      const t3 = fakeT3();
      if (pause) {
        t3.add("pause", { createdBy: "agent", text: "Pause: made up" });
      }
      t3.agent("a1");
      t3.add("note", { createdBy: "agent", text: note });
      t3.agent("a2");
      t3.add("wake", { createdBy: "agent", text: "Wake: a-b-1234 answered by the user: yes. Recap it in one line, then act." });
      await userFirst(() => t3.client, t3.view)({ root: "r", good: good() }, T0, () => {});
      assert.deepEqual(t3.waiting(), [...(pause ? ["pause"] : []), "wake", "a1", "note", "a2"]);
    }
  }
});

test("a changed autonomy line stays a message that wakes the PM: it has to act on it", async () => {
  const w = world();
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "pm/demo", "origin/main");
  mkdirSync(join(w.worker, "pm"), { recursive: true });
  writeFileSync(join(w.worker, "pm/demo.md"), ["---", "programme: demo", "title: Demo", "goal: A demo programme", `thread: ${TH}`, "state: running", "rows:", "  - P1 | 0001 | Alpha | running", "---", "", "# Demo", ""].join("\n"));
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "docs(pm): demo plan");
  git(w.worker, "push", "-q", "origin", "pm/demo");
  git(w.root, "fetch", "-q", "origin");
  const store = newStore();
  const g = await gateOver(store);
  const wake = autonomyWaker(g.run);
  const refresh = async () => wake({ root: w.root, good: { board: { programmes: [{ slug: "demo", held: null, paused: false }] }, sig: { plans: Auto.withAutonomy(w.root, await Plans.readPlans(w.root)) }, t3: { states: new Map() } } }, T0, () => {});
  await refresh();
  await Prog.autonomyAction(w.root, () => T0)({ programme: "demo", preset: "free" });
  await refresh();
  await refresh();
  await g.gate.flush(at(1));
  assert.deepEqual(g.sent.map((s) => s.thread), [TH]);
  assert.match(g.sent[0]?.text ?? "", /^Autonomy: pm\/demo now free.*set by the user\.$/);
  assert.deepEqual(texts(store.read(TH)), []);
});

test("\"a thread waits in T3\" is left as news for the PM, not sent", async () => {
  const w = pmWorld();
  const store = newStore();
  const g = await gateOver(store);
  const snapshot: any = {
    t3: { status: { state: "ok" }, threads: new Map(), states: new Map([[TH, "idle"]]), waiting: new Map([["mcp:w", { thread: "mcp:w", item: "0001/A", role: "worker", pending: 1, questions: null, link: "https://t3.example/w" }]]) },
    board: { braids: [{ id: "0001", title: "Alpha", lane: "In Progress", strands: [] }] },
    sig: { plans: [{ slug: "demo", branch: "pm/demo", error: null, plan: { title: "demo", state: "running", thread: TH, rows: [{ braid: "0001", state: "running" }] } }], pauses: new Map() },
    start: { main: "main", expected: null },
    github: { status: { state: "ok" }, prs: new Map() },
  };
  await t3Requests(g.run)({ root: w.root, good: snapshot }, T0, () => {});
  await g.gate.flush(at(1));
  assert.deepEqual(g.sent, []);
  assert.match(texts(store.read(TH)).join(), /^FYI: .* 0001\/A: /);
});

test("the coordinator who asked is woken by the user's answer itself, at once, while the PM that forwarded it gets only news", async () => {
  const w = pmWorld();
  const store = newStore();
  const g = await gateOver(store);
  Cmd.askCommand(w.root, ["--context", "Why.", "0001/A", "Which rounding rule?", "--thread", "coord-thread-1111", "--to", "pm"], w.opts);
  const code = Rec.loadRecord(w.root).requests[0].code as string;
  Cmd.forwardCommand(w.root, [code, "--note", "your call"]);
  Cmd.answerCommand(w.root, w.root, [code, "Half-up."], { ...w.opts, env: {} });
  // The page's path: no flush and no notice window.
  await wakePageAnswer(g.gate.direct, w.root, Rec.loadRecord(w.root).requests[0], new Date());
  assert.deepEqual(g.sent.map((s) => s.thread), ["coord-thread-1111"]);
  assert.match(g.sent[0]?.text ?? "", /^Wake: .* answered by the user: Half-up/);
  assert.match(texts(store.read(TH)).join(), /answered by the user: Half-up/);
});

test("the user's answer to a request the PM only forwarded is news for the PM; a handover's stays a message", async () => {
  for (const [kind, news] of [["question", true], ["review", false]] as const) {
    const w = pmWorld();
    const store = newStore();
    const g = await gateOver(store);
    if (kind === "question") {
      Cmd.askCommand(w.root, ["--context", "Why.", "0001/A", "Which rounding rule?", "--thread", "coord-thread-1111", "--to", "pm"], w.opts);
    } else {
      Rec.openRequest(w.root, { id: "0001/A", kind, text: "review PR #5", at: T0.toISOString(), thread: "coord-thread-1111", to: "pm", pm: TH, pr: 5, head: "abc1234", context: "Why." });
    }
    const code = Rec.loadRecord(w.root).requests[0].code as string;
    Cmd.forwardCommand(w.root, [code, "--note", "your call"]);
    Cmd.answerCommand(w.root, w.root, [code, "Half-up."], { ...w.opts, env: {} });
    const good_ = { sig: { pauses: new Map() }, start: { main: "main", expected: null }, github: { status: { state: "ok" }, prs: new Map() }, t3: { states: new Map() } };
    await waker(g.run)({ root: w.root, good: good_ }, new Date(), () => {});
    await g.gate.flush(new Date());
    assert.deepEqual(g.sent.map((s) => s.thread).sort(), news ? ["coord-thread-1111"] : ["coord-thread-1111", TH], kind);
    assert.equal(/answered by the user: Half-up \(the asker coord-thread-1111 has it too\)/.test(texts(store.read(TH)).join()), news, kind);
    assert.ok(Rec.answerWoken(Rec.loadRecord(w.root).requests[0], "follower"), kind);
  }
});

test("only what is positively an agent's plain message is moved: each field missing or unknown keeps it in the queue", async () => {
  const t3 = fakeT3();
  const odd: [string, Record<string, unknown>, Record<string, unknown>?][] = [
    ["no-writer", { createdBy: undefined }],
    ["robot", { createdBy: "robot" }],
    ["system", { createdBy: "system" }],
    ["no-source", { creationSource: undefined }],
    ["web", { creationSource: "web" }],
    ["provider", { creationSource: "provider" }],
    ["no-role", { role: undefined }],
    ["assistant", { role: "assistant" }],
    ["no-streaming", { streaming: undefined }],
    ["streaming", { streaming: true }],
    ["held", {}, { queueHeld: true }],
    ["held-unknown", {}, { queueHeld: "yes" }],
    ["explicit-unknown", {}, { explicitQueue: "no" }],
  ];
  odd.forEach(([run, message, more]) => t3.agent(run, more === undefined ? {} : { run: more }, message));
  ids(11).forEach((r) => t3.agent(r));
  t3.agent("not-held", { run: { queueHeld: false, explicitQueue: undefined } });
  const b = boardOver(t3);
  await b.refresh(0);
  assert.deepEqual(Object.keys(b.states()).sort(), [...ids(11), "not-held"].sort());
  assert.deepEqual(odd.map(([run]) => t3.status(run)), odd.map(() => "queued"));
});

test("two notices of one send about the same request both stay through a later edit; a later one about it replaces them", async () => {
  const t3 = fakeT3();
  let said: any = null;
  const run = async (_root: string, args: readonly string[], input?: string) => {
    const out = await t3.client.callTool("t3_thread_send", { threadId: args[2], message: input ?? args[3] });
    return { status: 0, stdout: JSON.stringify(out), stderr: "" };
  };
  const gate = noticeGate(run, { flushAfterMs: 0, windowMs: 0, queue: { view: t3.view, mcp: () => t3.client, memory: { read: () => said, write: (_r: string, _t: string, m: any) => void (said = m) } } });
  const tell = async (min: number, ...notices: [string, string][]) => {
    for (const [about, text] of notices) {
      await gate.run("r", ["thread", "send", TH, text], undefined, { about });
    }
    await gate.flush(at(min));
  };
  const waitingText = () => t3.view().get(TH).messages[0].text;
  await tell(1, ["q-1", "first"], ["q-1", "second"]);
  await tell(2, ["q-2", "unrelated"]);
  assert.equal(waitingText(), "first\nsecond\nunrelated");
  await tell(3, ["q-1", "newer"]);
  assert.equal(waitingText(), "unrelated\nnewer");
});

test("two projects: the page's answer for the first still reaches its PM as news after the second was refreshed; a thread nobody watches gets the message, not on its way", async () => {
  const store = newStore();
  const news = newsBox(store, () => true);
  await news.watch({ root: "first", good: pmGood() }, T0, () => {});
  await news.watch({ root: "second", good: { ...pmGood(), board: { braids: [], programmes: [{ slug: "other", thread: "mcp:other-pm", section: "running", braids: [], branch: "pm/other" }] } } }, T0, () => {});
  const sent: string[] = [];
  const gate = noticeGate(async (_root: string, args: readonly string[]) => (sent.push(args[2] as string), { status: 0, stdout: "", stderr: "" }), { news, flushAfterMs: 0 });
  await gate.direct("r", ["thread", "send", TH, "an answer"], undefined, { news: { about: "x", braid: "0001" } });
  assert.deepEqual([sent, texts(store.read(TH))], [[], ["an answer"]]);
  let asked = 0;
  await gate.run("r", ["thread", "send", "mcp:unwatched", "another"], undefined, { news: { about: "y", braid: "0001" }, check: { due: async () => (asked++, true), lost: () => {} } });
  assert.equal(asked, 0, "its check, which counts it as on its way, is asked only at the send");
});

test("an answer the asking thread didn't get, and the PM's own answer the user changed, are messages to the PM", async () => {
  for (const [why, states] of [["archived", new Map([["coord-thread-1111", "archived"]])], ["changed", new Map()]] as const) {
    const w = pmWorld();
    const store = newStore();
    const g = await gateOver(store);
    Cmd.askCommand(w.root, ["--context", "Why.", "0001/A", "Which rounding rule?", "--thread", "coord-thread-1111", "--to", "pm"], w.opts);
    const code = Rec.loadRecord(w.root).requests[0].code as string;
    Cmd.forwardCommand(w.root, [code, "--note", "your call"]);
    if (why === "changed") {
      Cmd.answerCommand(w.root, w.root, [code, "Down.", "--from", "pm", "--reason", "made up"], { ...w.opts, env: {} });
      await Cmd.answerOrChange(w.root, w.root, [code, "Half-up.", "--change"], { ...w.opts, env: {} });
    } else {
      Cmd.answerCommand(w.root, w.root, [code, "Half-up."], { ...w.opts, env: {} });
    }
    const good_ = { sig: { pauses: new Map() }, start: { main: "main", expected: null }, github: { status: { state: "ok" }, prs: new Map() }, t3: { states } };
    await waker(g.run)({ root: w.root, good: good_ }, new Date(), () => {});
    await g.gate.flush(new Date());
    assert.ok(g.sent.some((s) => s.thread === TH), `${why}: ${JSON.stringify(g.sent)}`);
    assert.deepEqual(texts(store.read(TH)), [], why);
  }
});

test("no news message goes to a PM that is held, or stopped on a usage limit", async () => {
  const pm = (hold: unknown, failures?: Map<string, unknown>): any => ({
    board: { braids: [], programmes: [{ slug: "demo", thread: TH, section: "running", braids: [], branch: "pm/demo", hold, pmState: null, handling: [], asks: [], forwards: [] }] },
    t3: { status: { state: "ok" }, threads: new Map(), states: new Map([[TH, "idle"]]), coordinators: new Map(), idleCoordinators: new Map() },
    sig: { requests: new Map(), open: [], waits: [], ...(failures === undefined ? {} : { failures }) },
  });
  for (const stopped of [pm({ reason: "held" }), pm(null, new Map([[TH, { kind: "limit" }]]))]) {
    const t3 = fakeT3();
    const b = boardOver(t3);
    leave(b.store, "0001", "0001", 0);
    await b.refresh(200, stopped);
    assert.equal(t3.sends(), 0);
    await b.refresh(201, pm(null));
    assert.equal(t3.sends(), 1);
  }
});

test("a sweep that finds a news message waiting leaves one worklist message, which says nothing untrue of the moved ones", async () => {
  const t3 = fakeT3();
  const b = boardOver(t3);
  leave(b.store, "0001", "0001", 0);
  await b.refresh(121, good({ state: "idle" }));
  ids(12).forEach((r) => t3.agent(r, { minute: 122 }));
  await b.refresh(123);
  assert.equal(notes(t3).length, 1);
  assert.doesNotMatch(t3.view().get(TH).messages.find((m: any) => m.run === notes(t3)[0]).text, /needs no answer/);
});

test("braid worklist: done counts news apart, and a list of only news says that the thread is held", () => {
  const w = world();
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "pm/demo", "origin/main");
  mkdirSync(join(w.worker, "pm"), { recursive: true });
  writeFileSync(join(w.worker, "pm/demo.md"), ["---", "programme: demo", "title: Demo", "goal: A demo programme", `thread: ${TH}`, "state: running", "rows:", "  - P1 | 0001 | Alpha | running", "---", "", "# Demo", ""].join("\n"));
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "docs(pm): demo plan");
  git(w.worker, "push", "-q", "origin", "pm/demo");
  git(w.root, "fetch", "-q", "origin");
  const store = newStore();
  leave(store, "0001", "0001", 0);
  leave(store, "0002", "0002", 0);
  const held: string[] = [];
  const list: string = worklistCommand(w.root, [], { store, env: OWN, held: (_r: string, who: any) => (held.push(`${who.role} ${who.who}`), true) });
  assert.match(list, /This thread is held/);
  assert.deepEqual(held, ["pm demo"]);
  const [first] = W.openNews(store.read(TH));
  assert.equal(worklistCommand(w.root, ["done", first.id], { store, env: OWN }), "1 entry marked done; 0 still open, 1 news\n");
});
