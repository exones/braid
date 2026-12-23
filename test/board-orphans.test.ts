// 0088/E: the board archives the settled subagents of deleted threads. The select on a synthetic T3 store (each thread breaks one
// condition), the step with a fake MCP client (batches, once per thread, refusals, signed out), and the read-only reader: a
// missing, locked or changed store gives a reason and no call. A temporary repository's `.braid/`.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { load } from "./support/done-fixtures.ts";
import { t3Store, type StoredThread } from "./support/t3-store.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const T: any = await load("../../dist/board/tidy.js");
const O: any = await load("../../dist/board/orphans.js");
const S: any = await load("../../dist/t3/store.js");
const M: any = await load("../../dist/t3mcp/client.js");

const T0 = new Date("2026-12-22T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);

const scratch = mkdtempSync(join(tmpdir(), "braid-orphans-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

function repo(): string {
  const root = mkdtempSync(join(scratch, "r-"));
  execFileSync("git", ["init", "-q", root]);
  return root;
}

type Thread = StoredThread;

/** A settled subagent of the deleted thread `gone`: the one thing the board archives. */
const orphan = (id: string, over: Partial<Thread> = {}): Thread => ({ id, parent: "gone", settled: true, ...over });
const PARENTS: Thread[] = [{ id: "gone", deleted: true }, { id: "live-parent" }, { id: "archived-parent", archived: true }];
const store = (threads: Thread[]): string => t3Store([...PARENTS, ...threads]);

const found = (threads: Thread[]): string[] => O.orphanSubagents(store(threads), "p1").value;

test("a settled, unarchived subagent whose parent is deleted is found, oldest first", () => {
  assert.deepEqual(found([orphan("b"), orphan("a")]), ["b", "a"]);
});

test("an answered question and a finished command don't hold a subagent back", () => {
  assert.deepEqual(found([orphan("a", { request: "cancelled", item: ["command_execution", "failed"] })]), ["a"]);
});

const NEVER: [string, Thread][] = [
  ["a top-level thread", { id: "x", settled: true }],
  ["a fork of a deleted thread, which is no subagent", orphan("x", { rel: "fork" })],
  ["a subagent with a live parent", orphan("x", { parent: "live-parent" })],
  ["a subagent with an archived parent, which exists", orphan("x", { parent: "archived-parent" })],
  ["a subagent whose parent has no row: nothing says it was deleted", orphan("x", { parent: "never-heard-of" })],
  ["a subagent that isn't settled", orphan("x", { settled: false })],
  ["a subagent unsettled by hand", orphan("x", { settled: "active" })],
  ["an archived one", orphan("x", { archived: true })],
  ["a deleted one", orphan("x", { deleted: true })],
  ["a pinned one", orphan("x", { pinned: true })],
  ["another project's", orphan("x", { project: "p2" })],
  ["one with an open question or approval", orphan("x", { request: "pending" })],
  ...["pending", "running", "waiting"].map((status): [string, Thread] => [`one with a background command still ${status}`, orphan("x", { item: ["command_execution", status] })]),
  ...["queued", "preparing", "starting", "running", "waiting"].map((status): [string, Thread] => [`one with a ${status} run`, orphan("x", { run: status })]),
  // 0088/O: archived until then, though each still had something going on. The same signs as `braid clean`'s (src/t3/thread-folders.ts).
  ["one with a scheduled wake-up", orphan("x", { scheduled: [1, "2026-12-24T10:00:00.000Z"] })],
  ["one a webhook wakes", orphan("x", { scheduled: [1, null, "webhook"] })],
  ["one with a pending background task", orphan("x", { tasks: [{ taskId: "t" }] })],
  ["one with a tool call under way", orphan("x", { item: ["dynamic_tool", "running"] })],
  ["one with a command in a status braid doesn't know", orphan("x", { item: ["command_execution", "paused"] })],
  ["one with a subagent of its provider under way", orphan("x", { item: ["subagent", "idle"] })],
  ["one that a subagent's result is on its way to", orphan("x", { owed: "claimed" })],
  ["one with a run status braid doesn't know", orphan("x", { run: "a-new-status" })],
];
for (const [name, thread] of NEVER) {
  test(`never ${name}`, () => {
    assert.deepEqual(found([thread]), []);
  });
}

test("never one whose own subagent, at any depth, still works, archived or not", () => {
  const own = (over: Partial<Thread>): Thread[] => [orphan("x"), { id: "sub", parent: "x" }, { id: "deep", parent: "sub", ...over }];
  assert.deepEqual(found(own({})), ["x"], "the control");
  assert.deepEqual(found(own({ run: "running" })), []);
  assert.deepEqual(found(own({ archived: true, tasks: [{ taskId: "t" }] })), []);
});

test("without a candidate no other thread's work is read", () => {
  const file = store([orphan("x", { parent: "live-parent" })]);
  const db = new DatabaseSync(file);
  db.exec("DROP TABLE orchestration_v2_projection_runs");
  db.close();
  assert.deepEqual(O.orphanSubagents(file, "p1"), { value: [] });
});

// The step.

interface Fake {
  calls: { name: string; args: any }[];
  /** The error `t3_thread_organize` throws for a thread; none: it succeeds. */
  fail?: (thread: string) => Error | null;
}

function client(f: Fake, root: string): any {
  return {
    call: async () => ({}),
    callTool: async (name: string, args: any) => {
      f.calls.push({ name, args });
      if (name === "t3_thread_list") {
        return { threads: [], nextCursor: null };
      }
      if (name === "t3_project_list") {
        return { projects: [{ id: "p1", workspaceRoot: root }], nextCursor: null };
      }
      const error = f.fail?.(args.threadId) ?? null;
      if (error !== null) {
        throw error;
      }
      return { sequence: 1 };
    },
  };
}

const good: any = { board: { braids: [], programmes: [] }, github: { status: { state: "ok" }, prs: new Map() } };
const archived = (f: Fake): string[] => f.calls.filter((c) => c.name === "t3_thread_organize").map((c) => `${c.args.action} ${c.args.threadId}`);

function setup(file: string, f: Fake | null = { calls: [] }, over: Record<string, unknown> = {}) {
  const root = repo();
  const logs: string[] = [];
  const warned: string[] = [];
  const work: Promise<void>[] = [];
  const step = T.tidier({ mcp: () => (f === null ? null : client(f, root)), log: (l: string) => void logs.push(l), repos: () => new Set(["demo"]), store: () => file, background: (w: Promise<void>) => void work.push(w), ...over });
  /** The step alone, as the board runs it: the archive is left running behind it. */
  const start = (minutes: number): Promise<void> => step({ root, good }, at(minutes), (line: string) => void warned.push(line));
  const read = async (minutes: number): Promise<void> => {
    await start(minutes);
    await Promise.all(work);
  };
  return { root, logs, warned, work, start, read };
}

const many = (count: number): Thread[] => Array.from({ length: count }, (_, i) => orphan(`o${String(i).padStart(2, "0")}`));
const ids = (from: number, to: number): string[] => many(to).slice(from).map((t) => `archive ${t.id}`);

test("each full read archives one batch, each thread once, and says how many", async () => {
  const f: Fake = { calls: [] };
  const s = setup(store([...many(25), orphan("kept", { parent: "live-parent" })]), f);
  assert.equal(T.ARCHIVE_BATCH, 20);
  await s.read(0);
  assert.deepEqual(archived(f), ids(0, 20));
  await s.read(6);
  assert.deepEqual(archived(f), ids(0, 25));
  // The store still lists them (as if unarchived by hand): none is asked again, not even past the memory's 90 days.
  await s.read(12);
  await s.read(100 * 24 * 60);
  assert.equal(archived(f).length, 25);
  assert.match(s.logs[0] ?? "", /tidied: archived 20$/);
  assert.match(s.logs[1] ?? "", /tidied: archived 5$/);
  assert.equal(s.logs.length, 2);
  assert.deepEqual(s.warned, []);
  const memory = JSON.parse(readFileSync(join(s.root, ".braid", "t3-tidy.json"), "utf8"));
  assert.deepEqual(memory["archive:o00"], { action: "archive", at: T0.toISOString() });
});

test("signed out, nothing is archived and the board says so", async () => {
  const s = setup(store(many(1)), null);
  await s.read(0);
  assert.equal(s.warned.length, 1);
  assert.match(s.warned[0] ?? "", /signed out of T3.*archive/);
});

test("a refused thread is warned, asked again after the others, and doesn't stop the batch", async () => {
  const f: Fake = { calls: [], fail: (t) => (t === "o00" ? new M.McpError("error", "refused") : null) };
  const s = setup(store(many(21)), f);
  await s.read(0);
  assert.deepEqual(archived(f), ids(0, 20));
  assert.match(s.warned[0] ?? "", /T3 refused to archive a subagent of a deleted thread \(o00: refused\)/);
  assert.match(s.logs[0] ?? "", /tidied: archived 19$/);
  f.calls.length = 0;
  f.fail = () => null;
  await s.read(6);
  assert.deepEqual(archived(f), ["archive o20", "archive o00"]);
});

test("when T3 stops answering, the batch ends at the first failed call", async () => {
  const f: Fake = { calls: [], fail: () => new M.McpError("unreachable", "timeout") };
  const s = setup(store(many(3)), f);
  await s.read(0);
  assert.deepEqual(archived(f), ids(0, 1));
  assert.deepEqual(s.logs, []);
});

// The worker: the board's thread never reads the database.

/** A worker script in place of the real one; `workerData.store` is the store path, here a file to count its starts in. */
function workerScript(body: string): URL {
  const file = join(mkdtempSync(join(scratch, "w-")), "worker.mjs");
  writeFileSync(file, `import { appendFileSync } from "node:fs";\nimport { parentPort, workerData } from "node:worker_threads";\n${body}\n`);
  return pathToFileURL(file);
}

const HANGS = 'appendFileSync(workerData.store, "x"); setInterval(() => {}, 1000);';

test("a worker that fails: nothing to do, and no call", async () => {
  for (const [body, why] of [['throw new Error("boom");', /failed \(boom\)/], ["process.exit(0);", /stopped without an answer/]] as const) {
    const f: Fake = { calls: [] };
    const s = setup(store(many(1)), f, { worker: workerScript(body) });
    await s.read(0);
    assert.deepEqual(archived(f), []);
    assert.match(s.warned[0] ?? "", /^nothing to do for subagents of deleted threads, because /);
    assert.match(s.warned[0] ?? "", why);
  }
});

test("a worker that hangs: the step doesn't wait, and it is given up after the limit", async () => {
  const f: Fake = { calls: [] };
  const starts = join(mkdtempSync(join(scratch, "c-")), "starts");
  const s = setup(starts, f, { worker: workerScript(HANGS), limitMs: 1500 });
  await s.start(0);
  assert.deepEqual(s.warned, []); // the step is over while the read still runs
  await s.start(6);
  await s.start(12);
  assert.equal(s.work.length, 1); // no second read while one runs
  await Promise.all(s.work);
  assert.deepEqual(archived(f), []);
  assert.match(s.warned[0] ?? "", /took longer than 1.5 s/);
  assert.equal(readFileSync(starts, "utf8"), "x");
  await s.read(18); // the worker is gone: the next full read reads again
  assert.equal(readFileSync(starts, "utf8"), "xx");
});

test("the board's thread never opens the database: it doesn't even load node:sqlite", () => {
  const root = repo();
  const file = store(many(1));
  const script = `
    const [tidy, root, file] = process.argv.slice(2);
    const { tidier } = await import(tidy);
    const calls = [];
    const client = { callTool: async (name, args) => (calls.push([name, args.threadId]), name === "t3_project_list" ? { projects: [{ id: "p1", workspaceRoot: root }] } : { threads: [] }) };
    const work = [];
    const step = tidier({ mcp: () => client, log: () => {}, repos: () => new Set(), store: () => file, background: (w) => work.push(w) });
    await step({ root, good: { board: { braids: [], programmes: [] }, github: { status: { state: "ok" }, prs: new Map() } } }, new Date(), () => {});
    await Promise.all(work);
    const loaded = () => process.moduleLoadList.includes("NativeModule sqlite");
    const before = loaded();
    await import("node:sqlite");
    console.log(JSON.stringify({ archived: calls.filter((c) => c[0] === "t3_thread_organize").map((c) => c[1]), before, control: loaded() }));
  `;
  const tidy = new URL("../dist/board/tidy.js", import.meta.url).href;
  const run = join(mkdtempSync(join(scratch, "c-")), "board.mjs"); // a file: a worker inherits `-e`'s flags and fails
  writeFileSync(run, script);
  const out = execFileSync(process.execPath, [run, tidy, root, file], { encoding: "utf8" });
  assert.deepEqual(JSON.parse(out), { archived: ["o00"], before: false, control: true });
});

// The reader.

async function nothingToDo(file: string, why: RegExp): Promise<void> {
  const f: Fake = { calls: [] };
  const s = setup(file, f);
  await s.read(0);
  assert.deepEqual(archived(f), []);
  assert.equal(s.warned.length, 1);
  assert.match(s.warned[0] ?? "", /^nothing to do for subagents of deleted threads, because /);
  assert.match(s.warned[0] ?? "", why);
}

test("a missing store: nothing to do, and no file is made", async () => {
  const file = join(scratch, "none.sqlite");
  await nothingToDo(file, /there is no T3 database/);
  assert.throws(() => readFileSync(file));
});

test("a locked store: nothing to do", async () => {
  const file = store(many(1));
  const holder = new DatabaseSync(file);
  holder.exec("BEGIN EXCLUSIVE");
  try {
    await nothingToDo(file, /locked/);
  } finally {
    holder.close();
  }
});

test("a changed schema: nothing to do, naming the table or column", async () => {
  const renamed = store(many(1));
  const db = new DatabaseSync(renamed);
  db.exec("ALTER TABLE orchestration_v2_projection_threads RENAME COLUMN deleted_at TO removed_at");
  db.close();
  await nothingToDo(renamed, /has no column deleted_at/);
  const dropped = store(many(1));
  const other = new DatabaseSync(dropped);
  other.exec("DROP TABLE orchestration_v2_projection_runs");
  other.close();
  await nothingToDo(dropped, /has no table orchestration_v2_projection_runs/);
  for (const [sql, why] of [
    ["DROP TABLE orchestration_v2_projection_runtime_requests", /has no table orchestration_v2_projection_runtime_requests/],
    ["DROP TABLE orchestration_v2_projection_turn_items", /has no table orchestration_v2_projection_turn_items/],
    ["ALTER TABLE orchestration_v2_projection_turn_items RENAME COLUMN type TO kind", /has no column type/],
  ] as const) {
    const changed = store(many(1));
    const conn = new DatabaseSync(changed);
    conn.exec(sql);
    conn.close();
    await nothingToDo(changed, why);
  }
});

test("an empty, an emptied and a cut-off database, and a thread in a shape braid doesn't know: nothing is archived", async () => {
  const empty = join(mkdtempSync(join(scratch, "e-")), "statev2.sqlite");
  writeFileSync(empty, "");
  await nothingToDo(empty, /has no table/);
  const cut = store(many(400));
  truncateSync(cut, Math.floor(readFileSync(cut).length / 2));
  await nothingToDo(cut, /can't be read/);
  const change = (sql: string): string => {
    const file = store(many(1));
    const db = new DatabaseSync(file);
    db.exec(sql);
    db.close();
    return file;
  };
  await nothingToDo(change("UPDATE orchestration_v2_projection_threads SET payload_json = json_set(payload_json, '$.worktreePath', 5) WHERE thread_id = 'live-parent'"), /a thread's folder in another way than braid knows/);
  const f: Fake = { calls: [] };
  await setup(change("DELETE FROM orchestration_v2_projection_threads"), f).read(0);
  assert.deepEqual(archived(f), []);
});

test("a T3 that takes the call and never answers it: nothing is archived, and the step ends", async () => {
  const asked: string[] = [];
  const server = createServer((req) => void req.on("data", (d: Buffer) => asked.push(String(d))));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/mcp`;
    const s = setup(store(many(2)), null, { mcp: () => M.mcpClient(url, () => "token", { timeoutMs: 300 }) });
    await s.read(0);
    assert.match(s.warned[0] ?? "", /can't be read for tidying \(.*no answer within 300 ms/);
    assert.ok(asked.length > 0, "T3 was asked");
    assert.doesNotMatch(asked.join("\n"), /t3_thread_organize/);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("the store is read-only: only a SELECT runs, and even one that writes fails", () => {
  const file = store(many(1));
  const bytes = readFileSync(file);
  for (const sql of ["DELETE FROM orchestration_v2_projection_threads", "PRAGMA user_version = 7", "UPDATE orchestration_v2_projection_threads SET archived_at = 'x'"]) {
    assert.match(S.readT3Store(file, {}, (select: any) => select(sql)).unavailable, /only SELECT/);
  }
  assert.deepEqual(readFileSync(file), bytes);
  assert.equal(S.t3StorePath({ T3CODE_HOME: "/h" }), join("/h", "userdata", "statev2.sqlite"));
  assert.equal(S.t3StorePath({ BRAID_T3_DB: "/db", T3CODE_HOME: "/h" }), "/db");
});
