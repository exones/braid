// 0097/N: a strand's `accept --merge` makes one record write, and `launch --child` and `review` read the child over the T3 sign-in.
import assert from "node:assert/strict";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { acceptCommand, git, load, ok, scratch, world } from "./support/done-fixtures.ts";

const R: any = await load("../../dist/braids/requests.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const { launchCommand }: any = await load("../../dist/commands/launch.js");
const { McpError }: any = await load("../../dist/t3mcp/client.js");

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
  await assert.rejects(acceptCommand(w.root, merge(head), { ...w.opts, gh: stopping }), /PR #5 is merged, but 0001\/A's acceptance couldn't be recorded: .*Run braid accept 0001\/A again/s);
  assert.equal(w.merges.length, 1);
  git(w.root, "worktree", "remove", "--force", blocker);
  await acceptCommand(w.root, ["0001/A"], w.opts);
  assert.equal(w.merges.length, 1, "not merged twice");
  assert.deepEqual(kinds(w), ["accepted", "done"]);
  assert.equal(origin(w, `requests/${code}.json`).events.at(-1).event, "met");
});

// ---- the child thread over the sign-in ----

const CHILD = "mcp:launch:cccccccc33333333";
const THREAD = { worktreePath: join(scratch, "a-child-checkout"), branch: "t3/child", parentThreadId: null, pendingRequestCount: 0 };

/** A sign-in whose `t3_thread_read` answers as given, and a `t3` command line that counts what it is asked. */
function reads(signed: "answers" | "unknown" | "unread" | "signed out") {
  const asked: string[][] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    asked.push([...args]);
    return Promise.resolve(ok({ thread: THREAD }));
  };
  const client = {
    call: () => Promise.reject(new McpError("error", "not used")),
    callTool: () =>
      signed === "answers" ? Promise.resolve({ thread: THREAD }) : Promise.reject(signed === "unknown" ? new McpError("error", "T3 says no", "thread_not_found") : new McpError("unreachable", "T3 says no")),
  };
  return { t3, asked, signIn: () => Promise.resolve(signed === "signed out" ? null : client) };
}

const RECORDERS: [name: string, run: (w: any, opts: object) => Promise<string>][] = [
  ["review", (w, opts) => Cmd.reviewCommand(w.root, ["0001/A", "--thread", CHILD], opts)],
  ["launch --child", async (w, opts) => (await launchCommand(w.root, ["0001/A", "--role", "worker", "--child", CHILD], { ...opts, home: w.home, traceHome: w.home })).stdout],
];
const recorded = async (run: (w: any, opts: object) => Promise<string>, how: Parameters<typeof reads>[0]) => {
  const w: any = world();
  w.home = join(w.root, "..", "home");
  const r = reads(how);
  const out = await run(w, { t3: r.t3, signIn: r.signIn });
  return { out, asked: r.asked };
};

for (const [name, run] of RECORDERS) {
  test(`signed in, ${name} starts no t3 process and records what the command line records`, async () => {
    const signed = await recorded(run, "answers");
    const commandLine = await recorded(run, "signed out");
    assert.deepEqual(signed.asked, []);
    assert.ok(commandLine.asked.length > 0);
    assert.equal(signed.out, commandLine.out);
    assert.match(signed.out, /recorded \(checkout .*a-child-checkout, branch t3\/child\)/);
  });

  test(`${name}: a sign-in read T3 doesn't answer is asked over the command line`, async () => {
    const got = await recorded(run, "unread");
    assert.ok(got.asked.length > 0);
    assert.match(got.out, /branch t3\/child/);
  });

  test(`${name}: a thread T3 doesn't know is an answer, with no t3 process`, async () => {
    const got = await recorded(run, "unknown");
    assert.deepEqual(got.asked, []);
    assert.match(got.out, /no checkout yet \(T3 doesn't know the thread/);
  });
}
