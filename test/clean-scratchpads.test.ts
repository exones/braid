// 0088/X: the whole-project `braid clean` lists Claude's scratchpads and removes those of braid's finished helpers that nobody touched for 7 days.
// They can't be got back, so each rule that keeps one has a case here. A scratch folder stands in for Claude's temporary folder (git-pin.ts moves
// the default one too), with scratch repositories, a scratch home and a synthetic T3 database.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { scratchHome } from "./support/git-pin.ts";
import { cleanCommand, git, load, repo, scratch, src } from "./support/start-fixtures.ts";
import { addThreads, useStore, type StoredThread } from "./support/t3-store.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const A: any = await load("../../dist/braids/artifacts.js");
const S: any = await load("../../dist/braids/scratchpads.js");
const T: any = await load("../../dist/t3/chats.js");
const F: any = await load("../../dist/t3/thread-folders.js");
const C: any = await load("../../dist/braids/citations.js");
const P: any = await load("../../dist/braids/pruned-record.js");
const Z: any = await load("../../dist/braids/sizes.js");
const { sweepCounts, sweepNames }: any = await load("../../dist/board/sweep.js");

const DAY = 86_400_000;
/** The scratch files are written now, so clean looks from 60 days on. */
const NOW = Date.now() + 60 * DAY;
const iso = (ms: number): string => new Date(ms).toISOString();
const LONG_AGO = iso(NOW - 30 * DAY);
const HEX = "0123456789abcdef";
let n = 0;
const chatId = (): string => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const WORKER = "💻 proj 0001/A worker: T";
/** A helper that has stopped long ago. */
const HELPER: Partial<StoredThread> = { parent: "coord", title: WORKER, requested: LONG_AGO, ended: LONG_AGO };

interface Case {
  readonly over?: Partial<StoredThread>;
  /** Other threads; `chat` is the case's. */
  readonly more?: (id: string, chat: string) => StoredThread[];
  /** Changes what is in the chat's folder. */
  readonly make?: (folder: string, w: World) => void;
  /** The line that names why it stays; none: it is only in the list. */
  readonly why?: RegExp;
}
const put = (folder: string, rel: string, text = "x".repeat(100)): string => {
  const p = join(folder, ...rel.split("/"));
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
  return p;
};
const young = (path: string): void => utimesSync(path, new Date(NOW - 6 * DAY), new Date(NOW - 6 * DAY));

type World = ReturnType<typeof world>;
function world() {
  const r = repo();
  const temp = mkdtempSync(join(scratch, "temp-"));
  const dir = join(temp, "claude");
  const home = mkdtempSync(join(scratch, "home-"));
  mkdirSync(join(dir, HEX), { recursive: true });
  const threads: StoredThread[] = [{ id: "coord", folder: r.root }];
  const at = (chat: string): string => join(dir, HEX, chat);
  /** A chat's folder as Claude makes it, and the thread it is tied to. */
  const add = (id: string, over: Partial<StoredThread> = {}, files = ["scratchpad/a/b.txt", "tasks/t.output"]): string => {
    const chat = chatId();
    files.forEach((f) => put(at(chat), f));
    mkdirSync(join(at(chat), "scratchpad"), { recursive: true });
    threads.push({ id, chats: [chat], ...HELPER, ...over });
    return at(chat);
  };
  const store = (): string => useStore(threads, { p1: r.root, p2: join(r.wt, "other") });
  const clean = (args: string[], extra: object = {}): Promise<string> => (cleanCommand as any)(r.root, args, { ...src(), home, claude: () => ({ dir }), ...extra }, r.env, () => new Date(NOW));
  return { ...r, temp, dir, home, threads, at, add, store, clean };
}
const chatOf = (folder: string): string => folder.split(/[\\/]/).at(-1) as string;
const lineOf = (out: string, folder: string): string => out.split("\n").filter((l) => l.includes(chatOf(folder)) && !l.startsWith(" ")).join("\n");
/** Every path under a folder. */
const tree = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).map((e) => relative(dir, join(e.parentPath, e.name))).sort();

const KEPT: Record<string, Case> = {
  running: { over: { run: "running" } },
  waiting: { over: { run: "waiting" } },
  background: { over: { tasks: [{ taskId: "t" }] } },
  subruns: { more: (id) => [{ id: `${id}-sub`, parent: id, run: "running" }] },
  endedlately: { over: { ended: iso(NOW - 6 * DAY) } },
  noend: { over: { ended: "" } },
  youngfile: { make: (f) => young(put(f, "scratchpad/a/deep/er/new.txt")) },
  person: { over: { title: "my own chat" } },
  // The thread added last is the case's own.
  toplevel: { make: (_f, w) => { delete w.threads.at(-1)?.parent; } },
  fork: { over: { rel: "fork" } },
  coordinator: { over: { title: "🧠 proj 0001 coordinator: T" } },
  pm: { over: { title: "🧭 proj pm: the plan" } },
  otherproject: { over: { project: "p2" } },
  twothreads: { more: (id, chat) => [{ id: `${id}-2`, ...HELPER, chats: [chat] }] },
  threadless: { over: { chats: [] } },
  repository: { make: (f) => git(dirname(put(f, "scratchpad/clone/x.txt")), "init", "-q"), why: /it holds a git repository or worktree/ },
  worktree: { make: (f) => put(f, "scratchpad/wt/.git", "gitdir: elsewhere"), why: /it holds a git repository or worktree/ },
  citedpath: { make: (f, w) => put(w.root, "pm/notes.md", `Measured: see ~\\Temp\\claude\\${HEX}\\${chatOf(f)}\\scratchpad\\a\\b.txt.\n`), why: /a braid's texts name a file in it, scratchpad\/a\/b\.txt/ },
  citedfolder: { make: (f, w) => put(w.root, "pm/more.md", `In \`<temp>/claude/${HEX}/${chatOf(f)}\`.\n`), why: /a braid's texts name 2 files in it/ },
  citedname: { make: (f, w) => { put(f, "scratchpad/only-in-this-one.png"); put(w.root, "braids/0001-alpha/log-3.md", "The picture is only-in-this-one.png.\n"); }, why: /name a file in it, scratchpad\/only-in-this-one\.png/ },
};

test("a whole-project clean removes the scratchpads of finished helpers untouched for 7 days, a dry run names them first; every other one stays (0088/X)", async () => {
  const w = world();
  const goes = [
    w.add("worker"), w.add("review", { title: "👀 proj 0001/B review: a title T3 cut o..." }), w.add("research", { title: "🧪 proj 0001 research: T" }), w.add("sprinter", { title: "🏃 proj 0001 sprinter: T" }),
    w.add("check", { title: "🧭 proj pm check: 0001 T" }), w.add("empty", {}, []), w.add("archived", { archived: true }), w.add("failed", { run: "failed" }), w.add("weekold", { ended: iso(NOW - 7 * DAY) }),
  ];
  const kept = new Map<string, string>();
  for (const [id, c] of Object.entries(KEPT)) {
    const folder = w.add(id, c.over);
    c.make?.(folder, w);
    w.threads.push(...(c.more?.(id, chatOf(folder)) ?? []));
    kept.set(id, folder);
  }
  // The names of the folders every scratchpad has, alone: they cite nothing.
  put(w.root, "braids/0001-alpha/log-4.md", "Notes went to `scratchpad/`, output to tasks/ and \\tasks\\.\n");
  // Not a chat's: other names beside the chats, and a file.
  const others = [put(w.dir, "made-by-an-agent/x.txt"), put(w.dir, "loose.txt"), put(join(w.dir, HEX), "notes/x.txt")];
  w.store();
  const before = tree(w.dir);
  const dry = await w.clean([]);
  assert.deepEqual(tree(w.dir), before, "a dry run removes nothing");
  assert.equal(existsSync(P.prunedFile(w.root)), false);
  for (const f of goes) {
    assert.match(lineOf(dry, f), /^would remove scratchpad .* \((worker|review|research|sprinter|check) of 0001(\/[AB])?, ended \d+ days ago, \d+ B\)$/, dry);
  }
  const out = await w.clean(["--yes"]);
  assert.deepEqual(goes.filter(existsSync), [], out);
  assert.deepEqual([...kept].filter(([, f]) => !existsSync(join(f, "scratchpad", "a", "b.txt")) || !existsSync(join(f, "tasks", "t.output"))).map(([id]) => id), [], out);
  for (const [id, f] of kept) {
    for (const said of [dry, out]) {
      const why = KEPT[id]?.why;
      if (why === undefined) {
        assert.equal(lineOf(said, f), "", id);
      } else {
        assert.match(lineOf(said, f), why, id);
      }
    }
  }
  const named = Object.values(KEPT).filter((c) => c.why !== undefined).length;
  assert.match(dry, new RegExp(`^scratchpads: ${goes.length} would be removed \\([\\d.]+ KB\\), ${named} kept$`, "m"), dry);
  // The board's hourly clean reads its counts.
  assert.match(out, new RegExp(`^scratchpads: ${goes.length} removed \\([\\d.]+ KB\\), ${named} kept$`, "m"), out);
  assert.equal(sweepCounts(out).removed, goes.length);
  assert.deepEqual(sweepNames(out).sort(), goes.map((f) => `scratchpad ${chatOf(f)}`).sort(), "no path in the board's log");
  assert.deepEqual(others.filter((f) => !existsSync(f)), []);
  assert.match(dry, new RegExp(`^ {2}${goes.length + kept.size} scratchpads under 100 MB: [\\d.]+ KB, 1 empty$`, "m"), dry);
  assert.match(out, new RegExp(`^ {2}${kept.size} scratchpads under 100 MB: [\\d.]+ KB, 0 empty\\n {2}and 3 other files and folders there, not a chat's: not measured, never removed$`, "m"), out);
  // What went is on record, and its size is forgotten.
  const record = P.readPruned(w.root);
  assert.deepEqual(record.map((p: any) => p.name).sort(), goes.map((f) => `scratchpad ${HEX}/${chatOf(f)}`).sort());
  assert.ok(record.every((p: any) => p.at === iso(NOW) && p.going === undefined && p.failed === undefined && /^0001/.test(p.item)));
  assert.equal(record.find((p: any) => p.name.endsWith(chatOf(goes[0] as string))).bytes, 200);
  assert.equal([...Z.readSizes(w.home).keys()].filter((k: string) => goes.some((f) => k.endsWith(chatOf(f)))).length, 0);
});

test("a link or junction in a scratchpad goes as a link, one in a chat's place is no chat, and their targets keep every file (0088/X)", async () => {
  const w = world();
  const outside = mkdtempSync(join(scratch, "outside-"));
  put(outside, "deep/precious.txt");
  put(outside, "top.txt");
  const f = w.add("links");
  symlinkSync(outside, join(f, "scratchpad", "a", "out"), "junction");
  symlinkSync(join(outside, "nowhere"), join(f, "scratchpad", "gone"), "junction");
  if (process.platform !== "win32") {
    symlinkSync(join(outside, "top.txt"), join(f, "scratchpad", "file-link"));
  }
  // The place of a finished helper's chat is a link to a folder elsewhere.
  const linked = w.add("linked", {}, []);
  rmSync(linked, { recursive: true });
  symlinkSync(outside, linked, "junction");
  w.store();
  const out = await w.clean(["--yes"]);
  assert.equal(existsSync(f), false, out);
  assert.match(lineOf(out, f), /^removed .*, 200 B\)$/, "what a link points at is not measured");
  assert.deepEqual(tree(outside), ["deep", join("deep", "precious.txt"), "top.txt"]);
  assert.ok(existsSync(linked), "a link is no chat's folder");
  assert.equal(lineOf(out, linked), "");
  // Claude's folder itself is a link: nothing in it is looked at.
  const g = w.add("behind");
  w.store();
  const link = join(w.temp, "link");
  symlinkSync(w.dir, link, "junction");
  assert.match(await w.clean(["--yes"], { claude: () => ({ dir: link }) }), /^Claude's scratchpads: not looked at \(.*is a link or no folder\)$/m);
  assert.ok(existsSync(g));
});

test("a helper that starts again, or a file written, between the look and the removal keeps the scratchpad (0088/X)", async () => {
  const w = world();
  const woken = w.add("woken");
  const written = w.add("written");
  const shared = w.add("shared");
  const goes = w.add("goes");
  const file = w.store();
  const progress = (line: string): void => {
    if (!line.startsWith("removing scratchpad")) {
      return;
    }
    if (line.includes(chatOf(woken))) {
      const db = new DatabaseSync(file);
      db.exec("UPDATE orchestration_v2_projection_runs SET status = 'running', completed_at = NULL WHERE thread_id = 'woken'");
      db.close();
    } else if (line.includes(chatOf(written))) {
      put(written, "scratchpad/new.txt");
    } else if (line.includes(chatOf(shared))) {
      addThreads(file, [{ id: "someone", chats: [chatOf(shared)] }]);
    }
  };
  const out = await w.clean(["--yes"], { progress });
  assert.match(lineOf(out, woken), /^keep .*goes on \(its run is running\)/, out);
  assert.match(lineOf(out, written), /^keep .*a file in it changed since it was looked through/, out);
  assert.match(lineOf(out, shared), /^keep .*no longer ties the chat to that helper alone/, out);
  assert.deepEqual([woken, written, shared, goes].map((f) => existsSync(join(f, "scratchpad", "a", "b.txt"))), [true, true, true, false]);
  assert.equal(P.readPruned(w.root).length, 1, "what stays whole is not on record");
});

const PRE = "orchestration_v2_projection_";
/** What changes in T3's database while the removal of `w-old`'s scratchpad starts, and why it stays then. */
const MEANWHILE: Record<string, { change: string | ((file: string, chat: string) => unknown); why: RegExp }> = {
  "a run again": { change: `UPDATE ${PRE}runs SET status = 'running' WHERE thread_id = 'old'`, why: /goes on \(its run is running\)/ },
  "a run of a later T3's status": { change: `UPDATE ${PRE}runs SET status = 'dreaming' WHERE thread_id = 'old'`, why: /its run is dreaming/ },
  "a turn": { change: `UPDATE ${PRE}provider_threads SET status = 'active' WHERE thread_id = 'old'`, why: /its turn is active/ },
  "a background task": { change: `UPDATE ${PRE}provider_threads SET payload_json = '{"pendingBackgroundTasks":[{}]}' WHERE thread_id = 'old' AND provider_thread_id = (SELECT min(provider_thread_id) FROM ${PRE}provider_threads WHERE thread_id = 'old')`, why: /pending background task/ },
  "a command": { change: `UPDATE ${PRE}turn_items SET status = 'running' WHERE thread_id = 'old'`, why: /a command is running/ },
  "a result on its way": { change: `UPDATE ${PRE}subagents SET completion_delivery_state = 'pending' WHERE thread_id = 'old'`, why: /a subagent's result is on its way/ },
  "a question": { change: `UPDATE ${PRE}runtime_requests SET status = 'pending' WHERE thread_id = 'old'`, why: /it waits for an answer/ },
  "a scheduled task": { change: "INSERT INTO scheduled_tasks VALUES ('st', 'old', 1, '2027-01-01', '{}')", why: /scheduled wake-up/ },
  "a known subagent runs": { change: `UPDATE ${PRE}runs SET status = 'running' WHERE thread_id = 'deep'`, why: /goes on \(its subagent deep: its run is running\)/ },
  // Each found in one way only: by the root it shares, by the time it changed, or by having no root.
  "a new subagent below the same root": { change: (f) => addThreads(f, [{ id: "new", parent: "old", root: "coord", run: "running" }]), why: /subagent new: its run is running/ },
  "a new subagent with a root of its own": { change: (f) => addThreads(f, [{ id: "new", parent: "deep", root: "new", project: "p2", updated: new Date().toISOString(), run: "running" }]), why: /subagent new: its run is running/ },
  "a new subagent without a root": { change: (f) => addThreads(f, [{ id: "new", parent: "deep", root: null, run: "running" }]), why: /subagent new: its run is running/ },
  "work without a thread": { change: `UPDATE ${PRE}provider_threads SET thread_id = NULL, status = 'active' WHERE thread_id = 'coord'`, why: /work under way that names no thread/ },
  "a run without a thread": { change: `UPDATE ${PRE}runs SET thread_id = '', status = 'running' WHERE thread_id = 'coord'`, why: /work under way that names no thread/ },
  "a thread in a way braid doesn't know": { change: (f) => { addThreads(f, [{ id: "new", project: "p2", updated: new Date().toISOString() }]); sql(f, `UPDATE ${PRE}threads SET archived_at = 'soon' WHERE thread_id = 'new'`); }, why: /archived time in another way than braid knows/ },
  "another title": { change: `UPDATE ${PRE}threads SET payload_json = json_set(payload_json, '$.title', 'my own chat') WHERE thread_id = 'old'`, why: /no longer ties the chat to that helper alone/ },
  "another project": { change: `UPDATE ${PRE}threads SET project_id = 'p2' WHERE thread_id = 'old'`, why: /no longer ties the chat/ },
  "no parent any more": { change: `UPDATE ${PRE}threads SET payload_json = json_set(payload_json, '$.lineage.relationshipToParent', 'fork') WHERE thread_id = 'old'`, why: /no longer ties the chat/ },
  "the thread is gone": { change: `DELETE FROM ${PRE}threads WHERE thread_id = 'old'`, why: /no longer ties the chat/ },
  "a second thread": { change: (f, chat) => addThreads(f, [{ id: "someone", chats: [chat] }]), why: /no longer ties the chat/ },
  "ended later": { change: `UPDATE ${PRE}runs SET completed_at = '${iso(NOW - DAY)}' WHERE thread_id = 'old'`, why: /its helper ran again/ },
  "the database missing": { change: () => { process.env["BRAID_T3_DB"] = join(scratch, "nowhere.sqlite"); }, why: /there is no T3 database/ },
  "a table gone": { change: `DROP TABLE ${PRE}subagents`, why: /has no table orchestration_v2_projection_subagents/ },
  "a column gone": { change: `ALTER TABLE ${PRE}runtime_requests RENAME COLUMN status TO state`, why: /has no column status/ },
  "a payload that is no JSON": { change: `UPDATE ${PRE}threads SET payload_json = '{' WHERE thread_id = 'old'`, why: /can't be read \(malformed JSON\)/ },
};
function sql(file: string, text: string): void {
  const db = new DatabaseSync(file);
  db.exec(text);
  db.close();
}

/** Those whose answer clean itself puts together, and one of each other kind; the rest are asked of the read alone. */
const THROUGH_CLEAN = /^(a run again|a new subagent below.*|another .*|no parent.*|the thread is gone|a second thread|ended later|the database .*|a table gone)$/;

test("the read by id before a removal keeps the scratchpad in every case the read of all threads does (0088/X)", async () => {
  const w = world();
  const f = w.add("old");
  // Its subagents: a stopped one of a stopped one.
  w.threads.push({ id: "sub", parent: "old", root: "coord" }, { id: "deep", parent: "sub", root: "coord" });
  const locks: DatabaseSync[] = [];
  const cases: typeof MEANWHILE = { ...MEANWHILE, "the database locked": { change: (file) => { const lock = new DatabaseSync(file); lock.exec("BEGIN EXCLUSIVE"); locks.push(lock); }, why: /can't be read \(database is locked\)/ } };
  for (const [name, { change, why }] of Object.entries(cases)) {
    const file = w.store();
    const since = new Date();
    const before = F.readStoredThreads();
    assert.equal(F.childGoesOn(before, "old"), null);
    const act = (): unknown => (typeof change === "string" ? sql(file, change) : change(file, chatOf(f)));
    if (THROUGH_CLEAN.test(name)) {
      let asked = 0;
      const out = await w.clean(["--yes"], { progress: (line: string) => line.startsWith("removing scratchpad") && (asked++, act()) });
      assert.equal(asked, 1, name);
      assert.match(lineOf(out, f), why, `${name}: ${out}`);
      assert.ok(existsSync(join(f, "scratchpad", "a", "b.txt")), name);
    } else {
      act();
      const now = F.readThread("old", before.threads, since);
      assert.match(now.why ?? now.goes, why, name);
    }
    // The same words from the read of all.
    const now = F.readThread("old", before.threads, since);
    assert.equal(now === null ? null : now.why === undefined ? now.goes : F.childGoesOn(now, "old"), name === "the thread is gone" ? null : F.childGoesOn(F.readStoredThreads(), "old"), name);
    locks.splice(0).forEach((lock) => lock.close());
  }
  w.store();
  const before = F.readStoredThreads();
  assert.match(F.readThread("old", before.threads, new Date(), ["coord", "lost"]).why, /doesn't have thread lost, which T3 lists/);
  const out = await w.clean(["--yes"]);
  assert.equal(existsSync(f), false, out);
});

test("the read by id goes through T3's indexes, but for the scheduled tasks (0088/X)", () => {
  const file = useStore([{ id: "coord" }, { id: "old", ...HELPER }, { id: "sub", parent: "old", root: "coord" }]);
  const before = F.readStoredThreads();
  const asked: string[] = [];
  const real = DatabaseSync.prototype.prepare;
  DatabaseSync.prototype.prepare = function (this: DatabaseSync, text: string) {
    asked.push(text);
    return real.call(this, text);
  } as typeof real;
  try {
    assert.equal(F.readThread("old", before.threads, new Date(), ["coord"]).goes, null);
  } finally {
    DatabaseSync.prototype.prepare = real;
  }
  const db = new DatabaseSync(file);
  const plans = [...new Set(asked)].filter((text) => !text.includes("pragma_table_info")).flatMap((text) => db.prepare(`EXPLAIN QUERY PLAN ${text}`).all().map((r: any) => r.detail as string));
  db.close();
  assert.ok(plans.length >= 14, plans.join("\n"));
  assert.deepEqual([...new Set(plans.filter((p) => !/^SEARCH .* USING (COVERING )?INDEX /.test(p)))], ["SCAN scheduled_tasks"], plans.join("\n"));
});

test("the names scratchpad and tasks alone cite nothing; what a text names in them does, and the artifact prune's rule is as before (0088/X)", () => {
  const w = world();
  const chat = `${HEX}/${chatId()}`;
  const own = chat.slice(HEX.length + 1);
  const cites = (text: string, rel: string): boolean => {
    put(w.root, "braids/0001-alpha/log-5.md", text);
    return C.isCited(`${own}/${rel}`, "0001", C.citations(w.root, "", new Set(["0001"]), S.SCRATCHPAD_PATH), S.SCRATCHPAD_PATH.fixed);
  };
  for (const [dir, file] of [["scratchpad", "a/b.txt"], ["tasks", "t.output"]] as const) {
    const rel = `${dir}/${file}`;
    for (const text of [`in ${dir}/`, `in \`${dir}/\`, then`, `in ${dir}\\.`, `in ${dir}`, `the my-${dir}/${file.slice(0, 1)} folder`, `in ${dir}/other.txt`]) {
      assert.equal(cites(text, rel), false, text);
    }
    for (const text of [`see ${dir}/${file}`, `see ${dir}\\${file.replace("/", "\\")}:12`, `"~\\\\${dir}\\\\${file.replace("/", "\\\\")}"`, `see ${dir}/${file.slice(0, 1)}*`, `all of ${dir}/*`, `all of ${dir}/…`, `${dir}/{x,y}`, `see ${file.split("/").at(-1)}`, `in ${chat}/${dir}/`, `in ${own}/${dir}`]) {
      assert.equal(cites(text, rel), true, text);
    }
  }
  assert.equal(cites("in scratchpad/a/", "scratchpad/a/b.txt"), true);
  assert.equal(cites("in scratchpad/my pictures/", "scratchpad/my pictures/b.txt"), true);
  // A deeper folder of the same name is one the agent made.
  assert.equal(cites("in tasks/", "scratchpad/tasks/x.txt"), true);
  put(w.root, "braids/0001-alpha/log-5.md", "in scratchpad/");
  assert.equal(C.isCited("0001/scratchpad/a.txt", "0001", C.citations(w.root, "repo", new Set(["0001"]))), true);
});

test("a removal that was stopped is finished by the next run (0088/X)", async () => {
  const w = world();
  const f = w.add("stopped");
  w.store();
  const name = `scratchpad ${HEX}/${chatOf(f)}`;
  // As a run stopped half-way leaves it: its entry marked, some of the files gone.
  P.recordPruned(w.root, { name, item: "0001/A", bytes: 200, at: iso(NOW - DAY / 24), kept: 0, going: true });
  rmSync(join(f, "tasks", "t.output"));
  const out = await w.clean(["--yes"]);
  assert.equal(existsSync(f), false, out);
  assert.deepEqual(P.readPruned(w.root).map((p: any) => [p.name, p.bytes, p.going]), [[name, 200, undefined]]);
});

test("nothing goes when T3's database is missing, locked or changed, or what goes can't be recorded; the list stays (0088/X)", async () => {
  const w = world();
  const f = w.add("old");
  const says = async (why: RegExp): Promise<void> => {
    const out = await w.clean(["--yes"]);
    assert.match(out, why);
    assert.match(out, /^ {2}1 scratchpad under 100 MB: 200 B, 0 empty$/m);
    assert.ok(existsSync(join(f, "scratchpad", "a", "b.txt")), out);
  };
  const real = w.store();
  process.env["BRAID_T3_DB"] = join(scratch, "nowhere.sqlite");
  await says(/^keep Claude's scratchpads in .*there is no T3 database.*so none is removed$/m);
  process.env["BRAID_T3_DB"] = real;
  const lock = new DatabaseSync(real);
  lock.exec("BEGIN EXCLUSIVE");
  await says(/^keep Claude's scratchpads in .*can't be read \(database is locked\).*so none is removed$/m);
  lock.exec("ROLLBACK");
  lock.exec("DROP INDEX orchestration_v2_projection_provider_threads_native_id_idx");
  lock.close();
  await says(/^keep Claude's scratchpads in .*no such index.*so none is removed$/m);
  w.store();
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  writeFileSync(P.prunedFile(w.root), "not json");
  await says(/^keep scratchpad .*the record of deletions .* can't be read, so nothing is deleted/m);
  rmSync(P.prunedFile(w.root));
  git(w.root, "remote", "set-url", "origin", join(scratch, "no-such-remote.git"));
  await says(/^keep 1 scratchpad of finished helpers: origin's branches can't be fetched/m);
});

test("a clean of one item or braid neither asks for Claude's folder nor names it; a caller without it doesn't either (0088/X)", async () => {
  const w = world();
  const f = w.add("old");
  w.store();
  let asked = 0;
  const claude = (): object => (asked++, { dir: w.dir });
  for (const args of [["0001"], ["0001/A", "--yes"], ["0001", "--yes"]]) {
    assert.doesNotMatch(await w.clean(args, { claude }), /scratchpad/i);
  }
  assert.equal(asked, 0);
  assert.doesNotMatch(await w.clean(["--yes"], { claude: undefined }), /scratchpad/i);
  assert.ok(existsSync(f));
  // No folder of Claude's on this computer: no word of it.
  assert.doesNotMatch(await w.clean(["--yes"], { claude: () => ({ dir: join(w.temp, "none") }) }), /scratchpad/i);
  assert.match(await w.clean(["--yes"], { claude: () => ({ why: "it isn't sure" }) }), /^Claude's scratchpads: not looked at \(it isn't sure\)$/m);
});

/** `cleanScratchpads` on `folders` of finished helpers, with a clock that only the walks move: 10 ms each. */
function direct(w: World, folders: readonly string[], opts: object = {}) {
  const looked: string[] = [];
  const walked: string[] = [];
  let t = NOW;
  const run = (over: object = {}): any => S.cleanScratchpads({
    home: w.home, temp: { dir: w.dir }, yes: false, now: NOW, helpers: () => new Map(folders.map((f) => [chatOf(f), { thread: chatOf(f), role: "worker", item: "0001/A", ended: NOW - 30 * DAY }])),
    goesOn: () => null, again: (_c: string, h: object) => h, fetch: () => null, cited: () => ({ paths: [], words: new Map() }), record: () => undefined, budgetMs: { check: 1000, sizes: 1000, remove: 1000 }, clock: () => t,
    files: (_base: string, path: string) => (looked.push(chatOf(path)), (t += 10), []), walk: (path: string) => (walked.push(chatOf(path)), (t += 10), 5), ...opts, ...over,
  });
  return { run, looked, walked };
}

test("only finished helpers' scratchpads are looked through, within a time limit, and the next run goes on with the others (0088/X)", () => {
  const w = world();
  const old = [w.add("a"), w.add("b"), w.add("c")];
  const other = w.add("d");
  const { run, looked, walked } = direct(w, old, { budgetMs: { check: 15, sizes: 1000, remove: 1000 } });
  const first = run();
  assert.equal(looked.length, 2);
  const unread = old.find((f) => !looked.includes(chatOf(f))) as string;
  assert.equal(first.lines[0], `may remove scratchpad ${unread} (worker of 0001/A): not looked through yet`);
  assert.match(first.lines[1], /^1 older scratchpad of finished helpers not looked through: the time limit was reached/);
  assert.equal(first.lines.length, 4);
  assert.ok(!looked.includes(chatOf(other)));
  run();
  assert.deepEqual([...new Set(looked)].sort(), old.map(chatOf).sort(), "the one left over was the next run's first");
  // The other chat, and the one not looked through at first, are only measured, once a week.
  assert.equal(walked.filter((c) => c === chatOf(other)).length, 1);
  const none = direct(w, old);
  none.run({ goesOn: () => "it goes on" });
  assert.deepEqual([none.looked, none.walked], [[], []], "a running helper's folder is not walked, and sizes are kept");
  // The limit on removals.
  const slow = direct(w, old, { yes: true, record: () => undefined });
  const removed = slow.run({ budgetMs: { check: 1000, sizes: 1000, remove: 15 } });
  assert.match(removed.lines.at(-1), /^1 scratchpad of finished helpers not removed yet: the time limit was reached/);
});

test("the list: a line for each big one, one for the rest, and ? for sizes not measured yet (0088/X)", () => {
  const w = world();
  const [big, small, more] = [w.add("a"), w.add("b"), w.add("c")];
  const MB = 1024 * 1024;
  const sizes = new Map([[chatOf(big), 300 * MB], [chatOf(small), 0], [chatOf(more), 100 * MB]]);
  const d = direct(w, [big], { goesOn: () => "running", walk: (p: string) => sizes.get(chatOf(p)) });
  assert.equal(d.run({ budgetMs: { check: 0, sizes: 0, remove: 0 } }).section, `Claude's scratchpads in ${w.dir}:\n  3 scratchpads under 100 MB or not measured yet: ?, 0 empty\n`);
  assert.equal(d.run().section, `Claude's scratchpads in ${w.dir}:\n  300 MB  ${big}  worker of 0001/A\n  100 MB  ${more}  another chat\n  and 1 scratchpad under 100 MB: 0 B, 1 empty\n`);
});

test("a walk of one that stays ends at the first sign of it (0088/X)", () => {
  const w = world();
  const [clone, young1] = [w.add("a", {}, []), w.add("b", {}, [])];
  put(clone, "scratchpad/repo/.git/HEAD");
  for (let i = 0; i < 20; i++) {
    put(clone, `scratchpad/repo/src/f${i}.ts`);
    put(young1, `scratchpad/f${i}.txt`);
  }
  young(join(young1, "scratchpad", "f0.txt"));
  const lists = new Map<string, number>();
  const files = (base: string, path: string, stop: unknown): object[] => {
    const all = A.filesUnder(base, path, stop);
    lists.set(chatOf(path), all.length);
    return all;
  };
  const { lines } = direct(w, [clone, young1], { files }).run();
  assert.deepEqual([lists.get(chatOf(clone)), lists.get(chatOf(young1))], [0, 1]);
  assert.deepEqual(lines, [`keep scratchpad ${clone} (worker of 0001/A): it holds a git repository or worktree`]);
});

test("the time limits end a walk of a huge folder, which then waits behind the others (0088/X)", () => {
  const w = world();
  const [huge, small, other] = [w.add("a", {}, []), w.add("b"), w.add("c", {}, [])];
  for (let i = 0; i < 300; i++) {
    put(huge, `scratchpad/f${i}.txt`, "x");
    put(other, `scratchpad/f${i}.txt`, "x");
  }
  // Every look at the clock takes 1 ms, and each folder and file is one: the huge ones would take 300.
  let t = NOW;
  const limits = { check: 50, sizes: 40, remove: 0 };
  const run = (): any => direct(w, [huge, small], { files: undefined, walk: undefined, clock: () => ++t, budgetMs: limits }).run();
  const first = run();
  assert.ok(t - NOW < limits.check + limits.sizes + 20, `${t - NOW} ms`);
  assert.deepEqual(first.lines.filter((l: string) => l.startsWith("may remove")).map((l: string) => l.includes(chatOf(huge))), [true, false]);
  assert.match(first.section, /^ {2}3 scratchpads under 100 MB or not measured yet: at least \d+ B \(3 not measured yet\), 0 empty$/m);
  const at = t;
  const second = run();
  assert.ok(t - at < limits.check + limits.sizes + 20, `${t - at} ms`);
  assert.match(second.lines.join("\n"), new RegExp(`^would remove scratchpad .*${chatOf(small)}`, "m"), "the huge one doesn't keep it waiting");
  // With time enough for it alone, it is looked through.
  limits.check = 1000;
  assert.match(run().lines.join("\n"), new RegExp(`^would remove scratchpad .*${chatOf(huge)} .*, 300 B\\)$`, "m"));
});

test("one that can't be read whole stays, with its reason (0088/X)", () => {
  const w = world();
  const f = w.add("a");
  const d = direct(w, [f], { yes: true, files: () => { throw new Error("EACCES: no"); } });
  assert.match(d.run().lines[0], /^keep scratchpad .*: it can't be read whole \(EACCES: no\)$/);
  assert.match(direct(w, [f], { yes: true, cited: () => ({ why: "a branch can't be read" }) }).run().lines[0], /^keep 1 scratchpad .*can't all be read: a branch can't be read$/);
  assert.ok(existsSync(join(f, "scratchpad", "a", "b.txt")));
});

test("Claude's temporary folder: as Claude Code documents it, and none when that isn't sure (0088/X)", () => {
  const base = join(scratch, "elsewhere");
  const uid = process.getuid?.() ?? 1000;
  // This process, as every test's, never gets the real one.
  assert.equal(S.claudeTemp().dir, join(scratchHome, process.platform === "win32" ? "claude" : `claude-${uid}`));
  assert.equal(S.claudeTemp({ CLAUDE_CODE_TMPDIR: base }, "win32").dir, join(base, "claude"));
  assert.equal(S.claudeTemp({ CLAUDE_CODE_TMPDIR: base }, "linux", 7).dir, join(base, "claude-7"));
  // Without an id given it asks the process, which has none to give on Windows: both cases on every system.
  const real = process.getuid;
  try {
    process.getuid = () => 8;
    assert.equal(S.claudeTemp({ CLAUDE_CODE_TMPDIR: base }, "linux").dir, join(base, "claude-8"));
    delete process.getuid;
    assert.match(S.claudeTemp({ CLAUDE_CODE_TMPDIR: base }, "linux").why, /user's id/);
  } finally {
    if (real === undefined) {
      delete process.getuid;
    } else {
      process.getuid = real;
    }
  }
  assert.match(S.claudeTemp({ CLAUDE_CODE_TMPDIR: "temp" }, "win32").why, /not an absolute path/);
  const config = mkdtempSync(join(scratch, "config-"));
  const env = { CLAUDE_CONFIG_DIR: config, CLAUDE_CODE_TMPDIR: base };
  assert.equal(S.claudeTemp(env, "win32").dir, join(base, "claude"), "no settings.json");
  writeFileSync(join(config, "settings.json"), JSON.stringify({ env: { CLAUDE_CODE_TMPDIR: join(base, "set") } }));
  assert.equal(S.claudeTemp(env, "win32").dir, join(base, "set", "claude"), "the user's settings come before the environment");
  writeFileSync(join(config, "settings.json"), "{");
  assert.match(S.claudeTemp(env, "win32").why, /settings\.json can't be read/);
});

test("the questions about chats go through T3's indexes, and a row without a driver or an instance ties a chat too (0088/X)", () => {
  const [one, two, three] = [chatId(), chatId(), chatId()];
  const file = useStore([{ id: "a", ...HELPER, chats: [one, two] }, { id: "b", ...HELPER, chats: [three] }]);
  const db = new DatabaseSync(file);
  const helpers = ["a", "b"].map((thread) => ({ thread, role: "worker", item: "0001/A" }));
  assert.deepEqual([...T.helperChats(helpers, file).keys()].sort(), [one, two, three].sort());
  const native = (chat: string) => JSON.stringify({ nativeThreadRef: { nativeId: chat }, pendingBackgroundTasks: [] });
  const add = db.prepare("INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?, 'idle', ?, ?, ?)");
  add.run("x1", null, native(two), null, null);
  add.run("x2", "c", native(three), "zz", "Other");
  assert.deepEqual([...T.helperChats(helpers, file).keys()], [one]);
  const asked: string[] = [];
  const real = DatabaseSync.prototype.prepare;
  DatabaseSync.prototype.prepare = function (this: DatabaseSync, sql: string) {
    asked.push(sql);
    return real.call(this, sql);
  } as typeof real;
  try {
    T.helperChats(helpers, file);
  } finally {
    DatabaseSync.prototype.prepare = real;
  }
  const plans = asked.filter((sql) => sql.includes("orchestration_v2")).flatMap((sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r: any) => r.detail as string));
  db.close();
  assert.ok(plans.length >= 5);
  assert.deepEqual(plans.filter((p) => !/^SEARCH .* USING (COVERING )?INDEX /.test(p)), [], plans.join("\n"));
});

test("a scratchpad's record says so in braid doctor's words, and the file is read back (0088/X)", async () => {
  const w = world();
  w.add("old");
  w.store();
  await w.clean(["--yes"]);
  assert.match(readFileSync(P.prunedFile(w.root), "utf8"), /"scratchpad 0123456789abcdef\//);
});
