import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, repo } from "./support/start-fixtures.ts";

// `braid log`: a lone `-` reads stdin; `--commit` commits the new entry's log file with the thread's other staged log files, and pushes.

const logs = fileURLToPath(new URL("../dist/commands/logs.js", import.meta.url));
const THREAD = "5d80964a-aaaa-4bbb-8ccc-333333333333";

/** Runs logEntry in a child process with `input` on its stdin. */
function log(root: string, input: string, ...args: string[]) {
  const code = `import(${JSON.stringify("file:///" + logs.replace(/\\/g, "/"))}).then((m) => { process.stdout.write(m.logEntry(process.argv[1], process.argv[1], JSON.parse(process.argv[2]))); }).catch((e) => { process.stderr.write(String(e.message)); process.exit(1); })`;
  const r = spawnSync(process.execPath, ["-e", code, root, JSON.stringify(["0001", "--thread", THREAD, ...args])], { input, encoding: "utf8" });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

const logFile = (root: string) => join(root, "braids/0001-alpha/log-" + new Date().toISOString().slice(0, 10) + "-5d80964a.md");

test("a lone - reads the entry from stdin; empty stdin is refused", () => {
  const { root } = repo();
  const ok = log(root, "Decided: via stdin\n", "-");
  assert.equal(ok.status, 0, ok.err);
  assert.match(ok.out, /\(staged, not committed\)/);
  const text = readFileSync(logFile(root), "utf8");
  assert.match(text, /Decided: via stdin/);
  assert.doesNotMatch(text, /^- -$/m);
  const empty = log(root, "  \n", "-");
  assert.equal(empty.status, 1);
  assert.match(empty.err, /must not be empty/);
});

test("--commit commits the log file alone and pushes the branch", () => {
  const { root } = repo();
  const r = log(root, "Found: x\n", "-", "--commit");
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /committed and pushed/);
  assert.equal(git(root, "log", "-1", "--format=%s"), "docs(braids): log 0001");
  assert.equal(git(root, "status", "--porcelain"), "");
  assert.equal(git(root, "rev-parse", "HEAD"), git(root, "rev-parse", "origin/main"));
});

test("--commit refuses, changing nothing, while other changes are staged", () => {
  const { root } = repo();
  writeFileSync(join(root, "other.txt"), "x");
  git(root, "add", "other.txt");
  const head = git(root, "rev-parse", "HEAD");
  const r = log(root, "Found: y\n", "-", "--commit");
  assert.equal(r.status, 1);
  assert.match(r.err, /other changes are staged \(other\.txt\)/);
  assert.equal(git(root, "rev-parse", "HEAD"), head);
  assert.equal(git(root, "ls-files", "braids/0001-alpha/log-*"), "");
  assert.equal(git(root, "diff", "--cached", "--name-only"), "other.txt");
});

test("a failed push says the commit is local", () => {
  const { root } = repo();
  git(root, "remote", "set-url", "origin", join(root, "nowhere.git"));
  const r = log(root, "Found: z\n", "x", "--commit");
  assert.equal(r.status, 1);
  assert.match(r.err, /committed .* locally, but the push failed.*git push -u origin HEAD/s);
  assert.doesNotMatch(r.err, /\.\. Push/);
  assert.equal(git(root, "log", "-1", "--format=%s"), "docs(braids): log 0001");
});

test("--commit also commits this thread's earlier staged entries in the same log file", () => {
  const { root } = repo();
  assert.equal(log(root, "first\n", "-").status, 0);
  const r = log(root, "second\n", "-", "--commit");
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /committed and pushed/);
  const text = readFileSync(logFile(root), "utf8");
  assert.match(text, /first/);
  assert.match(text, /second/);
  assert.equal(git(root, "status", "--porcelain"), "");
});

test("--commit on a detached HEAD refuses before committing", () => {
  const { root } = repo();
  git(root, "checkout", "-q", "--detach");
  const head = git(root, "rev-parse", "HEAD");
  const r = log(root, "x\n", "-", "--commit");
  assert.equal(r.status, 1);
  assert.match(r.err, /--commit needs a branch; nothing changed/);
  assert.equal(git(root, "rev-parse", "HEAD"), head);
  assert.equal(git(root, "status", "--porcelain"), "");
});

test("--commit commits every staged log file of this thread, of any date, and names them", () => {
  const { root } = repo();
  const old = "braids/0001-alpha/log-2020-01-01-5d80964a.md";
  writeFileSync(join(root, old), "# old\n\nyesterday\n");
  git(root, "add", old);
  writeFileSync(logFile(root), "# today\n\nearlier today\n");
  git(root, "add", logFile(root));
  const r = log(root, "Found: now\n", "-", "--commit");
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /committed and pushed, with /);
  assert.equal(git(root, "status", "--porcelain"), "");
  const files = git(root, "show", "--name-only", "--format=", "HEAD").split(/\r?\n/).sort();
  assert.deepEqual(files, [old, "braids/0001-alpha/log-" + new Date().toISOString().slice(0, 10) + "-5d80964a.md"].sort());
  assert.equal(git(root, "rev-parse", "HEAD"), git(root, "rev-parse", "origin/main"));
});

test("delegated-task threads log to files of their own, the newest of several takes the entry, and --text with - is refused", () => {
  const { root } = repo();
  const delegated = (uuid: string) => `thread:delegated-task:command%3Amcp%3A11111111-2222%3Adelegate-task%3A${uuid}`;
  const dir = join(root, "braids/0001-alpha");
  const today = new Date().toISOString().slice(0, 10);
  const run = (thread: string | null, env: Record<string, string>, ...args: string[]) => {
    const code = `import(${JSON.stringify("file:///" + logs.replace(/\\/g, "/"))}).then((m) => { process.stdout.write(m.logEntry(process.argv[1], process.argv[1], JSON.parse(process.argv[2]))); }).catch((e) => { process.stderr.write(String(e.message)); process.exit(1); })`;
    const inherited = { ...process.env };
    delete inherited["T3CODE_THREAD_ID"];
    return spawnSync(process.execPath, ["-e", code, root, JSON.stringify(["0001", ...(thread === null ? [] : ["--thread", thread]), ...args])], { encoding: "utf8", env: { ...inherited, ...env } });
  };
  assert.equal(run(delegated("574f797f-8add-4bbb-8ccc-333333333333"), {}, "one").status, 0);
  assert.equal(run(delegated("9a0c1b2d-0000-4000-8000-000000000000"), {}, "two").status, 0);
  assert.match(readFileSync(join(dir, `log-${today}-574f797f.md`), "utf8"), /one/);
  assert.match(readFileSync(join(dir, `log-${today}-9a0c1b2d.md`), "utf8"), /two/);
  // Without --thread: the thread T3 runs the command in; without that, `user`.
  assert.equal(run(null, { T3CODE_THREAD_ID: delegated("574f797f-8add-4bbb-8ccc-333333333333") }, "mine").status, 0);
  assert.match(readFileSync(join(dir, `log-${today}-574f797f.md`), "utf8"), /mine/);
  assert.equal(run(null, {}, "by hand").status, 0);
  assert.match(readFileSync(join(dir, `log-${today}-user.md`), "utf8"), /by hand/);
  writeFileSync(join(dir, "log-2026-01-01-abcd1234.md"), "old\n");
  writeFileSync(join(dir, "log-2026-02-01-abcd1234.md"), "newer\n");
  assert.equal(run("abcd1234-0000-4000-8000-000000000000", {}, "appended").status, 0);
  assert.match(readFileSync(join(dir, "log-2026-02-01-abcd1234.md"), "utf8"), /appended/);
  assert.equal(readFileSync(join(dir, "log-2026-01-01-abcd1234.md"), "utf8"), "old\n");
  const both = run("abcd1234-0000-4000-8000-000000000000", {}, "--text", "x", "-");
  assert.equal(both.status, 1);
  assert.match(both.stderr, /a lone - reads the text from standard input; don't give it with --text or --file/);
});
