// 0088/E: the board archives the settled subagents of deleted threads. The select on a synthetic T3 store (each thread breaks one
// condition), the step with a fake MCP client (batches, once per thread, refusals, signed out), and the read-only reader: a
// missing, locked or changed store gives a reason and no call. A temporary repository's `.braid/`.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { load } from "./support/done-fixtures.ts";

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

interface Thread {
  id: string;
  project?: string;
  parent?: string | null;
  rel?: string | null;
  settled?: string | null;
  pinned?: string | null;
  archived?: boolean;
  deleted?: boolean;
  run?: string;
  /** The status of a question or approval it asked. */
  request?: string;
  /** The status of a command it ran. */
  command?: string;
}

/** A settled subagent of the deleted thread `gone`: the one thing the board archives. */
const orphan = (id: string, over: Partial<Thread> = {}): Thread => ({ id, parent: "gone", rel: "subagent", settled: "settled", ...over });
const PARENTS: Thread[] = [{ id: "gone", deleted: true }, { id: "live-parent" }, { id: "archived-parent", archived: true }];

function store(threads: Thread[], file = join(mkdtempSync(join(scratch, "s-")), "statev2.sqlite")): string {
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, project_id TEXT, created_at TEXT, archived_at TEXT, deleted_at TEXT, payload_json TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT, status TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_runtime_requests (runtime_request_id TEXT PRIMARY KEY, thread_id TEXT, status TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_turn_items (turn_item_id TEXT PRIMARY KEY, thread_id TEXT, type TEXT, status TEXT)");
  const ask = db.prepare("INSERT INTO orchestration_v2_projection_runtime_requests VALUES (?, ?, ?)");
  const item = db.prepare("INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?)");
  const add = db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, ?, ?, ?)");
  const run = db.prepare("INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?)");
  let n = 0;
  for (const t of [...PARENTS, ...threads]) {
    const payload = { lineage: { parentThreadId: t.parent ?? null, relationshipToParent: t.rel ?? null }, settledOverride: t.settled ?? null, pinnedAt: t.pinned ?? null };
    add.run(t.id, t.project ?? "p1", at(n++).toISOString(), t.archived === true ? T0.toISOString() : null, t.deleted === true ? T0.toISOString() : null, JSON.stringify(payload));
    run.run(`run-${t.id}`, t.id, t.run ?? "completed");
    ask.run(`ask-${t.id}`, t.id, t.request ?? "resolved");
    item.run(`cmd-${t.id}`, t.id, "command_execution", t.command ?? "completed");
  }
  db.close();
  return file;
}

const found = (threads: Thread[]): string[] => O.orphanSubagents(store(threads), "p1").value;

test("a settled, unarchived subagent whose parent is deleted is found, oldest first", () => {
  assert.deepEqual(found([orphan("b"), orphan("a")]), ["b", "a"]);
});

test("an answered question and a finished command don't hold a subagent back", () => {
  assert.deepEqual(found([orphan("a", { request: "cancelled", command: "failed" })]), ["a"]);
});

const NEVER: [string, Thread][] = [
  ["a top-level thread", { id: "x", settled: "settled" }],
  ["a fork of a deleted thread, which is no subagent", orphan("x", { rel: "fork" })],
  ["a subagent with a live parent", orphan("x", { parent: "live-parent" })],
  ["a subagent with an archived parent, which exists", orphan("x", { parent: "archived-parent" })],
  ["a subagent whose parent has no row: nothing says it was deleted", orphan("x", { parent: "never-heard-of" })],
  ["a subagent that isn't settled", orphan("x", { settled: null })],
  ["a subagent unsettled by hand", orphan("x", { settled: "active" })],
  ["an archived one", orphan("x", { archived: true })],
  ["a deleted one", orphan("x", { deleted: true })],
  ["a pinned one", orphan("x", { pinned: T0.toISOString() })],
  ["another project's", orphan("x", { project: "p2" })],
  ["one with an open question or approval", orphan("x", { request: "pending" })],
  ...["pending", "running", "waiting"].map((status): [string, Thread] => [`one with a background command still ${status}`, orphan("x", { command: status })]),
  ...["queued", "preparing", "starting", "running", "waiting"].map((status): [string, Thread] => [`one with a ${status} run`, orphan("x", { run: status })]),
];
for (const [name, thread] of NEVER) {
  test(`never ${name}`, () => {
    assert.deepEqual(found([thread]), []);
  });
}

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

const good: any = { board: { braids: [], programmes: [] } };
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
    await step({ root, good: { board: { braids: [], programmes: [] } } }, new Date(), () => {});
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
