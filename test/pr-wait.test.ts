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
