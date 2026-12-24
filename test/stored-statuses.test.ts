import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";
import { canForceDrop } from "../web/src/dropForce.ts";

// 0162/A: stored statuses in the board's words (Backlog, Planned, Working, Done, Dropped), the older words still read,
// and the moves made from any checkout: braid backlog, braid drop --why and --undo, recorded on braid-requests.

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
type Said = { stdout: string; stderr: string };
type Gh = (root: string, args: readonly string[]) => { status: number; stdout: string; stderr: string };
const brief = (await load("../dist/braids/brief.js")) as { parseBrief: (text: string, file: string, id: string) => { status: string }; statusWord: (w: string) => string | null };
const life = (await load("../dist/braids/lifecycle.js")) as {
  statusOf: (stored: string, l: object | undefined, pr: object | null) => { status: string; accepted: string | null };
  loadLifecycle: (root: string) => ReadonlyMap<string, { events: { kind: string; why?: string }[] }>;
};
type Src = { gh?: Gh; t3?: (root: string, args: readonly string[]) => Promise<{ status: number; stdout: string; stderr: string }> };
const moves = (await load("../dist/commands/moves.js")) as { backlogCommand: (root: string, args: string[], src: Src) => Said; dropCommand: (root: string, args: string[], src: Src) => Promise<Said> };
const lists = (await load("../dist/commands/braids.js")) as { listBraids: (root: string, gh: Gh) => string; listDropped: (root: string, gh: Gh) => string };
const edit = (await load("../dist/commands/edit.js")) as { editItem: (root: string, args: string[]) => Said; newBraid: (root: string, args: string[]) => Said; newStrand: (root: string, args: string[]) => string };
const check = (await load("../dist/braids/check.js")) as { checkBraids: (root: string, o?: object) => { errors: string[]; warnings: string[] } };

const scratch = mkdtempSync(join(tmpdir(), "braid-stored-statuses-"));
process.env.BRAID_WORKTREES_DIR = join(scratch, "worktrees");
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

/** GitHub can't be read: statuses come from the record and the briefs. */
const noGh: Gh = () => ({ status: 1, stdout: "", stderr: "offline" });
const ok = (data: unknown) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
/** A T3 stub: the listed threads, each shown in the worktree folder `folders[threadId]` (`<number>-<letter>`, or `<number>` for a story). */
const t3With = (threads: { threadId: string; status: string }[] = [], folders: Record<string, string> = {}) => (root: string, args: readonly string[]) =>
  Promise.resolve(args[1] === "list" ? ok(threads) : ok({ thread: { worktreePath: folders[args[2] ?? ""] === undefined ? null : join(process.env.BRAID_WORKTREES_DIR as string, basename(root), folders[args[2] ?? ""] ?? ""), pendingRequestCount: 0 } }));
/** GitHub answers with no PR; no running thread. */
const S: Src = { gh: () => ok([]), t3: t3With() };
/** GitHub and T3 both answer, with no PR and no running thread: the drop guard can say "nothing under way". */
const D: Src = { gh: () => ok([]), t3: t3With() };

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", ["-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};

const text = (id: string, status: string) => `---\nid: '${id}'\ntitle: Title ${id}\nstatus: ${status}\n---\n\n## Goal\n\nG.\n`;

/** A clone of a bare remote, with these briefs committed on main. */
function repo(files: Record<string, string>): { root: string; remote: string } {
  const base = mkdtempSync(join(scratch, "r-"));
  const remote = join(base, "remote.git");
  git(base, "init", "-q", "--bare", "remote.git");
  const root = join(base, "c");
  git(base, "init", "-q", "-b", "main", root);
  configureRepo(root, { user: ["t", "t@example.com"], origin: remote });
  for (const [path, t] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), t);
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "push", "-q", "origin", "main");
  return { root, remote };
}

test("every stored word reads: the five new ones as they are, the three older ones as their new word", async () => {
  const read = (word: string) => brief.parseBrief(text("0001", word), "braids/0001-a/brief.md", "0001").status;
  assert.deepEqual(["Backlog", "Planned", "Working", "Done", "Dropped"].map(read), ["Backlog", "Planned", "Working", "Done", "Dropped"]);
  assert.deepEqual(["Outline", "To Do", "In Progress"].map(read), ["Backlog", "Planned", "Working"]);
  assert.throws(() => read("Queued"), /status must be one of Backlog, Planned, Working, Done, Dropped \(older briefs: Outline, To Do, In Progress\); got: Queued/);
  // A word from the object's prototype is no status.
  assert.equal(brief.statusWord("constructor"), null);
});

test("writers write only the new words: braid new, strand new and edit --status, an older word given included", async () => {
  const { root } = repo({ "README.md": "x\n" });
  edit.newBraid(root, ["One", "--no-fetch"]);
  const file = join(root, "braids/0001-one/brief.md");
  assert.match(readFileSync(file, "utf8"), /^status: Planned$/m, "braid new writes Planned");
  edit.newBraid(root, ["Two", "--no-fetch", "--status", "Backlog"]);
  assert.match(readFileSync(join(root, "braids/0002-two/brief.md"), "utf8"), /^status: Backlog$/m);
  edit.newStrand(root, ["0001", "Part", "--no-fetch"]);
  assert.match(readFileSync(join(root, "braids/0001-one/A-part/brief.md"), "utf8"), /^status: Planned$/m, "strand new writes Planned");
  edit.editItem(root, ["0001", "--status", "In Progress"]);
  assert.match(readFileSync(file, "utf8"), /^status: Working$/m, "an older word is written as its new one");
  edit.editItem(root, ["0001", "--status", "outline"]);
  assert.match(readFileSync(file, "utf8"), /^status: Backlog$/m);
  // A brief in an older word is rewritten in the new one by any edit.
  writeFileSync(file, text("0001", "To Do"));
  edit.editItem(root, ["0001", "--order", "5"]);
  assert.match(readFileSync(file, "utf8"), /^status: Planned$/m);
  assert.throws(() => edit.editItem(root, ["0001", "--status", "Doing"]), /status must be one of Backlog, Planned, Working, Done, Dropped; got: Doing/);
});

test("statusOf: a move on the record wins over the stored status; without one the stored word stands", async () => {
  const at = (h: number) => `2026-12-15T${String(h).padStart(2, "0")}:00:00Z`;
  const l = (...kinds: string[]) => ({ id: "0001", events: kinds.map((k, i) => (k === "dropped" ? { kind: k, at: at(i), why: "w", thread: null } : k === "started" ? { kind: k, at: at(i), thread: null, branch: "b" } : { kind: k, at: at(i), thread: null })) });
  const s = (stored: string, record: object | undefined, pr: object | null = null) => life.statusOf(stored, record, pr).status;
  const merged = { number: 1, url: "u", state: "merged", checks: "passing", mergedAt: at(9) };
  assert.equal(s("Planned", l("backlog")), "Backlog");
  assert.equal(s("Working", l("started", "dropped")), "Dropped", "a drop wins over a started item");
  assert.equal(s("Planned", l("dropped"), merged), "Dropped", "and over a merged PR");
  assert.equal(s("Planned", l("dropped", "backlog")), "Backlog", "the undo of a drop");
  assert.equal(s("Dropped", l("dropped", "backlog")), "Backlog", "the brief caught up with the drop, not yet with its undo");
  assert.equal(s("Backlog", l("backlog", "planned")), "Planned", "planned lifts a stored Backlog");
  assert.equal(s("Working", l("backlog", "planned")), "Working", "and never takes a stored Working back");
  assert.equal(s("Backlog", l("backlog", "planned", "started")), "Working");
  assert.equal(s("Dropped", undefined), "Dropped", "a stored Dropped with no record");
  assert.equal(s("Backlog", l("started")), "Backlog", "a record with no move of its own leaves a stored Backlog, as Outline was");
  assert.equal(s("Planned", l("started")), "Working");
});

test("braid backlog and braid drop record their event, the item reads the new state at once, and each refuses what its state doesn't allow", async () => {
  const { root, remote } = repo({
    "braids/0001-a/brief.md": text("0001", "To Do"),
    "braids/0002-b/brief.md": text("0002", "In Progress"),
    "braids/0003-c/brief.md": text("0003", "Done"),
    "braids/0004-d/brief.md": text("0004", "Outline"),
  });
  const status = (id: string) => (lists.listBraids(root, noGh).split("\n").find((x) => x.startsWith(id)) ?? "").split(/\s{2,}/)[1];
  const out = moves.backlogCommand(root, ["1"], S);
  assert.equal(out.stdout, "0001: Planned → Backlog, recorded on braid-requests. The brief catches up at the next commit on its branch: braid edit 0001 --status Backlog\n");
  assert.equal(out.stderr, "");
  assert.equal(status("0001"), "Backlog");
  assert.equal(git(root, "--git-dir", remote, "log", "-1", "--format=%s", "braid-requests"), "docs(record): 0001 backlog");
  assert.match(readFileSync(join(root, "braids/0001-a/brief.md"), "utf8"), /^status: To Do$/m, "no code branch is written");
  // Refusals, each with its reason; nothing is recorded.
  const before = git(root, "--git-dir", remote, "rev-parse", "braid-requests");
  assert.throws(() => moves.backlogCommand(root, ["0001"], S), /0001 can't move to Backlog: it is already in the backlog; nothing was recorded$/);
  assert.throws(() => moves.backlogCommand(root, ["0002"], S), /0002 can't move to Backlog: it has started: a started item doesn't go back to the backlog \(drop it with braid drop 0002 --why, or let it finish\)/);
  assert.throws(() => moves.backlogCommand(root, ["0003"], S), /0003 can't move to Backlog: it is Done/);
  assert.throws(() => moves.backlogCommand(root, ["0004"], S), /it is already in the backlog/, "Outline reads Backlog");
  await assert.rejects(() => moves.dropCommand(root, ["0003", "--why", "no longer needed"], D), /0003 is Done: a finished item isn't dropped/);
  await assert.rejects(() => moves.dropCommand(root, ["0001"], D), /usage: braid drop <id> --why/);
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "x", "--undo"], D), /usage: braid drop <id> --why/);
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "  "], D), /--why must say why/);
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--undo"], D), /0001 is Backlog, not Dropped: there is no drop to undo/);
  await assert.rejects(() => moves.dropCommand(root, ["0009", "--why", "x"], D), /no braid 0009/);
  assert.equal(git(root, "--git-dir", remote, "rev-parse", "braid-requests"), before, "no refusal wrote the record");
  // A started item can be dropped; it reads Dropped and leaves braid list.
  const dropped = await moves.dropCommand(root, ["2", "--why", "replaced by 0005", "--thread", "mcp:t"], D);
  assert.match(dropped.stdout, /^0002: Working → Dropped, recorded on braid-requests\./);
  const event = life.loadLifecycle(root).get("0002")?.events.at(-1);
  assert.deepEqual([event?.kind, event?.why], ["dropped", "replaced by 0005"]);
  assert.equal(status("0002"), undefined, "a dropped braid is left out of braid list");
  assert.match(lists.listBraids(root, noGh), /\nDropped: 1 \(braid list --dropped\)\n/);
  await assert.rejects(() => moves.dropCommand(root, ["0002", "--why", "again"], D), /0002 is already Dropped/);
  assert.throws(() => moves.backlogCommand(root, ["0002"], S), /it is Dropped: braid drop 0002 --undo moves it back to the backlog/);
});

test("the why of a drop is public: a local path, a user's home or a host is refused", async () => {
  const { root, remote } = repo({ "braids/0001-a/brief.md": text("0001", "Planned") });
  for (const why of [`see ${join(root, "notes.txt")}`, "see C:\\Users\\someone\\x.md", "on /home/someone/work", "copied from build-box:/home/x"]) {
    await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", why], D), /--why would be published on braid-requests and name a local path \(.+\): write a path relative to the repository .*; nothing was recorded/, why);
  }
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "a\nb"], D), /--why must be one line/);
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "x".repeat(301)], D), /--why is 301 characters/);
  assert.equal(spawnSync("git", ["--git-dir", remote, "rev-parse", "--verify", "-q", "braid-requests"]).status, 1, "nothing recorded");
  // A route or a URL is no local path.
  await moves.dropCommand(root, ["0001", "--why", "superseded: see https://example.com/a/b and /api/v1"], D);
});

test("braid drop --undo returns a dropped item to Backlog; braid list --dropped lists the dropped items with their why, strands too", async () => {
  const { root } = repo({
    "braids/0001-a/brief.md": text("0001", "In Progress"),
    "braids/0001-a/A-x/brief.md": text("0001/A", "To Do"),
    "braids/0001-a/B-y/brief.md": text("0001/B", "To Do"),
    "braids/0002-b/brief.md": text("0002", "Planned"),
    "braids/0003-c/brief.md": text("0003", "Dropped"),
  });
  await moves.dropCommand(root, ["0002", "--why", "the user chose another way"], D);
  await moves.dropCommand(root, ["1/b", "--why", "folded into 0001/A"], D);
  assert.equal(lists.listDropped(root, noGh), "0001/B  Title 0001/B\n  why: folded into 0001/A\n0002  Title 0002\n  why: the user chose another way\n0003  Title 0003\n  why: no reason recorded\n");
  const list = lists.listBraids(root, noGh);
  assert.doesNotMatch(list, /0001\/B|^0002|^0003/m);
  assert.match(list, /^ {2}0001\/A {2}Planned/m);
  assert.match(list, /\nDropped: 3 \(braid list --dropped\)\n/);
  const undo = await moves.dropCommand(root, ["0002", "--undo"], D);
  assert.match(undo.stdout, /^0002: Dropped → Backlog, recorded on braid-requests\. The brief catches up at the next commit on its branch: braid edit 0002 --status Backlog\n$/);
  assert.equal(lists.listDropped(root, noGh), "0001/B  Title 0001/B\n  why: folded into 0001/A\n0003  Title 0003\n  why: no reason recorded\n");
  assert.match(lists.listBraids(root, noGh), /^0002 {2}Backlog {2}Title 0002$/m);
  await moves.dropCommand(root, ["0003", "--undo"], D);
  assert.match(lists.listBraids(root, noGh), /^0003 {2}Backlog {2}Title 0003$/m, "a brief dropped by hand is undone too");
});

test("braid check names a brief whose stored status is behind its record; braid edit --status catches it up and keeps the record in step", async () => {
  const { root } = repo({ "braids/0001-a/brief.md": text("0001", "Planned"), "braids/0002-b/brief.md": text("0002", "Planned") });
  assert.deepEqual(check.checkBraids(root, { record: true }).warnings, []);
  await moves.dropCommand(root, ["0001", "--why", "not needed"], D);
  moves.backlogCommand(root, ["0002"], S);
  const warned = check.checkBraids(root, { record: true });
  assert.deepEqual(warned.errors, []);
  assert.deepEqual(warned.warnings, [
    "braids/0001-a/brief.md: status Planned is behind the record on braid-requests, where 0001 reads Dropped (braid edit 0001 --status Dropped)",
    "braids/0002-b/brief.md: status Planned is behind the record on braid-requests, where 0002 reads Backlog (braid edit 0002 --status Backlog)",
  ]);
  assert.deepEqual(check.checkBraids(root).warnings, [], "the board's check doesn't read the record");
  // Catching up writes only the brief: the record already says so.
  assert.equal(edit.editItem(root, ["0001", "--status", "Dropped"]).stdout, "Updated 0001\n");
  assert.equal(edit.editItem(root, ["0002", "--status", "Backlog"]).stdout, "Updated 0002\n");
  assert.deepEqual(check.checkBraids(root, { record: true }).warnings, []);
  // Planning a backlogged item records `planned` too, so the record doesn't keep it in the backlog.
  assert.equal(edit.editItem(root, ["0002", "--status", "Planned"]).stdout, "Updated 0002; recorded Planned on braid-requests\n");
  assert.equal(life.loadLifecycle(root).get("0002")?.events.at(-1)?.kind, "planned");
  assert.deepEqual(check.checkBraids(root, { record: true }).warnings, []);
  assert.match(lists.listBraids(root, noGh), /^0002 {2}Planned/m);
  // What the record would read otherwise is refused with the command that moves it.
  assert.throws(() => edit.editItem(root, ["0001", "--status", "Working"]), /0001 reads Dropped on the record \(braid-requests\), so --status Working wouldn't show: braid drop 0001 --undo first; nothing changed/);
  assert.throws(() => edit.editItem(root, ["0002", "--status", "Dropped"]), /drop it with braid drop 0002 --why "<reason>"/);
  assert.match(readFileSync(join(root, "braids/0001-a/brief.md"), "utf8"), /^status: Dropped$/m, "a refused edit writes nothing");
});

// Fix round of 0162/A's review: one rule for "finished", one for dependencies, and no drop over work under way.

const coordinate = (await load("../dist/commands/coordinate.js")) as { nextCommand: (root: string, args: string[], src: object) => Promise<string> };
const wake = (await load("../dist/board/wake.js")) as { braidDoneOn: (root: string, main: string, prs: () => null) => (n: string) => boolean | "dropped" | null };
const req = (await load("../dist/braids/requests.js")) as { conditionEnding: (r: object, c: object) => { state: string; text?: string } | null };
const plan = (await load("../dist/braids/plan.js")) as { planNotes: (p: object, done: ReadonlyMap<string, boolean | "dropped"> | null) => string[] };
const lifeMore = (await load("../dist/braids/lifecycle.js")) as { goalMerged: (pr: object | null, strands: object[]) => boolean; recordEvent: (root: string, id: string, e: object) => unknown };
const model = (await load("../dist/board/model.js")) as { toCard: (b: object, gh: object, t3?: object, sig?: object) => { lane: string; status: string; strands: { id: string; status: string; lane: string; waitingOn: string | null }[] } };

const dropEvent = (root: string, id: string) => lifeMore.recordEvent(root, id, { kind: "dropped", at: new Date().toISOString(), why: "not needed", thread: null });

test("braid drop refuses an item with a running agent or an open PR, naming them; --force drops it anyway", async () => {
  const { root, remote } = repo({ "braids/0001-a/brief.md": text("0001", "Working"), "braids/0002-b/brief.md": text("0002", "Working") });
  const running: Src = { gh: () => ok([]), t3: t3With([{ threadId: "w", status: "running" }], { w: "0001" }) };
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "not needed"], running), /^UsageError: 0001 has work under way: a worker of 0001 is running\. Stop it first, or drop it anyway with --force; nothing was recorded$/);
  const openPr: Src = { gh: () => ok([{ number: 7, url: "https://github.com/o/r/pull/7", state: "OPEN", headRefName: "braid/0002-b", statusCheckRollup: [] }]), t3: t3With() };
  // 5cyq: a source that can't be read is not "nothing under way": the drop is refused, naming it, and --force still drops.
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "not needed"], { gh: noGh, t3: t3With() }), /0001 can't be checked for work under way: GitHub could not be read.*--force; nothing was recorded/);
  const t3Down = (): Promise<{ status: number; stdout: string; stderr: string }> => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is down" });
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--why", "not needed"], { gh: () => ok([]), t3: t3Down }), /0001 can't be checked for work under way: T3 could not be read.*--force; nothing was recorded/);
  await assert.rejects(() => moves.dropCommand(root, ["0002", "--why", "not needed"], openPr), /0002 has work under way: PR #7 of 0002 is open\. Stop it first, or drop it anyway with --force/);
  assert.equal(spawnSync("git", ["--git-dir", remote, "rev-parse", "--verify", "-q", "braid-requests"]).status, 1, "nothing recorded");
  assert.match((await moves.dropCommand(root, ["0001", "--why", "not needed", "--force"], { gh: noGh, t3: t3Down })).stdout, /^0001: Working → Dropped/);
  assert.match((await moves.dropCommand(root, ["0002", "--why", "not needed", "--force"], openPr)).stdout, /^0002: Working → Dropped/);
  await assert.rejects(() => moves.dropCommand(root, ["0001", "--undo", "--force"], D), /usage: braid drop/);
});

test("the board offers Drop anyway after each refusal --force passes, and after no other", async () => {
  const { root } = repo({ "braids/0001-a/brief.md": text("0001", "Working") });
  const refusal = (args: string[], src: Src) => moves.dropCommand(root, args, src).then(() => assert.fail("dropped"), (e: Error) => e.message);
  const drop = ["0001", "--why", "not needed"];
  const t3Down = (): Promise<{ status: number; stdout: string; stderr: string }> => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is down" });
  const passable: [RegExp, Src][] = [
    [/has work under way/, { gh: () => ok([]), t3: t3With([{ threadId: "w", status: "running" }], { w: "0001" }) }],
    [/GitHub could not be read/, { gh: noGh, t3: t3With() }],
    [/T3 could not be read/, { gh: () => ok([]), t3: t3Down }],
  ];
  for (const [which, src] of passable) {
    const message = await refusal(drop, src);
    assert.match(message, which);
    assert.equal(canForceDrop(message), true, message);
  }
  // The usage line names [--force] and is no refusal to pass with it.
  const usage = await refusal(["0001"], D);
  assert.match(usage, /usage: braid drop/);
  assert.equal(canForceDrop(usage), false, usage);
});

test("with GitHub or T3 unreadable, braid drop names what the other shows to be under way, then each unread source, and the board offers Drop anyway", async () => {
  const { root } = repo({ "braids/0001-a/brief.md": text("0001", "Working"), "braids/0002-b/brief.md": text("0002", "Working") });
  const refusal = (id: string, src: Src) => moves.dropCommand(root, [id, "--why", "not needed"], src).then(() => assert.fail("dropped"), (e: Error) => e.message);
  const running = t3With([{ threadId: "w", status: "running" }], { w: "0001" });
  const t3Down = (): Promise<{ status: number; stdout: string; stderr: string }> => Promise.resolve({ status: 1, stdout: "", stderr: "T3 is down" });
  const openPr = () => ok([{ number: 7, url: "https://github.com/o/r/pull/7", state: "OPEN", headRefName: "braid/0002-b", statusCheckRollup: [] }]);
  const cases: [string, Src, RegExp][] = [
    ["0001", { gh: noGh, t3: running }, /^0001 has work under way: a worker of 0001 is running; GitHub could not be read \(.+\)\. Stop it first, or drop it anyway with --force; nothing was recorded$/],
    ["0002", { gh: openPr, t3: t3Down }, /^0002 has work under way: PR #7 of 0002 is open; T3 could not be read \(.+\)\. Stop it first, or drop it anyway with --force; nothing was recorded$/],
    ["0001", { gh: noGh, t3: t3Down }, /^0001 can't be checked for work under way: GitHub could not be read \(.+\); T3 could not be read \(.+\); try again, or drop it anyway with --force; nothing was recorded$/],
  ];
  for (const [id, src, said] of cases) {
    const message = await refusal(id, src);
    assert.match(message.replace(/^UsageError: /, ""), said);
    assert.equal(canForceDrop(message), true, message);
  }
});

test("a dropped dependency holds its dependants, and next, start and the board say why", async () => {
  const strand = (id: string, status: string, deps: string[] = []) => text(id, status).replace("---\n\n", `dependencies: [${deps.map((d) => `'${d}'`).join(", ")}]\n---\n\n`);
  const { root } = repo({
    "BRAID.md": "---\ngate: x\nmain: main\nci: none\nmodels: {}\n---\n",
    "braids/0001-a/brief.md": text("0001", "Working"),
    "braids/0001-a/A-x/brief.md": strand("0001/A", "Planned"),
    "braids/0001-a/B-y/brief.md": strand("0001/B", "Planned", ["0001/A"]),
  });
  dropEvent(root, "0001/A");
  const why = "depends on dropped 0001/A: drop it too or change its dependencies";
  const next = await coordinate.nextCommand(root, ["1"], S);
  assert.match(next, new RegExp(`0001/B: ${why}`));
  const start = (await load("../dist/commands/start.js")) as { startCommand: (root: string, args: string[], src: object, env: object) => Promise<string> };
  // A drop needs no PR: it is the reason given, GitHub read or not.
  await assert.rejects(() => start.startCommand(root, ["0001/B"], { ...S, gh: noGh }, { BRAID_WORKTREES_DIR: join(scratch, "wt") }), new RegExp(`0001/B is not ready: ${why}`));
  // The board: the dropped strand in Done, its dependant saying why it waits.
  const b = (id: string, status: string, deps: string[] = []) => ({ id, title: id, status, labels: [], dependencies: deps, related: [], order: null, delivery: null, autonomy: null, body: "", sections: [] });
  const braid = { number: "0001", folder: "braids/0001-a", source: null, logs: [], hasReport: false, brief: b("0001", "Working"), strands: [{ letter: "A", folder: "braids/0001-a/A-x", source: null, logs: [], hasReport: false, brief: b("0001/A", "Dropped") }, { letter: "B", folder: "braids/0001-a/B-y", source: null, logs: [], hasReport: false, brief: b("0001/B", "Planned", ["0001/A"]) }] };
  const card = model.toCard(braid, { status: { state: "ok" }, prs: new Map() }, { status: { state: "ok" }, threads: new Map(), coordinators: new Map() });
  assert.deepEqual(card.strands.map((s) => [s.id, s.status, s.lane, s.waitingOn]), [["0001/A", "Dropped", "Done", null], ["0001/B", "Planned", "To Do", "dropped 0001/A: drop it too or change its dependencies"]]);
});

test("everything else reads a dropped item as finished: a wait on it ends saying so, its braid's merge isn't held, plan notes say dropped", async () => {
  const { root } = repo({ "braids/0001-a/brief.md": text("0001", "Planned"), "braids/0002-b/brief.md": text("0002", "Planned") });
  dropEvent(root, "0001");
  const done = wake.braidDoneOn(root, "main", () => null);
  assert.deepEqual([done("0001"), done("0002")], ["dropped", false]);
  const wait = { id: "0002", kind: "question", text: "t", at: "2026-12-15T00:00:00Z", thread: null, doneWhen: "braid:0001" };
  assert.deepEqual(req.conditionEnding(wait, { pr: () => null, braidDone: done }), { state: "met", who: "board", text: "braid 0001 was dropped; it will not merge" });
  assert.deepEqual(req.conditionEnding(wait, { pr: () => null, braidDone: () => true }), { state: "met", who: "board", text: "braid 0001 merged into main" });
  const merged = { number: 1, url: "u", state: "merged", checks: "passing", mergedAt: "2026-12-15T10:00:00Z" };
  assert.equal(lifeMore.goalMerged(merged, [{ status: "Done", pr: null }, { status: "Dropped", pr: null }]), true, "a dropped strand doesn't hold the braid's merge");
  assert.equal(lifeMore.goalMerged(merged, [{ status: "Working", pr: null }]), false);
  const rows = { rows: [{ row: 3, braid: "0001", state: "running" }, { row: 4, braid: "0001", state: "dropped" }, { row: 5, braid: "0002", state: "running" }] };
  assert.deepEqual(plan.planNotes(rows, new Map<string, boolean | "dropped">([["0001", "dropped"], ["0002", false]])), ["row 3 says running but braid 0001 is Dropped: the board reads the row dropped from the braid; write dropped"]);
});
