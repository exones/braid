import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { usageCommand } = await load("../dist/commands/usage.js");
const { appThreadIds } = await load("../dist/usage/t3db.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-usage-t3-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const NOW = new Date("2026-12-03T12:00:00.000Z");
const iso = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000).toISOString();
const NO_CLAUDE = join(scratch, "no-claude"); // a missing config dir: the transcripts are empty, never the real ~/.claude

interface Turn {
  thread: string;
  /** The T3 app thread id, when the payload names it directly. */
  app?: string;
  model: string;
  provider: string;
  minutesAgo: number;
  /** T3's input counts the cached part too. */
  input: number;
  cached: number;
  output: number;
  reasoning: number;
  /** The context window after the turn's last call. */
  ctx?: number;
  /** The turn's own total over all its calls; null: T3 has none (the last call is all there is). */
  total?: { input: number; cached: number; output: number; reasoning: number } | null;
  /** null: T3 gives no TTL and no expiry. */
  ttlMs?: number | null;
  expiresInMin?: number;
}

const turnPayload = (t: Turn) => ({
  providerThreadId: t.thread,
  ...(t.app === undefined ? {} : { threadId: t.app }),
  runAttemptId: `run:${t.thread}:1`,
  providerInstanceId: t.provider,
  model: t.model,
  status: "completed",
  startedAt: iso(t.minutesAgo + 1),
  completedAt: iso(t.minutesAgo),
  tokenUsage: {
    usedTokens: t.ctx ?? t.input + t.output,
    maxTokens: 1_000_000,
    inputTokens: t.input,
    cachedInputTokens: t.cached,
    outputTokens: t.output,
    reasoningOutputTokens: t.reasoning,
    ...(t.ttlMs === null ? {} : { promptCacheTtlMs: t.ttlMs ?? 300_000, promptCacheExpiresAt: iso(-(t.expiresInMin ?? 10)) }),
    updatedAt: iso(t.minutesAgo),
  },
  ...(t.total === undefined || t.total === null ? {} : { turnTokenUsage: { usageStatus: "complete", usageScope: "main_agent", inputTokens: t.total.input, cachedInputTokens: t.total.cached, outputTokens: t.total.output, reasoningTokens: t.total.reasoning, hasSubagents: false } }),
});

interface Options {
  turns?: unknown[];
  threads?: unknown[];
  appThreads?: { threadId: string; title: string }[];
  skipTurnsTable?: boolean;
  journal?: string;
  /** Give the tables a recent `updated_at` column on every row, as a projection rebuild would. */
  recentUpdatedAt?: boolean;
}

/** A fixture database with the same tables and payload shape T3 uses (made-up ids). */
function build(name: string, opts: Options = {}): string {
  const file = join(scratch, name);
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = ${opts.journal ?? "WAL"}`);
  const extra = opts.recentUpdatedAt === true ? ", updated_at TEXT" : "";
  if (opts.skipTurnsTable !== true) {
    db.exec(`CREATE TABLE orchestration_v2_projection_provider_turns (turn_id TEXT PRIMARY KEY${extra}, payload_json TEXT)`);
  }
  db.exec("CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT PRIMARY KEY, payload_json TEXT)");
  db.exec("CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, payload_json TEXT)");
  if (opts.skipTurnsTable !== true) {
    db.exec("BEGIN");
    let n = 0;
    for (const p of (opts.turns ?? []) as any[]) {
      if (opts.recentUpdatedAt === true) {
        db.prepare("INSERT INTO orchestration_v2_projection_provider_turns VALUES (?, ?, ?)").run(`turn-${n++}`, iso(1), JSON.stringify(p));
      } else {
        db.prepare("INSERT INTO orchestration_v2_projection_provider_turns VALUES (?, ?)").run(`turn-${n++}`, JSON.stringify(p));
      }
    }
    db.exec("COMMIT");
  }
  for (const p of (opts.threads ?? []) as any[]) {
    db.prepare("INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?)").run(p.providerThreadId, JSON.stringify(p));
  }
  for (const a of opts.appThreads ?? [{ threadId: "app-thread-1", title: "Made-up worker thread" }]) {
    db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?)").run(a.threadId, JSON.stringify(a));
  }
  db.close();
  return file;
}

// Realistic: input includes the cached part, the turn's total spans several calls (more than its last call).
const turns: Turn[] = [
  { thread: "pt-claude", app: "app-thread-1", model: "model-a", provider: "claude-test", minutesAgo: 30, input: 51_000, cached: 50_000, output: 200, reasoning: 0, ctx: 51_200, total: { input: 150_000, cached: 147_000, output: 600, reasoning: 0 } },
  { thread: "pt-claude", app: "app-thread-1", model: "model-a", provider: "claude-test", minutesAgo: 10, input: 62_000, cached: 60_000, output: 300, reasoning: 50, ctx: 62_300, total: { input: 180_000, cached: 174_000, output: 900, reasoning: 50 } },
  { thread: "pt-codex", model: "model-b", provider: "codex-test", minutesAgo: 20, input: 405_000, cached: 400_000, output: 1000, reasoning: 800, ctx: 406_000, expiresInMin: -5 },
  { thread: "pt-old", model: "model-c", provider: "cursor-test", minutesAgo: 3000, input: 2, cached: 1, output: 1, reasoning: 1 },
];
const good = build("good.sqlite", { turns: turns.map(turnPayload), threads: [] });
const run = (args: string[], db: string) => usageCommand(args, { configDir: NO_CLAUDE, now: NOW, t3Db: db });

test("the normal case: one line per T3 thread for every provider, the source first, the flag, the cache and the total", async () => {
  const out = await run([], good);
  assert.equal(out.code, 0);
  assert.equal(out.stderr, "");
  const lines = out.stdout.trimEnd().split("\n");
  assert.equal(lines[0], "source: T3 local database (temporary until T3 exposes usage; may break with a T3 update)");
  assert.match(lines[1], /the share is an estimate/);
  assert.match(lines[1], /--source claude is the exact view for Claude/);
  assert.equal(lines.length, 5); // source, header, 2 threads (the old turn is outside the window), total
  // pt-codex: one turn, last call only (T3 gave no per-turn total): uncached in 5k, cached 400k.
  assert.match(lines[2], /^!\s+~\d+\.\d%\s+1 turns\s+context now 406k \/ 1000k\s+in 5\.0k cached 400k out 1\.0k \(reasoning 800\)\s+cache ttl 5m cold\s+codex-test model-b\s+pt-codex\s+\[last call only\]\s+\[short cache: waits over 5m re-cache the whole context\]$/);
  // pt-claude: two turns, the per-turn totals count (not the last calls): uncached in 9k, cached 321k, out 1.5k.
  assert.match(lines[3], /^ \s+~\d+\.\d%\s+2 turns\s+context now 62k \/ 1000k\s+in 9\.0k cached 321k out 1\.5k \(reasoning 50\)\s+cache ttl 5m warm\s+claude-test model-a\s+Made-up worker thread\s+\[short cache: waits over 5m re-cache the whole context\]$/);
  assert.match(lines[4], /^total: 2 threads, 3 turns, in 14k cached 721k out 2\.5k \(reasoning 850\)$/);
});

test("--json has the source, the estimate flag, the shares and --top limits the threads", async () => {
  const json = JSON.parse((await run(["--json"], good)).stdout);
  assert.match(json.source, /^T3 local database \(temporary/);
  assert.equal(json.temporary, true);
  assert.equal(json.estimate, true);
  assert.equal(json.capped, false);
  assert.deepEqual(json.threads.map((t: any) => t.provider), ["codex-test", "claude-test"]);
  assert.deepEqual(json.threads.map((t: any) => t.exact), [false, true]);
  assert.equal(json.threads[0].heavy, true);
  assert.equal(json.threads[1].cacheWarm, true);
  assert.ok(Math.abs(json.threads.reduce((n: number, t: any) => n + t.share, 0) - 1) < 1e-9);
  const top = await run(["--top", "1"], good);
  assert.match(top.stdout, /\(1 more threads not shown/);
  const wide = JSON.parse((await run(["--since", "5d", "--json"], good)).stdout);
  assert.equal(wide.threads.length, 3);
});

test("uncached input is T3's input minus its cached part, weighted 1; cached 0.1, output 5, reasoning is not added again", async () => {
  const json = JSON.parse((await run(["--json"], good)).stdout);
  const codex = json.threads.find((t: any) => t.provider === "codex-test");
  assert.deepEqual(codex.tokens, { input: 5000, cachedInput: 400_000, output: 1000, reasoning: 800 });
  assert.equal(codex.weighted, 5000 + 400_000 * 0.1 + 1000 * 5);
});

test("the context is the newest turn's usedTokens / maxTokens, else the provider thread's contextUsage", async () => {
  const bare = (t: Turn) => {
    const p: any = turnPayload(t);
    delete p.tokenUsage.usedTokens;
    delete p.tokenUsage.maxTokens;
    return p;
  };
  const only = build("ctx-fallback.sqlite", {
    turns: [bare({ thread: "pt-f", model: "m", provider: "p", minutesAgo: 5, input: 10, cached: 0, output: 1, reasoning: 0 })],
    threads: [{ providerThreadId: "pt-f", contextUsage: { usedTokens: 123_000, maxTokens: 400_000 } }],
  });
  const json = JSON.parse((await run(["--json"], only)).stdout);
  assert.equal(json.threads[0].contextNow, 123_000);
  assert.equal(json.threads[0].contextMax, 400_000);
  const direct = JSON.parse((await run(["--json"], good)).stdout);
  assert.equal(direct.threads.find((t: any) => t.provider === "claude-test").contextNow, 62_300);
});

test("the provider is the instance the turn's provider thread names: the turn payload has none", async () => {
  const payload: any = turnPayload({ thread: "pt-i", model: "m", provider: "unused", minutesAgo: 5, input: 10, cached: 0, output: 1, reasoning: 0 });
  delete payload.providerInstanceId;
  const db = build("instance.sqlite", { turns: [payload], threads: [{ id: "pt-i", providerThreadId: "pt-i", providerInstanceId: "Claude_Work" }] });
  const json = JSON.parse((await run(["--json"], db)).stdout);
  assert.equal(json.threads[0].provider, "Claude_Work");
});

test("a title is found through a delegated-task id percent-encoded once or twice inside the provider thread id", async () => {
  const app = "thread:delegated-task:command%3Amcp%3Aaaa%3Adelegate-task%3Abbb";
  const twice = `provider-thread:provider:claudeAgent:native-thread:${encodeURIComponent(`pending:run:thread:${encodeURIComponent(app)}:ordinal:1`)}`;
  const once = `provider-thread:provider:codex:native-thread:${encodeURIComponent(`pending:run:thread:${app}:ordinal:2`)}`;
  const t = (thread: string, provider: string): Turn => ({ thread, model: "m", provider, minutesAgo: 5, input: 10, cached: 0, output: 1, reasoning: 0 });
  const db = build("titles.sqlite", {
    turns: [turnPayload(t(twice, "p-twice")), turnPayload(t(once, "p-once")), turnPayload(t("provider-thread:provider:x:native-thread:no-run-here", "p-none"))],
    appThreads: [{ threadId: app, title: "Made-up delegated worker" }],
  });
  const json = JSON.parse((await run(["--json"], db)).stdout);
  const title = (p: string) => json.threads.find((x: any) => x.provider === p).title;
  assert.equal(title("p-twice"), "Made-up delegated worker");
  assert.equal(title("p-once"), "Made-up delegated worker");
  assert.equal(title("p-none"), "provider-thread:provider:x:native-thread:no-run-here");
  // Without the title row the label is the decoded app thread id, not the raw provider id.
  const bare = build("titles-none.sqlite", { turns: [turnPayload(t(twice, "p-twice"))], appThreads: [] });
  const label = JSON.parse((await run(["--json"], bare)).stdout).threads[0].title;
  assert.match(label, /^thread:delegated-task:command:mcp:aaa:delegate-task:bbb$/);
  assert.ok(appThreadIds(twice).length > 2);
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
  const renamed = build("renamed.sqlite", {
    turns: turns.map((t) => {
      const p: any = turnPayload(t);
      p.tokenUsage = { usedTokens: 1, updatedAt: p.tokenUsage.updatedAt };
      delete p.turnTokenUsage;
      return p;
    }),
  });
  const auto = await run([], renamed);
  assert.equal(auto.code, 0);
  assert.match(auto.stderr, /^T3 usage unavailable: no turn payload has the expected tokenUsage or turnTokenUsage fields/);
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
  const file = build("locked.sqlite", { turns: turns.map(turnPayload), threads: [], journal: "DELETE" });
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

test("a WAL-mode database is read while another connection holds BEGIN IMMEDIATE", async () => {
  const file = build("wal-locked.sqlite", { turns: turns.map(turnPayload), threads: [] });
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
    { thread: "pt-short", model: "m", provider: "p1", minutesAgo: 10, input: 100, cached: 0, output: 10, reasoning: 0, ttlMs: 300_000 },
    { thread: "pt-hour", model: "m", provider: "p2", minutesAgo: 9, input: 100, cached: 0, output: 10, reasoning: 0, ttlMs: 3_600_000 },
    { thread: "pt-none", model: "m", provider: "p3", minutesAgo: 8, input: 100, cached: 0, output: 10, reasoning: 0, ttlMs: null },
  ];
  const db = build("ttl.sqlite", { turns: ttlTurns.map(turnPayload), threads: [] });
  const out = await run([], db);
  const line = (provider: string) => out.stdout.split("\n").find((l: string) => l.includes(` ${provider} m `)) as string;
  assert.match(line("p1"), /cache ttl 5m warm .*\[short cache: waits over 5m re-cache the whole context\]$/);
  assert.match(line("p2"), /cache ttl 1h warm {2}p2 m {2}pt-hour {2}\[last call only\]$/);
  assert.match(line("p3"), /cache ttl unknown unknown {2}p3 m {2}pt-none {2}\[last call only\]$/);
  const json = JSON.parse((await run(["--json"], db)).stdout);
  const by = (p: string) => json.threads.find((x: any) => x.provider === p);
  assert.deepEqual([by("p1").shortCache, by("p2").shortCache, by("p3").shortCache], [true, false, false]);
  assert.equal(by("p3").cacheTtlMs, null);
  assert.equal(by("p3").cacheWarm, null);
});

const many = (count: number, minutesAgo: number, provider: string): unknown[] =>
  Array.from({ length: count }, () => turnPayload({ thread: `pt-${provider}`, model: "m", provider, minutesAgo, input: 10, cached: 0, output: 1, reasoning: 0 }));

test("rows outside the window never count toward the row cap, even when every row's table time is recent", async () => {
  // 6000 old turns, 10 in the window; the table's own updated_at says "just now" for all of them (a projection rebuild).
  const file = build("outside.sqlite", { turns: [...many(6000, 3000, "old-p"), ...many(10, 5, "new-p")], recentUpdatedAt: true });
  const out = await run(["--json"], file);
  assert.equal(out.stderr, "");
  const json = JSON.parse(out.stdout);
  assert.equal(json.capped, false);
  assert.deepEqual(json.threads.map((t: any) => [t.provider, t.turns]), [["new-p", 10]]);
});

test("the cap is said only when rows were really dropped: 5000 rows in the window is not capped, 5001 is", async () => {
  const exact = await run(["--json"], build("exact.sqlite", { turns: many(5000, 5, "p") }));
  assert.equal(JSON.parse(exact.stdout).capped, false);
  assert.equal(exact.stderr, "");
  const over = await run(["--json"], build("over.sqlite", { turns: many(5001, 5, "p") }));
  const json = JSON.parse(over.stdout);
  assert.equal(json.capped, true);
  assert.equal(json.threads[0].turns, 5000);
  assert.match(over.stderr, /row cap \(5000 turns\) was reached/);
  assert.match((await run([], build("over2.sqlite", { turns: many(5001, 5, "p") }))).stdout, /row cap of 5000 turns reached: older turns not counted\)$/m);
});

test("an empty window on a readable database stays on T3", async () => {
  const out = await run(["--since", "1m"], good);
  assert.match(out.stdout, /^source: T3 local database/);
  assert.match(out.stdout, /no threads with turns in this window/);
  assert.equal(out.stderr, "");
});
