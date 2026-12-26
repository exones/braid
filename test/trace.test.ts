import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { load, ok, repo } from "./support/start-fixtures.ts";

// Tracing (0132/A): the setting, the database, the Claude Code collector and the thread ties. Every test uses its own
// braid home and Claude config folder under a temporary folder; the real ~/.braid and ~/.claude are never read.
const { traceCommand } = (await load("../../dist/commands/trace.js")) as {
  traceCommand: (args: string[], deps?: object) => Promise<{ stdout: string; stderr: string; code: number }>;
};
const { titleCommand } = (await load("../../dist/commands/braids.js")) as { titleCommand: (root: string, args: string[], home?: string) => string };
const { launchCommand } = (await load("../../dist/commands/launch.js")) as {
  launchCommand: (root: string, args: string[], opts?: object) => Promise<{ stdout: string; stderr: string; code: number }>;
};
const { traceTicker } = (await load("../../dist/trace/ticker.js")) as { traceTicker: (opts: object) => () => void };
const { ALLOWED_COLUMNS, SCHEMA_VERSION, openTrace } = (await load("../../dist/trace/db.js")) as { ALLOWED_COLUMNS: Record<string, string[]>; SCHEMA_VERSION: number; openTrace: (path: string) => DatabaseSync };
const { collectClaude } = (await load("../../dist/trace/collect.js")) as { collectClaude: (db: DatabaseSync, config: object, opts?: object) => Promise<{ added: number }> };
const { readTrace } = (await load("../../dist/trace/config.js")) as { readTrace: (home: string) => object };
const { recordThread } = (await load("../../dist/trace/record.js")) as { recordThread: (row: () => object, home: string) => void };

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
// The Codex and T3 collectors read the real ~/.codex and T3 database unless told otherwise: these tests point them at nothing (also for the CLI processes they spawn).
process.env.CODEX_HOME = join(scratch, "no-codex");
process.env.BRAID_T3_DB = join(scratch, "no-t3.sqlite");

let n = 0;
const USER = "jdoe-fixture";
/** Claude Code names a project folder after its working directory: the user name is in it. */
const PROJ = `C--Users-${USER}-work-proj`;
/** A fresh braid home and Claude config folder. */
function place() {
  const base = join(scratch, `p${++n}`);
  const home = join(base, "braid-home");
  // A fake user name in the path, as Claude Code's own folder and project folder names carry the real one.
  const config = join(base, "Users", USER, ".claude");
  mkdirSync(home, { recursive: true });
  mkdirSync(config, { recursive: true });
  return { base, home, config, db: join(home, "trace.sqlite") };
}

const NOW = new Date("2026-12-04T12:00:00.000Z");
const ON_AT = new Date("2026-12-04T11:00:00.000Z");
const iso = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();

const call = (id: string, minutesAgo: number, u: { input?: number; read?: number; w5?: number; w1?: number; out?: number; think?: number; split?: boolean }) => ({
  type: "assistant",
  timestamp: iso(minutesAgo),
  message: {
    id,
    model: "claude-opus-5-5",
    usage: {
      input_tokens: u.input ?? 0,
      cache_read_input_tokens: u.read ?? 0,
      cache_creation_input_tokens: (u.w5 ?? 0) + (u.w1 ?? 0),
      ...(u.split === false ? {} : { cache_creation: { ephemeral_5m_input_tokens: u.w5 ?? 0, ephemeral_1h_input_tokens: u.w1 ?? 0 } }),
      output_tokens: u.out ?? 0,
      output_tokens_details: { thinking_tokens: u.think ?? 0 },
    },
  },
});
const user = (text: string) => ({ type: "user", timestamp: iso(500), message: { role: "user", content: [{ type: "text", text }] } });
const titled = (title: string) => ({ type: "custom-title", customTitle: title, sessionId: "x" });
const lines = (rows: object[]) => `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`;
const put = (file: string, rows: object[]) => {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, lines(rows));
};

/** The fixture: a worker session (title from T3, 5 m and 1 h writes, thinking, a compaction, a line streamed twice, a bad line), its subagent, and a PM session with no title. */
function fixture(config: string) {
  const proj = join(config, "projects", PROJ);
  const worker = join(proj, "sess-w.jsonl");
  put(worker, [
    user("You are the braid worker for 0001/B. Use the braid-worker skill."),
    titled("💻 proj 0001/B worker: T 0001/B"),
    call("m1", 120, { input: 10, w1: 5000, out: 100 }),
    call("m1", 120, { input: 10, w1: 5000, out: 300, think: 50 }),
    call("m2", 90, { input: 3, read: 5000, w5: 200, out: 40 }),
    { type: "system", subtype: "compact_boundary", timestamp: iso(60) },
    call("m3", 30, { input: 7, w5: 1200, w1: 800, out: 20 }),
  ]);
  appendFileSync(worker, "{not json\n");
  put(join(proj, "sess-w", "subagents", "agent-a1.jsonl"), [call("s1", 100, { input: 50, read: 100, w5: 10, out: 5 }), call("s2", 95, { input: 5, read: 160, out: 1, split: false, w5: 4 })]);
  put(join(proj, "sess-pm.jsonl"), [user("Programme manager for this project, braid-pm skill"), call("p1", 20, { input: 1, read: 9000, out: 7 })]);
  return { proj, worker };
}
/** The fixture's expected calls: id, input, read, 5 m, 1 h, output, reasoning. */
const EXPECTED = [
  ["claude:m1", 10, 0, 0, 5000, 300, 50],
  ["claude:m2", 3, 5000, 200, 0, 40, 0],
  ["claude:m3", 7, 0, 1200, 800, 20, 0],
  ["claude:p1", 1, 9000, 0, 0, 7, 0],
  ["claude:s1", 50, 100, 10, 0, 5, 0],
  ["claude:s2", 5, 160, 4, 0, 1, 0],
];

const deps = (p: ReturnType<typeof place>, at: Date = NOW) => ({ home: p.home, configDir: p.config, now: at, caches: join(p.base, "no-caches") });
const query = (file: string, sql: string, ...args: unknown[]) => {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare(sql).all(...(args as [])) as Record<string, any>[];
  } finally {
    db.close();
  }
};
const callRows = (file: string) => query(file, "SELECT id, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning FROM calls ORDER BY id").map((r) => Object.values(r));

/** The start fixture's repository with a BRAID.md that has models. */
function project() {
  const r = repo();
  writeFileSync(join(r.root, "BRAID.md"), ["---", "main: main", "ci: none", "models:", "  worker: claude_ok / claude-sonnet-5-5 / effort=medium", "  reviewer: cursor / grok-4.6 / effort=high, fastMode=false", "---", ""].join("\n"));
  return r;
}
const t3 = () => Promise.resolve(ok({ thread: { branch: null, worktreePath: null, pendingRequestCount: 0 } }));

test("with tracing off (no trace.json, or off) launch --child, title, a board tick and collect open or create no database", async () => {
  const p = place();
  fixture(p.config);
  const { root } = project();
  let started = 0;
  const tick = traceTicker({ home: p.home, start: () => (started += 1) });
  for (const setting of ["none", "off"]) {
    if (setting === "off") {
      await traceCommand(["on", "--path", join(p.base, "off.sqlite")], deps(p));
      rmSync(join(p.base, "off.sqlite"));
      await traceCommand(["off"], deps(p));
    }
    await launchCommand(root, ["0001/B", "--role", "worker", "--child", `mcp:child:w-${setting}`], { t3, traceHome: p.home });
    assert.match(titleCommand(root, ["0001/B", "--role", "worker", "--thread", "t-1"], p.home), /0001\/B worker: T 0001\/B\n$/);
    tick();
    const out = await traceCommand(["collect"], deps(p));
    assert.match(out.stderr, /Tracing is off/);
    assert.equal(started, 0);
    assert.ok(!existsSync(p.db), "the default database was created");
    assert.ok(!existsSync(join(p.base, "off.sqlite")), "the configured database was created");
  }
});

test("on, then collect: every call once with each token kind as in the transcript; backfill marked; a second collect adds none", async () => {
  const p = place();
  fixture(p.config);
  const on = await traceCommand(["on"], deps(p, ON_AT));
  assert.match(on.stdout, /Tracing: on/);
  const first = await traceCommand(["collect"], deps(p));
  assert.match(first.stdout, /3 files read, 6 calls added, 0 updated, 1 lines skipped/);
  assert.deepEqual(callRows(p.db), EXPECTED);
  // Tracing was turned on 60 minutes before NOW: the calls before it are backfilled.
  assert.deepEqual(query(p.db, "SELECT id FROM calls WHERE backfilled = 1 ORDER BY id").map((r) => r.id), ["claude:m1", "claude:m2", "claude:s1", "claude:s2"]);
  // Context and gaps, per session and agent.
  const m3 = query(p.db, "SELECT context, gap_ms, session, agent FROM calls WHERE id = 'claude:m3'")[0];
  assert.deepEqual({ ...m3 }, { context: 2007, gap_ms: 60 * 60_000, session: "sess-w", agent: null });
  assert.equal(query(p.db, "SELECT gap_ms FROM calls WHERE id = 'claude:s2'")[0]?.gap_ms, 5 * 60_000);
  const again = await traceCommand(["collect"], deps(p));
  assert.match(again.stdout, /0 files read, 0 calls added/);
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 6);
  const status = (await traceCommand(["status"], deps(p))).stdout;
  assert.match(status, /Rows: meta \d+, threads 2, calls 6, events 1, messages 0, limits 0, prices 11, cursors 3, pace_decisions 0\./);
  assert.match(status, /Backfilled: 4 calls, 2026-12-04T10:00:00Z to 2026-12-04T10:30:00Z\./);
  assert.match(status, /Lines skipped \(not JSON\): 1\./);
});

test("a file that grows, a line cut mid-write, a shrunk and a rewritten file: no call lost or counted twice", async () => {
  const p = place();
  const { worker } = fixture(p.config);
  await traceCommand(["on"], deps(p, ON_AT));
  // Half a line at the end: left for the next run.
  appendFileSync(worker, JSON.stringify(call("m4", 10, { input: 1, out: 1 })).slice(0, 40));
  await traceCommand(["collect"], deps(p));
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 6);
  appendFileSync(worker, `${JSON.stringify(call("m4", 10, { input: 1, out: 1 })).slice(40)}\n`);
  await traceCommand(["collect"], deps(p));
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 7);
  // Rewritten after a compaction, shorter: read again from the start, the message ids keep the count.
  put(worker, [titled("💻 proj 0001/B worker: T 0001/B"), call("m3", 30, { input: 7, w5: 1200, w1: 800, out: 20 }), call("m5", 5, { input: 2, out: 2 })]);
  const out = await traceCommand(["collect"], deps(p));
  assert.match(out.stdout, /1 files read, 1 calls added/);
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 8);
});

test("a collect killed between files, run again, ends with exactly the fixture's calls", async () => {
  const p = place();
  fixture(p.config);
  await traceCommand(["on"], deps(p, ON_AT));
  const config = readTrace(p.home);
  const db = openTrace(p.db);
  let files = 0;
  await assert.rejects(
    collectClaude(db, config, {
      configDir: p.config,
      now: NOW,
      afterFile: () => {
        files += 1;
        if (files === 2) {
          throw new Error("killed");
        }
      },
    }),
    /killed/,
  );
  db.close();
  const partial = query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n;
  assert.ok(partial > 0 && partial < 6, `partial ${partial}`);
  await traceCommand(["collect"], deps(p));
  assert.deepEqual(callRows(p.db), EXPECTED);
});

test("two writers at once: a collect in its own process and launches tying threads lose or double nothing", async () => {
  const p = place();
  fixture(p.config);
  // More sessions, so the collect runs long enough to overlap.
  for (let i = 0; i < 40; i += 1) {
    put(join(p.config, "projects", `C--Users-${USER}-other`, `s${i}.jsonl`), Array.from({ length: 50 }, (_, j) => call(`x${i}-${j}`, 200 - j, { input: 1, read: 10, out: 1 })));
  }
  await traceCommand(["on"], deps(p, ON_AT));
  const { root } = project();
  const env = { ...process.env, HOME: p.base, USERPROFILE: p.base, CLAUDE_CONFIG_DIR: p.config };
  // The child reads ~/.braid: point it at this place's home.
  mkdirSync(join(p.base, ".braid"), { recursive: true });
  writeFileSync(join(p.base, ".braid", "trace.json"), readFileSync(join(p.home, "trace.json")));
  const child = spawn(process.execPath, [cli, "trace", "collect"], { env, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  let exited = false;
  const done = new Promise<number | null>((r) => child.on("exit", (code) => ((exited = true), r(code))));
  // The write `braid launch --child` makes, again and again for as long as the collect runs, then one real launch.
  let writes = 1;
  while (!exited) {
    recordThread(() => ({ thread: `mcp:child:w${writes}`, role: "worker", tied: "launch", at: NOW.getTime() }), p.home);
    writes += 1;
    await new Promise((r) => setTimeout(r, 2));
  }
  await launchCommand(root, ["0001/B", "--role", "worker", "--child", "mcp:child:w0"], { t3, traceHome: p.home });
  assert.equal(await done, 0, out);
  assert.match(out, /calls added/);
  assert.ok(writes > 5, `only ${writes} writes overlapped the collect`);
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 6 + 40 * 50);
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM threads WHERE tied = 'launch'")[0]?.n, writes);
  assert.ok(!existsSync(join(p.home, "trace-failures.json")), "a writer failed");
});

test("launch --child and title --role tie a thread; a session with no launch is inferred from its title or first message", async () => {
  const p = place();
  fixture(p.config);
  await traceCommand(["on"], deps(p, ON_AT));
  const { root } = project();
  await launchCommand(root, ["0001/B", "--role", "worker", "--child", "mcp:child:w1"], { t3, traceHome: p.home });
  titleCommand(root, ["0001", "--role", "coordinator", "--thread", "coord-1"], p.home);
  const rows = query(p.db, "SELECT thread, project, braid, strand, role, provider, model, settings, title, tied FROM threads ORDER BY thread");
  const repoName = rows[0]?.project as string;
  assert.deepEqual(
    rows.map((r) => ({ ...r })),
    [
      { thread: "coord-1", project: repoName, braid: "0001", strand: null, role: "coordinator", provider: null, model: null, settings: null, title: `🧠 ${repoName} 0001 coordinator: T 0001`, tied: "title" },
      { thread: "mcp:child:w1", project: repoName, braid: "0001", strand: "B", role: "worker", provider: "claude_ok", model: "claude-sonnet-5-5", settings: '{"effort":"medium"}', title: `💻 ${repoName} 0001/B worker: T 0001/B`, tied: "launch" },
    ],
  );
  // The worker session's T3 title (cut by T3) names the launched thread: its calls are tied to it.
  appendFileSync(join(p.config, "projects", PROJ, "sess-w.jsonl"), lines([titled(`💻 ${repoName} 0001/B worker: T 0...`)]));
  await traceCommand(["collect"], deps(p));
  assert.deepEqual(query(p.db, "SELECT DISTINCT thread FROM calls WHERE session = 'sess-w'").map((r) => r.thread), ["mcp:child:w1"]);
  assert.equal(query(p.db, "SELECT sessions FROM threads WHERE thread = 'mcp:child:w1'")[0]?.sessions, "sess-w");
  // The PM session has no launch and no title: inferred from its first message, and marked so.
  const pm = query(p.db, "SELECT role, tied, project FROM threads WHERE thread = 'claude:sess-pm'")[0];
  assert.equal(pm?.role, "pm");
  assert.equal(pm?.tied, "inferred");
  assert.match(pm?.project, /^claude-[0-9a-f]{12}$/);
  // The tied session's calls carry the repository's name, not the folder's id.
  assert.deepEqual(query(p.db, "SELECT DISTINCT project FROM calls WHERE session = 'sess-w'").map((r) => r.project), [repoName]);
  // A launch tie is not overwritten by a later title tie of the same thread.
  titleCommand(root, ["0001/B", "--role", "review", "--thread", "mcp:child:w1"], p.home);
  assert.equal(query(p.db, "SELECT role FROM threads WHERE thread = 'mcp:child:w1'")[0]?.role, "worker");
});

test("a session inferred from its title: a braid thread title gives role and item", async () => {
  const p = place();
  put(join(p.config, "projects", `C--Users-${USER}-x`, "sess-r.jsonl"), [titled("👀 proj 0007/C review: Something"), call("r1", 5, { input: 1, out: 1 })]);
  await traceCommand(["on"], deps(p, ON_AT));
  await traceCommand(["collect"], deps(p));
  const r = query(p.db, "SELECT role, braid, strand, project, tied FROM threads")[0];
  assert.deepEqual({ ...r }, { role: "reviewer", braid: "0007", strand: "C", project: "proj", tied: "inferred" });
});

test("a database from a newer braid is refused and left unchanged", async () => {
  const p = place();
  fixture(p.config);
  await traceCommand(["on"], deps(p, ON_AT));
  const db = new DatabaseSync(p.db);
  db.prepare("UPDATE meta SET value = '99' WHERE key = 'schema_version'").run();
  db.close();
  const out = await traceCommand(["collect"], deps(p));
  assert.equal(out.code, 1);
  assert.match(out.stderr, new RegExp(`schema version 99, newer than this braid's ${SCHEMA_VERSION};`));
  assert.equal(query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n, 0);
  // A launch never fails for it: the failure is counted.
  const { root } = project();
  const launched = await launchCommand(root, ["0001/B", "--role", "worker", "--child", "mcp:child:w1"], { t3, traceHome: p.home });
  assert.equal(launched.code, 0);
  assert.match((await traceCommand(["status"], deps(p))).stdout, /Failures: \d+, last .*schema version 99/);
});

test("trace off leaves the database in place; on again keeps the first on-time", async () => {
  const p = place();
  await traceCommand(["on", "--keep", "30"], deps(p, ON_AT));
  assert.match((await traceCommand(["off"], deps(p))).stdout, /stays at/);
  assert.ok(existsSync(p.db));
  await traceCommand(["on"], deps(p));
  assert.deepEqual(readTrace(p.home), { enabled: true, path: p.db, keepDays: 30, since: ON_AT.toISOString() });
});

/** Columns that may hold text: ids, titles, roles, model names and labels. Every other column must be a number. */
const TEXT_OK = new Set([
  "meta.key", "meta.value",
  ...["thread", "sessions", "project", "programme", "braid", "strand", "role", "provider", "model", "settings", "title", "tied"].map((c) => `threads.${c}`),
  ...["id", "source", "granularity", "session", "agent", "thread", "project", "model"].map((c) => `calls.${c}`),
  ...["project", "programme", "braid", "strand", "kind", "actor_thread"].map((c) => `events.${c}`),
  ...["project", "braid", "strand", "sender_thread", "sender_role", "receiver_thread", "receiver_role", "channel", "kind"].map((c) => `messages.${c}`),
  "limits.provider", "limits.window",
  "prices.model", "prices.since",
  ...["file", "session", "agent", "project", "head", "title", "hint", "role"].map((c) => `cursors.${c}`),
  // 0135: the pace's decision log: a provider id, a window id, labels (band, kind, event, why, role, stage) and ids.
  ...["provider", "window", "band", "kind", "event", "why", "project", "braid", "strand", "role", "thread", "stage"].map((c) => `pace_decisions.${c}`),
]);

function schemaProblems(file: string): string[] {
  const problems: string[] = [];
  const tables = query(file, "SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name as string);
  for (const t of tables) {
    for (const col of query(file, `PRAGMA table_info(${t})`)) {
      const key = `${t}.${col.name}`;
      if (!(ALLOWED_COLUMNS[t] ?? []).includes(col.name)) {
        problems.push(`${key} is not in the allowed list`);
      }
      if (!/^(INTEGER|REAL)$/.test(col.type) && !TEXT_OK.has(key)) {
        problems.push(`${key} is ${col.type}, not a number, and no id, title or role`);
      }
    }
  }
  return problems;
}

test("the schema holds only numbers, ids, titles and roles; a text column added fails the check", async () => {
  const p = place();
  await traceCommand(["on"], deps(p, ON_AT));
  assert.deepEqual(schemaProblems(p.db), []);
  assert.deepEqual(query(p.db, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map((r) => r.name), ["calls", "cursors", "events", "limits", "messages", "meta", "pace_decisions", "prices", "threads"]);
  // The known bad case.
  const db = new DatabaseSync(p.db);
  db.exec("ALTER TABLE messages ADD COLUMN text TEXT");
  db.close();
  assert.deepEqual(schemaProblems(p.db), ["messages.text is not in the allowed list", "messages.text is TEXT, not a number, and no id, title or role"]);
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

test("no stored value holds a local path or the user name in it; a path written in is caught", async () => {
  const p = place();
  fixture(p.config);
  put(join(p.config, "projects", `C--Users-${USER}-x`, "sess-r.jsonl"), [titled("👀 proj 0007/C review: Something"), call("r1", 5, { input: 1, out: 1 })]);
  await traceCommand(["on"], deps(p, ON_AT));
  const { root } = project();
  await launchCommand(root, ["0001/B", "--role", "worker", "--child", "mcp:child:w1"], { t3, traceHome: p.home });
  await traceCommand(["collect"], deps(p));
  assert.ok((query(p.db, "SELECT COUNT(*) AS n FROM calls")[0]?.n as number) > 0);
  // The whole temporary folder too: the fixture repository's origin is a local path there, and its name must not carry it.
  for (const needle of [USER, p.config, scratch, tmpdir()]) {
    assert.deepEqual(holding(p.db, needle), [], needle);
  }
  // The known bad case: a folder name stored as a project is found.
  const db = new DatabaseSync(p.db);
  db.prepare("UPDATE calls SET project = ? WHERE id = 'claude:r1'").run(`C--Users-${USER}-x`);
  db.close();
  assert.deepEqual(holding(p.db, USER), ["calls.project"]);
});
