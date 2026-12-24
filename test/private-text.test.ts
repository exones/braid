// 0093/B: a text a person or an agent gives for a public record branch is refused before anything is written when it names a local
// path, this machine's user or host name, a Tailscale name or an IP address; the refusal names the words found and says what to write
// instead. What the board writes itself, and what is on the record already, is never refused. Every name here is made up.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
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
    ["new", "the title", "braid-requests", async (t) => Edit.newBraid(w.root, [t])],
    ["drop", "--why", "braid-requests", (t) => Moves.dropCommand(w.root, ["0002", "--why", t], w.opts)],
    ["wait --for pm", "what the braid waits for", "pm/demo", (t) => Wait.waitForCommand(w.root, ["1", t, "--for", "pm"], { gh: w.opts.gh, env: {} })],
    ["hold", "the hold's words", "braid-requests", (t) => Pauses.holdCommand(w.root, ["1", t, "--thread", THREAD], w.opts)],
    ["hold --waits-for", "what the hold waits for", "braid-requests", (t) => Pauses.holdCommand(w.root, ["1", "fine", "--waits-for", t, "--thread", THREAD], w.opts)],
    ["hold --programme", "the hold's words", "pm/demo", (t) => Pauses.holdCommand(w.root, ["--programme", "demo", t, "--thread", THREAD], w.opts)],
    ["wait --for <braid>", "the text", "braid-requests", (t) => Wait.waitForCommand(w.root, ["1", t, "--for", "2", "--thread", THREAD], cmd)],
    ["wait --until", "the text", "braid-requests", (t) => Wait.waitForCommand(w.root, ["1", t, "--until", "2h", "--thread", THREAD], cmd)],
    ["ask", "the text", "braid-requests", (t) => ask(t, "--context", "Why.")],
    ["ask --file", "the text", "braid-requests", (t) => ask("--file", inFile(t), "--context", "Why.")],
    ["ask --option", "option B", "braid-requests", (t) => ask("Which?", "--context", "Why.", "--option", "Now", "--option", t)],
    ["ask --context", "the context", "braid-requests", (t) => ask("Which?", "--context", t)],
    ["ask --context-file", "the context", "braid-requests", (t) => ask("Which?", "--context-file", inFile(t))],
    ["ask --key", "--key", "braid-requests", (t) => ask("Which?", "--context", "Why.", "--key", t)],
    ["ask pm/<slug>", "the text", "braid-requests", (t) => Cmd.askCommand(w.root, ["pm/demo", t, "--context", "Why."], cmd)],
    ["handover", "the context", "braid-requests", (t) => Cmd.handoverCommand(w.root, ["0002", "--head", head, "--context", t, "--thread", THREAD], cmd)],
    ["forward --note", "--note", "braid-requests", (t) => Cmd.forwardCommand(w.root, [toPm, "--note", t], cmd)],
    ["answer", "the answer", "braid-requests", (t) => Cmd.answerOrChange(w.root, w.root, [open, t], cmd)],
    ["answer --file", "the answer", "braid-requests", (t) => Cmd.answerOrChange(w.root, w.root, [open, "--file", inFile(t)], cmd)],
    ["answer --reason", "--reason", "braid-requests", (t) => Cmd.answerOrChange(w.root, w.root, [toPm, "yes", "--from", "pm", "--reason", t], cmd)],
    ["answer --change", "the answer", "braid-requests", (t) => Cmd.answerOrChange(w.root, w.root, [closed, t, "--change"], cmd)],
    ["answer --change --reason", "--reason", "braid-requests", (t) => Cmd.answerOrChange(w.root, w.root, [closed, "yes", "--change", "--from", "pm", "--reason", t], cmd)],
    ["withdraw", "--why", "braid-requests", (t) => Cmd.withdrawCommand(w.root, [open, "--why", t])],
    ["eta", "the why", "braid-requests", (t) => Cmd.etaCommand(w.root, [open, "2h", t], cmd)],
    ["accept --review", "--review", "braid-requests", (t) => acceptCommand(w.root, ["0002", "--head", head, "--review", t, "--thread", THREAD], w.opts)],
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
