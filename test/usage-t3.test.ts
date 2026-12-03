import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { usageCommand } = await load("../dist/commands/usage.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-usage-t3-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const NOW = new Date("2026-12-03T12:00:00.000Z");
const iso = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();
const NO_CLAUDE = join(scratch, "no-claude"); // a missing config dir: the transcripts are empty, never the real ~/.claude

interface Turn {
  thread: string;
  app: string;
  model: string;
  provider: string;
  minutesAgo: number;
  input: number;
  cached: number;
  output: number;
  reasoning: number;
  /** null: T3 gives no TTL and no expiry. */
  ttlMs?: number | null;
  expiresInMin?: number;
}

const turnPayload = (t: Turn) => ({
  providerThreadId: t.thread,
  runAttemptId: `${t.app}:run-1`,
  providerInstanceId: t.provider,
  model: t.model,
  status: "completed",
  tokenUsage: {
    usedTokens: t.input + t.output,
    maxTokens: 1_000_000,
    inputTokens: t.input,
    cachedInputTokens: t.cached,
    outputTokens: t.output,
    reasoningOutputTokens: t.reasoning,
    ...(t.ttlMs === null ? {} : { promptCacheTtlMs: t.ttlMs ?? 300_000, promptCacheExpiresAt: iso(-(t.expiresInMin ?? 10)) }),
    updatedAt: iso(t.minutesAgo),
  },
});

/** A fixture database with the same tables and payload shape T3 uses (made-up ids). */
function build(name: string, opts: { turns?: unknown[]; threads?: unknown[]; skipTurnsTable?: boolean; journal?: string } = {}): string {
  const file = join(scratch, name);
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = ${opts.journal ?? "WAL"}`);
  if (opts.skipTurnsTable !== true) {
    db.exec("CREATE TABLE orchestration_v2_projection_provider_turns (turn_id TEXT PRIMARY KEY, updated_at TEXT, payload_json TEXT)");
  }
  db.exec("CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT PRIMARY KEY, updated_at TEXT, payload_json TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, updated_at TEXT, payload_json TEXT)");
  let n = 0;
  for (const p of (opts.turns ?? []) as any[]) {
    db.prepare("INSERT INTO orchestration_v2_projection_provider_turns VALUES (?, ?, ?)").run(`turn-${n++}`, p.tokenUsage?.updatedAt ?? iso(1), JSON.stringify(p));
  }
  for (const p of (opts.threads ?? []) as any[]) {
    db.prepare("INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?, ?)").run(p.providerThreadId, iso(1), JSON.stringify(p));
  }
  db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?)").run("app-thread-1", iso(1), JSON.stringify({ threadId: "app-thread-1", title: "Made-up worker thread" }));
  db.close();
  return file;
}

const turns: Turn[] = [
  { thread: "pt-claude", app: "app-thread-1", model: "model-a", provider: "claude-test", minutesAgo: 30, input: 1000, cached: 50_000, output: 200, reasoning: 0 },
  { thread: "pt-claude", app: "app-thread-1", model: "model-a", provider: "claude-test", minutesAgo: 10, input: 2000, cached: 60_000, output: 300, reasoning: 50 },
  { thread: "pt-codex", app: "app-thread-2", model: "model-b", provider: "codex-test", minutesAgo: 20, input: 5000, cached: 400_000, output: 1000, reasoning: 800, expiresInMin: -5 },
  { thread: "pt-old", app: "app-thread-3", model: "model-c", provider: "cursor-test", minutesAgo: 3000, input: 1, cached: 1, output: 1, reasoning: 1 },
];
const threads = [
  { providerThreadId: "pt-claude", contextUsage: { usedTokens: 62_000, maxTokens: 1_000_000 } },
  { providerThreadId: "pt-codex", contextUsage: { usedTokens: 405_000, maxTokens: 1_000_000 } },
];
const good = build("good.sqlite", { turns: turns.map(turnPayload), threads });
const run = (args: string[], db: string) => usageCommand(args, { configDir: NO_CLAUDE, now: NOW, t3Db: db });

test("the normal case: one line per T3 thread for every provider, the source first, the flag, the cache and the total", async () => {
  const out = await run([], good);
  assert.equal(out.code, 0);
  assert.equal(out.stderr, "");
  const lines = out.stdout.trimEnd().split("\n");
  assert.equal(lines[0], "source: T3 local database (temporary until T3 exposes usage; may break with a T3 update)");
  assert.equal(lines.length, 5); // source, header, 2 threads (the old turn is outside the window), total
  assert.match(lines[2], /^!\s+\d+\.\d%\s+1 turns\s+context now 405k \/ 1000k\s+in 5\.0k cached 400k out 1\.0k reasoning 800\s+cache ttl 5m cold\s+codex-test model-b\s+pt-codex\s+\[short cache: waits over 5m re-cache the whole context\]$/);
  assert.match(lines[3], /^ \s+\d+\.\d%\s+2 turns\s+context now 62k \/ 1000k\s+in 3\.0k cached 110k out 500 reasoning 50\s+cache ttl 5m warm\s+claude-test model-a\s+Made-up worker thread\s+\[short cache: waits over 5m re-cache the whole context\]$/);
  assert.match(lines[4], /^total: 2 threads, 3 turns, in 8\.0k cached 510k out 1\.5k reasoning 850$/);
});

test("--json has the source, the shares, the flag and --top limits the threads", async () => {
  const json = JSON.parse((await run(["--json"], good)).stdout);
  assert.match(json.source, /^T3 local database \(temporary/);
  assert.equal(json.temporary, true);
  assert.deepEqual(json.threads.map((t: any) => t.provider), ["codex-test", "claude-test"]);
  assert.equal(json.threads[0].heavy, true);
  assert.equal(json.threads[1].cacheWarm, true);
  assert.ok(Math.abs(json.threads.reduce((n: number, t: any) => n + t.share, 0) - 1) < 1e-9);
  const top = await run(["--top", "1"], good);
  assert.match(top.stdout, /\(1 more threads not shown/);
  const wide = JSON.parse((await run(["--since", "5d", "--json"], good)).stdout);
  assert.equal(wide.threads.length, 3);
});

test("--source claude is the transcripts even when T3 is readable; --source t3 and auto agree on a readable database", async () => {
  const claude = await run(["--source", "claude"], good);
  assert.equal(claude.stdout.split("\n")[0], "source: Claude Code transcripts");
  assert.equal(claude.stderr, "");
  const t3 = await run(["--source", "t3"], good);
  assert.equal(t3.stdout, (await run([], good)).stdout);
  await assert.rejects(run(["--source", "other"], good), /usage: braid usage/);
});

test("a changed field falls back to the transcripts with a reason, --source t3 fails with it", async () => {
  const renamed = build("renamed.sqlite", { turns: turns.map((t) => { const p: any = turnPayload(t); p.tokenUsage = { usedTokens: 1 }; return p; }), threads });
  const auto = await run([], renamed);
  assert.equal(auto.code, 0);
  assert.match(auto.stderr, /^T3 usage unavailable: no turn payload has the expected tokenUsage fields/);
  assert.equal(auto.stdout.split("\n")[0], "source: Claude Code transcripts");
  const only = await run(["--source", "t3"], renamed);
  assert.equal(only.code, 1);
  assert.equal(only.stdout, "");
  assert.match(only.stderr, /^T3 usage unavailable: /);
});

test("a thread with no context row or no title still shows; one turn missing its usage is skipped", async () => {
  const partial = build("partial.sqlite", { turns: [...turns.slice(0, 2).map(turnPayload), { providerThreadId: "pt-x", model: "m" }], threads: [] });
  const json = JSON.parse((await run(["--json"], partial)).stdout);
  assert.equal(json.threads.length, 1);
  assert.equal(json.threads[0].contextNow, 0);
  assert.equal(json.threads[0].title, "Made-up worker thread");
});

test("a missing file, a missing table and a file that is not a database fall back, never crash", async () => {
  const missing = await run([], join(scratch, "nope.sqlite"));
  assert.equal(missing.stderr, "T3 usage unavailable: database file not found\n");
  assert.equal(missing.code, 0);
  const noTable = await run([], build("no-table.sqlite", { skipTurnsTable: true }));
  assert.match(noTable.stderr, /^T3 usage unavailable: table orchestration_v2_projection_provider_turns is missing/);
  const junk = join(scratch, "junk.sqlite");
  writeFileSync(junk, "this is not a sqlite database, just text padding ".repeat(20));
  const bad = await usageCommand(["--source", "t3"], { configDir: NO_CLAUDE, now: NOW, t3Db: junk });
  assert.equal(bad.code, 1);
  assert.match(bad.stderr, /^T3 usage unavailable: /);
});

test("a locked database falls back; the reader writes nothing", async () => {
  const file = build("locked.sqlite", { turns: turns.map(turnPayload), threads, journal: "DELETE" });
  const holder = new DatabaseSync(file);
  holder.exec("BEGIN EXCLUSIVE");
  try {
    const started = Date.now();
    const out = await run([], file);
    assert.match(out.stderr, /^T3 usage unavailable: .*(locked|busy)/i);
    assert.ok(Date.now() - started < 10_000);
  } finally {
    holder.exec("ROLLBACK");
    holder.close();
  }
  const after = await run([], file);
  assert.equal(after.stderr, "");
});

test("BRAID_T3_DB names the database when no path is passed", async () => {
  const before = process.env.BRAID_T3_DB;
  process.env.BRAID_T3_DB = good;
  try {
    const out = await usageCommand([], { configDir: NO_CLAUDE, now: NOW });
    assert.match(out.stdout, /^source: T3 local database/);
  } finally {
    if (before === undefined) {
      delete process.env.BRAID_T3_DB;
    } else {
      process.env.BRAID_T3_DB = before;
    }
  }
});

test("the cache lifetime is shown for every thread: a short one is flagged, a 1h one is not, a missing one reads unknown and is never guessed", async () => {
  const ttlTurns: Turn[] = [
    { thread: "pt-short", app: "a1", model: "m", provider: "p1", minutesAgo: 10, input: 100, cached: 0, output: 10, reasoning: 0, ttlMs: 300_000 },
    { thread: "pt-hour", app: "a2", model: "m", provider: "p2", minutesAgo: 9, input: 100, cached: 0, output: 10, reasoning: 0, ttlMs: 3_600_000 },
    { thread: "pt-none", app: "a3", model: "m", provider: "p3", minutesAgo: 8, input: 100, cached: 0, output: 10, reasoning: 0, ttlMs: null },
  ];
  const db = build("ttl.sqlite", { turns: ttlTurns.map(turnPayload), threads: [] });
  const out = await run([], db);
  const line = (provider: string) => out.stdout.split("\n").find((l: string) => l.includes(` ${provider} m `)) as string;
  assert.match(line("p1"), /cache ttl 5m warm .*\[short cache: waits over 5m re-cache the whole context\]$/);
  assert.match(line("p2"), /cache ttl 1h warm {2}p2 m {2}pt-hour$/);
  assert.match(line("p3"), /cache ttl unknown unknown {2}p3 m {2}pt-none$/);
  const json = JSON.parse((await run(["--json"], db)).stdout);
  const by = (p: string) => json.threads.find((x: any) => x.provider === p);
  assert.deepEqual([by("p1").shortCache, by("p2").shortCache, by("p3").shortCache], [true, false, false]);
  assert.equal(by("p3").cacheTtlMs, null);
  assert.equal(by("p3").cacheWarm, null);
});

test("with no time column the row cap keeps the newest rows, and hitting the cap is said", async () => {
  const file = join(scratch, "nocol.sqlite");
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE orchestration_v2_projection_provider_turns (turn_id TEXT, payload_json TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT, payload_json TEXT)");
  const ins = db.prepare("INSERT INTO orchestration_v2_projection_provider_turns VALUES (?, ?)");
  db.exec("BEGIN");
  for (let i = 0; i < 6000; i++) {
    ins.run(`old-${i}`, JSON.stringify(turnPayload({ thread: "pt-old", app: "o", model: "m", provider: "old-p", minutesAgo: 3000, input: 1, cached: 0, output: 1, reasoning: 0 })));
  }
  for (let i = 0; i < 10; i++) {
    ins.run(`new-${i}`, JSON.stringify(turnPayload({ thread: "pt-new", app: "n", model: "m", provider: "new-p", minutesAgo: 5, input: 10, cached: 0, output: 1, reasoning: 0 })));
  }
  db.exec("COMMIT");
  db.close();
  const out = await run(["--json"], file);
  const json = JSON.parse(out.stdout);
  assert.equal(json.threads.length, 1);
  assert.equal(json.threads[0].provider, "new-p");
  assert.equal(json.threads[0].turns, 10);
  assert.equal(json.capped, true);
  assert.match(out.stderr, /row cap \(5000 turns\) was reached/);
  assert.match((await run([], file)).stdout, /row cap of 5000 turns reached: older turns not counted\)$/m);
  assert.equal((await run([], good)).stderr, "");
});

test("a time column in epoch seconds or milliseconds is filtered in its own unit, not silently emptied", async () => {
  for (const [name, unit] of [["secs", 1000], ["ms", 1]] as const) {
    const file = join(scratch, `${name}.sqlite`);
    const db = new DatabaseSync(file);
    db.exec("CREATE TABLE orchestration_v2_projection_provider_turns (turn_id TEXT, updated_at INTEGER, payload_json TEXT)");
    db.exec("CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT, updated_at INTEGER, payload_json TEXT)");
    for (const [n, m] of [[1, 30], [2, 3000]] as const) {
      const p = turnPayload({ thread: `pt-${n}`, app: `a${n}`, model: "m", provider: "p", minutesAgo: m, input: 1, cached: 0, output: 1, reasoning: 0 });
      db.prepare("INSERT INTO orchestration_v2_projection_provider_turns VALUES (?, ?, ?)").run(`t${n}`, Math.floor((NOW.getTime() - m * 60_000) / unit), JSON.stringify(p));
    }
    db.close();
    const json = JSON.parse((await run(["--json"], file)).stdout);
    assert.deepEqual(json.threads.map((x: any) => x.id), ["pt-1"], name);
  }
});

test("a WAL-mode database is read while another connection holds BEGIN IMMEDIATE", async () => {
  const file = build("wal-locked.sqlite", { turns: turns.map(turnPayload), threads });
  const holder = new DatabaseSync(file);
  holder.exec("BEGIN IMMEDIATE");
  try {
    const out = await run([], file);
    assert.equal(out.stderr, "");
    assert.match(out.stdout, /^source: T3 local database/);
  } finally {
    holder.exec("ROLLBACK");
    holder.close();
  }
});

test("an empty window on a readable database stays on T3", async () => {
  const out = await run(["--since", "1m"], good);
  assert.match(out.stdout, /^source: T3 local database/);
  assert.match(out.stdout, /no threads with turns in this window/);
  assert.equal(out.stderr, "");
});
