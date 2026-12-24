// 0097/N: a strand's `accept --merge` makes one record write, and `launch --child` and `review` read the child over the T3 sign-in.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { detailOf, MOCK_TOKEN, startT3Mock, type MockThread } from "./fixtures/t3-mcp-mock.ts";
import { acceptCommand, git, load, ok, scratch, world } from "./support/done-fixtures.ts";

const R: any = await load("../../dist/braids/requests.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const { recordEvent }: any = await load("../../dist/braids/lifecycle.js");
const { launchCommand }: any = await load("../../dist/commands/launch.js");
const { mcpClient }: any = await load("../../dist/t3mcp/client.js");

const slashed = (path: string): string => path.replaceAll("\\", "/");
const origin = (w: any, path: string): any => JSON.parse(git(w.root, "--git-dir", w.remote, "show", `braid-requests:${path}`));
const kinds = (w: any): string[] => origin(w, "lifecycle/0001-A.json").events.map((e: any) => e.kind);

/** A strand with an open PR and a review request the user never saw, which the accept meets. */
function strand(): { w: any; head: string; code: string; writes: () => number } {
  const w = world();
  const { code } = R.openRequest(w.root, { id: "0001/A", kind: "review", to: "pm", text: "review PR #5", at: new Date().toISOString(), thread: null, pr: 5, head: w.headOf("braid/0001/A-first") });
  const log = slashed(join(w.root, "..", "record-pushes.txt"));
  writeFileSync(log, "");
  const hook = join(w.remote, "hooks", "post-receive");
  writeFileSync(hook, `#!/bin/sh\nwhile read old new ref; do [ "$ref" = refs/heads/braid-requests ] && echo x >> '${log}'; done\nexit 0\n`);
  chmodSync(hook, 0o755);
  return { w, code, head: w.headOf("braid/0001/A-first"), writes: () => readFileSync(log, "utf8").split("\n").filter(Boolean).length };
}
const merge = (head: string) => ["0001/A", "--head", head, "--merge", "--review", "https://x/pr/5#c1"];

test("a strand's accept --merge records accepted, done and the requests it closes in one record write", async () => {
  const { w, head, code, writes } = strand();
  await acceptCommand(w.root, merge(head), w.opts);
  assert.equal(writes(), 1);
  assert.deepEqual(kinds(w), ["accepted", "done"]);
  assert.equal(origin(w, `requests/${code}.json`).events.at(-1).event, "met");
});

test("a run stopped after the merge says so, and running accept again records what is missing", async () => {
  const { w, head, code } = strand();
  const blocker = join(w.root, "..", "record-worktree");
  const gh = w.opts.gh;
  // From the merge on the record can't be written: a worktree has its branch checked out.
  const stopping = (root: string, args: readonly string[]) => {
    const out = gh(root, args);
    if (args[1] === "merge") {
      git(w.root, "worktree", "add", "-q", blocker, "braid-requests");
    }
    return out;
  };
  await assert.rejects(acceptCommand(w.root, merge(head), { ...w.opts, gh: stopping }), (error: Error) => {
    assert.match(error.message, /^PR #5 is merged, but the record wasn't changed: 0001\/A's acceptance couldn't be recorded\. .*Run this again to record it \(without --head and --merge\): braid accept 0001\/A --review "https:\/\/x\/pr\/5#c1"$/s);
    assert.doesNotMatch(error.message, /Nothing was changed/);
    return true;
  });
  assert.equal(w.merges.length, 1);
  git(w.root, "worktree", "remove", "--force", blocker);
  await acceptCommand(w.root, ["0001/A", "--review", "https://x/pr/5#c1"], w.opts);
  assert.equal(w.merges.length, 1, "not merged twice");
  assert.deepEqual(kinds(w), ["accepted", "done"]);
  assert.equal(origin(w, `requests/${code}.json`).events.at(-1).event, "met");
});

test("a rerun that can't record Done names that write, with the acceptance recorded already (0097/Q)", async () => {
  const { w, head } = strand();
  recordEvent(w.root, "0001/A", { kind: "accepted", at: new Date().toISOString(), head, review: "https://x/pr/5#c1", thread: null });
  // The PR merged since, and the record can't be written: a worktree has its branch checked out.
  w.prs[0].state = "MERGED";
  git(w.root, "worktree", "add", "-q", join(w.root, "..", "record-worktree"), "braid-requests");
  await assert.rejects(acceptCommand(w.root, ["0001/A", "--review", "https://x/pr/5#c1"], w.opts), (error: Error) => {
    assert.match(error.message, /^PR #5 is merged, but recording Done on braid-requests failed\. .*Run this again to record it \(without --head and --merge\): braid accept 0001\/A --review "https:\/\/x\/pr\/5#c1"$/s);
    return true;
  });
});

test("a run with --log stopped after the merge finishes on a rerun with one record write and the log entry (0097/N, 0190/E)", async () => {
  const { w, head, writes } = strand();
  const entry = slashed(join(w.root, "..", "entry.md"));
  writeFileSync(entry, "0001/A merged: PR #5.\n");
  const logged = ["--log", entry, "--thread", "mcp:launch:abcdef01-2345-4678-9abc-def012345678"];
  const blocker = join(w.root, "..", "record-worktree");
  const gh = w.opts.gh;
  const stopping = (root: string, args: readonly string[]) => {
    const out = gh(root, args);
    if (args[1] === "merge") {
      git(w.root, "worktree", "add", "-q", blocker, "braid-requests");
    }
    return out;
  };
  await assert.rejects(acceptCommand(w.root, [...merge(head), ...logged], { ...w.opts, gh: stopping }), /^UsageError: PR #5 is merged, but the record wasn't changed.*braid accept 0001\/A --review .* --log /s);
  assert.equal(writes(), 0);
  git(w.root, "worktree", "remove", "--force", blocker);
  const out = await acceptCommand(w.root, ["0001/A", "--review", "https://x/pr/5#c1", ...logged], w.opts);
  assert.match(out, /log entry on braid\/0001-alpha in [0-9a-f]{40}/);
  assert.equal(writes(), 1);
  assert.deepEqual(kinds(w), ["accepted", "done"]);
  const name = git(w.root, "--git-dir", w.remote, "diff", "--name-only", "braid/0001-alpha~1", "braid/0001-alpha");
  assert.equal(w.show("braid/0001-alpha", name).match(/Accepted: 0001\/A at /g)?.length, 1);
});

// ---- the child thread over the sign-in ----

const CHILD = "mcp:launch:cccccccc33333333";
const folder = join(scratch, "a-child-checkout");
/** A recorded child as T3 keeps it (the shapes of test/fixtures/t3-mcp-mock.ts): a subagent, which `thread list` leaves out. */
const child = (more: Record<string, unknown> = {}): MockThread => ({ threadId: CHILD, projectId: "p1", title: "x", status: "running", updatedAt: "2026-12-23T10:00:00.000Z", settled: false, relationshipToParent: "subagent", detail: { worktreePath: folder, branch: "t3/child" }, ...more }) as MockThread;
const THREADS = { live: [child()], archived: [child({ archived: true, settled: true, status: "completed" })], unknown: [] as MockThread[], refused: [child({ readFails: true })] };
const mock = await startT3Mock();
after(() => mock.close());

/** The `t3` command line's `thread show` over these threads, and what it was asked. */
function commandLine(threads: readonly MockThread[], down = false) {
  const asked: string[][] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    asked.push([...args]);
    if (down) {
      return Promise.resolve({ status: null, stdout: "", stderr: "", error: new Error("t3 didn't answer") });
    }
    const t = threads.find((x) => x.threadId === args[2]);
    return Promise.resolve(t === undefined ? { status: 1, stdout: "", stderr: `Thread ${args[2]} is no longer available.` } : ok({ thread: detailOf({ ...t, readFails: false }) }));
  };
  return { t3, asked };
}

const RECORDERS: [name: string, run: (w: any, opts: object) => Promise<string>][] = [
  ["review", (w, opts) => Cmd.reviewCommand(w.root, ["0001/A", "--thread", CHILD], opts)],
  ["launch --child", async (w, opts) => (await launchCommand(w.root, ["0001/A", "--role", "worker", "--child", CHILD], { ...opts, home: w.home, traceHome: w.home })).stdout],
];
const recorded = async (run: (w: any, opts: object) => Promise<string>, threads: MockThread[], signedIn: boolean, down = false) => {
  const w: any = world();
  w.home = join(w.root, "..", "home");
  mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: w.root }], threads };
  const r = commandLine(threads, down);
  const out = await run(w, { t3: r.t3, signIn: async () => (signedIn ? mcpClient(mock.url, () => MOCK_TOKEN) : null) });
  return { out, asked: r.asked };
};

for (const [name, run] of RECORDERS) {
  for (const which of ["live", "archived", "unknown"] as const) {
    test(`${name}, a ${which} thread: signed in starts no t3 process and records what the command line records`, async () => {
      const signed = await recorded(run, THREADS[which], true);
      const cli = await recorded(run, THREADS[which], false);
      assert.deepEqual(signed.asked, []);
      assert.ok(cli.asked.length > 0);
      assert.equal(signed.out, cli.out);
      assert.match(signed.out, which === "unknown" ? /no checkout yet \(T3 doesn't know the thread/ : /recorded \(checkout .*a-child-checkout, branch t3\/child\)/);
    });
  }

  test(`${name}: a read T3 refuses over the sign-in is asked over the command line`, async () => {
    const got = await recorded(run, THREADS.refused, true);
    assert.equal(got.asked.length, 1);
    assert.match(got.out, /branch t3\/child/);
  });

  test(`${name}: with no sign-in, a command line that doesn't answer is asked once`, async () => {
    const got = await recorded(run, THREADS.live, false, true);
    assert.equal(got.asked.length, 1);
    assert.match(got.out, /no checkout yet/);
  });
}
