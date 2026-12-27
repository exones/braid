import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// Calls from T3, Codex and Cursor (0132/C): per-call Codex session files, per-turn T3 totals for every provider, no call
// counted twice, and a T3 database that changed is skipped with a reason. Real ~/.codex, ~/.claude and T3 are never read.
const { traceCommand } = (await load("../../dist/commands/trace.js")) as {
  traceCommand: (args: string[], deps?: object) => Promise<{ stdout: string; stderr: string; code: number }>;
};

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-src-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
process.env.CODEX_HOME = join(scratch, "no-codex");
process.env.BRAID_T3_DB = join(scratch, "no-t3.sqlite");

const NOW = new Date("2026-12-04T12:00:00.000Z");
const ON_AT = new Date("2026-12-04T11:00:00.000Z");
const iso = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();
let n = 0;
function place() {
  const base = join(scratch, `p${++n}`);
  const p = { base, home: join(base, "home"), config: join(base, "claude"), codex: join(base, "codex"), t3: join(base, "t3.sqlite"), db: join(base, "home", "trace.sqlite") };
  mkdirSync(p.home, { recursive: true });
  mkdirSync(p.config, { recursive: true });
  return p;
}
const deps = (p: ReturnType<typeof place>) => ({ home: p.home, configDir: p.config, codexHome: p.codex, t3Path: p.t3, now: NOW, caches: join(p.base, "no-caches") });
const query = (file: string, sql: string) => {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare(sql).all() as Record<string, any>[];
  } finally {
    db.close();
  }
};

// --- Codex fixture: a session meta, a turn context, token_count events (one repeated), a bad line.
const tc = (minutesAgo: number, total: number, last: { in: number; cached: number; out: number; reasoning?: number }) => ({
  timestamp: iso(minutesAgo),
  type: "event_msg",
  payload: {
    type: "token_count",
    info: {
      total_token_usage: { total_tokens: total },
      last_token_usage: { input_tokens: last.in, cached_input_tokens: last.cached, cache_write_input_tokens: 0, output_tokens: last.out, reasoning_output_tokens: last.reasoning ?? 0, total_tokens: last.in + last.out },
    },
  },
});
const SESSION = "01a23906-e5a9-79a3-8d81-4b256bacc6ed";
function codexFile(p: ReturnType<typeof place>, session = SESSION, extra: object[] = []) {
  const file = join(p.codex, "sessions", "2026", "12", "04", `rollout-2026-12-04T10-00-00-${session}.jsonl`);
  mkdirSync(join(file, ".."), { recursive: true });
  const rows = [
    { timestamp: iso(100), type: "session_meta", payload: { id: session, cwd: "C:\\Users\\jdoe-fixture\\work\\proj" } },
    { timestamp: iso(99), type: "turn_context", payload: { model: "gpt-6.2-sol" } },
    { timestamp: iso(98), type: "event_msg", payload: { type: "token_count", info: null } },
    tc(97, 1100, { in: 1000, cached: 400, out: 100, reasoning: 30 }),
    tc(97, 1100, { in: 1000, cached: 400, out: 100, reasoning: 30 }),
    tc(90, 3400, { in: 2000, cached: 1500, out: 300 }),
    ...extra,
  ];
  writeFileSync(file, `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`);
  appendFileSync(file, "{not json\n");
  return file;
}

// --- T3 fixture: the tables as T3 names them; each turn has its provider thread (driver, native id, app thread).
function t3db(file: string, opts: { turnsColumns?: string } = {}) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE orchestration_v2_projection_provider_turns (turn_id TEXT PRIMARY KEY, ${opts.turnsColumns ?? "payload_json TEXT"})`);
  db.exec("CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT PRIMARY KEY, payload_json TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, payload_json TEXT)");
  return db;
}
function t3turn(db: DatabaseSync, o: { id: string; driver: string; native: string; app: string; title: string; minutesAgo: number; model?: string; total: { input: number; cached: number; creation?: number; out: number; reasoning?: number } }) {
  const thread = `provider-thread:${o.driver}:${o.native}`;
  db.prepare("INSERT OR IGNORE INTO orchestration_v2_projection_provider_threads (thread_id, payload_json) VALUES (?, ?)").run(
    thread,
    JSON.stringify({ id: thread, driver: o.driver, providerInstanceId: o.driver, appThreadId: o.app, nativeThreadRef: { driver: o.driver, nativeId: o.native } }),
  );
  db.prepare("INSERT OR IGNORE INTO orchestration_v2_projection_threads (thread_id, payload_json) VALUES (?, ?)").run(o.app, JSON.stringify({ id: o.app, projectId: "proj-1", title: o.title, modelSelection: { model: o.model ?? "grok-4.6" } }));
  db.prepare("INSERT INTO orchestration_v2_projection_provider_turns (turn_id, payload_json) VALUES (?, ?)").run(
    o.id,
    JSON.stringify({
      id: o.id,
      providerThreadId: thread,
      startedAt: iso(o.minutesAgo + 5),
      completedAt: iso(o.minutesAgo),
      tokenUsage: { usedTokens: 777, updatedAt: iso(o.minutesAgo) },
      turnTokenUsage: { usageStatus: "complete", inputTokens: o.total.input, cachedInputTokens: o.total.cached, cacheCreationTokens: o.total.creation ?? 0, outputTokens: o.total.out, reasoningTokens: o.total.reasoning ?? 0 },
    }),
  );
}

const claudeCall = (session: string, id: string, minutesAgo: number) => ({
  type: "assistant",
  timestamp: iso(minutesAgo),
  message: { id, model: "claude-opus-5-5", usage: { input_tokens: 10, cache_read_input_tokens: 90, cache_creation_input_tokens: 0, output_tokens: 20 } },
  sessionId: session,
});

test("Codex: one row per call with known totals, repeated events and bad lines skipped, a rerun and an append add only the new call", async () => {
  const p = place();
  const file = codexFile(p);
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  const first = await traceCommand(["collect"], deps(p));
  assert.match(first.stdout, /Collected Codex: 2 calls added/);
  const rows = query(p.db, "SELECT source, granularity, session, model, input, cache_read, output, reasoning, context, backfilled FROM calls WHERE source = 'codex' ORDER BY at");
  assert.deepEqual(
    rows.map((r) => ({ ...r })),
    [
      { source: "codex", granularity: "call", session: SESSION, model: "gpt-6.2-sol", input: 600, cache_read: 400, output: 100, reasoning: 30, context: 1000, backfilled: 1 },
      { source: "codex", granularity: "call", session: SESSION, model: "gpt-6.2-sol", input: 500, cache_read: 1500, output: 300, reasoning: 0, context: 2000, backfilled: 1 },
    ],
  );
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 2);
  // The privacy rule: the working directory is kept as a hash, never as a path.
  assert.doesNotMatch(JSON.stringify(query(p.db, "SELECT project FROM calls")), /jdoe|Users/);
  assert.match((await traceCommand(["collect"], deps(p))).stdout, /Collected Codex: 0 calls added/);
  // A repeated total (no new call) is still ignored after the offset moved; a new total is one more call.
  appendFileSync(file, `${JSON.stringify(tc(1, 3400, { in: 2000, cached: 1500, out: 300 }))}\n${JSON.stringify(tc(1, 4000, { in: 500, cached: 0, out: 100 }))}\n`);
  assert.match((await traceCommand(["collect"], deps(p))).stdout, /Collected Codex: 1 calls added/);
  assert.equal(query(p.db, "SELECT SUM(output) AS o FROM calls WHERE source = 'codex'")[0]?.o, 500);
});

test("T3: Codex, Cursor and Claude turns land per turn with their totals; a running turn is updated; Cursor needs no files of its own", async () => {
  const p = place();
  const db = t3db(p.t3);
  t3turn(db, { id: "turn-c1", driver: "cursor", native: "agent-1", app: "thread:app-cursor", title: "💻 proj 0001/B worker: T", minutesAgo: 30, model: "grok-4.7", total: { input: 5000, cached: 4000, out: 200, reasoning: 50 } });
  t3turn(db, { id: "turn-x1", driver: "codex", native: "01a2-only-in-t3", app: "thread:app-codex", title: "A codex thread", minutesAgo: 20, model: "gpt-6.1-sol", total: { input: 3000, cached: 1000, creation: 200, out: 80 } });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  const first = await traceCommand(["collect"], deps(p));
  assert.match(first.stdout, /Collected T3: 2 turns added/);
  const rows = query(p.db, "SELECT id, source, granularity, session, model, input, cache_read, cache_write_5m, output, reasoning, context FROM calls ORDER BY id");
  assert.deepEqual(
    rows.map((r) => ({ ...r })),
    [
      { id: "t3:turn-c1", source: "t3", granularity: "turn", session: "agent-1", model: "grok-4.7", input: 1000, cache_read: 4000, cache_write_5m: 0, output: 200, reasoning: 50, context: 777 },
      { id: "t3:turn-x1", source: "t3", granularity: "turn", session: "01a2-only-in-t3", model: "gpt-6.1-sol", input: 1800, cache_read: 1000, cache_write_5m: 200, output: 80, reasoning: 0, context: 777 },
    ],
  );
  // The turn's total grows: the same row is updated, not added again.
  const again = new DatabaseSync(p.t3);
  again.prepare("UPDATE orchestration_v2_projection_provider_turns SET payload_json = replace(payload_json, '\"outputTokens\":200', '\"outputTokens\":260') WHERE turn_id = 'turn-c1'").run();
  again.close();
  assert.match((await traceCommand(["collect"], deps(p))).stdout, /Collected T3: 0 turns added, 1 updated/);
  assert.equal(query(p.db, "SELECT output FROM calls WHERE id = 't3:turn-c1'")[0]?.output, 260);
  const status = (await traceCommand(["status"], deps(p))).stdout;
  assert.match(status, /Sources: t3 2 per turn/);
  assert.match(status, /T3 database[^\n]*: read\./);
});

test("no call counts twice: a Claude thread in the transcripts and T3 is counted from the transcripts; T3 rows stored first are removed", async () => {
  const p = place();
  const db = t3db(p.t3);
  t3turn(db, { id: "turn-cl", driver: "claudeAgent", native: "sess-both", app: "thread:app-claude", title: "💻 proj 0001/B worker: T", minutesAgo: 30, model: "claude-opus-5-5", total: { input: 400, cached: 300, out: 60 } });
  t3turn(db, { id: "turn-other", driver: "claudeAgent", native: "sess-t3-only", app: "thread:app-claude2", title: "No transcripts", minutesAgo: 25, model: "claude-opus-5-5", total: { input: 100, cached: 0, out: 10 } });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  // T3 alone: both turns are stored.
  await traceCommand(["collect"], deps(p));
  assert.deepEqual(query(p.db, "SELECT id FROM calls ORDER BY id").map((r) => r.id), ["t3:turn-cl", "t3:turn-other"]);
  // The transcript of one session arrives: its T3 turn goes, the other stays.
  const file = join(p.config, "projects", "C--proj", "sess-both.jsonl");
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, `${[claudeCall("sess-both", "m1", 31), claudeCall("sess-both", "m2", 29)].map((r) => JSON.stringify(r)).join("\n")}\n`);
  const out = (await traceCommand(["collect"], deps(p))).stdout;
  assert.match(out, /Collected T3: 0 turns added, 0 updated, 1 already counted/);
  assert.deepEqual(query(p.db, "SELECT id, source FROM calls ORDER BY id").map((r) => `${r.id} ${r.source}`), ["claude:m1 claude", "claude:m2 claude", "t3:turn-other t3"]);
  // And a fresh database sees the same: T3 is read after the transcripts.
  const q = place();
  mkdirSync(join(q.config, "projects", "C--proj"), { recursive: true });
  writeFileSync(join(q.config, "projects", "C--proj", "sess-both.jsonl"), `${JSON.stringify(claudeCall("sess-both", "m1", 31))}\n`);
  writeFileSync(q.t3, "");
  rmSync(q.t3);
  const db2 = t3db(q.t3);
  t3turn(db2, { id: "turn-cl", driver: "claudeAgent", native: "sess-both", app: "thread:app-claude", title: "x", minutesAgo: 30, total: { input: 400, cached: 300, out: 60 } });
  db2.close();
  await traceCommand(["on"], { ...deps(q), now: ON_AT });
  await traceCommand(["collect"], deps(q));
  assert.deepEqual(query(q.db, "SELECT id FROM calls").map((r) => r.id), ["claude:m1"]);
});

test("no call counts twice: a Codex session in its file and in T3 is counted from the file, with the same totals; the thread is T3's", async () => {
  const p = place();
  codexFile(p);
  const db = t3db(p.t3);
  // T3's total for the thread: the sum of the file's two calls (1000 + 2000 input, 400 + 1500 cached, 100 + 300 output).
  t3turn(db, { id: "turn-cx", driver: "codex", native: SESSION, app: "thread:app-codex", title: "💻 proj 0001/B worker: T", minutesAgo: 10, model: "gpt-6.2-sol", total: { input: 3000, cached: 1900, out: 400, reasoning: 30 } });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  const out = (await traceCommand(["collect"], deps(p))).stdout;
  assert.match(out, /Collected T3: 0 turns added, 0 updated, 1 already counted/);
  const t = query(p.db, "SELECT SUM(input + cache_read) AS prompt, SUM(output) AS out, COUNT(*) AS n, COUNT(DISTINCT thread) AS threads, MIN(thread) AS thread FROM calls")[0];
  assert.deepEqual({ ...t }, { prompt: 3000, out: 400, n: 2, threads: 1, thread: "t3:thread:app-codex" });
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM threads WHERE thread = 'codex:" + SESSION + "'")[0]?.n, 0);
});

test("a changed or missing T3 table skips the source with a reason and the collect succeeds", async () => {
  const p = place();
  codexFile(p);
  const db = t3db(p.t3, { turnsColumns: "other_json TEXT" });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  const out = await traceCommand(["collect"], deps(p));
  assert.equal(out.code, 0);
  assert.match(out.stdout, /Collected Codex: 2 calls added/);
  assert.match(out.stdout, /Skipped T3: table orchestration_v2_projection_provider_turns has no payload_json column\./);
  assert.match((await traceCommand(["status"], deps(p))).stdout, /T3 database[^\n]*: skipped: table orchestration_v2_projection_provider_turns has no payload_json column\./);
  // A missing file, and a missing table, the same.
  assert.match((await traceCommand(["collect"], { ...deps(p), t3Path: join(p.base, "none.sqlite") })).stdout, /Skipped T3: database file not found\./);
  const empty = new DatabaseSync(join(p.base, "empty.sqlite"));
  empty.close();
  assert.match((await traceCommand(["collect"], { ...deps(p), t3Path: join(p.base, "empty.sqlite") })).stdout, /Skipped T3: table orchestration_v2_projection_provider_turns is missing\./);
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls WHERE source = 'codex'")[0]?.n, 2);
});

test("no call counts twice when T3 can't be read: T3 rows stored first are removed once a finer source arrives", async () => {
  const p = place();
  const db = t3db(p.t3);
  t3turn(db, { id: "turn-cx", driver: "codex", native: SESSION, app: "thread:app-codex", title: "A codex thread", minutesAgo: 10, model: "gpt-6.2-sol", total: { input: 3000, cached: 1900, out: 400 } });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  await traceCommand(["collect"], deps(p));
  assert.deepEqual(query(p.db, "SELECT id, source FROM calls").map((r) => `${r.id} ${r.source}`), ["t3:turn-cx t3"]);
  // T3 breaks and the session's file appears: the T3 row goes although T3 is skipped.
  codexFile(p);
  const out = (await traceCommand(["collect"], { ...deps(p), t3Path: join(p.base, "gone.sqlite") })).stdout;
  assert.match(out, /Skipped T3: database file not found\./);
  assert.deepEqual(new Set(query(p.db, "SELECT source FROM calls").map((r) => r.source)), new Set(["codex"]));
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 2);
});

/** Every text value in every table that contains `needle`, as `table.column`. */
function holding(file: string, needle: string): string[] {
  const found: string[] = [];
  for (const t of query(file, "SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name as string)) {
    for (const row of query(file, `SELECT * FROM ${t}`)) {
      for (const [col, v] of Object.entries(row)) {
        if (typeof v === "string" && v.toLowerCase().includes(needle.toLowerCase())) {
          found.push(`${t}.${col}`);
        }
      }
    }
  }
  return [...new Set(found)];
}

test("privacy and counts: Codex and T3 store no path or user name, a skip reason holds no path, bad lines are counted once", async () => {
  const p = place();
  codexFile(p);
  const db = t3db(p.t3, { turnsColumns: "other_json TEXT" });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  await traceCommand(["collect"], deps(p));
  appendFileSync(join(p.codex, "sessions", "2026", "12", "04", `rollout-2026-12-04T10-00-00-${SESSION}.jsonl`), `${JSON.stringify(tc(1, 9000, { in: 100, cached: 0, out: 1 }))}\n`);
  await traceCommand(["collect"], deps(p));
  // One bad line in the file, read twice (the second read starts after it): counted once.
  assert.equal(query(p.db, "SELECT value FROM meta WHERE key = 'skipped_lines'")[0]?.value, "1");
  for (const needle of ["jdoe-fixture", "Users", p.base, scratch, tmpdir()]) {
    assert.deepEqual(holding(p.db, needle), [], needle);
  }
  const { cleanReason } = (await load("../../dist/trace/collect-t3.js")) as { cleanReason: (s: string) => string };
  assert.doesNotMatch(cleanReason("unable to open C:\\Users\\jdoe-fixture\\t3.sqlite or /home/jdoe/t3.sqlite"), /jdoe|Users|home/);
  // The known bad case: a path written into meta is found.
  const bad = new DatabaseSync(p.db);
  bad.prepare("UPDATE meta SET value = ? WHERE key = 't3_status'").run(`skipped: ${p.base}`);
  bad.close();
  assert.deepEqual(holding(p.db, p.base), ["meta.value"]);
});

test("T3: turns go to the latest seen of the launched rows with their title, and a session stays with the row that got it", async () => {
  const p = place();
  const db = t3db(p.t3);
  t3turn(db, { id: "turn-1", driver: "cursor", native: "agent-1", app: "thread:app-1", title: "Review it", minutesAgo: 30, total: { input: 10, cached: 0, out: 1 } });
  // A later turn of another T3 thread that shares the session, with no title to match: the row that took the session gets it.
  t3turn(db, { id: "turn-2", driver: "codex", native: "agent-1", app: "thread:app-2", title: "Untitled", minutesAgo: 10, total: { input: 20, cached: 0, out: 2 } });
  db.close();
  await traceCommand(["on"], { ...deps(p), now: ON_AT });
  const trace = new DatabaseSync(p.db);
  const row = trace.prepare("INSERT INTO threads (thread, sessions, role, tied, title, first_seen, last_seen) VALUES (?, '', 'reviewer', 'launch', 'Review it', 0, ?)");
  row.run("mcp:older", 1);
  row.run("mcp:newer", 2);
  trace.close();
  await traceCommand(["collect"], deps(p));
  assert.deepEqual(
    query(p.db, "SELECT id, thread FROM calls ORDER BY id").map((r) => ({ ...r })),
    [
      { id: "t3:turn-1", thread: "mcp:newer" },
      { id: "t3:turn-2", thread: "mcp:newer" },
    ],
  );
});
