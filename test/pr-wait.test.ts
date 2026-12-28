import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-pr-wait-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { prWaitCommand } = (await load("../dist/commands/pr-wait.js")) as {
  prWaitCommand: (root: string, args: string[], opts: object) => Promise<{ code: number; stdout: string }>;
};

const NAMES = ["verify (ubuntu-latest)", "verify (windows-latest)"];
const H1 = "a".repeat(40);
const H2 = "b".repeat(40);
type Check = { name: string; status: string; conclusion: string; detailsUrl: string };
const done = (name: string, conclusion: string): Check => ({ name, status: "COMPLETED", conclusion, detailsUrl: `https://ci/${name.length}/${conclusion}` });
const running = (name: string): Check => ({ name, status: "IN_PROGRESS", conclusion: "", detailsUrl: "" });
type View = { state?: string; headRefOid?: string; statusCheckRollup: Check[] } | null;

/** A project whose BRAID.md names `ci`; `gh pr view` answers with the next view in `views` (the last repeats; null is a gh error). The clock moves only when the command sleeps. */
function world(views: View[], ci = `[${NAMES.join(", ")}]`) {
  const root = mkdtempSync(join(scratch, "w-"));
  writeFileSync(join(root, "BRAID.md"), `---\nmain: main\nci: ${ci}\n---\n`);
  let clock = 0;
  const calls: string[][] = [];
  const gh = (_r: string, args: readonly string[]) => {
    calls.push([...args]);
    const v = views.length > 1 ? views.shift() : views[0];
    return v === null || v === undefined ? { status: 1, stdout: "", stderr: "no pull requests found" } : { status: 0, stdout: JSON.stringify({ state: "OPEN", headRefOid: H1, ...v }), stderr: "" };
  };
  return { root, calls, opts: { gh, now: () => clock, sleep: async (ms: number) => void (clock += ms) }, minutes: () => clock / 60_000 };
}
const green = NAMES.map((n) => done(n, "SUCCESS"));

test("exit 0 once every check has finished green, one line per check, polling while they run", async () => {
  const w = world([{ statusCheckRollup: [running(NAMES[0]!)] }, { statusCheckRollup: [done(NAMES[0]!, "SUCCESS"), running(NAMES[1]!)] }, { statusCheckRollup: green }]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 0);
  assert.equal(r.stdout.split("\n").filter((l) => l.startsWith("verify")).length, 2);
  assert.match(r.stdout, /verify \(ubuntu-latest\): success https:\/\/ci\//);
  assert.match(r.stdout, /green at aaaaaaa on PR #7/);
  assert.equal(w.calls.length, 3);
  assert.deepEqual(w.calls[0]?.slice(0, 3), ["pr", "view", "7"]);
});

test("exit 1 only after every check finished, naming the failure in its line", async () => {
  const w = world([{ statusCheckRollup: [done(NAMES[0]!, "FAILURE"), running(NAMES[1]!)] }, { statusCheckRollup: [done(NAMES[0]!, "FAILURE"), done(NAMES[1]!, "SUCCESS")] }]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 1);
  assert.equal(w.calls.length, 2);
  assert.match(r.stdout, /verify \(ubuntu-latest\): failure/);
  assert.match(r.stdout, /verify \(windows-latest\): success/);
  assert.match(r.stdout, /failed at /);
});

test("exit 3 at the timeout, naming what still runs", async () => {
  const w = world([{ statusCheckRollup: [done(NAMES[0]!, "SUCCESS"), running(NAMES[1]!)] }]);
  const r = await prWaitCommand(w.root, ["7", "--timeout", "2"], w.opts);
  assert.equal(r.code, 3);
  assert.match(r.stdout, /timeout after 2 minutes.*still running: verify \(windows-latest\)/);
  assert.equal(w.minutes(), 2);
});

test("the default timeout is 20 minutes", async () => {
  const w = world([{ statusCheckRollup: [running(NAMES[0]!), running(NAMES[1]!)] }]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 3);
  assert.equal(w.minutes(), 20);
});

test("exit 4 printing both heads when the PR head moves away from the first one seen", async () => {
  const w = world([{ statusCheckRollup: [running(NAMES[0]!)] }, { headRefOid: H2, statusCheckRollup: [] }]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 4);
  assert.ok(r.stdout.includes(H1) && r.stdout.includes(H2));
});

test("exit 4 at once when --head is not the PR's head", async () => {
  const w = world([{ statusCheckRollup: green }]);
  const r = await prWaitCommand(w.root, ["7", "--head", H2.slice(0, 10)], w.opts);
  assert.equal(r.code, 4);
  assert.equal(w.calls.length, 1);
});

test("--head given as a short sha of the head is accepted", async () => {
  const w = world([{ statusCheckRollup: green }]);
  assert.equal((await prWaitCommand(w.root, ["7", "--head", H1.slice(0, 7)], w.opts)).code, 0);
});

test("exit 2 with the reason when there is no such PR, or it is closed or merged", async () => {
  const none = world([null]);
  const a = await prWaitCommand(none.root, ["99"], none.opts);
  assert.equal(a.code, 2);
  assert.match(a.stdout, /no pull requests found/);
  const merged = world([{ state: "MERGED", statusCheckRollup: green }]);
  const b = await prWaitCommand(merged.root, ["7"], merged.opts);
  assert.equal(b.code, 2);
  assert.match(b.stdout, /merged/);
});

test("exit 2 when a ci check never reports within 5 minutes, though the others finished", async () => {
  const w = world([{ statusCheckRollup: [done(NAMES[0]!, "SUCCESS")] }]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 2);
  assert.match(r.stdout, /verify \(windows-latest\) never reported/);
  assert.equal(w.minutes(), 5);
});

test("a ci name that reports late is waited for", async () => {
  const w = world([{ statusCheckRollup: [done(NAMES[0]!, "SUCCESS")] }, { statusCheckRollup: green }]);
  assert.equal((await prWaitCommand(w.root, ["7"], w.opts)).code, 0);
});

test("with ci: all, every reported check is waited for and none at all is no answer", async () => {
  const w = world([{ statusCheckRollup: [done("lint", "SUCCESS"), running("test")] }, { statusCheckRollup: [done("lint", "SUCCESS"), done("test", "SKIPPED")] }], "all");
  assert.equal((await prWaitCommand(w.root, ["7"], w.opts)).code, 0);
  const none = world([{ statusCheckRollup: [] }], "all");
  assert.equal((await prWaitCommand(none.root, ["7"], none.opts)).code, 2);
});

test("a number is required, and a bad --timeout is refused", async () => {
  const w = world([{ statusCheckRollup: green }]);
  await assert.rejects(() => prWaitCommand(w.root, [], w.opts), /usage: braid pr wait/);
  await assert.rejects(() => prWaitCommand(w.root, ["7", "--timeout", "0"], w.opts), /--timeout/);
});

type Row = Record<string, string>;
const run = (workflowName: string, name: string, status: string, conclusion: string, startedAt: string): Row => ({ workflowName, name, status, conclusion, startedAt, detailsUrl: `https://ci/${workflowName}/${name}` });
const view = (rows: Row[]) => ({ statusCheckRollup: rows as unknown as Check[] });
const T1 = "2026-12-03T10:00:00Z";
const T2 = "2026-12-03T10:05:00Z";
const ZERO = "0001-01-01T00:00:00Z";

test("same check name in two workflows are two checks: a failing one next to a passing one is exit 1", async () => {
  const w = world([view([run("ci", "test", "COMPLETED", "SUCCESS", T1), run("lint", "test", "COMPLETED", "FAILURE", T1)])], "all");
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 1);
  assert.equal(r.stdout.split(/\r?\n/).filter((l) => l.startsWith("test:")).length, 2);
});

test("a queued re-run of a failed check wins over the old failure, and the wait goes on", async () => {
  const w = world([
    view([run("ci", "build", "COMPLETED", "FAILURE", T1), run("ci", "build", "QUEUED", "", ZERO)]),
    view([run("ci", "build", "COMPLETED", "FAILURE", T1), run("ci", "build", "COMPLETED", "SUCCESS", T2)]),
  ], "[build]");
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 0);
  assert.equal(w.calls.length, 2);
});

test("a queued re-run listed before the old failure still wins", async () => {
  const w = world([view([{ name: "build", status: "QUEUED", conclusion: "", detailsUrl: "" }, run("", "build", "COMPLETED", "FAILURE", T1)])], "[build]");
  const r = await prWaitCommand(w.root, ["7", "--timeout", "1"], w.opts);
  assert.equal(r.code, 3);
  assert.match(r.stdout, /still running: build/);
});

test("check runs and commit statuses mix; a pending status holds the wait", async () => {
  const w = world([
    { statusCheckRollup: [run("ci", "build", "COMPLETED", "SUCCESS", T1), { context: "deploy", state: "PENDING", targetUrl: "https://s/1" }] as unknown as Check[] },
    { statusCheckRollup: [run("ci", "build", "COMPLETED", "SUCCESS", T1), { context: "deploy", state: "FAILURE", targetUrl: "https://s/1" }] as unknown as Check[] },
  ], "all");
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /deploy: failure https:\/\/s\/1/);
  assert.equal(w.calls.length, 2);
});

test("with ci: all a finished set stays open to a late check for the 2-minute start grace", async () => {
  const w = world([view([run("ci", "lint", "COMPLETED", "SUCCESS", T1)]), view([run("ci", "lint", "COMPLETED", "SUCCESS", T1)]), view([run("ci", "lint", "COMPLETED", "SUCCESS", T1), run("ci", "test", "IN_PROGRESS", "", T2)]), view([run("ci", "lint", "COMPLETED", "SUCCESS", T1), run("ci", "test", "COMPLETED", "SUCCESS", T2)])], "all");
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /test: success/);
  assert.ok(w.calls.length >= 4);
});

test("with ci: all a green set is answered once the grace has passed", async () => {
  const w = world([view([run("ci", "lint", "COMPLETED", "SUCCESS", T1)])], "all");
  const base = Date.parse(T1) + 10 * 60_000;
  let c = base;
  const opts = { ...w.opts, now: () => c, sleep: async (ms: number) => void (c += ms) };
  const r = await prWaitCommand(w.root, ["7"], opts);
  assert.equal(r.code, 0);
  assert.equal(c, base, "the first check started 10 minutes ago: the grace is over, the wait answers at once");
  // The contrast: a check that started 30 seconds ago keeps the set open until the 2-minute grace has passed.
  const young = world([view([run("ci", "lint", "COMPLETED", "SUCCESS", new Date(base - 30_000).toISOString())])], "all");
  let d = base;
  const r2 = await prWaitCommand(young.root, ["7"], { ...young.opts, now: () => d, sleep: async (ms: number) => void (d += ms) });
  assert.equal(r2.code, 0);
  assert.ok(d - base >= 90_000, `waited ${d - base} ms`);
});

test("a finished run with a zero startedAt never outranks a newer run of the same check (fzoz)", async () => {
  const w = world([{ statusCheckRollup: [run("ci", "build", "COMPLETED", "CANCELLED", "0001-01-01T00:00:00Z"), run("ci", "build", "COMPLETED", "SUCCESS", T2)] as unknown as Check[] }], "[build]");
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 0, r.stdout);
  // A queued re-run with a zero date still counts as the newest.
  const q = world([{ statusCheckRollup: [run("ci", "build", "COMPLETED", "SUCCESS", T2), run("ci", "build", "QUEUED", "", "0001-01-01T00:00:00Z")] as unknown as Check[] }], "[build]");
  const r2 = await prWaitCommand(q.root, ["7", "--timeout", "1"], q.opts);
  assert.equal(r2.code, 3, r2.stdout);
});

test("malformed gh answers are exit 2, never a throw", async () => {
  for (const out of ["{}", "null", "[]", "not json", JSON.stringify({ state: "OPEN" }), JSON.stringify({ state: "OPEN", headRefOid: H1, statusCheckRollup: "x" })]) {
    const w = world([{ statusCheckRollup: [] }]);
    const r = await prWaitCommand(w.root, ["7"], { ...w.opts, gh: () => ({ status: 0, stdout: out, stderr: "" }) });
    assert.equal(r.code, 2, out);
  }
});

test("with ci names only those checks count; an unrelated failing bot status changes nothing", async () => {
  const w = world([{ statusCheckRollup: [...green, { context: "bot/size", state: "FAILURE", targetUrl: "" }] as unknown as Check[] }]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 0);
  assert.ok(!r.stdout.includes("bot/size"));
  const slow = world([{ statusCheckRollup: [...green, { context: "bot/size", state: "PENDING", targetUrl: "" }] as unknown as Check[] }]);
  assert.equal((await prWaitCommand(slow.root, ["7"], slow.opts)).code, 0);
});

test("a cancelled check is a failure: exit 1", async () => {
  const w = world([{ statusCheckRollup: [done(NAMES[0]!, "CANCELLED"), done(NAMES[1]!, "SUCCESS")] }]);
  assert.equal((await prWaitCommand(w.root, ["7"], w.opts)).code, 1);
});

test("a PR URL names its repository in the gh call", async () => {
  const w = world([{ statusCheckRollup: green }]);
  const url = await prWaitCommand(w.root, ["https://github.com/o/data/pull/3"], w.opts);
  assert.equal(url.code, 0);
  assert.deepEqual(w.calls[0]?.slice(0, 5), ["pr", "view", "3", "--repo", "o/data"]);
});

type Answer = { status: number | null; stdout: string; stderr: string; error?: Error };
const ok = (rows: Check[] = green): Answer => ({ status: 0, stdout: JSON.stringify({ state: "OPEN", headRefOid: H1, statusCheckRollup: rows }), stderr: "" });
const refused = (stderr: string): Answer => ({ status: 1, stdout: "", stderr });
const spawnError = (code: string): Answer => ({ status: null, stdout: "", stderr: "", error: Object.assign(new Error(`spawnSync gh ${code}`), { code }) });
const SERVER = refused("HTTP 502: Bad Gateway (https://api.github.com/graphql)\n");
const UNREADABLE: Answer = { status: 0, stdout: "not json", stderr: "" };

/** Like `world`, with `gh`'s raw answers (the last repeats). */
function flaky(answers: Answer[]) {
  const w = world([null]);
  let calls = 0;
  const gh = () => {
    calls++;
    return answers.length > 1 ? answers.shift()! : answers[0]!;
  };
  return { ...w, opts: { ...w.opts, gh }, reads: () => calls };
}

for (const [what, bad] of [["a timeout", spawnError("ETIMEDOUT")], ["a server error", SERVER], ["an unreadable answer", UNREADABLE], ["a network error", refused("error connecting to api.github.com\n")], ["a host that doesn't resolve", refused("dial tcp: lookup api.github.com: Could not resolve host\n")], ["a rate limit", refused("HTTP 403: API rate limit exceeded\n")], ["an error it doesn't know", refused("something odd\n")]] as const) {
  test(`one failed read (${what}) is tried again at the next poll`, async () => {
    const w = flaky([bad, ok()]);
    const r = await prWaitCommand(w.root, ["7"], w.opts);
    assert.equal(r.code, 0, r.stdout);
    assert.equal(w.reads(), 2);
    assert.equal(w.minutes(), 0.25);
  });
}

test("five failed reads in a row are exit 2, naming the last error and the number of tries", async () => {
  const w = flaky([SERVER, SERVER, SERVER, SERVER, spawnError("ETIMEDOUT")]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 2);
  assert.equal(w.reads(), 5);
  assert.match(r.stdout, /PR #7 5 times in a row.*spawnSync gh ETIMEDOUT/);
});

test("a good read starts the count of failed reads again", async () => {
  const four = [SERVER, SERVER, SERVER, SERVER];
  const w = flaky([...four, ok([running(NAMES[0]!)]), ...four, ok()]);
  const r = await prWaitCommand(w.root, ["7"], w.opts);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(w.reads(), 10);
});

for (const [what, bad] of [
  ["no such PR", refused("GraphQL: Could not resolve to a PullRequest with the number of 99. (repository.pullRequest)\n")],
  ["no such repository", refused("GraphQL: Could not resolve to a Repository with the name 'o/data'. (repository)\n")],
  ["not signed in", refused("To get started with GitHub CLI, please run:  gh auth login\n")],
  ["a rejected token", refused("HTTP 401: Bad credentials (https://api.github.com/graphql)\nTry authenticating with:  gh auth login\n")],
  ["no permission", refused("GraphQL: Resource not accessible by personal access token (repository.pullRequest)\n")],
  ["no GitHub remote", refused("no git remotes found\n")],
  ["gh not installed", spawnError("ENOENT")],
] as const) {
  test(`${what} ends the wait at once with exit 2`, async () => {
    const w = flaky([bad, ok()]);
    const r = await prWaitCommand(w.root, ["7"], w.opts);
    assert.equal(r.code, 2, r.stdout);
    assert.equal(w.reads(), 1);
    assert.match(r.stdout, /gh could not read PR #7/);
  });
}

test("a time limit that passes during failed reads is exit 3 and says GitHub could not be read", async () => {
  for (const answers of [[SERVER], [ok([running(NAMES[0]!), running(NAMES[1]!)]), SERVER]]) {
    const w = flaky([...answers]);
    const r = await prWaitCommand(w.root, ["7", "--timeout", "0.5"], w.opts);
    assert.equal(r.code, 3, r.stdout);
    assert.match(r.stdout, /timeout after 0\.5 minutes.*GitHub could not be read at the last poll.*HTTP 502/);
  }
});
