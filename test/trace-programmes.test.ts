import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { git, load, ok, repo } from "./support/start-fixtures.ts";
import { t3Store } from "./support/t3-store.ts";

// Every thread and event counts for its own project's programme (0201/A): the ties, the kept launch records and `braid trace repair`.
// Every test has its own braid home, project list and repositories under a temporary folder.
type Out = { stdout: string; stderr: string; code: number };
const { traceCommand } = (await load("../../dist/commands/trace.js")) as { traceCommand: (args: string[], deps: object) => Promise<Out> };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand: (args: string[], deps: object) => Out };
const { launchCommand } = (await load("../../dist/commands/launch.js")) as { launchCommand: (root: string, args: string[], opts: object) => Promise<Out> };
const { metricsView } = (await load("../../dist/board/metrics.js")) as { metricsView: (programme: string | null, days: number, home: string, now: Date, options: object) => Record<string, any> };
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };
const { recordThread } = (await load("../../dist/trace/record.js")) as { recordThread: (row: () => object, home: string) => void };
const { spyOnGit } = (await load("../../dist/braids/gitio.js")) as { spyOnGit: (observer?: (args: readonly string[]) => void) => void };

const scratch = mkdtempSync(join(tmpdir(), "braid-programmes-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
process.env["CODEX_HOME"] = join(scratch, "no-codex");
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const NOW = new Date("2026-12-10T12:00:00.000Z");

let n = 0;
const plan = (slug: string, braids: readonly string[], thread = `pm-of-${slug}`): string =>
  ["---", `programme: ${slug}`, `title: ${slug}`, "goal: G", `thread: ${thread}`, "state: running", "rows:", ...braids.map((b, i) => `  - P${i + 1} | ${b} | Row | running`), "---", ""].join("\n");

/** Commits a plan (or any text) on `pm/<slug>` without leaving `main`. */
function putPlan(root: string, slug: string, text: string): void {
  const has = git(root, "branch", "--list", `pm/${slug}`) !== "";
  git(root, "switch", "-q", ...(has ? [] : ["-c"]), `pm/${slug}`);
  mkdirSync(join(root, "pm"), { recursive: true });
  writeFileSync(join(root, "pm", `${slug}.md`), text);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
}

/** A repository called `name` (it has no origin, so that is its name in the trace) with these plans: slug to braids. */
function project(name: string, plans: Record<string, readonly string[]>): string {
  const root = join(scratch, `r${++n}`, name);
  mkdirSync(join(root, "braids"), { recursive: true });
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "braid test");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "commit.gpgsign", "false");
  writeFileSync(join(root, "BRAID.md"), "---\nmain: main\nci: none\n---\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  Object.entries(plans).forEach(([slug, braids]) => putPlan(root, slug, plan(slug, braids)));
  return root;
}

interface Thread { thread: string; project?: string | null; programme?: string; braid?: string; role?: string; title?: string; sessions?: string; tied?: string; tokens?: number }

/** A home with tracing on that lists these projects (list name to folder), and the calls to run the commands with. */
function place(projects: Record<string, string>) {
  const base = join(scratch, `h${++n}`);
  const home = join(base, ".braid");
  const config = join(base, ".claude");
  mkdirSync(home, { recursive: true });
  mkdirSync(join(config, "projects"), { recursive: true });
  const path = join(home, "trace.sqlite");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-12-01T00:00:00.000Z" }));
  writeFileSync(join(home, "projects.json"), JSON.stringify({ version: 1, projects: Object.entries(projects).map(([name, p]) => ({ name, path: p })) }));
  openTrace(path).close();
  const deps = { home, configDir: config, now: NOW, cwd: scratch, caches: join(base, "none"), t3Path: join(base, "no-t3.sqlite") };
  const use = <T>(work: (db: DatabaseSync) => T): T => {
    const db = new DatabaseSync(path);
    try {
      return work(db);
    } finally {
      db.close();
    }
  };
  const rows = (sql: string): Record<string, any>[] => use((db) => (db.prepare(sql).all() as Record<string, any>[]).map((r) => ({ ...r })));
  return {
    base, home, config, path, deps, use, rows,
    collect: async (more: object = {}) => {
      const out = await traceCommand(["collect"], { ...deps, ...more });
      assert.equal(out.stderr, "");
      return out;
    },
    add: (...threads: Thread[]) =>
      use((db) => {
        for (const t of threads) {
          db.prepare("INSERT INTO threads (thread, sessions, project, programme, braid, role, title, tied, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)").run(t.thread, t.sessions ?? "", t.project ?? null, t.programme ?? null, t.braid ?? null, t.role ?? "worker", t.title ?? null, t.tied ?? "inferred");
          db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input) VALUES (?, 'claude', 'call', ?, ?, ?, 'claude-sonnet-5-5', ?, ?)").run(`c-${t.thread}`, t.thread, t.thread, t.project ?? null, NOW.getTime() - 3_600_000, t.tokens ?? 1000);
        }
      }),
    event: (kind: string, e: { project?: string; programme?: string; braid?: string; actor?: string }) =>
      use((db) => db.prepare("INSERT INTO events (at, project, programme, braid, kind, actor_thread) VALUES (?, ?, ?, ?, ?, ?)").run(NOW.getTime() - 60_000, e.project ?? null, e.programme ?? null, e.braid ?? null, kind, e.actor ?? null)),
    programmes: () => Object.fromEntries(rows("SELECT thread, programme FROM threads ORDER BY thread").map((r) => [r["thread"], r["programme"]])),
    failures: () => (existsSync(join(home, "trace-failures.json")) ? (JSON.parse(readFileSync(join(home, "trace-failures.json"), "utf8")) as { count: number }).count : 0),
  };
}

test("two projects that share a braid number each keep their own programme, from either checkout; a thread of no listed project has none", async () => {
  const a = project("alpha", { "prog-a": ["0007"] });
  const b = project("beta", { "prog-b": ["0007"] });
  for (const cwd of [a, b]) {
    // The list's name of a project is not its repository's.
    const p = place({ "list-a": a, "list-b": b });
    p.add({ thread: "a", project: "alpha", braid: "0007" }, { thread: "b", project: "beta", braid: "0007" }, { thread: "other", project: "gamma", braid: "0007" }, { thread: "unknown", braid: "0007" }, { thread: "pm", project: "beta", role: "pm", title: "PM prog-a" });
    await p.collect({ cwd });
    assert.deepEqual(p.programmes(), { a: "prog-a", b: "prog-b", other: null, pm: null, unknown: null });
  }
});

test("without a project list the checkout it runs in is read, as before", async () => {
  const a = project("alpha", { "prog-a": ["0007"] });
  const p = place({});
  p.add({ thread: "a", project: "alpha", braid: "0007" });
  await p.collect({ cwd: a });
  assert.deepEqual(p.programmes(), { a: "prog-a" });
});

test("a PM thread is tied by its thread id, whatever its project's name; an id two projects name for different programmes ties only by its own project", async () => {
  const a = project("alpha", {});
  const b = project("beta", {});
  putPlan(a, "prog-a", plan("prog-a", ["0001"], "same"));
  putPlan(b, "prog-b", plan("prog-b", ["0001"], "same"));
  putPlan(b, "prog-c", plan("prog-c", ["0002"], "only-c"));
  const p = place({ a, b });
  p.add({ thread: "t3:only-c", role: "pm" }, { thread: "t3:same", role: "pm" });
  await p.collect();
  assert.deepEqual(p.programmes(), { "t3:only-c": "prog-c", "t3:same": null });
  p.use((db) => db.prepare("UPDATE threads SET project = 'alpha' WHERE thread = 't3:same'").run());
  await p.collect();
  assert.equal(p.programmes()["t3:same"], "prog-a");
});

test("a thread titled before its braid stood in a plan gets its programme later, in the collector's project and in another", async () => {
  const a = project("alpha", { "prog-a": ["0001"] });
  const b = project("beta", { "prog-b": ["0001"] });
  const p = place({ a, b });
  p.add({ thread: "a", project: "alpha", braid: "0009", tied: "title" }, { thread: "b", project: "beta", braid: "0009", tied: "title" });
  await p.collect({ cwd: a });
  assert.deepEqual(p.programmes(), { a: null, b: null });
  putPlan(a, "prog-a", plan("prog-a", ["0001", "0009"]));
  putPlan(b, "prog-b", plan("prog-b", ["0001", "0009"]));
  await p.collect({ cwd: a });
  assert.deepEqual(p.programmes(), { a: "prog-a", b: "prog-b" });
});

test("a launch while the database is locked is kept and written with its programme by the next collect, once", async () => {
  const { root } = repo();
  putPlan(root, "prog-l", plan("prog-l", ["0001"]));
  const p = place({ proj: root });
  const lock = new DatabaseSync(p.path);
  lock.exec("BEGIN IMMEDIATE");
  const t3 = () => Promise.resolve(ok({ thread: { branch: null, worktreePath: null, pendingRequestCount: 0 } }));
  const out = await launchCommand(root, ["0001/B", "--role", "worker", "--child", "mcp:child:1"], { t3, traceHome: p.home });
  assert.equal(out.code, 0);
  lock.exec("ROLLBACK");
  lock.close();
  assert.equal(p.failures(), 1, "the lock is still counted");
  assert.deepEqual(p.programmes(), {});
  assert.match((await traceCommand(["status"], p.deps)).stdout, /wait for the next collect/);
  await p.collect();
  const row = () => p.rows("SELECT thread, project, programme, braid, strand, role, tied FROM threads");
  const expected = [{ thread: "mcp:child:1", project: row()[0]?.["project"], programme: "prog-l", braid: "0001", strand: "B", role: "worker", tied: "launch" }];
  assert.deepEqual(row(), expected);
  assert.deepEqual(readdirSync(p.home).filter((f) => f.includes("kept")), []);
  await p.collect();
  assert.deepEqual(row(), expected);
  assert.equal(p.failures(), 1);
});

test("a kept record that can't be used is counted and dropped, the others are written; an unreadable file stops nothing", async () => {
  const p = place({});
  const good = { thread: "good", project: "alpha", role: "worker", tied: "launch", at: 5, secret: "not a column" };
  writeFileSync(`${p.path}.kept.jsonl`, ["{cut off", JSON.stringify({ ...good, thread: "bad", tied: "guess" }), JSON.stringify(good), ""].join("\n"));
  await p.collect();
  assert.deepEqual(Object.keys(p.programmes()), ["good"]);
  assert.equal(p.failures(), 2);
  await p.collect();
  assert.equal(p.failures(), 2, "not tried again");
  mkdirSync(`${p.path}.kept.jsonl`);
  await p.collect();
  assert.equal(p.failures(), 3);
  assert.ok(existsSync(`${p.path}.kept.jsonl`), "left for someone to look at");
});

test("a kept record never overwrites a newer title or launch of the same thread", async () => {
  const a = project("alpha", { "prog-a": ["0007"], "prog-b": ["0008"] });
  for (const tied of ["title", "launch"]) {
    const p = place({ a });
    const row = { thread: "t", project: "alpha", tied };
    writeFileSync(`${p.path}.kept.jsonl`, `${JSON.stringify({ ...row, programme: "prog-a", braid: "0007", strand: "A", role: "worker", title: "old", at: 5 })}\n`);
    recordThread(() => ({ ...row, programme: "prog-b", braid: "0008", strand: "B", role: "reviewer", title: "new", at: 9 }), p.home);
    const seen = () => p.rows("SELECT programme, braid, strand, role, title, first_seen FROM threads");
    const newer = [{ programme: "prog-b", braid: "0008", strand: "B", role: "reviewer", title: "new", first_seen: 5 }];
    await p.collect();
    assert.deepEqual(seen(), newer);
    // The other way round: a record kept after the stored one still counts, though the collector saw the thread busy later.
    p.use((db) => db.prepare("UPDATE threads SET last_seen = 100").run());
    writeFileSync(`${p.path}.kept.jsonl`, `${JSON.stringify({ ...row, programme: "prog-a", braid: "0007", strand: "A", role: "worker", title: "newest", at: 20 })}\n`);
    await p.collect();
    assert.deepEqual(seen(), [{ programme: "prog-a", braid: "0007", strand: "A", role: "worker", title: "newest", first_seen: 5 }]);
    assert.equal(p.failures(), 0);
  }
});

test("events get their programme from project and braid, or from the thread that made them; a programme filter then finds them", async () => {
  const a = project("alpha", { "prog-a": ["0007"] });
  const b = project("beta", { "prog-b": ["0007"] });
  const p = place({ a, b });
  p.add({ thread: "t3:pm-of-prog-b", project: "beta", role: "pm" });
  p.event("hold", { project: "alpha", braid: "0007" });
  p.event("ask", { project: "beta", braid: "0007" });
  p.event("ci-wait", { project: "beta", braid: "0008" });
  p.event("compaction", { actor: "t3:pm-of-prog-b" });
  p.event("valve-ask", { actor: "pm-of-prog-b" });
  p.event("ask", { project: "alpha", actor: "pm-of-prog-b" });
  p.event("mark:mine", { programme: "prog-a" });
  await p.collect();
  assert.deepEqual(p.rows("SELECT kind, project, programme FROM events ORDER BY id").map((r) => Object.values(r)), [
    ["hold", "alpha", "prog-a"],
    ["ask", "beta", "prog-b"],
    ["ci-wait", "beta", null],
    ["compaction", "beta", "prog-b"],
    ["valve-ask", "beta", "prog-b"],
    ["ask", "alpha", null],
    ["mark:mine", null, "prog-a"],
  ]);
});

test("a hash becomes the project's name by its T3 project or its transcript folder, a worktree's too, and stays named; no path is stored", async () => {
  const a = project("alpha", { "prog-a": ["0007"] });
  const wt = join(dirname(a), "wt-of-alpha");
  git(a, "worktree", "add", "-q", wt, "-b", "w");
  const p = place({ a });
  const transcript = (folder: string, session: string, ids: string[]) => {
    const dir = join(p.config, "projects", folder.replace(/[^A-Za-z0-9]/g, "-"));
    mkdirSync(dir, { recursive: true });
    const lines = [{ type: "custom-title", customTitle: "fix 0007 quickly" }, ...ids.map((id) => ({ type: "assistant", timestamp: "2026-12-10T10:00:00.000Z", message: { id, model: "claude-opus-5-5", usage: { input_tokens: 5, output_tokens: 7 } } }))];
    writeFileSync(join(dir, `${session}.jsonl`), `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`);
  };
  transcript(wt, "sess-wt", ["m1"]);
  transcript(join(scratch, "elsewhere"), "sess-out", ["m2"]);
  p.add({ thread: "t3:app-1", braid: "0007" }, { thread: "t3:app-2", braid: "0007" });
  const t3Path = t3Store([{ id: "app-1", project: "pa" }, { id: "app-2", project: "p1" }], { pa: a });
  const seen = () => p.rows("SELECT t.thread, t.project, t.programme, c.project AS calls FROM threads t JOIN calls c ON c.thread = t.thread ORDER BY t.thread").map((r) => Object.values(r));
  await p.collect({ t3Path });
  const hash = seen()[0]?.[1];
  assert.match(hash, /^claude-[0-9a-f]{12}$/);
  const expected = [["claude:sess-out", hash, null, hash], ["claude:sess-wt", "alpha", "prog-a", "alpha"], ["t3:app-1", "alpha", "prog-a", "alpha"], ["t3:app-2", null, null, null]];
  assert.deepEqual(seen(), expected);
  // The worktree goes and its session writes on: the name stays.
  git(a, "worktree", "remove", "--force", wt);
  transcript(wt, "sess-wt", ["m1", "m3"]);
  await p.collect({ t3Path });
  assert.deepEqual(seen().filter((r) => r[0] !== "claude:sess-wt"), expected.filter((r) => r[0] !== "claude:sess-wt"));
  assert.deepEqual(seen().filter((r) => r[0] === "claude:sess-wt"), [expected[1], expected[1]]);
  const all = JSON.stringify(["meta", "threads", "calls", "events"].flatMap((t) => p.rows(`SELECT * FROM ${t}`)));
  assert.ok(!all.includes("wt-of-alpha") && !all.includes(basename(scratch)), "a stored value holds a path");
});

test("a project whose plan branches haven't moved costs one git process per collect, with threads still open", async () => {
  const roots = { a: project("alpha", Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`prog-${i}`, [`00${10 + i}`]]))), b: project("beta", { "prog-b": ["0001"] }), c: project("gamma", {}) };
  const p = place(roots);
  p.add({ thread: "tied", project: "alpha", braid: "0013" }, { thread: "open", project: "alpha", braid: "0999" });
  const count = async (): Promise<string[]> => {
    const seen: string[] = [];
    spyOnGit((args) => seen.push(args[0] ?? ""));
    try {
      await p.collect();
    } finally {
      spyOnGit(undefined);
    }
    return seen.sort();
  };
  const first = await count();
  assert.ok(first.length > 3, `the first collect reads the plans: ${first.join(" ")}`);
  assert.deepEqual(await count(), ["for-each-ref", "for-each-ref", "for-each-ref"]);
  putPlan(roots.a, "prog-3", plan("prog-3", ["0013", "0999"]));
  assert.deepEqual(await count(), ["cat-file", "for-each-ref", "for-each-ref", "for-each-ref", "ls-tree"], "only the plan that moved is read");
  assert.deepEqual(p.programmes(), { open: "prog-3", tied: "prog-3" });
});

test("two collects at once write each kept record and tie once", async () => {
  const a = project("alpha", { "prog-a": ["0007"] });
  const p = place({ a });
  writeFileSync(`${p.path}.kept.jsonl`, Array.from({ length: 50 }, (_, i) => `${JSON.stringify({ thread: `k${i}`, project: "alpha", braid: "0007", role: "worker", tied: "launch", at: 5 })}\n`).join(""));
  p.event("hold", { project: "alpha", braid: "0007" });
  const env = { ...process.env, HOME: p.base, USERPROFILE: p.base, CLAUDE_CONFIG_DIR: p.config, BRAID_T3_DB: p.deps.t3Path };
  const run = () => new Promise<string>((done) => {
    const child = spawn(process.execPath, [cli, "trace", "collect"], { env, cwd: a, stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("exit", (code) => done(`${code}${err}`));
  });
  assert.deepEqual(await Promise.all([run(), run()]), ["0", "0"]);
  assert.deepEqual(p.rows("SELECT COUNT(*) AS n, COUNT(programme) AS tied FROM threads"), [{ n: 50, tied: 50 }]);
  assert.deepEqual(p.rows("SELECT programme FROM events"), [{ programme: "prog-a" }]);
  assert.equal(p.failures(), 0);
});

/** Two projects with wrong, missing, right and orphaned programmes. */
function wrongly() {
  const a = project("alpha", { "prog-a": ["0007"] });
  const b = project("beta", { "prog-b": ["0007"], "prog-b2": ["0008"] });
  const p = place({ a, b });
  p.add(
    { thread: "right", project: "alpha", programme: "prog-a", braid: "0007", tokens: 1 },
    { thread: "wrong", project: "beta", programme: "prog-a", braid: "0007", tokens: 20 },
    { thread: "wrong-no-plan", project: "beta", programme: "prog-a", braid: "0099", tokens: 300 },
    { thread: "none", project: "beta", braid: "0008", tokens: 4000 },
    { thread: "gone", project: "beta", programme: "old-prog", braid: "0007", tokens: 50_000 },
    { thread: "moved-row", project: "beta", programme: "prog-b", braid: "0008", tokens: 600_000 },
    { thread: "unknown-project", programme: "prog-a", braid: "0007", tokens: 7_000_000 },
  );
  p.event("compaction", { project: "beta", programme: "prog-a", actor: "wrong" });
  return { ...p, a, b, all: () => JSON.stringify(["threads", "calls", "events"].map((t) => p.rows(`SELECT * FROM ${t} ORDER BY 1`))), repair: (args: string[] = [], more: object = {}) => traceCommand(["repair", ...args], { ...p.deps, ...more }), backups: () => readdirSync(p.home).filter((f) => f.includes("before-repair")) };
}
const CORRECTED = { gone: "old-prog", "moved-row": "prog-b", none: "prog-b2", right: "prog-a", "unknown-project": "prog-a", wrong: "prog-b", "wrong-no-plan": null };

test("trace repair: the dry run changes nothing and says what the real run does; the backup holds the rows as they were; a second run finds nothing", async () => {
  const w = wrongly();
  const before = w.all();
  const dry = await w.repair();
  assert.equal(dry.code, 0, dry.stderr);
  assert.equal(w.all(), before);
  assert.deepEqual(w.backups(), []);
  assert.match(dry.stdout, /beta +prog-a +prog-b +1 +20\n/);
  assert.match(dry.stdout, /beta +prog-a +none +1 +300\n/);
  assert.match(dry.stdout, /beta +none +prog-b2 +1 +4\.0k\n/);
  assert.match(dry.stdout, /Events that change programme: 1 \(1 of them/);
  assert.match(dry.stdout, /beta +no plan names its braid +1 +300\n/);
  const real = await w.repair(["--write"]);
  assert.equal(real.code, 0, real.stderr);
  assert.equal(real.stdout.split("Corrected.")[0], dry.stdout.split("Nothing was changed.")[0], "the dry run is the real run");
  assert.deepEqual(w.programmes(), CORRECTED);
  assert.deepEqual(w.rows("SELECT programme FROM events"), [{ programme: "prog-b" }]);
  assert.deepEqual(w.backups(), ["trace.before-repair-2026-12-10-120000.sqlite"]);
  const copy = new DatabaseSync(join(w.home, w.backups()[0] as string), { readOnly: true });
  assert.equal(JSON.stringify(["threads", "calls", "events"].map((t) => copy.prepare(`SELECT * FROM ${t} ORDER BY 1`).all())), before);
  copy.close();
  const again = await w.repair(["--write"]);
  assert.match(again.stdout, /^Nothing to correct\./);
  assert.equal(w.backups().length, 1, "nothing to correct: no backup");
});

test("trace repair: a listed project that can't be read clears nothing of its own, and the others are corrected", async () => {
  const w = wrongly();
  w.add({ thread: "lost", project: "delta", programme: "prog-a", braid: "0007" });
  writeFileSync(join(w.home, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "a", path: w.a }, { name: "b", path: w.b }, { name: "delta", path: join(scratch, "no-such-folder") }] }));
  // A plan of beta that can't be parsed: what beta doesn't name is unknown, so its wrong programme stays.
  putPlan(w.b, "prog-b2", "---\nnot a plan\n");
  const out = await w.repair(["--write"]);
  assert.match(out.stdout, /Not read .*: delta/);
  assert.deepEqual(w.programmes(), { ...CORRECTED, lost: "prog-a", none: null, "wrong-no-plan": "prog-a" });
  await w.collect();
  assert.equal(w.programmes()["lost"], "prog-a");
});

test("trace repair: a taken backup name, a full disk or a database that is locked corrects nothing", async () => {
  const w = wrongly();
  const before = w.all();
  const name = join(w.home, "trace.before-repair-2026-12-10-120000.sqlite");
  writeFileSync(name, "mine");
  const taken = await w.repair(["--write"]);
  assert.equal(taken.code, 1);
  assert.match(taken.stderr, /no backup could be made .*nothing was corrected/s);
  assert.equal(readFileSync(name, "utf8"), "mine");
  rmSync(name);
  // A stand-in for the full disk: SQLite's own error from the copy.
  const { prepare } = DatabaseSync.prototype;
  DatabaseSync.prototype.prepare = function (this: DatabaseSync, sql: string) {
    if (sql.startsWith("VACUUM")) {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    }
    return prepare.call(this, sql);
  } as typeof prepare;
  try {
    const full = await w.repair(["--write"]);
    assert.equal(full.code, 1);
    assert.match(full.stderr, /disk is full/);
  } finally {
    DatabaseSync.prototype.prepare = prepare;
  }
  assert.deepEqual(w.backups(), [], "no half copy stays");
  let lock: DatabaseSync | undefined;
  const locked = await w.repair(["--write"], {
    afterBackup: () => {
      lock = new DatabaseSync(w.path);
      lock.exec("BEGIN IMMEDIATE");
    },
  });
  lock?.exec("ROLLBACK");
  lock?.close();
  assert.equal(locked.code, 1);
  assert.match(locked.stderr, /locked.*nothing was corrected; the backup stays/s);
  assert.equal(w.all(), before);
});

test("trace repair killed after the backup or in the middle of the correction leaves the old rows; the next run corrects them", async () => {
  for (const hook of ["afterBackup", "beforeCommit"]) {
    const w = wrongly();
    const before = w.all();
    const script = `const { traceCommand } = await import(${JSON.stringify(pathToFileURL(join(dirname(cli), "commands", "trace.js")).href)});
      const d = JSON.parse(process.argv[1]);
      await traceCommand(["repair", "--write"], { ...d, now: new Date(d.now), ${hook}: () => process.kill(process.pid, "SIGKILL") });
      console.log("not killed");`;
    const said = await new Promise<string>((done) => {
      const child = spawn(process.execPath, ["--input-type=module", "-e", script, JSON.stringify(w.deps)], { stdio: ["ignore", "pipe", "ignore"] });
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.on("exit", () => done(out));
    });
    assert.equal(said, "", "the run was killed");
    assert.equal(w.all(), before, hook);
    assert.equal(w.backups().length, 1);
    const next = await w.repair(["--write"], { now: new Date(NOW.getTime() + 60_000) });
    assert.equal(next.code, 0, next.stderr);
    assert.deepEqual(w.programmes(), CORRECTED);
  }
});

test("braid stats and the Metrics page say how much usage has no programme, also for a chosen programme", async () => {
  const p = place({});
  p.add({ thread: "a", project: "alpha", programme: "prog-a", tokens: 3000 }, { thread: "b", project: "beta", tokens: 1000 });
  const line = /No programme: 1\.0k of the range's 4\.0k \(25\.0%\)/;
  assert.match(statsCommand(["--since", "2d"], p.deps).stdout, line);
  assert.match(statsCommand(["--since", "2d", "--programme", "prog-a"], p.deps).stdout, line);
  assert.match(statsCommand(["--since", "2d", "--project", "alpha"], p.deps).stdout, /No programme: 0 of the range's 3\.0k \(0\.0%\)/);
  assert.deepEqual(JSON.parse(statsCommand(["--since", "2d", "--programme", "prog-a", "--json"], p.deps).stdout).untagged, { effective: 1000, of: 4000 });
  for (const programme of ["prog-a", "all"]) {
    assert.deepEqual(metricsView(programme, 7, p.home, NOW, { facts: { items: [], itemsNote: null } })["untagged"], { effective: 1000, of: 4000 });
  }
});

test("a PM thread whose title names one programme of its project keeps it over a braid number from its text, for the collect and the repair (0201/J)", async () => {
  const a = project("alpha", { x: ["0007"], y: ["0008"], sim: ["0009"], "sim-v2": ["0010"] });
  const b = project("beta", { z: ["0001", "0007"] });
  const threads: Thread[] = [
    { thread: "pm", role: "pm", title: "PM y", braid: "0007" },
    { thread: "pm-two", role: "pm", title: "PM y after sim", braid: "0007" },
    { thread: "pm-longer", role: "pm", title: "PM sim-v2", braid: "0007" },
    { thread: "pm-elsewhere", role: "pm", title: "PM z", braid: "0007" },
    { thread: "coordinator", role: "coordinator", title: "PM y", braid: "0007" },
    { thread: "worker", role: "worker", title: "PM y", braid: "0007" },
  ].map((t) => ({ project: "alpha", ...t }));
  const expected = { coordinator: "x", pm: "y", "pm-elsewhere": "x", "pm-longer": "sim-v2", "pm-two": "x", worker: "x" };

  // A compaction copies its thread's braid; another event's braid is the one its command was about.
  const events = (p: ReturnType<typeof place>): void => {
    for (const [kind, actor] of [["compaction", "pm"], ["compaction", "worker"], ["ask", "pm"]] as const) {
      p.event(kind, { project: "alpha", braid: "0007", actor });
    }
    // Of another project than its thread: by its own project's braid.
    p.event("compaction", { project: "beta", braid: "0007", actor: "pm" });
  };
  const tags = (p: ReturnType<typeof place>) => p.rows("SELECT kind, actor_thread, programme FROM events ORDER BY id").map((r) => `${r["kind"]} ${r["actor_thread"]} ${r["programme"]}`);
  const expectedEvents = ["compaction pm y", "compaction worker x", "ask pm x", "compaction pm z"];

  const fresh = place({ a, b });
  fresh.add(...threads);
  events(fresh);
  await fresh.collect();
  assert.deepEqual(fresh.programmes(), expected);
  assert.deepEqual(tags(fresh), expectedEvents);

  // The repair finds them with another project's programme stored.
  const stored = place({ a, b });
  stored.add(...threads.map((t) => ({ ...t, programme: "z" })));
  events(stored);
  stored.use((db) => db.prepare("UPDATE events SET programme = 'z' WHERE project = 'alpha'").run());
  const out = await traceCommand(["repair", "--write"], stored.deps);
  assert.equal(out.code, 0, out.stderr);
  assert.deepEqual(stored.programmes(), expected);
  assert.deepEqual(tags(stored), expectedEvents);
});

test("a PM row of the same session with no name follows the row whose title wins, in one run (0201/J)", async () => {
  const a = project("alpha", { x: ["0007"], y: ["0008"] });
  const b = project("beta", { z: ["0001"] });
  const rows: Thread[] = [
    { thread: "named", role: "pm", title: "PM y", braid: "0007", project: "alpha", sessions: "s1" },
    { thread: "plain", role: "pm", project: "alpha", sessions: "s1" },
  ];
  for (const order of [rows, [...rows].reverse()]) {
    const fresh = place({ a, b });
    fresh.add(...order);
    await fresh.collect();
    assert.deepEqual(fresh.programmes(), { named: "y", plain: "y" });

    const stored = place({ a, b });
    stored.add(...order.map((t) => ({ ...t, programme: "z" })));
    const first = await traceCommand(["repair", "--write"], stored.deps);
    assert.equal(first.code, 0, first.stderr);
    assert.deepEqual(stored.programmes(), { named: "y", plain: "y" });
    assert.match((await traceCommand(["repair"], stored.deps)).stdout, /^Nothing to correct\./);
  }
});
