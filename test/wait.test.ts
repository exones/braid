import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

const scratch = mkdtempSync(join(tmpdir(), "braid-wait-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { waitCommand } = (await load("../dist/commands/wait.js")) as {
  waitCommand: (root: string, args: string[], opts: object) => Promise<{ code: number; stdout: string }>;
};

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const brief = (id: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: In Progress\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

type Run = { name: string; status: string; conclusion: string | null };
const done = (name: string, conclusion: string): Run => ({ name, status: "completed", conclusion });
const running = (name: string): Run => ({ name, status: "in_progress", conclusion: null });
const NAMES = ["verify (ubuntu-latest)", "verify (windows-latest)"];

/**
 * A repository with a bare remote and braid 0001 on braid/0001-alpha: a code commit (the strand's merge) on top
 * of main. `braidsOnlyTip` adds a commit on top that changes only braids/ (the Done stamp), pushed too.
 * `gh` answers each check-runs call for a commit with the next answer in `answers[sha]` (the last one repeats);
 * the clock moves only when the command sleeps. With `merged` the code commit is a merge of a strand branch (its head is `strand`).
 */
function world(braidsOnlyTip = false, merged = false) {
  const base = mkdtempSync(join(scratch, "w-"));
  const root = join(base, "proj");
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(base, "init", "-q", "--bare", "remote.git");
  git(base, "init", "-q", "-b", "main", root);
  configureRepo(root, { user: ["t", "t@example.com"], origin: join(base, "remote.git") });
  put("BRAID.md", `---\nmain: main\nci: [${NAMES.join(", ")}]\n---\n`);
  put("braids/0001-alpha/brief.md", brief("0001"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "push", "-q", "origin", "main");
  git(root, "checkout", "-q", "-b", "braid/0001-alpha");
  let strand = "";
  if (merged) {
    git(root, "checkout", "-q", "-b", "braid/0001/A-s");
    put("code.txt", "a\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "feat: strand");
    strand = git(root, "rev-parse", "HEAD");
    git(root, "checkout", "-q", "braid/0001-alpha");
    git(root, "merge", "-q", "--no-ff", "-m", "Merge PR #5", "braid/0001/A-s");
  } else {
    put("code.txt", "a\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "Merge PR #5");
  }
  const code = git(root, "rev-parse", "HEAD");
  let tip = code;
  if (braidsOnlyTip) {
    put("braids/0001-alpha/brief.md", brief("0001").replace("In Progress", "Done"));
    put("epics/old.md", "x\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "docs(braids): 0001/A done");
    tip = git(root, "rev-parse", "HEAD");
  }
  git(root, "push", "-q", "origin", "braid/0001-alpha");

  const answers = new Map<string, (Run[] | null)[]>();
  const asked: string[] = [];
  const gh = (_r: string, args: readonly string[]) => {
    const sha = /commits\/([0-9a-f]+)\/check-runs/.exec(args[1] ?? "")?.[1];
    if (args[0] !== "api" || sha === undefined) {
      return { status: 1, stdout: "", stderr: `unexpected gh ${args.join(" ")}` };
    }
    asked.push(sha);
    const list = answers.get(sha) ?? [[]];
    const next = list.length > 1 ? list.shift() : list[0];
    return next === null || next === undefined ? { status: 1, stdout: "", stderr: "HTTP 502" } : { status: 0, stdout: JSON.stringify({ check_runs: next }), stderr: "" };
  };
  let clock = 0;
  const opts = { gh, now: () => clock, sleep: async (ms: number) => void (clock += ms) };
  return { root, code, strand, tip, answers, asked, opts, minutes: () => clock / 60_000 };
}

test("exit 0 once every ci check has passed, after polling while they run", async () => {
  const w = world();
  w.answers.set(w.code, [[running(NAMES[0]!)], [done(NAMES[0]!, "success"), running(NAMES[1]!)], NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, new RegExp(`^green at ${w.code.slice(0, 7)} on braid/0001-alpha`));
  assert.equal(w.asked.length, 3);
});

test("exit 1 naming the failed checks as soon as one is seen, and what still runs", async () => {
  const w = world();
  w.answers.set(w.code, [[done(NAMES[0]!, "failure"), running(NAMES[1]!)]]);
  const r = await waitCommand(w.root, ["0001"], w.opts);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^failed at [0-9a-f]{7} on braid\/0001-alpha: verify \(ubuntu-latest\); still running: verify \(windows-latest\)\n$/);
  assert.equal(w.minutes(), 0);

  const both = world();
  both.answers.set(both.code, [[done(NAMES[0]!, "failure"), done(NAMES[1]!, "cancelled")]]);
  const finished = await waitCommand(both.root, ["0001"], both.opts);
  assert.equal(finished.code, 1);
  assert.match(finished.stdout, /: verify \(ubuntu-latest\), verify \(windows-latest\)\n$/);
});

test("--once reads once and never sleeps: 0 green, 1 a failure seen, 3 otherwise", async () => {
  const once = async (answer: Run[] | null) => {
    const w = world();
    w.answers.set(w.code, [answer]);
    const sleep = async () => assert.fail("--once slept");
    const r = await waitCommand(w.root, ["1", "--once"], { ...w.opts, sleep });
    assert.equal(w.asked.filter((s) => s === w.code).length, 1);
    return r;
  };
  assert.equal((await once(NAMES.map((n) => done(n, "success")))).code, 0);
  assert.equal((await once([done(NAMES[0]!, "failure"), running(NAMES[1]!)])).code, 1);
  const busy = await once([done(NAMES[0]!, "success"), running(NAMES[1]!)]);
  assert.equal(busy.code, 3);
  assert.match(busy.stdout, /^still running at [0-9a-f]{7} on braid\/0001-alpha; still running: verify \(windows-latest\)\n$/);
  const none = await once([]);
  assert.equal(none.code, 3);
  assert.match(none.stdout, /not started: verify \(ubuntu-latest\), verify \(windows-latest\)\n$/);
  const unread = await once(null);
  assert.equal(unread.code, 3);
  assert.match(unread.stdout, /GitHub could not be read at the last poll\n$/);
  const w = world();
  await assert.rejects(waitCommand(w.root, ["1", "--once", "--timeout", "1"], w.opts), /--once and --timeout don't go together/);
});

test("exit 3 at the timeout while a check is still running", async () => {
  const w = world();
  w.answers.set(w.code, [[done(NAMES[0]!, "success"), running(NAMES[1]!)]]);
  const r = await waitCommand(w.root, ["1", "--timeout", "10"], w.opts);
  assert.equal(r.code, 3);
  assert.match(r.stdout, /still running after 10 minutes at [0-9a-f]{7} on braid\/0001-alpha; still running: verify \(windows-latest\)\n$/);
  assert.equal(w.minutes(), 10);
});

test("exit 2 when no run appears within five minutes", async () => {
  const w = world();
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 2);
  assert.match(r.stdout, /^no run appeared for verify \(ubuntu-latest\), verify \(windows-latest\) at [0-9a-f]{7} on braid\/0001-alpha after 5 minutes/);
});

test("a run that starts late is still waited for, and GitHub errors are retried", async () => {
  const w = world();
  w.answers.set(w.code, [null, [], [], [running(NAMES[0]!), running(NAMES[1]!)], NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
});

test("once a run was seen, a GitHub error or an empty answer after five minutes is retried until the timeout", async () => {
  const w = world();
  const pending = NAMES.map((n) => running(n));
  // 21 polls of 15 s keep it running past five minutes, then GitHub fails, answers empty, and the runs finish.
  w.answers.set(w.code, [...Array.from({ length: 21 }, () => pending), null, [], NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(w.minutes() > 5);
});

test("the timeout names a check still running and that GitHub could not be read", async () => {
  const w = world();
  w.answers.set(w.code, [[done(NAMES[0]!, "success"), running(NAMES[1]!)], null]);
  const r = await waitCommand(w.root, ["1", "--timeout", "2"], w.opts);
  assert.equal(r.code, 3);
  assert.match(r.stdout, /still running after 2 minutes at [0-9a-f]{7} on braid\/0001-alpha; still running: verify \(windows-latest\); GitHub could not be read at the last poll\n$/);
});

test("a BRAID.md without ci names ends at once with exit 0", async () => {
  const w = world();
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\n---\n");
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^BRAID.md names no ci checks; nothing to wait for on braid\/0001-alpha\n$/);
  assert.equal(w.asked.length, 0);
  assert.equal(w.minutes(), 0);
});

test("a braids-only tip waits on the commit before it", async () => {
  const w = world(true);
  assert.notEqual(w.tip, w.code);
  w.answers.set(w.code, [NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, new RegExp(`^tip ${w.tip.slice(0, 7)} of braid/0001-alpha only changes braids/ or epics/; CI runs on ${w.code.slice(0, 7)}\ngreen at ${w.code.slice(0, 7)}`));
  // The tip has no run (CI skips braids-only pushes), so the CI commit answers.
  assert.deepEqual([...new Set(w.asked)].sort(), [w.tip, w.code].sort());
});

test("a merge commit without runs of its own is answered green by its second parent", async () => {
  const w = world(true, true);
  w.answers.set(w.strand, [NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, new RegExp(`green at ${w.strand.slice(0, 7)} on braid/0001-alpha`));
});

test("a merge commit without runs of its own is answered red by its second parent", async () => {
  const w = world(false, true);
  w.answers.set(w.strand, [[done(NAMES[0]!, "failure"), done(NAMES[1]!, "success")]]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 1);
  assert.equal(r.stdout, `failed at ${w.strand.slice(0, 7)} on braid/0001-alpha: verify (ubuntu-latest)\n`);
});

test("a merge commit with runs of its own uses them, not its second parent's", async () => {
  const w = world(false, true);
  w.answers.set(w.code, [NAMES.map((n) => done(n, "success"))]);
  w.answers.set(w.strand, [NAMES.map((n) => done(n, "failure"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, new RegExp(`green at ${w.code.slice(0, 7)} `));
});

test("the remote's tip counts, not the local branch", async () => {
  const w = world();
  // A local commit not pushed yet: CI can't run on it.
  writeFileSync(join(w.root, "local.txt"), "x\n");
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "local");
  w.answers.set(w.code, [NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, new RegExp(`green at ${w.code.slice(0, 7)}`));
});

test("the braid in this checkout wins over another braid with the same number; elsewhere a clash is refused", async () => {
  const w = world();
  // Another braid 0001 on its own branch (a number clash), pushed and fetched.
  git(w.root, "push", "-q", "origin", `${w.code}:refs/heads/braid/0001-other`);
  git(w.root, "fetch", "-q", "origin");
  w.answers.set(w.code, [NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.match(r.stdout, /green at [0-9a-f]{7} on braid\/0001-alpha/);
  // A checkout without the braid's folder: only the branches can say, and there are two.
  git(w.root, "checkout", "-q", "-b", "elsewhere", "main");
  git(w.root, "rm", "-q", "-r", "braids");
  git(w.root, "commit", "-q", "-m", "no braids");
  await assert.rejects(waitCommand(w.root, ["1"], w.opts), /braid 0001 has several branches \(braid\/0001-alpha, braid\/0001-other\)/);
  git(w.root, "branch", "-q", "-r", "-d", "origin/braid/0001-other");
  const alone = await waitCommand(w.root, ["1"], w.opts);
  assert.match(alone.stdout, /green at [0-9a-f]{7} on braid\/0001-alpha/);
});

test("refuses a strand id, a bad timeout and an unknown braid", async () => {
  const w = world();
  await assert.rejects(waitCommand(w.root, ["0001/A"], w.opts), /usage: braid ci <number>/);
  await assert.rejects(waitCommand(w.root, ["1", "--timeout", "0"], w.opts), /--timeout needs a number of minutes above 0/);
  await assert.rejects(waitCommand(w.root, ["1", "--timeout", "soon"], w.opts), /--timeout needs a number of minutes above 0/);
  await assert.rejects(waitCommand(w.root, ["9"], w.opts), /no braid 0009/);
});

test("the CLI exits 2 on an error, so 1 always means a failed check; braid wait without --for or --until is still the CI wait and names braid ci (0162/B)", () => {
  const w = world();
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const r = spawnSync(process.execPath, [cli, "ci", "0001/A"], { cwd: w.root, encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^error: usage: braid ci <number>/);
  const old = spawnSync(process.execPath, [cli, "wait", "0001/A"], { cwd: w.root, encoding: "utf8" });
  assert.equal(old.status, 2);
  assert.match(old.stderr, /^note: the CI wait is now braid ci 0001\/A; braid wait 0001\/A --for pm\|<braid> \| --until <time> is the mid-way wait\nerror: usage: braid ci <number>/);
});

test("a short call before any run appeared is still running (3), not no answer (2)", async () => {
  const w = world();
  const r = await waitCommand(w.root, ["1", "--timeout", "1"], w.opts);
  assert.equal(r.code, 3);
  assert.match(r.stdout, /not started: verify \(ubuntu-latest\), verify \(windows-latest\)/);
});

const cancelled = (n: string) => done(n, "cancelled");

test("a run cancelled on the CI commit is answered by the green run on the braids-only commit above it", async () => {
  const w = world(true);
  w.answers.set(w.code, [NAMES.map(cancelled)]);
  w.answers.set(w.tip, [NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.stdout, new RegExp(`CI runs on ${w.code.slice(0, 7)}\ngreen at ${w.tip.slice(0, 7)} on braid/0001-alpha`));
});

test("a run cancelled on the CI commit is answered by a failing run on the commit above it", async () => {
  const w = world(true);
  w.answers.set(w.code, [NAMES.map(cancelled)]);
  w.answers.set(w.tip, [[done(NAMES[0]!, "failure"), done(NAMES[1]!, "success")]]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 1);
  assert.ok(r.stdout.endsWith(`failed at ${w.tip.slice(0, 7)} on braid/0001-alpha: verify (ubuntu-latest)
`), r.stdout);
});

test("a cancelled run with no newer commit fails", async () => {
  const w = world();
  w.answers.set(w.code, [NAMES.map(cancelled)]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^failed at [0-9a-f]{7} on braid\/0001-alpha: verify \(ubuntu-latest\), verify \(windows-latest\)\n$/);
});

test("a cancelled run with a newer commit that has no run yet keeps waiting, and the newer run then answers", async () => {
  const w = world(true);
  w.answers.set(w.code, [NAMES.map(cancelled)]);
  const short = await waitCommand(w.root, ["1", "--timeout", "1"], w.opts);
  assert.equal(short.code, 3);
  assert.match(short.stdout, /still running: verify \(ubuntu-latest\), verify \(windows-latest\)/);
  const late = world(true);
  late.answers.set(late.code, [NAMES.map(cancelled)]);
  late.answers.set(late.tip, [[], [], NAMES.map((n) => done(n, "success"))]);
  const r = await waitCommand(late.root, ["1"], late.opts);
  assert.equal(r.code, 0, r.stdout);
});

test("a cancelled run whose newer commit never starts a run fails after the start limit", async () => {
  const w = world(true);
  w.answers.set(w.code, [NAMES.map(cancelled)]);
  const r = await waitCommand(w.root, ["1", "--timeout", "30"], w.opts);
  assert.equal(r.code, 1);
  assert.ok(w.minutes() >= 5);
});

test("a cancelled run whose end is long past the start limit fails at once, even in a short call (kncv)", async () => {
  const base = Date.now() + 30 * 60_000;
  const cancelledAt = (n: string, at: number) => ({ ...cancelled(n), completed_at: new Date(at).toISOString() }) as Run;
  const w = world(true);
  w.answers.set(w.code, [NAMES.map((n) => cancelledAt(n, base - 20 * 60_000))]);
  const r = await waitCommand(w.root, ["1", "--once"], { gh: w.opts.gh, now: () => base, sleep: w.opts.sleep });
  assert.equal(r.code, 1, r.stdout);
  const fresh = world(true);
  fresh.answers.set(fresh.code, [NAMES.map((n) => cancelledAt(n, base - 60_000))]);
  const f = await waitCommand(fresh.root, ["1", "--once"], { gh: fresh.opts.gh, now: () => base, sleep: fresh.opts.sleep });
  assert.equal(f.code, 3, "cancelled a minute ago: the newer run may still start");
});

test("an old commit with no run yet is still waited for: the limit counts from the call, not the commit time (kncv review)", async () => {
  const w = world();
  let clock = Date.now() + 30 * 60_000; // the tip commit was made 30 minutes ago, then pushed just now
  const r = await waitCommand(w.root, ["1", "--once"], { gh: w.opts.gh, now: () => clock, sleep: async (ms: number) => void (clock += ms) });
  assert.equal(r.code, 3, r.stdout);
});

test("green on a branch with an open PR names the PR and braid pr wait --head, since the answer may not be about its head (6qg2)", async () => {
  const w = world();
  w.answers.set(w.code, [NAMES.map((n) => done(n, "success"))]);
  const prHead = "f".repeat(40);
  const gh = (r: string, args: readonly string[]) => (args[0] === "pr" ? { status: 0, stdout: JSON.stringify([{ number: 9, headRefOid: prHead }]), stderr: "" } : w.opts.gh(r, args));
  const r = await waitCommand(w.root, ["1"], { ...w.opts, gh });
  assert.equal(r.code, 0);
  assert.match(r.stdout, new RegExp(`^green at [0-9a-f]{7} on braid/0001-alpha[^\\n]*\\nnote: braid/0001-alpha has an open PR #9 at fffffff.*braid pr wait 9 --head ${prHead}\\n$`));
  const plain = await waitCommand(w.root, ["1"], w.opts);
  assert.doesNotMatch(plain.stdout, /note:/, "no open PR, no note");
});

test("a failed read of the newer commit never lets the older commit's cancelled run fail the wait", async () => {
  const w = world(true);
  w.answers.set(w.code, [NAMES.map(cancelled)]);
  w.answers.set(w.tip, [null]);
  const r = await waitCommand(w.root, ["1", "--timeout", "30"], w.opts);
  assert.equal(r.code, 3, r.stdout);
  assert.match(r.stdout, /GitHub could not be read at the last poll/);
  // Once the tip can be read and is green, it answers.
  const ok = world(true);
  ok.answers.set(ok.code, [NAMES.map(cancelled)]);
  ok.answers.set(ok.tip, [null, null, NAMES.map((n) => done(n, "success"))]);
  assert.equal((await waitCommand(ok.root, ["1"], ok.opts)).code, 0);
});

test("ci: all waits for every reported check: green after the start grace, failed at once, pending at the timeout, none is exit 2", async () => {
  const all = (w: ReturnType<typeof world>) => writeFileSync(join(w.root, "BRAID.md"), "---\n@main: main\nci: all\n---\n");
  const ok = (n: string) => done(n, "success");
  const green = world();
  all(green);
  green.answers.set(green.code, [NAMES.map(ok)]);
  const r = await waitCommand(green.root, ["1"], green.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^green at [0-9a-f]{7} on braid\/0001-alpha: verify \(ubuntu-latest\), verify \(windows-latest\)\n$/);
  assert.equal(green.minutes(), 2, "green only after the 2-minute start grace");

  const failed = world();
  all(failed);
  failed.answers.set(failed.code, [[ok("a"), done("b", "failure")]]);
  const f = await waitCommand(failed.root, ["1"], failed.opts);
  assert.equal(f.code, 1);
  assert.match(f.stdout, /failed at [0-9a-f]{7} on braid\/0001-alpha: b\n$/);

  const pending = world();
  all(pending);
  pending.answers.set(pending.code, [[ok("a"), running("b")]]);
  const p = await waitCommand(pending.root, ["1", "--timeout", "10"], pending.opts);
  assert.equal(p.code, 3);
  assert.match(p.stdout, /still running: b/);

  const none = world();
  all(none);
  const n = await waitCommand(none.root, ["1"], none.opts);
  assert.equal(n.code, 2);
  assert.match(n.stdout, /^no run appeared for any check at/);
});

test("ci: all: a check that appears inside the grace keeps the wait going", async () => {
  const w = world();
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\nci: all\n---\n");
  const a = [done("a", "success")];
  // Seven polls (0 to 90 seconds) see only a; then b appears at 105 seconds and passes; the grace restarts from b.
  w.answers.set(w.code, [...Array.from({ length: 7 }, () => a), [...a, running("b")], [...a, done("b", "success")]]);
  const r = await waitCommand(w.root, ["1"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /: a, b\n$/);
  assert.equal(w.minutes(), 3.75);
});
