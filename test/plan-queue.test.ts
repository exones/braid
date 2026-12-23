// 0162/B: the queue is one ordered list, `queue:` in a programme's plan file on `pm/<slug>`. Each change (`braid queue`,
// `unqueue`, `--order`, `--take`, a start) is one pushed commit that changes only the queue lines, made on origin/pm/<slug> while the
// PM's worktree has the branch checked out; a concurrent push is redone on top, never lost; refusals change nothing.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Q: any = await load("../../dist/commands/queue.js");
const W: any = await load("../../dist/commands/waitfor.js");
const Plan: any = await load("../../dist/braids/plan.js");
const Plans: any = await load("../../dist/board/plans.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Pq: any = await load("../../dist/braids/planqueue.js");
const Life: any = await load("../../dist/braids/lifecycle.js");

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const CO = "c0001111-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-12-15T10:00:00.000Z");
const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const PLAN = [
  "---",
  "programme: demo",
  "title: Demo",
  "goal: A demo programme",
  `thread: ${PM}`,
  "limit: 2",
  "state: running",
  "hold:",
  "next: P2 after P1",
  "digest: 10:00 · 1 running",
  "rows:",
  "  - P1 | 0001 | Alpha | running",
  "  - P2 | 0003 | Gamma | planned",
  "  - P3 | 0004 | Delta | planned",
  "---",
  "",
  "# Demo",
  "",
].join("\n");

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** The fixture world plus Planned braids 0003, 0004 (rows of pm/demo) and 0005 (no programme), and pm/demo checked out in the PM's worktree. */
function programme() {
  const w = world();
  for (const [n, slug] of [["0003", "gamma"], ["0004", "delta"], ["0005", "eps"]] as const) {
    put(w.root, `braids/${n}-${slug}/brief.md`, brief(n, "Planned"));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", PLAN);
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const opts = { gh: w.opts.gh, now: () => T0, env: {} };
  const remoteFile = (): string => w.show("pm/demo", "pm/demo.md");
  const queueOf = (): string[] => Plan.parsePlan(remoteFile(), "pm/demo.md").queue.map((e: any) => e.braid);
  const tip = (): string => git(w.root, "--git-dir", w.remote, "rev-parse", "pm/demo").trim();
  /** The last commit on the remote: its subject, the files it changes, and its changed lines. */
  const last = () => ({
    subject: git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "pm/demo").trim(),
    files: git(w.root, "--git-dir", w.remote, "diff", "--name-only", "pm/demo~1", "pm/demo").trim().split("\n"),
    changed: git(w.root, "--git-dir", w.remote, "diff", "-U0", "pm/demo~1", "pm/demo", "--", "pm/demo.md")
      .split("\n")
      .filter((l) => /^[-+](?![-+]{2})/.test(l)),
  });
  return { w, pm, opts, remoteFile, queueOf, tip, last };
}

/** Every changed line is the queue key or one of its items. */
const onlyQueueLines = (changed: readonly string[]): boolean => changed.length > 0 && changed.every((l) => /^[-+](queue:|  - \d{4}( \S+)?)$/.test(l));

test("unqueue words its result from the record's status: a braid Done on the record is left Done, not sent back to Planned (0187/C, xuyz)", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["4"], p.opts);
  Life.recordDone(p.w.root, "0004", 9);
  const out = Q.unqueueCommand(p.w.root, ["4"]).stdout;
  assert.match(out, /^Unqueued 0004 from pm\/demo: left Done \(/);
  assert.doesNotMatch(out, /back to Planned/);
});

test("queue, --at, --order, unqueue, --take and a start each leave the expected line as one pushed commit to pm/<slug> changing only queue lines; the PM's worktree is left alone", () => {
  const p = programme();
  const pmTip = git(p.pm, "rev-parse", "HEAD").trim();

  const one = Q.queueCommand(p.w.root, ["3"], p.opts);
  assert.match(one.stdout, /^Queued 0003 \(T 0003\) in pm\/demo at place 1 of 1 \([0-9a-f]{7}\)\.\n$/);
  assert.match(one.stderr, /pm\/demo is checked out in .*pm-demo; the change is on origin\/pm\/demo: pull there before the next plan edit/);
  assert.deepEqual(p.queueOf(), ["0003"]);
  assert.equal(p.last().subject, "docs(pm): demo queue 0003 at 1");
  assert.deepEqual(p.last().files, ["pm/demo.md"]);
  assert.ok(onlyQueueLines(p.last().changed), p.last().changed.join("\n"));
  assert.match(p.remoteFile(), /\nqueue:\n {2}- 0003 2026-12-15T10:00:00.000Z\n---\n/, "added as the last key of the front matter, with its time");

  Q.queueCommand(p.w.root, ["4", "--at", "1"], p.opts);
  assert.deepEqual(p.queueOf(), ["0004", "0003"]);
  assert.ok(onlyQueueLines(p.last().changed));

  assert.match(Q.queueCommand(p.w.root, ["--order", "3,4"], p.opts).stdout, /^The line of pm\/demo: 1\. 0003, 2\. 0004 \(\w+\)\.\n$/);
  assert.deepEqual(p.queueOf(), ["0003", "0004"]);
  assert.equal(p.last().subject, "docs(pm): demo queue order 0003,0004");
  assert.ok(onlyQueueLines(p.last().changed));

  assert.match(Q.unqueueCommand(p.w.root, ["4"]).stdout, /^Unqueued 0004 from pm\/demo: back to Planned \(1 left in the line, \w+\)\.\n$/);
  assert.deepEqual(p.queueOf(), ["0003"]);
  assert.ok(onlyQueueLines(p.last().changed));

  Q.queueCommand(p.w.root, ["4"], p.opts);
  const taken = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.deepEqual([taken.stdout, /took 0003 from the line of pm\/demo \(\w+\); 1 left/.test(taken.stderr)], ["0003\n", true]);
  assert.deepEqual(p.queueOf(), ["0004"]);
  assert.equal(p.last().subject, "docs(pm): demo queue take 0003");
  assert.ok(onlyQueueLines(p.last().changed));

  assert.match(Q.unqueueOnStart(p.w.root, "0004"), /^took 0004 out of the line of pm\/demo \(started\)\n/);
  assert.deepEqual(p.queueOf(), []);
  assert.equal(p.last().subject, "docs(pm): demo start 0004");
  assert.ok(onlyQueueLines(p.last().changed));
  assert.equal(Q.unqueueOnStart(p.w.root, "0004"), "", "a braid in no line: nothing");

  const empty = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.deepEqual([empty.stdout, empty.stderr], ["", "the line of pm/demo is empty; nothing taken\n"]);

  // Every line but the queue's is as the PM wrote it.
  assert.equal(`${p.remoteFile().replace(/\nqueue:\n/, "\n")}\n`, PLAN, "(the git helper trims the file's last line ending)");
  assert.equal(git(p.pm, "rev-parse", "HEAD").trim(), pmTip, "the PM's branch didn't move");
  assert.equal(git(p.pm, "status", "--porcelain").trim(), "", "nor its worktree");
  // The readers take origin/pm/demo, which is ahead of the PM's branch, so the board sees the line at once.
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const read = Plans.readPlansSync(p.w.root).find((x: any) => x.slug === "demo");
  assert.deepEqual([read.branch, read.plan.queue.map((e: any) => e.braid)], ["origin/pm/demo", ["0003"]]);
  // The PM pulls, and its branch is read again.
  git(p.pm, "pull", "-q", "--ff-only");
  assert.equal(Plans.readPlansSync(p.w.root).find((x: any) => x.slug === "demo").branch, "pm/demo");
  assert.match(Q.queueCommand(p.w.root, [], p.opts).stdout, /^pm\/demo \(Demo\): 1 in the line\n {2}Place +Braid +Title +Since\n {2}1 +0003 +Gamma +2026-12-15 10:00Z \([^)]*\)\n$/);
});

test("a push the remote refused because the PM pushed meanwhile is redone on the new tip: both changes are kept", () => {
  const p = programme();
  // The PM pushes a digest change just before the queue's push: a pre-push hook in the shared hooks folder does it once.
  const mark = join(dirname(p.w.root), "pushed-once").replace(/\\/g, "/");
  const pmDir = p.pm.replace(/\\/g, "/");
  const hooks = join(p.w.root, ".git", "hooks");
  mkdirSync(hooks, { recursive: true });
  const hook = join(hooks, "pre-push");
  writeFileSync(
    hook,
    [
      "#!/bin/sh",
      "unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE",
      `if [ ! -f "${mark}" ]; then`,
      `  : > "${mark}"`,
      `  cd "${pmDir}" && sed -i 's/^digest: .*/digest: 10:05 · moved/' pm/demo.md && git commit -qam "docs(pm): demo digest" && git push -q origin pm/demo`,
      "fi",
      "exit 0",
      "",
    ].join("\n"),
  );
  chmodSync(hook, 0o755);
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const file = p.remoteFile();
  assert.match(file, /\ndigest: 10:05 · moved\n/, "the PM's change is kept");
  assert.deepEqual(p.queueOf(), ["0003"], "the queue change was redone on top");
  assert.equal(git(p.w.root, "--git-dir", p.w.remote, "log", "-2", "--format=%s", "pm/demo").trim(), "docs(pm): demo queue 0003 at 1\ndocs(pm): demo digest");
  assert.ok(onlyQueueLines(p.last().changed));
});

test("a change that leaves the line as it was writes nothing, also in a plan that never had queue:", () => {
  const p = programme();
  const before = p.tip();
  const take = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.deepEqual([take.stdout, take.stderr], ["", "the line of pm/demo is empty; nothing taken\n"]);
  const unchanged = Pq.editQueue(p.w.root, "demo", (plan: any) => ({ queue: plan.queue.filter((e: any) => e.braid !== "0003"), message: "unqueue 0003" }));
  assert.equal(unchanged.commit, null);
  assert.equal(Q.unqueueOnStart(p.w.root, "0003"), "");
  assert.equal(p.tip(), before, "no commit was pushed");
  assert.equal(`${p.remoteFile()}\n`, PLAN, "no queue: key was added");
});

test("braid unqueue takes out a braid that started without leaving the line (a failed take-out at its launch)", () => {
  const p = programme();
  Pq.editQueue(p.w.root, "demo", () => ({ queue: [{ braid: "0001", since: null }], message: "queue 0001" }));
  assert.match(Q.unqueueCommand(p.w.root, ["1"]).stdout, /^Unqueued 0001 from pm\/demo/);
  assert.deepEqual(p.queueOf(), []);
});

test("the remote-only write's failures change nothing: offline, origin without the branch, a push refused 5 times, a remote that declines", () => {
  const hook = (path: string, lines: string[]): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, ["#!/bin/sh", ...lines, ""].join("\n"));
    chmodSync(path, 0o755);
  };
  const unchanged = (p: ReturnType<typeof programme>, pmTip: string): void => {
    assert.equal(git(p.pm, "rev-parse", "HEAD").trim(), pmTip, "the PM's branch didn't move");
    assert.equal(git(p.pm, "status", "--porcelain").trim(), "");
  };
  const checkedOut = /pm\/demo is checked out in the worktree .*pm-demo, so the queue of pm\/demo is written on origin only, and /;

  const offline = programme();
  const offTip = git(offline.pm, "rev-parse", "HEAD").trim();
  git(offline.w.root, "remote", "set-url", "origin", join(dirname(offline.w.root), "no-such-remote.git"));
  assert.throws(() => Q.queueCommand(offline.w.root, ["3"], offline.opts), new RegExp(`${checkedOut.source}can't reach origin .*Nothing was changed\\.`));
  unchanged(offline, offTip);
  assert.deepEqual(offline.queueOf(), []);

  const absent = programme();
  const absTip = git(absent.pm, "rev-parse", "HEAD").trim();
  git(absent.w.root, "--git-dir", absent.w.remote, "branch", "-D", "pm/demo");
  assert.throws(() => Q.queueCommand(absent.w.root, ["3"], absent.opts), new RegExp(`${checkedOut.source}origin has no pm/demo\\. Nothing was changed\\.`));
  unchanged(absent, absTip);

  // Each push loses to a PM commit made just before it (a pre-push hook), five times over.
  const busy = programme();
  const pmDir = busy.pm.replace(/\\/g, "/");
  hook(join(busy.w.root, ".git", "hooks", "pre-push"), [
    "unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE",
    '[ -n "$BRAID_TEST_IN_HOOK" ] && exit 0',
    "export BRAID_TEST_IN_HOOK=1",
    `cd "${pmDir}" && echo x >> pm/notes.txt && git add pm/notes.txt && git commit -qm "docs(pm): demo note" && git push -q origin pm/demo`,
    "exit 0",
  ]);
  const busyBefore = busy.tip();
  assert.throws(() => Q.queueCommand(busy.w.root, ["3"], busy.opts), new RegExp(`${checkedOut.source}the push was refused 5 times(: [^\\n]*)?\\. Nothing was changed\\.`));
  assert.equal(git(busy.w.root, "--git-dir", busy.w.remote, "rev-list", "--count", `${busyBefore}..pm/demo`).trim(), "5", "the PM's five commits, none of the queue's");
  assert.deepEqual(busy.queueOf(), []);

  const declined = programme();
  const decTip = git(declined.pm, "rev-parse", "HEAD").trim();
  hook(join(declined.w.remote, "hooks", "pre-receive"), ["echo 'declined by the test' >&2", "exit 1"]);
  const remoteBefore = declined.tip();
  assert.throws(() => Q.queueCommand(declined.w.root, ["3"], declined.opts), new RegExp(`${checkedOut.source}the push failed: .*Nothing was changed\\.`));
  assert.equal(declined.tip(), remoteBefore);
  unchanged(declined, decTip);
  assert.equal(git(declined.w.root, "rev-parse", "origin/pm/demo").trim(), remoteBefore, "the tracking ref didn't move");
});

test("refusals change nothing: a strand id, a braid in no programme, one already in the line; unqueue of one in no line (a braid's status: test/line.test.ts)", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const before = p.tip();
  assert.throws(() => Q.queueCommand(p.w.root, ["0001/A"], p.opts), /^UsageError: braid queue takes a braid number, not a strand \(0001\/A\)|braid queue takes a braid number, not a strand \(0001\/A\)/);
  assert.throws(() => Q.queueCommand(p.w.root, ["5"], p.opts), /no programme runs 0005: start it with braid launch or the board's Start/);
  assert.throws(() => Q.queueCommand(p.w.root, ["3"], p.opts), /0003 is already in the line of pm\/demo, at place 1: braid queue --order moves it/);
  assert.throws(() => Q.unqueueCommand(p.w.root, ["4"]), /0004 is in no line/);
  assert.throws(() => Q.queueCommand(p.w.root, ["--order", "4,3"], p.opts), /0004 is in no line/);
  assert.throws(() => Q.queueCommand(p.w.root, ["P9"], p.opts), /no running programme has a row P9/);
  Q.queueCommand(p.w.root, ["4"], p.opts);
  const two = p.tip();
  assert.throws(() => Q.queueCommand(p.w.root, ["--order", "3"], p.opts), /the line of pm\/demo is 0003, 0004: --order names each of them once/);
  assert.equal(p.tip(), two);
  assert.notEqual(before, two);
});

test("the old braid queue forms put the braid in the line now (0171), as braid wait --for pm does, and name braid wait", () => {
  const p = programme();
  const old = Q.queueCommand(p.w.root, ["1", "the PM's go", "--for", "pm", "--thread", CO], p.opts);
  assert.match(old.stdout, /^0001 \(T 0001\) waits in the line of pm\/demo for the PM's go, at place 1 of 1 \(\w+\): finish the current step to its PR and start nothing new; the PM's continue resumes it\.\n/);
  assert.equal(old.stderr, 'note: braid queue 0001 "<what>" --for pm is now braid wait 0001 "<what>" --for pm (both put it in its programme\'s line)\n');
  assert.deepEqual(p.queueOf(), ["0001"]);
  assert.equal(p.last().subject, "docs(pm): demo queue 0001 at 1: the PM's go (by the coordinator)");
  assert.equal(Rec.loadRequests(p.w.root).filter((r: any) => Rec.isQueued(r)).length, 0, "no wait record");
  const lift = Q.queueCommand(p.w.root, ["1", "--lift"], p.opts);
  assert.equal(lift.stdout, "0001 has no open wait for the PM's go; nothing changed\n");
  assert.equal(lift.stderr, "note: braid queue 0001 --lift is now braid wait 0001 --lift\n");
});
test("braid wait --for <braid> and --until write what braid ask --to <braid> and the timed wait write; the old ask forms name braid wait", () => {
  const p = programme();
  const opts = { now: () => T0, env: {} };
  W.waitForCommand(p.w.root, ["1", "--for", "2", "--thread", CO], opts);
  W.waitForCommand(p.w.root, ["0001/A", "the build slot", "--until", "2026-12-15T14:00:00Z", "--thread", CO], opts);
  const open = Rec.loadRequests(p.w.root).filter((r: any) => r.state === "open");
  const braid = open.find((r: any) => r.to === "0002");
  const timed = open.find((r: any) => r.to === "self");
  assert.deepEqual([braid.id, braid.doneWhen, braid.thread, braid.text, Rec.isWait(braid)], ["0001", "braid:0002", CO, "braid 0002 to be Done", true]);
  assert.deepEqual([timed.id, timed.doneWhen, timed.thread, timed.text, Rec.isTimedWait(timed)], ["0001/A", "time:2026-12-15T14:00:00.000Z", CO, "the build slot", true]);
  const list = W.waitForCommand(p.w.root, [], opts);
  assert.match(list, new RegExp(`0001 +braid 0002 +.* ${CO} +braid 0002 to be Done`));
  assert.match(list, new RegExp(`0001/A +until 2026-12-15 14:00Z +.* ${CO} +the build slot`));
  // The thread a table prints reaches the thread: copied into --thread, it is the asking thread itself.
  const printed = new RegExp(`^0001 +braid 0002 +\\S+ \\S+ \\(\\S+\\) +- +(\\S+) `, "m").exec(list)?.[1];
  assert.equal(printed, CO);
  assert.throws(() => W.waitForCommand(p.w.root, ["1", "--for", "2"], opts), /needs --thread/);
  assert.throws(() => W.waitForCommand(p.w.root, ["1", "--for", "2", "--until", "2h", "--thread", CO], opts), /--until goes with --for pm, or alone/);
  assert.equal(W.oldAskWait(["1", "x", "--to", "2", "--done-when", "braid:2"]), "note: a wait on another braid is now braid wait 1 --for 0002 --thread <id>");
  assert.equal(W.oldAskWait(["1", "x", "--to", "self", "--done-when", "time:2026-12-15T14:00:00Z"]), "note: a timed wait is now braid wait 1 --until <time> --thread <id>");
  assert.equal(W.oldAskWait(["1", "x", "--to", "pm"]), null);
  assert.equal(W.oldAskWait(["1", "x", "--to", "2", "--context", "c"]), null, "a question to another braid's coordinator is no wait braid wait writes");
  assert.equal(W.oldAskWait(["1", "x", "--to", "2", "--done-when", "braid:3"]), null);
  assert.deepEqual([W.isWaitVerb(["1", "--timeout", "5"]), W.isWaitVerb(["1", "--for", "pm"]), W.isWaitVerb([])], [false, true, true]);
});

test("a plan file reads with or without queue:, refuses a bad line, and setQueue changes only the queue lines", () => {
  assert.deepEqual(Plan.parsePlan(PLAN, "p.md").queue, []);
  const crlf = PLAN.replace(/\n/g, "\r\n");
  const set = Plan.setQueue(crlf, [{ braid: "0004", since: null }, { braid: "0003", since: "2026-12-15T10:00:00.000Z" }]);
  assert.ok(set.includes("\r\nqueue:\r\n  - 0004\r\n  - 0003 2026-12-15T10:00:00.000Z\r\n---\r\n"), "line endings kept");
  assert.deepEqual(Plan.parsePlan(set, "p.md").queue, [{ braid: "0004", since: null }, { braid: "0003", since: "2026-12-15T10:00:00.000Z" }]);
  assert.equal(Plan.setQueue(Plan.setQueue(set, []), [{ braid: "0003", since: null }]), crlf.replace("---\r\n\r\n# Demo", "queue:\r\n  - 0003\r\n---\r\n\r\n# Demo"));
  const withQ = (q: string) => PLAN.replace("---\n\n# Demo", `${q}\n---\n\n# Demo`);
  assert.deepEqual(Plan.parsePlan(withQ("queue: [3, 4]"), "p.md").queue.map((e: any) => e.braid), ["0003", "0004"]);
  assert.throws(() => Plan.parsePlan(withQ("queue:\n  - 0009"), "p.md"), /line 16: braid 0009 is in the queue but in no row/);
  assert.throws(() => Plan.parsePlan(withQ("queue:\n  - 0003\n  - 0003"), "p.md"), /line 17: braid 0003 is in the queue twice/);
  assert.throws(() => Plan.parsePlan(withQ("queue:\n  - P9"), "p.md"), /line 16: row P9 is in the queue but not in rows/);
  assert.throws(() => Plan.parsePlan(withQ("queue:\n  - 0003/A"), "p.md"), /a queue item is "<braid number or row id> \[<ISO time it was queued>\]"; got: 0003\/A/);
  assert.throws(() => Plan.parsePlan(withQ("queue:\n  - 0003 soon"), "p.md"), /a queue item's time is an ISO time; got: soon/);
});

test("braid check --plan accepts a started braid in queue: (0171) as well as a Planned one", () => {
  const p = programme();
  const file = join(p.pm, "pm", "demo.md");
  for (const item of ["0001", "0003"]) {
    writeFileSync(file, PLAN.replace("---\n\n# Demo", `queue:\n  - ${item}\n---\n\n# Demo`));
    assert.match(execFileSync(process.execPath, [CLI, "check", "--plan", file], { cwd: p.w.root, encoding: "utf8", stdio: "pipe" }), /^plan OK: pm\/demo, running, 3 rows\n/, item);
  }
  assert.ok(readFileSync(file, "utf8").includes("- 0003"));
});