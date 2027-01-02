// 0093/B: a text a person or an agent gives for a public record branch is refused before anything is written when it names a local
// path, this machine's user or host name, a Tailscale name or an IP address; the refusal names the words found and says what to write
// instead. What the board writes itself, and what is on the record already, is never refused. Every name here is made up.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Private: any = await load("../../dist/braids/private-text.js");
const Cleanup: any = await load("../../dist/braids/cleanup-request.js");
const Inbox: any = await load("../../dist/commands/inbox.js");
const Moves: any = await load("../../dist/commands/moves.js");
const Wait: any = await load("../../dist/commands/waitfor.js");
const Pauses: any = await load("../../dist/commands/pauses.js");
const Edit: any = await load("../../dist/commands/edit.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");

const THREAD = "c0001111-aaaa-4bbb-8ccc-333333333333";
const NAMES = ["robinvale", "MARLOW-PC7"];
before(() => Private.namesForTest(NAMES));
after(() => Private.namesForTest(undefined));

/** A text with a planted word of every kind, and how a refusal names each and says what to write instead. */
const PLANTED = "Ask Robinvale on marlow-pc7: box.tail1234.ts.net at 10.0.0.12 holds C:\\Users\\someone\\notes.txt and /home/someone/todo.md";
const NAMED = [
  "a local path (C:\\Users\\someone\\notes.txt, /home/someone/todo.md)",
  "this machine's user or host name (Robinvale, marlow-pc7)",
  "a Tailscale name (box.tail1234.ts.net)",
  "an IP address (10.0.0.12)",
];
const INSTEAD = 'write a path relative to the repository (~ for the home folder) or "the user" or "the PC" or "a phone" instead; ';

const words = (text: string, names = NAMES): string[] => Private.privateIn(text, ".", names).flatMap((f: any) => [`${f.kind}: ${f.words.join(" | ")}`]);

test("the check gives the kind and every word it found, each once", () => {
  assert.deepEqual(words("fine words"), []);
  assert.deepEqual(words("robinvale and Robinvale on MARLOW-PC7, robinvale again"), ["this machine's user or host name: robinvale | Robinvale | MARLOW-PC7"]);
  assert.deepEqual(words("(D:\\work\\x), then 'E:\\My Files\\y' and /tmp/z."), ["a local path: D:\\work\\x | E:\\My Files\\y | /tmp/z"]);
  assert.deepEqual(words("fe80::1, 2001:db8:0:0:0:0:2:1, 192.168.1.20 and a.b.ts.net"), ["a Tailscale name: a.b.ts.net", "an IP address: 192.168.1.20 | fe80::1 | 2001:db8:0:0:0:0:2:1"]);
  // A name inside a path is named with the path, and what follows the path on its line is still read.
  assert.deepEqual(words("C:\\Users\\robinvale\\x on 10.0.0.12"), ["a local path: C:\\Users\\robinvale\\x", "an IP address: 10.0.0.12"]);
  assert.deepEqual(words("copied from build-box:/home/x"), ["a local path: build-box:/home/x"]);
});

test("a four-part number passes only when the text says it is a version; the refusal says how", () => {
  for (const text of ["Resolve version 21.2.0.5", "versions 21.2.0.5 and 21.1.2.10", "Version: `21.2.0.5`, 21.1.2.10 or 20.0.0.1", "version number 10.0.26300.1"]) {
    assert.deepEqual(words(text), [], text);
  }
  for (const text of ["version 192.168.7.20", "## Version\n\n192.168.7.20", "IP version: 10.1.2.3", "versions 21.2.0.5 and 100.101.102.103"]) {
    assert.equal(words(text).length, 1, `${text}: a home, office or tailnet address is never a version`);
  }
  for (const text of ["Resolve 21.2.0.5", "the version on 203.0.113.7", "version 3 at 203.0.113.7", "conversion 203.0.113.7", "version 21.2.0.5 runs on 203.0.113.7", "version 21.2.0.5. 203.0.113.7"]) {
    assert.equal(words(text).length, 1, text);
  }
  assert.throws(() => Private.checkPublicText(".", "b", [["the text", "Resolve 21.2.0.5"]], "nothing was pushed", NAMES), /21\.2\.0\.5 may be harmless.*braid log <braid_id> "Public: 21\.2\.0\.5, <what it is>"/);
});

test("what only looks private is judged once, in a log of any braid here; what is private stays refused", (t) => {
  const root = mkdtempSync(join(tmpdir(), "braid-public-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const log = join(root, "braids", "0001-first", "A-part");
  mkdirSync(log, { recursive: true });
  const check = (text: string, typed = false) => Private.checkPublicText(root, "b", [["the text", text]], "nothing was pushed", NAMES, typed);
  const say = (...lines: string[]) => writeFileSync(join(log, "log-2027-01-01-c0001111.md"), `## 2027-01-01 10:00Z\n\n${lines.join("\n\n")}\n`);
  const text = "Resolve 21.2.0.5, write to ana@firm.rs";
  assert.throws(() => check(text), /21\.2\.0\.5, ana@firm\.rs may be harmless/);
  // Without a word on what it is, nothing is judged.
  say("Public: 21.2.0.5", "Decided: 21.2.0.5 stays, because it is the newest");
  assert.throws(() => check(text), /an IP address \(21\.2\.0\.5\)/);
  say("Public: 21.2.0.5, Resolve's version");
  assert.throws(() => check(text), (e: Error) => /an email address \(ana@firm\.rs\)/.test(e.message) && !e.message.includes("21.2.0.5"));
  say("Public: 21.2.0.5, Resolve's version", "Public: ana@firm.rs, made up for the form's test data");
  check(text);
  assert.deepEqual(Private.publicLines(log).map((p: any) => p.line), ["21.2.0.5, Resolve's version", "ana@firm.rs, made up for the form's test data"]);
  // A braid that uses a word another one judged: its reviewer is shown that line, and only that.
  const other = join(root, "braids", "0002-second");
  mkdirSync(join(other, "run"), { recursive: true });
  writeFileSync(join(other, "run", "notes.md"), "Tried with 21.2.0.5.\n");
  assert.deepEqual(Private.publicLinesFor(root, other), ["21.2.0.5, Resolve's version"]);
  // Another number is another question.
  assert.throws(() => check("21.2.0.6"), /21\.2\.0\.6/);
  for (const home of ["10.0.0.12", "192.168.1.20", "172.16.3.4", "100.101.5.6", "169.254.1.1", "fe80::1", "fd7a:115c:a1e0::1"]) {
    say(`Public: ${home}, only a number`);
    assert.throws(() => check(`at ${home}`), (e: Error) => e.message.includes(home) && !e.message.includes("braid log"), home);
  }
  // On the board the user reads the refusal: no log.
  assert.throws(() => check("21.2.0.5", true), (e: Error) => e.message.includes('put the word "version" before it') && !e.message.includes("braid log"));
});

test("an email address that names nobody passes", () => {
  for (const text of ["git@github.com:someone/tool.git", "noreply@anthropic.com", "no-reply@firm.rs", "ana@example.com", "bo@shop.example", "x@y.test", "12+me@users.noreply.github.com", "icon@2x.png", "actions/checkout@v4.2.1", "@scope/tool@1.2.3", "https://ana@firm.rs/x"]) {
    assert.deepEqual(words(text), [], text);
  }
  assert.deepEqual(words("ask ana.b@firm.co.rs, or <ana@firm.rs>"), ["an email address: ana.b@firm.co.rs | ana@firm.rs"]);
});

test("a word GitHub has already passes; a new one beside it is refused alone", () => {
  const was = () => "at 203.0.113.7";
  Private.checkPublicText(".", "b", [["the text", "still at 203.0.113.7", was]], "nothing was pushed", NAMES);
  assert.throws(() => Private.checkPublicText(".", "b", [["the text", "at 203.0.113.7 and 203.0.113.8", was]], "nothing was pushed", NAMES), /an IP address \(203\.0\.113\.8\)/);
});

test("a name next to a hyphen is refused; inside a longer word it passes", () => {
  for (const text of ["fix-robinvale-path", "robinvale-fork", "the-robinvale", "marlow-pc7-old"]) {
    assert.equal(words(text).length, 1, text);
  }
  for (const text of ["robinvales", "xrobinvale", "robinvalé"]) {
    assert.deepEqual(words(text), [], text);
  }
});

test("ordinary text passes", () => {
  for (const text of ["release 1.2.3 at 12:30", "~/.braid/ and ~/notes", "see src/a.ts:19/:33 and :327-335", "braid worker :37", "bound to 127.0.0.1, not 0.0.0.0", "http://127.0.0.1:7800/#x", "https://example.com/a/b and /api/v1", "github.com/robinvales/braid", "B"]) {
    assert.deepEqual(words(text), [], text);
  }
});

const NAME = "this machine's user or host name: robinvale";

test("the owner in a GitHub repository address passes when it is the machine's user name, and only there", () => {
  for (const text of [
    "https://github.com/robinvale/repo", "https://github.com/robinvale/repo/pull/1#issuecomment-2", "see github.com/robinvale/repo/pull/1.", "[PR](https://github.com/Robinvale/repo/pull/1)",
    "https://api.github.com/repos/robinvale/repo/pulls/1", "git@github.com:robinvale/repo.git", "https://github.com/robinvale/a and github.com/robinvale/b",
  ]) {
    assert.deepEqual(words(text), [], text);
  }
  for (const text of [
    "robinvale", "github.com/robinvale/repo by robinvale", "https://github.com/robinvale/repo/tree/fix-robinvale", "https://github.com/acme/robinvale", "https://github.com/acme/repo/blob/main/robinvale.md",
    "https://github.com/robinvale", "https://api.github.com/users/robinvale/repos", "https://robinvale@github.com/acme/repo", "git@github.com:acme/robinvale",
    "https://github.com.example.org/robinvale/repo", "https://notgithub.com/robinvale/repo", "notgithub.com/robinvale/repo", "https://my-github.com/robinvale/repo", "https://example.org/github.com/robinvale/repo",
    "https://github.com@example.org/robinvale/repo", "git@github.com.example.org:robinvale/repo", "git@notgithub.com:robinvale/repo", "https://example.org/robinvale/repo",
  ]) {
    assert.deepEqual(words(text), [NAME], text);
  }
});

test("a URL-encoded path into a home folder is a path: on a drive anyone's, else this machine's user's; an encoded route passes", () => {
  for (const path of ["C%3A%5CUsers%5Csomeone%5Cx.md", "c%253A%255CUsers%255Csomeone", "C:%5CUsers%5Csomeone", "%2Fhome%2Frobinvale%2Fcode", "Users%2Frobinvale"]) {
    assert.deepEqual(words(`at ${path}, now`), [`a local path: ${path.replace(/^%2F/, "")}`], path);
  }
  assert.deepEqual(words("http://127.0.0.1:7800/?file=file%3A%2F%2F%2FC%3A%2FUsers%2Frobinvale%2Fx"), ["a local path: C%3A%2FUsers%2Frobinvale%2Fx"]);
  for (const text of ["https://example.com/?next=%2Fhome%2Fdashboard", "https%3A%2F%2Fexample.com%2Fhome%2Fx", "https%3A%2F%2Fgithub.com%2Frobinvale%2Frepo", "%2Fhome%2Frobinvales"]) {
    assert.deepEqual(words(text), [], text);
  }
});

test("the check finds a path exactly where scrub takes one out", () => {
  const prefixes = ["/srv/checkouts/proj", "/home/ann lee"];
  const texts = [
    "it is busy", "see D:\\a b\\c: busy", "at \\\\files\\share\\x", "open file://workstation/srv/share now", "buildbox:/home/x.git", "in /srv/checkouts/proj/src: busy", "/api/home/x", "https://example.com/home/x", "in /home/ann lee/code: busy",
    "`/tmp/x y/z` is locked", "3/4 left", "/braid hold", "cc -I/home/x/inc", "/var/lib/x/y", "at \"C:\\Program Files\\x\" now",
  ];
  let found = 0;
  for (const text of texts) {
    const paths: { path: string; at: number }[] = Cleanup.pathsIn(text, prefixes);
    assert.equal(paths.length > 0, Cleanup.scrub(text, prefixes) !== text, text);
    for (const p of paths) {
      assert.equal(text.slice(p.at, p.at + p.path.length), p.path);
      found += 1;
    }
  }
  assert.ok(found === 8, `${found} paths`);
});

test("a path that starts with ~ passes, and the words inside it still go through the other checks", () => {
  assert.deepEqual(words("in ~/.braid/logs/x.md and `~/code/my notes/y`, or ~\\work\\z"), []);
  assert.deepEqual(words("in ~/code/robinvale/x"), ["this machine's user or host name: robinvale"]);
  assert.deepEqual(words("in ~\\backup\\marlow-pc7\\x"), ["this machine's user or host name: marlow-pc7"]);
  assert.deepEqual(words("in ~/hosts/box.tail1234.ts.net/x"), ["a Tailscale name: box.tail1234.ts.net"]);
  assert.deepEqual(words("in ~/hosts/10.0.0.12/x"), ["an IP address: 10.0.0.12"]);
  // The home folder written out is a path, whoever's it is.
  for (const path of ["C:\\Users\\someone\\code\\x", "/home/someone/code/x", "/Users/someone/code/x"]) {
    assert.deepEqual(words(`in ${path}`), [`a local path: ${path}`]);
  }
});

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};

/** `world()` with a running programme `demo` that lists 0001 and 0002, its plan on `pm/demo`. */
function programme() {
  const w = world();
  const pm = join(w.root, "..", "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", `---\nprogramme: demo\ntitle: "Demo"\ngoal: "g"\nstate: running\nthread: ${THREAD}\nlimit: 2\nrows:\n  - P1 | 0001 | Alpha | running\n  - P2 | 0002 | Beta | planned\n---\n\n# Demo\n`);
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "plan");
  git(pm, "push", "-q", "origin", "pm/demo");
  git(w.root, "fetch", "-q", "origin");
  return w;
}

const tips = (remote: string): string => git(remote, "for-each-ref", "--format=%(refname) %(objectname)");

test("every command that publishes a text refuses each kind, naming the field and the word, and writes nothing", async () => {
  const w = programme();
  Inbox.noteCommand(w.root, w.root, ["--idea", "a clean idea"]);
  const entry = /Noted idea (\S+)/.exec(Inbox.noteCommand(w.root, w.root, ["--idea", "another"]).stdout)?.[1] ?? "";
  const head = w.headOf("braid/0002-story");
  const cmd = { ...w.opts, env: {} };
  // Clean requests to answer, change, forward, withdraw and estimate; each stays as it is through every refusal.
  const at = "2026-12-01T10:00:00.000Z";
  const open = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "Which?", at, thread: THREAD }).handle;
  const toPm = Rec.openRequest(w.root, { id: "0002", kind: "question", text: "Which?", at, thread: THREAD, to: "pm" }).handle;
  const closed = Rec.openRequest(w.root, { id: "0001/A", kind: "question", text: "Which?", at, thread: THREAD }).handle;
  Cmd.answerCommand(w.root, w.root, [closed, "this one"], cmd);
  const file = join(w.root, "..", "text.md");
  const inFile = (t: string): string => (writeFileSync(file, t), file);
  const ask = (...args: string[]) => Cmd.askCommand(w.root, ["0002", ...args, "--thread", THREAD], cmd);
  const commands: readonly (readonly [name: string, field: string, branch: string, run: (text: string) => unknown])[] = [
    ["note", "the note", "braid-inbox", (t) => Inbox.noteCommand(w.root, w.root, ["--idea", t])],
    ["note --ref", "--ref", "braid-inbox", (t) => Inbox.noteCommand(w.root, w.root, ["--idea", "clean", "--ref", t])],
    ["inbox drop", "--why", "braid-inbox", (t) => Inbox.inboxCommand(w.root, ["drop", entry, "--why", t])],
    ["new", "the title", "braid-records", async (t) => Edit.newBraid(w.root, [t])],
    ["drop", "--why", "braid-records", (t) => Moves.dropCommand(w.root, ["0002", "--why", t], w.opts)],
    ["wait --for pm", "what the braid waits for", "pm/demo", (t) => Wait.waitForCommand(w.root, ["1", t, "--for", "pm"], { gh: w.opts.gh, env: {} })],
    ["hold", "the hold's words", "braid-records", (t) => Pauses.holdCommand(w.root, ["1", t, "--thread", THREAD], w.opts)],
    ["hold --waits-for", "what the hold waits for", "braid-records", (t) => Pauses.holdCommand(w.root, ["1", "fine", "--waits-for", t, "--thread", THREAD], w.opts)],
    ["hold --programme", "the hold's words", "pm/demo", (t) => Pauses.holdCommand(w.root, ["--programme", "demo", t, "--thread", THREAD], w.opts)],
    ["wait --for <braid>", "the text", "braid-records", (t) => Wait.waitForCommand(w.root, ["1", t, "--for", "2", "--thread", THREAD], cmd)],
    ["wait --until", "the text", "braid-records", (t) => Wait.waitForCommand(w.root, ["1", t, "--until", "2h", "--thread", THREAD], cmd)],
    ["ask", "the text", "braid-records", (t) => ask(t, "--context", "Why.")],
    ["ask --file", "the text", "braid-records", (t) => ask("--file", inFile(t), "--context", "Why.")],
    ["ask --option", "option B", "braid-records", (t) => ask("Which?", "--context", "Why.", "--option", "Now", "--option", t)],
    ["ask --context", "the context", "braid-records", (t) => ask("Which?", "--context", t)],
    ["ask --context-file", "the context", "braid-records", (t) => ask("Which?", "--context-file", inFile(t))],
    ["ask --key", "--key", "braid-records", (t) => ask("Which?", "--context", "Why.", "--key", t)],
    ["ask pm/<slug>", "the text", "braid-records", (t) => Cmd.askCommand(w.root, ["pm/demo", t, "--context", "Why."], cmd)],
    ["handover", "the context", "braid-records", (t) => Cmd.handoverCommand(w.root, ["0002", "--head", head, "--context", t, "--thread", THREAD], cmd)],
    ["forward --note", "--note", "braid-records", (t) => Cmd.forwardCommand(w.root, [toPm, "--note", t], cmd)],
    ["answer", "the answer", "braid-records", (t) => Cmd.answerOrChange(w.root, w.root, [open, t], cmd)],
    ["answer --file", "the answer", "braid-records", (t) => Cmd.answerOrChange(w.root, w.root, [open, "--file", inFile(t)], cmd)],
    ["answer --reason", "--reason", "braid-records", (t) => Cmd.answerOrChange(w.root, w.root, [toPm, "yes", "--from", "pm", "--reason", t], cmd)],
    ["answer --change", "the answer", "braid-records", (t) => Cmd.answerOrChange(w.root, w.root, [closed, t, "--change"], cmd)],
    ["answer --change --reason", "--reason", "braid-records", (t) => Cmd.answerOrChange(w.root, w.root, [closed, "yes", "--change", "--from", "pm", "--reason", t], cmd)],
    ["withdraw", "--why", "braid-records", (t) => Cmd.withdrawCommand(w.root, [open, "--why", t])],
    ["eta", "the why", "braid-records", (t) => Cmd.etaCommand(w.root, [open, "2h", t], cmd)],
    ["accept --review", "--review", "braid-records", (t) => acceptCommand(w.root, ["0002", "--head", head, "--review", t, "--thread", THREAD], w.opts)],
  ];
  const before = tips(w.remote);
  assert.match(before, /refs\/heads\/braid-inbox /);
  for (const [name, field, branch, run] of commands) {
    await assert.rejects(async () => run(PLANTED), (e: Error) => {
      assert.ok(e.message.startsWith(`${field} would be published on ${branch} and name ${NAMED.join(" and ")}: ${INSTEAD}nothing `), `${name}: ${e.message}`);
      return true;
    }, name);
  }
  assert.equal(tips(w.remote), before, "no record branch moved");
  // `--done-when` takes only its own forms, and a time is stored as an ISO time, so no words get in through it.
  assert.throws(() => ask("Which?", "--context", "Why.", "--done-when", PLANTED), /--done-when is answered, pr:<n>/);
  // The same commands with clean words go through.
  assert.match(ask("Which?", "--context", "Why.", "--option", "Now", "--key", "security"), /question request opened/);
  assert.match(Cmd.etaCommand(w.root, [open, "2h", "after lunch"], cmd), /expected by/);
  assert.match(await Cmd.answerOrChange(w.root, w.root, [closed, "the other", "--change"], cmd), /answer changed by the user: the other/);
  assert.match(Cmd.withdrawCommand(w.root, [open, "--why", "settled"]), /withdrawn: settled/);
  // A link to a repository whose owner is also the user name goes through, where a link is what is asked for.
  const link = "https://github.com/robinvale/repo/pull/6#issuecomment-1";
  assert.match(Inbox.noteCommand(w.root, w.root, ["--idea", "clean", "--ref", link]).stdout, /Noted idea/);
  const fresh = world();
  assert.match(await acceptCommand(fresh.root, ["0002", "--head", fresh.headOf("braid/0002-story"), "--review", link, "--thread", THREAD], fresh.opts), /0002/);
});

test("a request already on the record with a path in it still forwards and closes, and the board's own writes are never refused", async () => {
  const w = world();
  const planted = "Look at C:\\Users\\someone\\x on robinvale";
  // As an older braid, or the board itself, wrote it: the record write has no check.
  const old = Rec.openRequest(w.root, { id: "0001", kind: "question", text: planted, context: planted, at: "2026-12-01T10:00:00.000Z", thread: THREAD, to: "pm" });
  assert.match(Cmd.forwardCommand(w.root, [old.handle], w.opts), /forwarded to the user/);
  assert.match(Cmd.answerCommand(w.root, w.root, [old.handle, "yes"], w.opts), /answered by the user: yes/);
  const other = Rec.openRequest(w.root, { id: "0002", kind: "question", text: planted, at: "2026-12-01T10:00:00.000Z", thread: THREAD });
  const ended = await Rec.endRequestAsync(w.root, other.code, { state: "withdrawn", who: "board", text: planted });
  assert.deepEqual([ended.ended, Rec.closing(ended.request).text], [true, planted]);
});

// 0197: the gaps left by 0093.

test("a bare /home, /media or /private folder reads as a route; with a further folder, a machine's name or a macOS folder it is a path", () => {
  for (const text of ["see /home/dashboard.", "GET /media/uploads/ now", "the /private/members) page", "/home/robinvales"]) {
    assert.deepEqual(words(text), [], text);
  }
  for (const path of ["/home/someone/todo.md", "/media/disk/films", "/private/members/x", "/private/var", "/private/tmp", "/private/etc", "/private/var/folders"]) {
    assert.deepEqual(words(`in ${path} now`), [`a local path: ${path}`], path);
  }
  for (const path of ["/home/robinvale", "/media/Robinvale", "/private/marlow-pc7"]) {
    assert.deepEqual(words(`in ${path}`), [`a local path: ${path}`], path);
  }
  assert.deepEqual(words("open file:///home/someone"), ["a local path: /home/someone"]);
  assert.deepEqual(words("copied from build-box:/home/x"), ["a local path: build-box:/home/x"]);
});

test("a folder name the path reading stops in is a path when folders follow it; a route in prose still passes", () => {
  for (const [text, path] of [
    ["/home/John Smith/notes.txt", "/home/John"],
    ["/media/My Disk/x", "/media/My"],
    ["/private/My Stuff/x", "/private/My"],
    ["/home/John\tSmith/notes.txt", "/home/John"],
    ["/media/My\tDisk/x", "/media/My"],
    ["/private/My\tStuff/x", "/private/My"],
    ["/home/o'brien/x", "/home/o"],
    ["/media/usb (old)/x", "/media/usb"],
    ["/media/My Disk\\x", "/media/My"],
  ] as const) {
    assert.deepEqual(words(`in ${text}`), [`a local path: ${path}`], text);
  }
  for (const text of [
    "open /home/dashboard and see the list", "GET /media/uploads and /api/v1", "the /private/members page, see https://example.com/a/b", "go to /home/settings (or /help)", "the /home/dashboard route\nand src/a.ts",
  ]) {
    assert.deepEqual(words(text), [], text);
  }
});

test("a shortened IPv6 address needs a digit", () => {
  assert.deepEqual(words("db::add, a::b and Vec::default"), []);
  for (const address of ["fe80::1", "2001:db8::a", "a::b1"]) {
    assert.deepEqual(words(`at ${address} now`), [`an IP address: ${address}`], address);
  }
});

test("a home path split by a line break at its first folder is still a path", () => {
  for (const [text, path] of [
    ["in /home/\nsomeone/code", "/home/someone/code"],
    ["in /home\r\n/someone/code", "/home/someone/code"],
    ["in /\nhome/someone/code", "/home/someone/code"],
    ["in C:\\Users\\\nsomeone\\x", "C:\\Users\\someone\\x"],
    ["in C:\\\nUsers\\someone\\x", "C:\\Users\\someone\\x"],
  ] as const) {
    assert.deepEqual(words(text), [`a local path: ${path}`], text);
  }
  assert.deepEqual(words("for all Users\nand /home\nof the app"), []);
});

/** Nothing written in the checkout: no brief made or changed. */
const clean = (root: string): string => git(root, "status", "--porcelain");

test("strand new and edit --title refuse a title or --slug that names a private detail, and write nothing", () => {
  const w = world();
  const refused = (run: () => unknown, field: string, nothing: string): void => {
    assert.throws(run, (e: Error) => e.message.startsWith(`${field} would be published on braid-records and name `) && e.message.endsWith(`; ${nothing}`), field);
  };
  for (const title of ["Fix D:\\work\\secret", "Clean up for Robinvale", "Reach box.tail1234.ts.net", "Serve on 10.0.0.12"]) {
    refused(() => Edit.newStrand(w.root, ["0001", title, "--no-fetch"]), "the title", "nothing was created");
    refused(() => Edit.editItem(w.root, ["0001", "--title", title]), "the title", "nothing changed");
  }
  refused(() => Edit.newStrand(w.root, ["0001", "Fine", "--slug", "for-robinvale", "--no-fetch"]), "--slug", "nothing was created");
  assert.equal(clean(w.root), "");
  assert.match(Edit.newStrand(w.root, ["0001", "A clean title", "--no-fetch"]), /^Created 0001\//);
  Edit.editItem(w.root, ["0001", "--title", "Another clean title"]);
  assert.notEqual(clean(w.root), "");
});

const BAD_THREAD = "C:\\Users\\someone\\thread-12345678";

test("a --thread or --child that names a private detail is refused; a T3 thread id always passes", () => {
  for (const value of [BAD_THREAD, "robinvale-thread-1", "box.tail1234.ts.net", "thread-10.0.0.12"]) {
    for (const args of [["--thread", value], [`--thread=${value}`], ["--thread", value, "--thread", THREAD]]) {
      assert.throws(() => Private.checkThreadText("ask", args, "."), /^Error: --thread would be published on a public record branch and name .*; nothing was recorded$/, args.join(" "));
    }
  }
  assert.throws(() => Private.checkThreadText("launch", ["--child", BAD_THREAD], "."), /--child would be published/);
  // A machine named like a part of an id or like T3's own words changes nothing.
  const id = "f55a1ed0-cafe-4f4c-b52b-99e0c05201d8";
  for (const real of [id, `mcp:${id}`, `mcp:launch:${id}`, `thread:delegated-task:command%3Amcp%3A${id}%3Adelegate-task%3A${id}`]) {
    Private.checkThreadText("ask", ["--thread", real], ".", ["cafe", "launch", "task"]);
  }
});

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

test("every command that stores a --thread refuses a private one, and handover and accept their texts, with exit 1; nothing is written", () => {
  const w = programme();
  const before = tips(w.remote);
  const head = w.headOf("braid/0002-story");
  const run = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: w.root, encoding: "utf8" });
  const thread = ["--thread", BAD_THREAD];
  const commands: string[][] = [
    ["ask", "0002", "Which?", "--context", "Why.", ...thread],
    ["handover", "0002", "--head", head, "--context", "Why.", ...thread],
    ["answer", "0002", "yes", ...thread],
    ["start", "0002", ...thread],
    ["launch", "0002", "--role", "worker", ...thread],
    ["wait", "0002", "--until", "2h", ...thread],
    ["hold", "0002", "fine", ...thread],
    ["pause", "--all", "--hold", "fine", ...thread],
    ["accept", "0002", ...thread],
    ["backlog", "0002", ...thread],
    ["drop", "0002", "--why", "fine", ...thread],
    ["programme", "close", "demo", ...thread],
  ];
  for (const args of commands) {
    const r = run(args);
    assert.equal(r.status, 1, `${args.join(" ")}: ${r.stderr}`);
    assert.match(r.stderr, /^error: --thread would be published on a public record branch and name a local path/, args.join(" "));
  }
  for (const args of [["handover", "0002", "--head", head, "--context", "in C:\\Users\\someone\\x"], ["accept", "0002", "--review", "in C:\\Users\\someone\\x"]]) {
    const r = run(args);
    assert.equal(r.status, 1, `${args.join(" ")}: ${r.stderr}`);
    assert.match(r.stderr, /would be published on braid-records and name a local path/, args.join(" "));
  }
  assert.equal(tips(w.remote), before, "no record branch moved");
  assert.equal(clean(w.root), "");
});
