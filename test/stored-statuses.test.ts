import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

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
const moves = (await load("../dist/commands/moves.js")) as { backlogCommand: (root: string, args: string[], gh: Gh) => Said; dropCommand: (root: string, args: string[], gh: Gh) => Said };
const lists = (await load("../dist/commands/braids.js")) as { listBraids: (root: string, gh: Gh) => string; listDropped: (root: string, gh: Gh) => string };
const edit = (await load("../dist/commands/edit.js")) as { editItem: (root: string, args: string[]) => Said; newBraid: (root: string, args: string[]) => Said; newStrand: (root: string, args: string[]) => string };
const check = (await load("../dist/braids/check.js")) as { checkBraids: (root: string, o?: object) => { errors: string[]; warnings: string[] } };

const scratch = mkdtempSync(join(tmpdir(), "braid-stored-statuses-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

/** GitHub can't be read: statuses come from the record and the briefs. */
const noGh: Gh = () => ({ status: 1, stdout: "", stderr: "offline" });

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

test("every stored word reads: the five new ones as they are, the three older ones as their new word", () => {
  const read = (word: string) => brief.parseBrief(text("0001", word), "braids/0001-a/brief.md", "0001").status;
  assert.deepEqual(["Backlog", "Planned", "Working", "Done", "Dropped"].map(read), ["Backlog", "Planned", "Working", "Done", "Dropped"]);
  assert.deepEqual(["Outline", "To Do", "In Progress"].map(read), ["Backlog", "Planned", "Working"]);
  assert.throws(() => read("Queued"), /status must be one of Backlog, Planned, Working, Done, Dropped \(older briefs: Outline, To Do, In Progress\); got: Queued/);
  // A word from the object's prototype is no status.
  assert.equal(brief.statusWord("constructor"), null);
});

test("writers write only the new words: braid new, strand new and edit --status, an older word given included", () => {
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

test("statusOf: a move on the record wins over the stored status; without one the stored word stands", () => {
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

test("braid backlog and braid drop record their event, the item reads the new state at once, and each refuses what its state doesn't allow", () => {
  const { root, remote } = repo({
    "braids/0001-a/brief.md": text("0001", "To Do"),
    "braids/0002-b/brief.md": text("0002", "In Progress"),
    "braids/0003-c/brief.md": text("0003", "Done"),
    "braids/0004-d/brief.md": text("0004", "Outline"),
  });
  const status = (id: string) => (lists.listBraids(root, noGh).split("\n").find((x) => x.startsWith(id)) ?? "").split(/\s{2,}/)[1];
  const out = moves.backlogCommand(root, ["1"], noGh);
  assert.equal(out.stdout, "0001: Planned → Backlog, recorded on braid-requests. The brief catches up at the next commit on its branch: braid edit 0001 --status Backlog\n");
  assert.equal(out.stderr, "");
  assert.equal(status("0001"), "Backlog");
  assert.equal(git(root, "--git-dir", remote, "log", "-1", "--format=%s", "braid-requests"), "docs(record): 0001 backlog");
  assert.match(readFileSync(join(root, "braids/0001-a/brief.md"), "utf8"), /^status: To Do$/m, "no code branch is written");
  // Refusals, each with its reason; nothing is recorded.
  const before = git(root, "--git-dir", remote, "rev-parse", "braid-requests");
  assert.throws(() => moves.backlogCommand(root, ["0001"], noGh), /0001 can't move to Backlog: it is already in the backlog; nothing was recorded$/);
  assert.throws(() => moves.backlogCommand(root, ["0002"], noGh), /0002 can't move to Backlog: it has started: a started item doesn't go back to the backlog \(drop it with braid drop 0002 --why, or let it finish\)/);
  assert.throws(() => moves.backlogCommand(root, ["0003"], noGh), /0003 can't move to Backlog: it is Done/);
  assert.throws(() => moves.backlogCommand(root, ["0004"], noGh), /it is already in the backlog/, "Outline reads Backlog");
  assert.throws(() => moves.dropCommand(root, ["0003", "--why", "no longer needed"], noGh), /0003 is Done: a finished item isn't dropped/);
  assert.throws(() => moves.dropCommand(root, ["0001"], noGh), /usage: braid drop <id> --why/);
  assert.throws(() => moves.dropCommand(root, ["0001", "--why", "x", "--undo"], noGh), /usage: braid drop <id> --why/);
  assert.throws(() => moves.dropCommand(root, ["0001", "--why", "  "], noGh), /--why must say why/);
  assert.throws(() => moves.dropCommand(root, ["0001", "--undo"], noGh), /0001 is Backlog, not Dropped: there is no drop to undo/);
  assert.throws(() => moves.dropCommand(root, ["0009", "--why", "x"], noGh), /no braid 0009/);
  assert.equal(git(root, "--git-dir", remote, "rev-parse", "braid-requests"), before, "no refusal wrote the record");
  // A started item can be dropped; it reads Dropped and leaves braid list.
  const dropped = moves.dropCommand(root, ["2", "--why", "replaced by 0005", "--thread", "mcp:t"], noGh);
  assert.match(dropped.stdout, /^0002: Working → Dropped, recorded on braid-requests\./);
  const event = life.loadLifecycle(root).get("0002")?.events.at(-1);
  assert.deepEqual([event?.kind, event?.why], ["dropped", "replaced by 0005"]);
  assert.equal(status("0002"), undefined, "a dropped braid is left out of braid list");
  assert.match(lists.listBraids(root, noGh), /\nDropped: 1 \(braid list --dropped\)\n/);
  assert.throws(() => moves.dropCommand(root, ["0002", "--why", "again"], noGh), /0002 is already Dropped/);
  assert.throws(() => moves.backlogCommand(root, ["0002"], noGh), /it is Dropped: braid drop 0002 --undo moves it back to the backlog/);
});

test("the why of a drop is public: a local path, a user's home or a host is refused", () => {
  const { root, remote } = repo({ "braids/0001-a/brief.md": text("0001", "Planned") });
  for (const why of [`see ${join(root, "notes.txt")}`, "see C:\\Users\\someone\\x.md", "on /home/someone/work", "copied from build-box:/home/x"]) {
    assert.throws(() => moves.dropCommand(root, ["0001", "--why", why], noGh), /--why is published on braid-requests: leave out local paths, user and host names; nothing was recorded/, why);
  }
  assert.throws(() => moves.dropCommand(root, ["0001", "--why", "a\nb"], noGh), /--why must be one line/);
  assert.throws(() => moves.dropCommand(root, ["0001", "--why", "x".repeat(301)], noGh), /--why is 301 characters/);
  assert.equal(spawnSync("git", ["--git-dir", remote, "rev-parse", "--verify", "-q", "braid-requests"]).status, 1, "nothing recorded");
  // A route or a URL is no local path.
  moves.dropCommand(root, ["0001", "--why", "superseded: see https://example.com/a/b and /api/v1"], noGh);
});

test("braid drop --undo returns a dropped item to Backlog; braid list --dropped lists the dropped items with their why, strands too", () => {
  const { root } = repo({
    "braids/0001-a/brief.md": text("0001", "In Progress"),
    "braids/0001-a/A-x/brief.md": text("0001/A", "To Do"),
    "braids/0001-a/B-y/brief.md": text("0001/B", "To Do"),
    "braids/0002-b/brief.md": text("0002", "Planned"),
    "braids/0003-c/brief.md": text("0003", "Dropped"),
  });
  moves.dropCommand(root, ["0002", "--why", "the user chose another way"], noGh);
  moves.dropCommand(root, ["1/b", "--why", "folded into 0001/A"], noGh);
  assert.equal(lists.listDropped(root, noGh), "0001/B  Title 0001/B\n  why: folded into 0001/A\n0002  Title 0002\n  why: the user chose another way\n0003  Title 0003\n  why: no reason recorded\n");
  const list = lists.listBraids(root, noGh);
  assert.doesNotMatch(list, /0001\/B|^0002|^0003/m);
  assert.match(list, /^ {2}0001\/A {2}Planned/m);
  assert.match(list, /\nDropped: 3 \(braid list --dropped\)\n/);
  const undo = moves.dropCommand(root, ["0002", "--undo"], noGh);
  assert.match(undo.stdout, /^0002: Dropped → Backlog, recorded on braid-requests\. The brief catches up at the next commit on its branch: braid edit 0002 --status Backlog\n$/);
  assert.equal(lists.listDropped(root, noGh), "0001/B  Title 0001/B\n  why: folded into 0001/A\n0003  Title 0003\n  why: no reason recorded\n");
  assert.match(lists.listBraids(root, noGh), /^0002 {2}Backlog {2}Title 0002$/m);
  moves.dropCommand(root, ["0003", "--undo"], noGh);
  assert.match(lists.listBraids(root, noGh), /^0003 {2}Backlog {2}Title 0003$/m, "a brief dropped by hand is undone too");
});

test("braid check names a brief whose stored status is behind its record; braid edit --status catches it up and keeps the record in step", () => {
  const { root } = repo({ "braids/0001-a/brief.md": text("0001", "Planned"), "braids/0002-b/brief.md": text("0002", "Planned") });
  assert.deepEqual(check.checkBraids(root, { record: true }).warnings, []);
  moves.dropCommand(root, ["0001", "--why", "not needed"], noGh);
  moves.backlogCommand(root, ["0002"], noGh);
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
