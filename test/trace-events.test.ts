import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { load } from "./support/start-fixtures.ts";

// Events and limit snapshots (0132/D): every state-changing command writes one event through the dispatcher's one wrapper,
// read-only commands none, tracing off writes nothing and changes no output, and snapshots are taken at most every 5 minutes.
const { eventKindOf, itemOfArgs, threadOfArgs } = (await load("../../dist/trace/events.js")) as {
  eventKindOf: (argv: string[]) => string | null;
  itemOfArgs: (argv: string[]) => { braid: string | null; strand: string | null };
  threadOfArgs: (argv: string[]) => string | null;
};
const { snapshotLimits, readSnapshots, SNAPSHOT_EVERY_MS } = (await load("../../dist/trace/snapshots.js")) as {
  snapshotLimits: (db: DatabaseSync, now: Date, caches?: string) => number;
  readSnapshots: (caches: string, now: number) => { provider: string; window: string; at: number; usedPct: number; resetsAt: number | null }[];
  SNAPSHOT_EVERY_MS: number;
};
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string, now?: Date) => DatabaseSync };

const scratch = mkdtempSync(join(tmpdir(), "braid-trace-events-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const STATE_CHANGING: [string[], string][] = [
  [["launch", "0132/D", "--role", "worker"], "launch"],
  [["start", "0132/D"], "start"],
  [["accept", "0132/D"], "accept"],
  [["ask", "0132/D", "what"], "ask"],
  [["answer", "yellow-bear"], "answer"],
  [["withdraw", "yellow-bear", "--why", "x"], "withdraw"],
  [["forward", "yellow-bear"], "forward"],
  [["pause", "0132", "--hold", "words"], "hold"],
  [["pause", "0132", "--provider", "p"], "pause"],
  [["resume", "0132"], "resume"],
  [["review", "0132/D", "--thread", "t"], "review"],
  [["handover", "0132/D", "--head", "abc"], "handover"],
  [["wait", "0132"], "ci-wait"],
  [["pr", "wait", "12"], "ci-wait"],
  [["gate"], "gate"],
  [["strand", "new", "0132", "t"], "new-strand"],
  [["new", "t"], "new"],
  [["edit", "0132/D", "--status", "Done"], "edit"],
  [["log", "0132/D", "text"], "log"],
  [["report", "0132/D"], "report"],
  [["note", "t", "--from", "user"], "note"],
  [["inbox", "take", "x", "--into", "0001"], "inbox-take"],
  [["clean", "--yes"], "clean"],
  [["title", "0132/D", "--role", "worker"], "title"],
  [["eta", "yellow-bear", "2h"], "eta"],
  [["inbox", "pass", "x"], "inbox-pass"],
  [["inbox", "drop", "x", "--why", "y"], "inbox-drop"],
  [["inbox", "reopen", "x"], "inbox-reopen"],
  [["import-backlog"], "import-backlog"],
  [["resume", "0132"], "resume"],
];
const READ_ONLY: string[][] = [["list"], ["view", "0132"], ["status", "0132"], ["next", "0132"], ["stats"], ["stats", "sql", "select 1"], ["usage"], ["limits"], ["check"], ["times"], ["requests"], ["decisions", "0132"], ["autonomy", "0132"], ["inbox"], ["facts", "1"], ["recap", "0132/D"], ["handoff", "0132"], ["trace", "status"], ["trace", "collect"], ["board"], ["strand"], ["help"], ["--version"], ["import-backlog", "--dry-run"], ["t3", "status"], ["projects", "list"]];

test("each state-changing command maps to a kind and each read-only command to none", () => {
  for (const [argv, kind] of STATE_CHANGING) {
    assert.equal(eventKindOf(argv), kind, argv.join(" "));
  }
  for (const argv of READ_ONLY) {
    assert.equal(eventKindOf(argv), null, `${argv.join(" ")} must write no event`);
  }
});

test("an event's item and thread are ids read from the arguments, never text", () => {
  assert.deepEqual(itemOfArgs(["ask", "0132/D", "a long question text 0001"]), { braid: "0132", strand: "D" });
  assert.deepEqual(itemOfArgs(["pause", "0132", "--hold", "words"]), { braid: "0132", strand: null });
  assert.deepEqual(itemOfArgs(["new", "title"]), { braid: null, strand: null });
  assert.equal(threadOfArgs(["review", "0132/D", "--thread", "mcp:launch:abc123"]), "mcp:launch:abc123");
  assert.equal(threadOfArgs(["log", "0132/D", "--thread", "has spaces and ; shell"]), null);
});

function home(on: boolean): { home: string; env: NodeJS.ProcessEnv; db: string } {
  const base = mkdtempSync(join(scratch, "h-"));
  mkdirSync(join(base, ".braid"), { recursive: true });
  const db = join(base, ".braid", "trace.sqlite");
  if (on) {
    writeFileSync(join(base, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since: "2026-12-01T00:00:00.000Z" }));
    openTrace(db).close();
  }
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: base, USERPROFILE: base, BRAID_T3_DB: join(base, "none.sqlite") };
  delete env.NODE_TEST_CONTEXT;
  return { home: base, env, db };
}
const braid = (h: { env: NodeJS.ProcessEnv; home: string }, args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: h.home, env: h.env, encoding: "utf8" });
const rows = (file: string, sql: string) => {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare(sql).all() as Record<string, any>[];
  } finally {
    db.close();
  }
};

test("through the real dispatcher, a state-changing command writes one event with its code, a read-only one writes none", () => {
  const h = home(true);
  braid(h, ["list"]);
  braid(h, ["help"]);
  braid(h, ["autonomy", "0132"]);
  assert.equal(rows(h.db, "SELECT COUNT(*) AS n FROM events")[0]?.n, 0, "braid list and the other read-only commands write nothing");
  const a = braid(h, ["ask", "0132/D", "a secret question text"]);
  const b = braid(h, ["log", "0132/D", "another secret text", "--thread", "mcp:launch:abc"]);
  const events = rows(h.db, "SELECT kind, braid, strand, actor_thread, exit_code, duration_ms, project FROM events ORDER BY id");
  assert.deepEqual(events.map((e) => e.kind), ["ask", "log"]);
  assert.equal(events[0]?.braid, "0132");
  assert.equal(events[0]?.strand, "D");
  assert.equal(events[0]?.exit_code, a.status, "the event holds the command's exit code");
  assert.equal(events[1]?.actor_thread, "mcp:launch:abc");
  assert.equal(events[1]?.exit_code, b.status);
  assert.ok((events[0]?.duration_ms as number) >= 0);
  // No text argument reaches the database.
  const all = rows(h.db, "SELECT * FROM events").map((e) => JSON.stringify(e)).join("");
  assert.ok(!/secret/.test(all), "an event never holds the command's text arguments");
});

test("with tracing off a command's output and exit code are the same and no database appears", () => {
  const off = home(false);
  const on = home(true);
  for (const args of [["ask", "0132/D", "text"], ["list"], ["help"], ["log", "0132/D", "x"]]) {
    const x = braid(off, args);
    const y = braid(on, args);
    assert.equal(x.status, y.status, args.join(" "));
    assert.equal(x.stdout.replace(off.home, "<h>"), y.stdout.replace(on.home, "<h>"), args.join(" "));
    assert.equal(x.stderr.replaceAll(off.home, "<h>"), y.stderr.replaceAll(on.home, "<h>"), args.join(" "));
  }
  assert.equal(existsSync(off.db), false, "tracing off creates no database");
  assert.ok((rows(on.db, "SELECT COUNT(*) AS n FROM events")[0]?.n as number) >= 2);
});

test("a database that can't be written never changes the command's result", () => {
  const h = home(true);
  writeFileSync(join(h.home, ".braid", "trace.json"), JSON.stringify({ enabled: true, path: join(h.home, "no", "such", "dir", "x.sqlite", "y"), keepDays: 180, since: "2026-12-01T00:00:00.000Z" }));
  writeFileSync(join(h.home, "no"), "a file where a folder would have to be");
  const r = braid(h, ["ask", "0132/D", "text"]);
  const offHome = home(false);
  const plain = braid(offHome, ["ask", "0132/D", "text"]);
  assert.equal(r.status, plain.status);
  assert.equal(r.stdout.replaceAll(h.home, "<h>"), plain.stdout.replaceAll(offHome.home, "<h>"));
  assert.equal(r.stderr.replaceAll(h.home, "<h>"), plain.stderr.replaceAll(offHome.home, "<h>"));
});

// --- limit snapshots
const caches = mkdtempSync(join(scratch, "caches-"));
const writeCache = (name: string, checkedAt: string, windows: object[], extra: object = {}) =>
  writeFileSync(join(caches, `${name}.json`), JSON.stringify({ displayName: "x", auth: { email: "someone@example.test", workspaceId: "w-1" }, usageLimits: { checkedAt, windows, ...extra } }));
const T0 = new Date("2026-12-05T10:00:00.000Z");
const RESET = "2026-12-10T06:00:00.000Z";

test("snapshots: one row per provider window, at most every 5 minutes, never twice for one reading", () => {
  const db = openTrace(join(scratch, "snap.sqlite"));
  writeCache("Claude_X", T0.toISOString(), [
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 37, resetsAt: RESET },
    { id: "five_hour", kind: "session", label: "Session", usedPercent: 10, resetsAt: "2026-12-05T11:00:00.000Z" },
    { id: "stale", kind: "session", label: "Old period", usedPercent: 99, resetsAt: "2026-12-05T09:00:00.000Z" },
  ]);
  writeCache("cursor", T0.toISOString(), [], { unavailable: { reason: "unsupported" } });
  assert.equal(snapshotLimits(db, T0, caches), 2, "a window whose reset has passed is skipped, an unavailable provider adds nothing");
  assert.equal(snapshotLimits(db, new Date(T0.getTime() + SNAPSHOT_EVERY_MS - 1), caches), 0, "less than 5 minutes later: no take");
  // 6 minutes later, the cache did not refresh: same checkedAt, nothing new.
  assert.equal(snapshotLimits(db, new Date(T0.getTime() + 6 * 60_000), caches), 0);
  // T3 re-checked 3 minutes after the stored reading (stamped T0+3) and this take is 12 minutes in, 6 after the last take, so the
  // take gate (limits_last) is open and only the per-reading rule can keep the new reading out: two readings of a window less than 5
  // minutes apart are not both kept.
  const soon = new Date(T0.getTime() + 3 * 60_000);
  writeCache("Claude_X", soon.toISOString(), [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 37.5, resetsAt: RESET }]);
  const before = (db.prepare("SELECT COUNT(*) AS n FROM limits").get() as { n: number }).n;
  assert.equal(snapshotLimits(db, new Date(T0.getTime() + 12 * 60_000), caches), 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM limits").get() as { n: number }).n, before, "no new limits row");
  // A refreshed cache after another 5 minutes adds its rows.
  const later = new Date(T0.getTime() + 18 * 60_000);
  writeCache("Claude_X", later.toISOString(), [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 38, resetsAt: RESET }]);
  assert.equal(snapshotLimits(db, later, caches), 1);
  const got = db.prepare("SELECT provider, window, used_pct, at FROM limits ORDER BY at, window").all() as Record<string, any>[];
  assert.deepEqual(got.map((r) => `${r.provider}/${r.window}/${r.used_pct}`), ["Claude_X/five_hour/10", "Claude_X/seven_day/37", "Claude_X/seven_day/38"]);
  // The cache's account (email, workspace) never reaches the database.
  const text = JSON.stringify(db.prepare("SELECT * FROM limits").all()) + JSON.stringify(db.prepare("SELECT * FROM meta").all());
  assert.ok(!/someone@example|w-1/.test(text));
  db.close();
});

test("snapshots: a missing caches folder adds nothing; readSnapshots skips unreadable files", () => {
  const empty = mkdtempSync(join(scratch, "c2-"));
  writeFileSync(join(empty, "broken.json"), "{not json");
  const db = openTrace(join(scratch, "snap2.sqlite"));
  assert.equal(snapshotLimits(db, T0, join(scratch, "no-such-folder")), 0);
  assert.deepEqual(readSnapshots(empty, T0.getTime()), []);
  db.close();
});

// --- compaction seen
const { collectClaude } = (await load("../../dist/trace/collect.js")) as {
  collectClaude: (db: DatabaseSync, config: object, opts: object) => Promise<{ added: number }>;
};

test("a compact_boundary row in a transcript is one compaction event for its session, once, however often the file is read", async () => {
  const dir = mkdtempSync(join(scratch, "claude-"));
  const folder = join(dir, "projects", "C--work-proj");
  mkdirSync(folder, { recursive: true });
  const NOW = new Date("2026-12-05T12:00:00.000Z");
  const line = (o: object) => `${JSON.stringify(o)}\n`;
  const file = join(folder, "11111111-2222-3333-4444-555555555555.jsonl");
  writeFileSync(
    file,
    line({ type: "assistant", timestamp: "2026-12-05T10:00:00.000Z", message: { id: "m1", model: "claude-opus-5-5", usage: { input_tokens: 5, output_tokens: 7 } } }) +
      line({ type: "system", subtype: "compact_boundary", timestamp: "2026-12-05T10:30:00.000Z", content: "SECRET compacted conversation summary" }) +
      line({ type: "assistant", timestamp: "2026-12-05T10:31:00.000Z", message: { id: "m2", model: "claude-opus-5-5", usage: { input_tokens: 1, output_tokens: 2 } } }),
  );
  const db = openTrace(join(scratch, "compaction.sqlite"));
  const config = { enabled: true, path: "", keepDays: 180, since: "2026-12-01T00:00:00.000Z" };
  await collectClaude(db, config, { configDir: dir, now: NOW });
  // Read again from the start (a rewritten file): the same compaction is not a second event.
  writeFileSync(file, `${line({ type: "user", timestamp: "2026-12-05T09:00:00.000Z", message: { role: "user", content: "hello" } })}${(await import("node:fs")).readFileSync(file, "utf8")}`);
  await collectClaude(db, config, { configDir: dir, now: NOW });
  const events = db.prepare("SELECT kind, at, actor_thread FROM events").all() as Record<string, any>[];
  assert.equal(events.length, 1);
  assert.equal(events[0]?.kind, "compaction");
  assert.equal(events[0]?.at, Date.parse("2026-12-05T10:30:00.000Z"));
  assert.match(String(events[0]?.actor_thread), /^claude:1111/, "tied to the session's thread");
  assert.ok(!/SECRET/.test(JSON.stringify(db.prepare("SELECT * FROM events").all())), "the summary text is never stored");
  db.close();
});

// --- one resume event
test("braid resume --limit that clears a pause writes one resume event, and plain braid resume one", () => {
  const h = home(true);
  const root = mkdtempSync(join(scratch, "repo-"));
  const git = (...a: string[]) => spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...a], { cwd: root, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  mkdirSync(join(root, "braids", "0070-a"), { recursive: true });
  writeFileSync(join(root, "BRAID.md"), ["---", "main: main", "---", ""].join("\n"));
  writeFileSync(join(root, "braids", "0070-a", "brief.md"), ["---", "id: '0070'", "title: T", "status: In Progress", "labels: []", "dependencies: []", "---", "", "## Goal", "", "x", ""].join("\n"));
  git("add", "-A");
  git("commit", "-q", "-m", "x");
  mkdirSync(join(root, ".braid"), { recursive: true });
  const pause = (n: string) => ({ braid: n, reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 99, resetsAt: null, resumeAt: "2026-12-05T15:00:00.000Z", task: null, thread: "t1", by: "board", at: "2026-12-05T10:00:00.000Z", targets: [] });
  writeFileSync(join(root, ".braid", "pauses.json"), JSON.stringify([pause("0070")]));
  const run = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, env: h.env, encoding: "utf8" });
  const out = run(["resume", "0070", "--limit"]);
  assert.match(out.stdout, /0070 resumed/, out.stdout + out.stderr);
  assert.deepEqual(rows(h.db, "SELECT kind, braid FROM events").map((e) => `${e.kind}/${e.braid}`), ["resume/0070"], "one row, not two");
  writeFileSync(join(root, ".braid", "pauses.json"), JSON.stringify([{ ...pause("0070"), reason: "hold", words: "w", by: "pm", provider: null, resumeAt: null }]));
  run(["resume", "0070"]);
  assert.deepEqual(rows(h.db, "SELECT kind FROM events").map((e) => e.kind), ["resume", "resume"], "plain resume records once through the dispatcher");
});
