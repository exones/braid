import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// The figures of 0201/B and 0201/I on fixture databases: the coordination ratio's one definition, usage by role on the page, the
// usage a message's run covers (each call once), messages per merged strand and the runs of agents on another computer. Every database is temporary; the real
// ~/.braid and T3 are never read. Prices: the seeded Sonnet weights (input 1).
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand(args: string[], deps?: object): { stdout: string } };
const { traceCommand } = (await load("../../dist/commands/trace.js")) as { traceCommand(args: string[], deps?: object): Promise<{ stdout: string; stderr: string; code: number }> };
const { metricsView } = (await load("../../dist/board/metrics.js")) as { metricsView(programme: string | null, days: number, home: string, now: Date, options?: object): Record<string, any> };
const { compare } = (await load("../../dist/trace/compare.js")) as { compare(input: object): { metrics: { id: string; after: { daily: { value: number | null }[] } }[] } };
const { METRICS } = (await load("../../dist/trace/metric-list.js")) as { METRICS: { name: string; run(ctx: object): { rows: { key: string; values: Record<string, any>; note?: string }[] } }[] };

const scratch = mkdtempSync(join(tmpdir(), "braid-figures-"));
const opened: DatabaseSync[] = [];
after(() => {
  opened.forEach((d) => { try { d.close(); } catch { /* already closed */ } });
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

const NOW = new Date("2026-12-05T20:00:00");
const T0 = Date.parse("2026-12-05T10:00:00");
const since = new Date("2026-12-05T00:00:00");
const until = new Date("2026-12-06T00:00:00");

interface Thread { thread: string; role: string; sessions?: string; programme?: string | null; tied?: string; braid?: string }
interface Call { thread: string | null; input: number; at?: number; session?: string }

let counter = 0;
function fixture(threads: Thread[], calls: Call[]): { db: DatabaseSync; home: string; path: string } {
  const home = join(scratch, `f${++counter}`);
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  const db = openTrace(path);
  opened.push(db);
  const th = db.prepare("INSERT INTO threads (thread, sessions, project, programme, braid, role, tied, first_seen, last_seen) VALUES (?, ?, 'braid', ?, ?, ?, ?, 1, ?)");
  for (const t of threads) {
    th.run(t.thread, t.sessions ?? null, t.programme === undefined ? "prog" : t.programme, t.braid ?? null, t.role, t.tied ?? "launch", T0);
  }
  const ins = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input) VALUES (?, 'claude', 'call', ?, ?, 'braid', 'claude-sonnet-5-5', ?, ?)");
  calls.forEach((c, i) => ins.run(`c${i}`, c.session ?? "s", c.thread, T0 + (c.at ?? i * 1000), c.input));
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return { db, home, path };
}

const ctx = (db: DatabaseSync, extra: object = {}) => ({ db, q: { since, until, ...extra }, by: null, items: null, itemsNote: "no items", now: NOW });
const metric = (name: string, c: object) => METRICS.find((m) => m.name === name)!.run(c);
const rowOf = (m: { rows: { key: string; values: Record<string, any> }[] }, key: string) => m.rows.find((r) => r.key === key)!.values;
const deps = (f: { home: string }) => ({ home: f.home, now: NOW, items: { facts: [] } });
const facts = { facts: { items: [], itemsNote: null } };

const ROLES = ["pm", "coordinator", "worker", "reviewer", "researcher", "checker", "sprinter", "unknown"];

test("the ratio is PM and coordinators over every other known role, in braid stats, the tile and the comparison", () => {
  // 1000 per role but 4000 for the unknown one: 2000 of coordination over 5000 of work.
  const f = fixture(ROLES.map((role) => ({ thread: role, role })), ROLES.map((role) => ({ thread: role, input: role === "unknown" ? 4000 : 1000 })));
  const row = rowOf(metric("coordination", ctx(f.db)), "all");
  assert.deepEqual([row["coordination"], row["work"], row["unknown"], row["ratio"]], [2000, 5000, 4000, 0.4]);
  const stats = JSON.parse(statsCommand(["--metric", "coordination", "--since", "1d", "--json"], deps(f)).stdout) as { rows: { values: Record<string, number> }[] };
  assert.equal(stats.rows[0]!.values["ratio"], 0.4);
  const tile = metricsView(null, 7, f.home, NOW, facts)["tiles"].find((t: { id: string }) => t.id === "coordination");
  assert.equal(tile.value, "0.40x");
  assert.match(tile.detail, /all other work .* 4\.0k of unknown role on neither side/);
  const result = compare({ db: f.db, baseline: { name: "b", since: since.toISOString(), until: until.toISOString(), programme: null, project: null }, since, until, items: [], itemsNote: "" });
  assert.deepEqual(result.metrics.find((m) => m.id === "coordination")!.after.daily.map((d) => d.value), [0.4]);
});

test("the page's usage by role is braid stats --by role, with the range before when compared", () => {
  const f = fixture(
    [{ thread: "w", role: "worker" }, { thread: "co", role: "coordinator" }],
    [{ thread: "w", input: 3000 }, { thread: "co", input: 1000 }, { thread: "w", input: 500, at: -10 * 86_400_000 }],
  );
  const view = metricsView(null, 7, f.home, NOW, { ...facts, compare: true });
  const stats = JSON.parse(statsCommand(["--by", "role", "--since", "7d", "--json"], deps(f)).stdout) as { rows: { key: string; effective: number; share: number }[] };
  assert.deepEqual(view["byRole"].map((r: any) => [r.role, r.effective, r.share]), stats.rows.map((r) => [r.key, r.effective, r.share]));
  assert.deepEqual(view["byRole"].map((r: any) => [r.role, r.was.effective, r.was.share]), [["worker", 500, 1], ["coordinator", 0, 0]]);
  assert.deepEqual(metricsView(null, 7, f.home, NOW, facts)["byRole"][0].was, null);
});

/** A message to `thread` sent at T0 + `at` whose run ends at T0 + `end`, its stored cost the whole span as the collector keeps it. */
function message(db: DatabaseSync, thread: string, at: number, end: number, role = "pm"): void {
  db.prepare("INSERT INTO messages (at, project, receiver_thread, receiver_role, sender_role, channel, kind, length, woken_calls, woken_input, run_end) VALUES (?, 'braid', ?, ?, 'coordinator', 't3', 'report', 1, 99, 99000, ?)").run(T0 + at, thread, role, T0 + end);
}

test("each call counts once, under the newest message sent before it whose run covers it", () => {
  const f = fixture([{ thread: "pm", role: "pm" }], [
    { thread: "pm", input: 100, at: 1_000 }, // the first message's
    { thread: "pm", input: 200, at: 3_000 }, // both of one run: the second's
    { thread: "pm", input: 400, at: 30_000 }, // after both runs ended: nobody's
    { thread: "pm", input: 800, at: 110_000 }, // an earlier run still works: the newer message's run is over, so the earlier one's
    { thread: "pm", input: 1600, at: 200_000 },
  ]);
  message(f.db, "pm", 500, 10_000);
  message(f.db, "pm", 2_000, 10_000);
  message(f.db, "pm", 90_000, 150_000);
  message(f.db, "pm", 100_000, 101_000);
  const c = metric("communication", ctx(f.db));
  assert.deepEqual([rowOf(c, "coordinator -> pm")["calls"], rowOf(c, "coordinator -> pm")["effective"]], [3, 100 + 200 + 800], "no call twice: at most what the receiver used");
  // A message sent before the range is not one of the range's: a call it covers is in no wake cost of the range.
  const later = rowOf(metric("communication", { ...ctx(f.db), q: { since: new Date(T0 + 95_000), until } }), "coordinator -> pm");
  assert.deepEqual([later["messages"], later["effective"]], [1, null], "the covering run is an earlier message's");
});

test("a thread with two rows is one thread with one programme", () => {
  // T3's row and the transcript's share the session; the launch row's programme is the thread's.
  const f = fixture(
    [{ thread: "mcp:one", role: "coordinator", sessions: "abc", programme: "prog-a" }, { thread: "claude:abc", role: "coordinator", sessions: "abc", programme: "prog-b", tied: "inferred" }],
    [{ thread: "claude:abc", input: 1000, at: 1_000, session: "abc" }, { thread: "mcp:one", input: 500, at: 2_000 }, { thread: "claude:abc", input: 3000, at: 50_000, session: "abc" }],
  );
  message(f.db, "mcp:one", 0, 10_000, "coordinator");
  assert.equal(rowOf(metric("communication", ctx(f.db, { programme: "prog-a" })), "coordinator -> coordinator")["effective"], 1500);
  assert.equal(metric("communication", ctx(f.db, { programme: "prog-b" })).rows.length, 0, "none of it is prog-b's");
});

test("a receiver row without the session that ran is joined with T3's sessions, for messages already stored too", async () => {
  // Two receivers, their calls under the transcript's rows: one row names no session, the other only an earlier one.
  const f = fixture(
    [
      { thread: "t3:thread:none", role: "coordinator", tied: "inferred" },
      { thread: "t3:thread:old", role: "coordinator", sessions: "earlier", tied: "inferred" },
      { thread: "claude:ran-1", role: "coordinator", sessions: "ran-1", tied: "inferred" },
      { thread: "claude:ran-2", role: "coordinator", sessions: "ran-2", tied: "inferred" },
    ],
    [{ thread: "claude:ran-1", input: 100, at: 1_000, session: "ran-1" }, { thread: "claude:ran-2", input: 200, at: 2_000, session: "ran-2" }],
  );
  message(f.db, "t3:thread:none", 0, 10_000, "coordinator");
  message(f.db, "t3:thread:old", 0, 10_000, "coordinator");
  // A receiver whose calls are nowhere: its cost is unknown, not zero.
  message(f.db, "t3:thread:gone", 0, 10_000, "coordinator");
  const path = t3("sessions", []);
  const t3db = new DatabaseSync(path);
  t3db.exec("CREATE TABLE orchestration_v2_projection_messages (message_id TEXT, thread_id TEXT, run_id TEXT, role TEXT, created_at TEXT, payload_json TEXT)");
  t3db.exec("CREATE TABLE orchestration_v2_projection_runs (run_id TEXT, completed_at TEXT)");
  for (const [thread, native] of [["thread:none", "ran-1"], ["thread:old", "earlier"], ["thread:old", "ran-2"]]) {
    t3db.prepare("INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?)").run(thread!, JSON.stringify({ nativeThreadRef: { nativeId: native } }));
  }
  t3db.close();
  const before = f.db.prepare("SELECT thread, sessions FROM threads ORDER BY thread").all().map((r) => ({ ...r }));
  assert.equal((await collect(f, path)).code, 0);
  const row = metric("communication", ctx(f.db)).rows.find((r) => r.key === "coordinator -> coordinator")!;
  assert.deepEqual([row.values["messages"], row.values["calls"], row.values["effective"], row.values["perMessage"]], [3, 2, 300, 150]);
  assert.match(row.note ?? "", /known for 2 of 3/);
  assert.deepEqual(f.db.prepare("SELECT thread, sessions FROM threads WHERE thread NOT LIKE 't3:thread:gone' ORDER BY thread").all().map((r) => ({ ...r })), before, "threads.sessions, which decides ties, is left as it is");
});

/** A merged (or not) strand of `programme`, as the item records give it. */
const strand = (id: string, programme: string | null, merged: string | null = "2026-12-05T12:00:00") => ({ id, project: "braid", programme, tier: null, launched: null, prOpened: null, merged });
const STRANDS = [strand("0001/A", "prog-a"), strand("0001/B", "prog-a"), strand("0002/A", "prog-b"), strand("0001/C", "prog-a", null), strand("0001/D", "prog-a", "2026-12-01T12:00:00")];

function paperworkFixture(): ReturnType<typeof fixture> {
  // The PM's own programme is prog-b: a message counts for its coordinator's.
  const f = fixture(
    [{ thread: "pm", role: "pm", programme: "prog-b" }, { thread: "co-a", role: "coordinator", programme: "prog-a" }, { thread: "co-b", role: "coordinator", programme: "prog-b" }, { thread: "w", role: "worker" }],
    [{ thread: "co-a", input: 1 }],
  );
  const role: Record<string, string> = { pm: "pm", "co-a": "coordinator", "co-b": "coordinator", w: "worker" };
  const put = f.db.prepare("INSERT INTO messages (at, project, sender_thread, sender_role, receiver_thread, receiver_role, channel, kind, length) VALUES (?, 'braid', ?, ?, ?, ?, ?, 'ask', 1)");
  const send = (from: string, to: string, channel = "t3") => put.run(T0, from, role[from]!, to, role[to]!, channel);
  send("pm", "co-a");
  send("co-a", "pm");
  send("co-a", "co-b"); // between coordinators
  send("co-a", "w"); // to a worker
  send("co-a", "pm", "request"); // a board question ...
  send("co-a", "pm"); // ... whose message is stored too
  send("pm", "co-b"); // another programme's
  return f;
}

test("messages between the PM and the coordinators per merged strand: each T3 message once, by the coordinator's programme", () => {
  const f = paperworkFixture();
  const rows = (extra: object = {}) => metric("paperwork", { ...ctx(f.db, extra), items: STRANDS }).rows.map((r) => [r.key, r.values["messages"], r.values["strands"], r.values["perStrand"]]);
  assert.deepEqual(rows(), [["all", 4, 3, 4 / 3], ["prog-a", 3, 2, 1.5], ["prog-b", 1, 1, 1]]);
  assert.deepEqual(rows({ programme: "prog-a" }), [["all", 3, 2, 1.5]]);
  assert.deepEqual(rows({ programme: "prog-b" }), [["all", 1, 1, 1]]);
  assert.deepEqual(rows({ project: "other" }), [["all", 0, 0, null]]);
  // No merged strand in the range: no figure, with the reason, the messages still said.
  const none = metric("paperwork", { ...ctx(f.db, { programme: "prog-a" }), items: [STRANDS[3]] }).rows[0]!;
  assert.deepEqual([none.values["messages"], none.values["strands"], none.values["perStrand"]], [3, 0, null]);
  assert.match(none.note ?? "", /^no data: no strand merged/);

  const printed = JSON.parse(statsCommand(["--metric", "paperwork", "--since", "7d", "--programme", "prog-a", "--json"], { ...deps(f), items: { facts: STRANDS } }).stdout) as { how: string; rows: { values: Record<string, number> }[] };
  // Seven days take the older strand in too.
  assert.equal(printed.rows[0]!.values["perStrand"], 1);
  const tile = (items: object[]) => metricsView("prog-a", 7, f.home, NOW, { facts: { items, itemsNote: "" } })["tiles"].find((t: { id: string }) => t.id === "paperwork");
  assert.equal(tile(STRANDS).value, "1");
  // The page and braid stats say what is counted in the same words.
  const words = "messages between the PM and the coordinators sent through T3, also one that tells of a board question or answer (the board's own record of it isn't counted); it doesn't judge whether a message was needed";
  assert.ok(printed.how.startsWith(words));
  assert.equal(tile(STRANDS).detail, `3 over 3 merged · ${words}`);
  // With every programme the page makes only the total, the same as the row "all" of braid stats.
  const all = metricsView("all", 7, f.home, NOW, { facts: { items: STRANDS, itemsNote: "" } })["tiles"].find((t: { id: string }) => t.id === "paperwork");
  assert.deepEqual([all.value, all.detail], ["1", `4 over 4 merged · ${words}`]);
  const empty = tile([]);
  assert.deepEqual([empty.value, empty.note], ["-", "no strand merged in this range"]);
});

test("the reacting share is gone: its name is unknown", () => {
  const f = paperworkFixture();
  assert.throws(() => statsCommand(["--metric", "reacting", "--since", "1d"], deps(f)), /unknown metric: reacting; the metrics are /);
});

/** A fixture T3 database with a coordinator's children: `children` are [id, driver, title, startedAt]. */
function t3(name: string, children: [string, string, string, string][] | null): string {
  const path = join(scratch, `${name}.sqlite`);
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT, payload_json TEXT)");
  if (children !== null) {
    db.exec("CREATE TABLE orchestration_v2_projection_subagents (subagent_id TEXT, thread_id TEXT, driver TEXT, started_at TEXT, updated_at TEXT, payload_json TEXT)");
    for (const [id, driver, title, at] of children) {
      const payload = { title, ...(driver === "remote" ? { remoteChild: { environmentId: "env-secret", threadId: "far-secret", label: "host-secret" } } : {}) };
      db.prepare("INSERT INTO orchestration_v2_projection_subagents VALUES (?, 'thread:co', ?, ?, ?, ?)").run(id, driver, at, at, JSON.stringify(payload));
    }
  }
  db.close();
  return path;
}

const collect = async (f: { home: string }, t3Path: string) => traceCommand(["collect"], { home: f.home, now: NOW, cwd: scratch, t3Path, configDir: join(scratch, "no-claude") });
const events = (db: DatabaseSync) => db.prepare("SELECT project, programme, braid, strand, kind, actor_thread FROM events WHERE kind = 'remote-child' ORDER BY braid").all().map((r) => ({ ...r }));

test("a child on another computer becomes one event of its parent's, and stats and the page say how many are missing", async () => {
  const f = fixture([{ thread: "t3:thread:co", role: "coordinator", braid: "0001" }], [{ thread: "t3:thread:co", input: 1000 }]);
  const path = t3("remote", [
    ["a", "remote", "💻 Work 0001/A braid: x", "2026-12-05T09:00:00.000Z"],
    ["b", "remote", "👀 Review 0002 braid: y", "2026-12-05T09:00:00.000Z"],
    ["c", "claudeAgent", "💻 Work 0001/B braid: z", "2026-12-05T09:00:00.000Z"],
  ]);
  assert.equal((await collect(f, path)).code, 0);
  await collect(f, path);
  assert.deepEqual(events(f.db), [
    { project: "braid", programme: "prog", braid: "0001", strand: "A", kind: "remote-child", actor_thread: "t3:thread:co" },
    { project: "braid", programme: "prog", braid: "0002", strand: null, kind: "remote-child", actor_thread: "t3:thread:co" },
  ]);
  assert.doesNotMatch(JSON.stringify(f.db.prepare("SELECT * FROM events").all()), /secret/);
  const note = /Not included: 2 runs of agents on another computer/;
  assert.match(statsCommand(["--since", "2d"], deps(f)).stdout, note);
  assert.match(statsCommand(["--since", "2d", "--programme", "prog", "--project", "braid"], deps(f)).stdout, note);
  assert.equal(metricsView("prog", 7, f.home, NOW, facts)["remote"], 2);
  // Another programme and another range: none, and nothing is said.
  assert.doesNotMatch(statsCommand(["--since", "2d", "--programme", "other"], deps(f)).stdout, /Not included/);
  assert.doesNotMatch(statsCommand(["--since", "2026-12-01", "--until", "2026-12-02"], deps(f)).stdout, /Not included/);
});

test("no remote child says nothing; a changed T3 layout is skipped with a reason and the collect goes on", async () => {
  const none = fixture([], []);
  assert.equal((await collect(none, t3("none", [["c", "claudeAgent", "x", "2026-12-05T09:00:00.000Z"]]))).code, 0);
  assert.deepEqual(events(none.db), []);
  assert.doesNotMatch(statsCommand(["--since", "2d"], deps(none)).stdout, /Not included/);
  const changed = fixture([], []);
  assert.equal((await collect(changed, t3("changed", null))).code, 0);
  assert.match((changed.db.prepare("SELECT value FROM meta WHERE key = 'remote_status'").get() as { value: string }).value, /^skipped: .*subagents is missing/);
  assert.ok((changed.db.prepare("SELECT value FROM meta WHERE key = 'last_collect'").get() as { value: string }).value);
});
