import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { git, load, repo, src } from "./support/start-fixtures.ts";

// 0097/M: everyday reads wait for nothing they don't use. A branch name comes from the braid's files and branches, the
// fetch of `strand new` and `braid new` asks `origin` alone and within a limit, `list --open` reads T3 over the sign-in,
// and a line of braids costs one read of the requests.

/* eslint-disable @typescript-eslint/no-explicit-any */
const Refs: any = await load("../../dist/commands/pr-ref.js");
const Numbers: any = await load("../../dist/braids/numbers.js");
const Braids: any = await load("../../dist/commands/braids.js");
const Queue: any = await load("../../dist/commands/queue.js");
const Requests: any = await load("../../dist/braids/requests.js");
const GitIo: any = await load("../../dist/braids/gitio.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-everyday-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string): string => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

test("the branch of a strand, a lone story, a braid with strands and a braid only on its branch, without GitHub or T3", () => {
  const strands = repo();
  assert.equal(Refs.itemBranch(strands.root, "0001/B", "facts"), "braid/0001/B-second-one");
  assert.equal(Refs.itemBranch(strands.root, "1", "facts"), "braid/0001-alpha");
  assert.equal(Refs.itemBranch(repo(false).root, "0002", "pr wait"), "braid/0002-story");

  const { root } = repo(false);
  git(root, "checkout", "-q", "-b", "braid/0009-only");
  put(root, "braids/0009-only/brief.md", brief("0009", "Working"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "only here");
  git(root, "checkout", "-q", "main");
  assert.equal(Refs.itemBranch(root, "0009", "launch"), "braid/0009-only");

  assert.throws(() => Refs.itemBranch(root, "9999", "facts"), /no braid 9999 \(braid facts takes a braid number\)/);
  assert.throws(() => Refs.itemBranch(strands.root, "0001/Z", "facts"), /no strand 0001\/Z/);
});

test("fetchRemotes asks origin alone, and every remote only without one", () => {
  const { root } = repo();
  git(root, "remote", "add", "backup", join(scratch, "gone.git"));
  Numbers.fetchRemotes(root);
  assert.equal(Numbers.fetchProblem(root), null);

  git(root, "remote", "remove", "origin");
  assert.throws(() => Numbers.fetchRemotes(root), /git fetch failed: .*--no-fetch/);
});

/** `origin` answers through a script of its own, which sleeps the first `slow` times it is asked. */
function slowOrigin(slow: number): string {
  const { root } = repo();
  const script = join(dirname(root), "upload.sh");
  const marks = join(dirname(root), "asked").replaceAll("\\", "/");
  writeFileSync(script, `n=$(ls "${marks}" 2>/dev/null | wc -l)\nmkdir -p "${marks}" && : > "${marks}/$$"\nif [ "$n" -lt ${slow} ]; then sleep 6; exit 1; fi\nexec git-upload-pack "$@"\n`);
  git(root, "config", "remote.origin.uploadpack", `sh "${script.replaceAll("\\", "/")}"`);
  return root;
}

test("a fetch that never answers is stopped at its limit and names --no-fetch", () => {
  const root = slowOrigin(1);
  assert.throws(() => Numbers.fetchRemotes(root, 2_000), /git fetch failed: it didn't finish within 2 s; run with --no-fetch/);
});

test("a fetch over its limit with origin answering is not offline, and is not run again", () => {
  const root = slowOrigin(1);
  assert.deepEqual(Numbers.fetchProblem(root, 3_000), { why: "git fetch failed: it didn't finish within 3 s", offline: null });
});

test("an ls-remote that never answers ends at its limit too: offline", async () => {
  const root = slowOrigin(2);
  assert.equal(Numbers.fetchProblem(root, 2_000).offline, "it didn't finish within 2 s");
  // The killed git's script still sleeps in the project's folder.
  await new Promise((done) => setTimeout(done, 5_000));
});

/** Story 0002 Working on main, committed long ago: nothing is moving it. */
function idle(): string {
  const { root } = repo(false);
  put(root, "braids/0002-story/brief.md", brief("0002", "Working"));
  const saved = process.env["GIT_COMMITTER_DATE"];
  process.env["GIT_COMMITTER_DATE"] = "2026-01-05T00:00:00Z";
  try {
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "working");
  } finally {
    if (saved === undefined) {
      delete process.env["GIT_COMMITTER_DATE"];
    } else {
      process.env["GIT_COMMITTER_DATE"] = saved;
    }
  }
  return root;
}

const MARK = /^0002 {2}Working {2}stale {2}T 0002$/m;

/** A running thread of another braid, as both ways list it. */
const other = { threadId: "co-0009", title: "proj 0009 coordinator: x", status: "running", projectId: "p1", updatedAt: "2026-01-05T00:00:00Z", worktreePath: null, branch: null, pendingRequestCount: 0 };

/** A signed-in T3 with that thread, or one that answers nothing. */
const signedIn = (root: string, down = false) => async () => ({
  call: async () => ({}),
  callTool: async (tool: string) => {
    if (down) {
      throw new Error("T3 down");
    }
    return tool === "t3_project_list" ? { projects: [{ id: "p1", workspaceRoot: root }] } : tool === "t3_thread_list" ? { threads: [other] } : { thread: other };
  },
});

test("signed in, list --open starts no t3 process and marks what the command line marks; unread, it marks none and says so", async () => {
  const root = idle();
  const calls: string[] = [];
  const cli = (_r: string, args: readonly string[]) => (calls.push(args.join(" ")), Promise.resolve({ status: 0, stdout: JSON.stringify(args[1] === "list" ? [other] : { thread: other }), stderr: "" }));
  const byCli = await Braids.listOpen(root, false, src().gh, cli);
  assert.match(byCli.stdout, MARK);
  assert.ok(calls.length > 0);

  calls.length = 0;
  const signed = await Braids.listOpen(root, false, src().gh, cli, new Date(), signedIn(root));
  assert.deepEqual(calls, []);
  assert.equal(signed.stdout, byCli.stdout);

  const unread = await Braids.listOpen(root, false, src().gh, async () => ({ status: 1, stdout: "", stderr: "T3 is not running" }), new Date(), signedIn(root, true));
  assert.doesNotMatch(unread.stdout, /stale/);
  assert.match(unread.stderr, /note: T3 could not be read \(.*\); no braid is marked stale/);
});

test("a line of 20 braids costs the reads of a line of one, and an open old wait in it is lifted", () => {
  const { root } = repo();
  const line = Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(4, "0"));
  Requests.openRequest(root, { id: "0007", kind: "question", text: "the PM's go", at: new Date().toISOString(), thread: "co-0007", to: "self", doneWhen: Requests.QUEUE_OPEN, queue: { for: "pm", until: null } });
  const reads = (braids: readonly string[]): number => {
    let count = 0;
    GitIo.spyOnGit(() => void (count += 1));
    try {
      Queue.liftInLine(root, "demo", braids, "pm");
    } finally {
      GitIo.spyOnGit(undefined);
    }
    return count;
  };
  // Read once before counting, so both counts start with the record in memory.
  Requests.loadRequests(root);
  // No open wait in these: nothing is written.
  const none = line.filter((n) => n !== "0007");
  assert.equal(reads(none), reads(["0001"]));
  reads(line);
  assert.equal(Requests.loadRequests(root).filter((r: any) => r.id === "0007").length, 0);
  assert.ok(existsSync(root));
});
