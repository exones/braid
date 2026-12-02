import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// `braid pr wait` with `gh` faked: each `gh pr view` call takes the next answer (the last one repeats), and the clock moves only
// when the command sleeps, so a 30-minute wait runs in milliseconds.
const scratch = mkdtempSync(join(tmpdir(), "braid-pr-wait-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { prWaitCommand } = (await load("../dist/commands/pr-wait.js")) as {
  prWaitCommand: (root: string, args: string[], opts: object) => Promise<{ code: number; stdout: string }>;
};
const { run } = (await load("../dist/cli.js")) as { run: (argv: string[], cwd?: string) => { code: number; stdout: string } };

const HEAD = "abc1234def5678abc1234def5678abc1234def56";
const OTHER = "9999999aaaaaaa9999999aaaaaaa9999999aaaaa";
const CI = ["verify (ubuntu-latest)", "verify (windows-latest)"];

type Check = { name: string; status: string; conclusion: string };
const ok = (name: string): Check => ({ name, status: "COMPLETED", conclusion: "SUCCESS" });
const bad = (name: string): Check => ({ name, status: "COMPLETED", conclusion: "FAILURE" });
const running = (name: string): Check => ({ name, status: "IN_PROGRESS", conclusion: "" });
const view = (checks: Check[], head = HEAD, state = "OPEN") => ({ status: 0, stdout: JSON.stringify({ headRefOid: head, state, statusCheckRollup: checks }), stderr: "" });

function fake(answers: { status: number; stdout: string; stderr: string }[]) {
  let t = 0;
  const calls: string[][] = [];
  return {
    calls,
    opts: {
      ci: CI,
      gh: (_root: string, args: readonly string[]) => {
        calls.push([...args]);
        return answers[Math.min(calls.length - 1, answers.length - 1)];
      },
      sleep: async (ms: number) => {
        t += ms;
      },
      now: () => t,
    },
  };
}

test("green: waits while a check runs, then prints one line per check and exits 0", async () => {
  const f = fake([view([ok(CI[0] ?? ""), running(CI[1] ?? "")]), view([ok(CI[0] ?? ""), ok(CI[1] ?? "")])]);
  const out = await prWaitCommand(scratch, ["12", "--head", HEAD.slice(0, 7)], f.opts);
  assert.equal(out.code, 0, out.stdout);
  assert.match(out.stdout, /^verify \(ubuntu-latest\): passing\nverify \(windows-latest\): passing\ngreen at abc1234 on PR #12: 2 checks passed\n$/);
  assert.equal(f.calls.length, 2);
  assert.deepEqual(f.calls[0], ["pr", "view", "12", "--json", "headRefOid,state,statusCheckRollup"]);
});

test("failed: waits for every check to finish, then exits 1 naming the failed one", async () => {
  const f = fake([view([bad(CI[0] ?? ""), running(CI[1] ?? "")]), view([bad(CI[0] ?? ""), ok(CI[1] ?? "")])]);
  const out = await prWaitCommand(scratch, ["12"], f.opts);
  assert.equal(out.code, 1, out.stdout);
  assert.match(out.stdout, /verify \(ubuntu-latest\): failing\n/);
  assert.match(out.stdout, /failed at abc1234 on PR #12: verify \(ubuntu-latest\)\n$/);
  assert.equal(f.calls.length, 2, "a failure with a check still running is not the answer yet");
});

test("timeout: still running when the time is up exits 3 and says to call again", async () => {
  const f = fake([view([ok(CI[0] ?? ""), running(CI[1] ?? "")])]);
  const out = await prWaitCommand(scratch, ["12", "--timeout", "1"], f.opts);
  assert.equal(out.code, 3, out.stdout);
  assert.match(out.stdout, /verify \(windows-latest\): pending\n/);
  assert.match(out.stdout, /still running after 1 minutes on PR #12 at abc1234; call again\n$/);
  assert.equal(f.calls.length, 5, "reads at 0, 15, 30, 45 and 60 s");
});

test("moved head: a push after the reviewed head exits 4, also when --head never matched", async () => {
  const moved = fake([view([running(CI[0] ?? ""), running(CI[1] ?? "")]), view([running(CI[0] ?? ""), running(CI[1] ?? "")], OTHER)]);
  const out = await prWaitCommand(scratch, ["12"], moved.opts);
  assert.equal(out.code, 4, out.stdout);
  assert.match(out.stdout, /head moved: PR #12 is at 9999999, not abc1234/);
  const wrong = fake([view([ok(CI[0] ?? ""), ok(CI[1] ?? "")])]);
  const given = await prWaitCommand(scratch, ["12", "--head", OTHER], wrong.opts);
  assert.equal(given.code, 4, "green checks of another head are no answer for the reviewed one");
});

test("a ci check that never reports keeps the wait open; other checks are waited for too", async () => {
  const f = fake([view([ok(CI[0] ?? ""), ok("lint")])]);
  const out = await prWaitCommand(scratch, ["12", "--timeout", "0.5"], f.opts);
  assert.equal(out.code, 3, out.stdout);
  assert.match(out.stdout, /verify \(windows-latest\): not started\nlint: passing\n/);
  const extra = fake([view([ok(CI[0] ?? ""), ok(CI[1] ?? ""), running("lint")]), view([ok(CI[0] ?? ""), ok(CI[1] ?? ""), bad("lint")])]);
  assert.equal((await prWaitCommand(scratch, ["12"], extra.opts)).code, 1);
});

test("no answer: an unreadable PR, a closed PR and a head with no check for 5 minutes exit 2", async () => {
  const gone = fake([{ status: 1, stdout: "", stderr: "no pull requests found\n" }]);
  const out = await prWaitCommand(scratch, ["99"], gone.opts);
  assert.equal(out.code, 2);
  assert.match(out.stdout, /PR #99 can't be read: no pull requests found/);
  const closed = fake([view([running(CI[0] ?? ""), running(CI[1] ?? "")], HEAD, "CLOSED")]);
  assert.equal((await prWaitCommand(scratch, ["12"], closed.opts)).code, 2);
  const none = fake([view([])]);
  const empty = await prWaitCommand(scratch, ["12"], { ...none.opts, ci: [] });
  assert.equal(empty.code, 2, empty.stdout);
  assert.match(empty.stdout, /no check appeared on PR #12 at abc1234 after 5 minutes/);
});

test("a failed read after a good one is waited through", async () => {
  const f = fake([view([running(CI[0] ?? ""), ok(CI[1] ?? "")]), { status: 1, stdout: "", stderr: "HTTP 502\n" }, view([ok(CI[0] ?? ""), ok(CI[1] ?? "")])]);
  assert.equal((await prWaitCommand(scratch, ["12"], f.opts)).code, 0);
});

test("usage: a PR number is required, --head must be a sha, --timeout a positive number", async () => {
  const f = fake([view([])]);
  await assert.rejects(prWaitCommand(scratch, [], f.opts), /usage: braid pr wait/);
  await assert.rejects(prWaitCommand(scratch, ["12", "--head", "main"], f.opts), /--head needs a commit sha/);
  await assert.rejects(prWaitCommand(scratch, ["12", "--timeout", "0"], f.opts), /--timeout needs a number/);
  assert.equal(f.calls.length, 0);
  assert.match(run(["help"]).stdout, /pr wait <number> \[--head <sha>\] \[--timeout <minutes>\]/);
});
