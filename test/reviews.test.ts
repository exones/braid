import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";
import { useStore } from "./support/t3-store.ts";

// Reviewers are T3 subagents (0039): `braid review` records their child threads, the board and `braid status` count a recorded
// running thread as the item's reviewer, and `braid clean` removes a finished child's checkout after the merge.
const scratch = mkdtempSync(join(tmpdir(), "braid-reviews-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}
type T3Run = (root: string, args: readonly string[]) => Promise<Result>;
interface Thread {
  id: string;
  role: string;
  pending: number;
  link: string | null;
}
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { reviewCommand } = (await load("../dist/commands/requests.js")) as { reviewCommand: (root: string, args: string[], opts?: object) => Promise<string> };
const { loadReviews, reviewsFile, recordReview } = (await load("../dist/braids/reviews.js")) as {
  loadReviews: (root: string) => { id: string; thread: string; at: string; folder?: string; branch?: string | null }[];
  reviewsFile: (root: string) => string;
  recordReview: (root: string, id: string, thread: string, at?: string, where?: { folder: string; branch: string | null } | null, role?: string) => boolean;
};
const t3mod = (await load("../dist/board/t3.js")) as {
  readT3: (root: string, o: object) => Promise<{ status: { state: string }; threads: Map<string, Thread[]>; idle?: Map<string, Thread[]>; pmChecks?: string[] }>;
};
const { feed, READ_TIMEOUT_MS } = (await load("../dist/board/feed.js")) as {
  READ_TIMEOUT_MS: number;
  feed: (src: object, o: { changed: () => void }) => { refresh: () => Promise<void>; idle: () => Promise<void>; good: () => unknown; failure: () => string | null; close: () => void };
};
const { demoSources } = (await load("../dist/commands/board.js")) as { demoSources: () => object };
const model = (await load("../dist/board/model.js")) as {
  derive: (status: string, labels: string[], key: string, gh: unknown, t3: unknown, sig: unknown) => { lane: string; reason: string | null; activity: string | null };
};
const signals = (await load("../dist/board/signals.js")) as {
  brokeClock: (initial: Record<string, string>, now: Date) => { alarm: (id: string, reason: string, holds: boolean | null) => string | null };
};
const { statusCommand } = (await load("../dist/commands/coordinate.js")) as { statusCommand: (root: string, args: string[], src: object) => Promise<string> };
const { startCommand } = (await load("../dist/commands/start.js")) as { startCommand: (root: string, args: string[], src: object, env: object) => Promise<string> };
const { cleanCommand } = (await load("../dist/commands/clean.js")) as { cleanCommand: (root: string, args: string[], src: object, env: object) => Promise<string> };
const { resetGithubMemory } = (await load("../dist/board/github.js")) as { resetGithubMemory: () => void };

beforeEach(() => {
  resetGithubMemory();
});

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const ok = (data: unknown): Result => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
const unknown: Result = { status: 1, stdout: "", stderr: "Thread not found" };

/** A child thread id of the real shape: it holds `:` and `%`. */
const child = (n: number) => `thread:delegated-task:command%3Amcp%3A0b1c2d3e-aaaa-bbbb-cccc-00000000000${n}%3Adelegate-task%3A9f8e7d6c-1111-2222-3333-abcdefabcde${n}`;

let n = 0;
/** A repository `proj` with a bare remote; braid 0001 has strands B (In Progress) and C (To Do), and a braid branch. */
function repo(): { root: string; env: Record<string, string>; wt: string } {
  const base = join(scratch, `t${++n}`);
  const root = join(base, "proj");
  const wt = join(base, "wt");
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const brief = (id: string, status: string, order = "") => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n${order}---\n\n## Goal\n\nx\n`;
  put("BRAID.md", "---\nmain: main\nci: none\n---\n");
  put("braids/0001-alpha/brief.md", brief("0001", "In Progress"));
  put("braids/0001-alpha/B-second/brief.md", brief("0001/B", "In Progress", "order: 20\n"));
  put("braids/0001-alpha/C-third/brief.md", brief("0001/C", "To Do", "order: 30\n"));
  mkdirSync(base, { recursive: true });
  git(base, "init", "-q", "--bare", "remote.git");
  git(base, "init", "-q", "-b", "main", root);
  configureRepo(root, { user: ["t", "t@example.com"], origin: join(base, "remote.git") });
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "push", "-q", "origin", "main");
  git(root, "checkout", "-q", "-b", "braid/0001-alpha");
  git(root, "push", "-q", "origin", "braid/0001-alpha");
  git(root, "checkout", "-q", "main");
  return { root, env: { BRAID_WORKTREES_DIR: wt }, wt };
}

/** A fake T3: `thread list` lists `listed` (top-level threads; children are never listed); `thread show` answers from `shown`, else "not found". */
function t3(shown: Record<string, object>, calls: string[][] = [], listed: object[] = []): T3Run {
  return (_root, args) => {
    calls.push([...args]);
    if (args[1] === "list") {
      return Promise.resolve(ok(listed));
    }
    const t = shown[args[2] ?? ""];
    return Promise.resolve(t === undefined ? unknown : ok({ thread: t }));
  };
}

test("braid review records the thread with the folder and branch T3 gives for it, in .braid/ of the main checkout; a repeat is kept once and moves its time", async () => {
  const { root, wt } = repo();
  const folder = join(scratch, "t3-aaa");
  const calls: string[][] = [];
  const run = t3(
    {
      [child(1)]: { status: "running", relationshipToParent: "subagent", worktreePath: folder, branch: "t3/aaa" },
      [child(2)]: { status: "running", relationshipToParent: "subagent", worktreePath: null, branch: null },
      // child(3) is unknown to T3
    },
    calls,
  );
  const out = await reviewCommand(root, ["0001/B", "--thread", child(1)], { t3: run, now: () => new Date("2026-11-19T10:00:00Z") });
  assert.equal(out, `0001/B: review thread ${child(1)} recorded (checkout ${folder}, branch t3/aaa)\n`);
  assert.ok(calls.some((c) => c.join("\u0000") === ["thread", "show", child(1), "--json"].join("\u0000")), "the id reaches T3 unchanged");
  assert.match(await reviewCommand(root, ["0001/B", "--thread", child(1)], { t3: run, now: () => new Date("2026-11-19T11:00:00Z") }), new RegExp(`^0001/B: review thread ${child(1)} already recorded `));
  // T3 has no folder for it yet, or doesn't know it: recorded without one, so braid clean asks T3 later. From another worktree it lands in the same file.
  const inner = join(wt, "inner");
  git(root, "worktree", "add", "-q", "--detach", inner);
  assert.match(await reviewCommand(inner, ["0001/B", "--thread", child(2)], { t3: run }), /recorded \(no checkout yet \(T3 gives no folder\); braid clean will ask T3\)/);
  assert.match(await reviewCommand(root, ["1", "--thread", child(3)], { t3: run }), /recorded \(no checkout yet \(T3 doesn't know the thread or can't be read\)/);
  // Compared as real paths: on Windows CI the temp folder is a short (8.3) name and Git gives the long one.
  assert.equal(realpathSync.native(dirname(reviewsFile(inner))), realpathSync.native(join(root, ".braid")));
  const records = loadReviews(root);
  assert.deepEqual(records.map((r) => [r.id, r.thread, r.folder, r.branch]), [["0001/B", child(1), folder, "t3/aaa"], ["0001/B", child(2), undefined, undefined], ["0001", child(3), undefined, undefined]]);
  assert.equal(records[0]?.at, "2026-11-19T11:00:00.000Z", "the repeat moved the record's time");
  assert.equal(git(root, "status", "--porcelain"), "", "the record is never untracked");
  await assert.rejects(reviewCommand(root, ["0001/B"], { t3: run }), /usage: braid review <id> --thread <thread id>/);
  await assert.rejects(reviewCommand(root, ["0001/Z", "--thread", child(1)], { t3: run }), /0001\/Z/);
  await assert.rejects(reviewCommand(root, ["0001/B", "--thread", "short"], { t3: run }), /--thread needs an id/);
});

test("a recorded running review thread is the item's reviewer: review activity, its question, no checks failed or stalled however long", async () => {
  const { root } = repo();
  await reviewCommand(root, ["0001/B", "--thread", child(1)], { t3: t3({}) });
  await reviewCommand(root, ["0001/C", "--thread", child(2)], { t3: t3({}) });
  await reviewCommand(root, ["0001", "--thread", child(3)], { t3: t3({}) });
  const calls: string[][] = [];
  const run = t3(
    {
      [child(1)]: { status: "running", relationshipToParent: "subagent", pendingRequestCount: 0, worktreePath: join(scratch, "t3-aaa"), branch: "t3/aaa" },
      [child(2)]: { status: "running", relationshipToParent: "subagent", pendingRequestCount: 1 },
      // child(3) is unknown to T3
    },
    calls,
  );
  const read = await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root });
  assert.deepEqual(read.threads.get("0001/B"), [{ id: child(1), role: "reviewer", pending: 0, link: null, provider: null }]);
  assert.equal(read.threads.get("0001/C")?.[0]?.pending, 1);
  assert.equal(read.threads.has("0001"), false, "a thread T3 doesn't know counts for nothing");
  // The id of the real shape reaches the runner unchanged, as one argument.
  assert.ok(calls.some((c) => c.join("\u0000") === ["thread", "show", child(1), "--json"].join("\u0000")));

  const NOW = new Date("2026-11-19T12:00:00Z");
  const held = { "0001/B checks failed": new Date(NOW.getTime() - 60 * 60_000).toISOString(), "0001/B stalled": new Date(NOW.getTime() - 60 * 60_000).toISOString() };
  // A fresh clock per derive: each has seen both conditions for an hour.
  const sig = () => ({ now: NOW, requests: new Map(), alarm: signals.brokeClock(held, NOW).alarm });
  const failing = { status: { state: "ok" }, prs: new Map([["0001/B", { number: 7, url: "u", state: "open", checks: "failing", failed: ["verify"] }]]) };
  const d = model.derive("In Progress", [], "0001/B", failing, read, sig());
  assert.deepEqual([d.lane, d.reason, d.activity], ["In Progress", null, "review"]);
  const noPr = { status: { state: "ok" }, prs: new Map() };
  assert.deepEqual([model.derive("In Progress", [], "0001/B", noPr, read, sig()).reason], [null], "no stalled while it reviews");
  // Without the reviewer the same item is stalled and its checks have failed.
  const none = { status: { state: "ok" }, threads: new Map() };
  assert.equal(model.derive("In Progress", [], "0001/B", failing, none, sig()).reason, "checks failed");
  assert.equal(model.derive("In Progress", [], "0001/B", noPr, none, sig()).reason, "stalled");
  assert.equal(model.derive("In Progress", [], "0001/C", noPr, read, sig()).reason, "question", "the reviewer's pending question");
});

test("a recorded thread that has ended, or that T3 doesn't know, changes nothing; neither does a top-level thread in a -review folder", async () => {
  const { root, wt } = repo();
  await reviewCommand(root, ["0001/B", "--thread", child(1)], { t3: t3({}) });
  await reviewCommand(root, ["0001/C", "--thread", child(2)], { t3: t3({}) });
  const agents = join(wt, "proj");
  const run: T3Run = (_root, args) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([{ threadId: "top-review", status: "running" }, { threadId: "titled", status: "idle", title: "👀 proj 0001/B review: T 0001/B" }]));
    }
    const shown: Record<string, object> = {
      [child(1)]: { status: "completed", relationshipToParent: "subagent", pendingRequestCount: 0 },
      "top-review": { status: "running", worktreePath: join(agents, "0001-B-review"), pendingRequestCount: 0 },
    };
    const t = shown[args[2] ?? ""];
    return Promise.resolve(t === undefined ? unknown : ok({ thread: t }));
  };
  const read = await t3mod.readT3(root, { run, agents, project: root });
  assert.equal(read.status.state, "ok");
  assert.equal(read.threads.size, 0);
  assert.equal(read.idle?.size ?? 0, 0, "an idle thread titled as a review is no thread of the item");
  const out = await statusCommand(root, ["1"], { gh: () => ok([]), t3: run });
  assert.match(out, /0001\/B .* thread - /);
});

test("braid status shows a recorded running review thread as review running", async () => {
  const { root } = repo();
  await reviewCommand(root, ["0001/B", "--thread", child(1)], { t3: t3({}) });
  const run = t3({ [child(1)]: { status: "running", relationshipToParent: "subagent", pendingRequestCount: 0 } });
  const out = await statusCommand(root, ["1"], { gh: () => ok([]), t3: run });
  assert.match(out, /0001\/B {2}Working {2}Working .* thread review running /);
  assert.match(out, /0001\/C .* thread - /);
});

const merged = (num: number, branch: string) => ({ number: num, url: `https://github.com/o/r/pull/${num}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-19T00:00:00Z", statusCheckRollup: [] });

/** 0001/B started, its work merged into main; a T3-style checkout per name (`t3-<hex>` on a new `t3/<hex>` branch at main, recorded when `register` names its thread, then detached as the reviewer does). */
async function mergedWithChildren(names: string[], register: Record<string, string> = {}) {
  const r = repo();
  await startCommand(r.root, ["0001/B", "--force"], { gh: () => ok([]), t3: t3({}) }, r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge B", "braid/0001/B-second");
  const t3dir = join(r.wt, "t3-worktrees", "proj");
  const folders: Record<string, string> = {};
  for (const name of names) {
    const folder = join(t3dir, `t3-${name}`);
    git(r.root, "worktree", "add", "-q", "-b", `t3/${name}`, folder, "main");
    // The coordinator records the reviewer as soon as it is launched: T3 then gives its checkout on T3's branch. The reviewer detaches later.
    const thread = register[name];
    if (thread !== undefined) {
      await reviewCommand(r.root, ["0001/B", "--thread", thread], { t3: t3({ [thread]: { status: "running", relationshipToParent: "subagent", worktreePath: folder, branch: `t3/${name}` } }) });
    }
    git(folder, "checkout", "-q", "--detach", "HEAD");
    folders[name] = folder;
  }
  // T3's database has each recorded child as a stopped subagent.
  useStore(Object.entries(register).map(([name, id]) => ({ id, folder: folders[name] as string, parent: "coord" })));
  return { ...r, folders, pr: merged(6, "braid/0001/B-second") };
}

test("a record without a folder (T3 gave none when it was made, or an old one) falls back to T3: a finished subagent's checkout and t3/ branch go; a running, foreign or top-level one stays", async () => {
  const { root, env, folders, pr, wt } = await mergedWithChildren(["aaa", "bbb"]);
  const foreign = join(wt, "not-a-worktree");
  mkdirSync(foreign, { recursive: true });
  for (const i of [1, 2, 3, 4, 5]) {
    recordReview(root, "0001/B", child(i));
  }
  const sub = { parent: "coord" };
  useStore([{ id: child(1), folder: folders["aaa"] as string, ...sub }, { id: child(2), folder: folders["bbb"] as string, run: "running", ...sub }, { id: child(3), folder: foreign, ...sub }, { id: child(4), folder: folders["bbb"] as string }, { id: child(5), folder: null, deleted: true }]);
  const shown = {
    [child(1)]: { status: "completed", relationshipToParent: "subagent", worktreePath: folders["aaa"], branch: "t3/aaa", pendingRequestCount: 0 },
    [child(2)]: { status: "running", relationshipToParent: "subagent", worktreePath: folders["bbb"], branch: "t3/bbb", pendingRequestCount: 0 },
    [child(3)]: { status: "completed", relationshipToParent: "subagent", worktreePath: foreign, branch: "t3/ccc", pendingRequestCount: 0 },
    [child(4)]: { status: "completed", worktreePath: folders["bbb"], branch: "t3/bbb", pendingRequestCount: 0 },
    // child(5) is unknown to T3
  };
  const src = { gh: () => ok([pr]), t3: t3(shown) };
  const dry = await cleanCommand(root, [], src, env);
  assert.match(dry, new RegExp(`would remove 0001/B: review thread ${child(1)}: checkout .*t3-aaa and branch t3/aaa \\(PR #6 merged\\)`));
  assert.match(dry, /skip 0001\/B: review thread .*: checkout .*t3-bbb and branch t3\/bbb \(PR #6 merged\): still running/);
  assert.match(dry, /skip 0001\/B: review thread .*not-a-worktree.*: the folder is not a worktree of this repository/);
  assert.match(dry, /skip 0001\/B: review thread .*: T3 says it is not a subagent's thread/);
  assert.match(dry, /would drop the record of 0001\/B: review thread .*: T3 doesn't know the thread/);
  assert.ok(existsSync(folders["aaa"] as string));
  assert.equal(loadReviews(root).length, 5, "a dry run changes nothing");

  const out = await cleanCommand(root, ["--yes"], src, env);
  assert.match(out, /removed 0001\/B: review thread .*t3-aaa and branch t3\/aaa/);
  assert.equal(existsSync(folders["aaa"] as string), false);
  assert.equal(git(root, "branch", "--list", "t3/aaa"), "");
  assert.ok(existsSync(folders["bbb"] as string), "a running reviewer's checkout stays");
  assert.notEqual(git(root, "branch", "--list", "t3/bbb"), "");
  assert.ok(existsSync(foreign), "a folder that is no worktree of this repository stays");
  assert.deepEqual(loadReviews(root).map((r) => r.thread), [child(2), child(3), child(4)]);
});

test("clean removes a reviewer's checkout and t3/ branch by its stored folder, even when T3's lists don't show the thread; it keeps a running one and a folder of another repository", async () => {
  const { root, env, folders, pr, wt } = await mergedWithChildren(["aaa", "bbb"], { aaa: child(1), bbb: child(2) });
  // A checkout of another repository, given by T3 as this reviewer's folder.
  const other = join(wt, "other");
  git(wt, "init", "-q", "-b", "main", other);
  await reviewCommand(root, ["0001/B", "--thread", child(3)], { t3: t3({ [child(3)]: { status: "running", worktreePath: other, branch: "t3/zzz" } }) });
  const records = loadReviews(root);
  assert.deepEqual(records.map((r) => r.branch), ["t3/aaa", "t3/bbb", "t3/zzz"]);
  // T3 knows only child(2), and says it runs.
  const src = { gh: () => ok([pr]), t3: t3({ [child(2)]: { status: "running", relationshipToParent: "subagent" } }) };
  const dry = await cleanCommand(root, [], src, env);
  assert.match(dry, /would remove 0001\/B: review thread .*: checkout .*t3-aaa and branch t3\/aaa \(PR #6 merged\)/);
  assert.match(dry, /skip 0001\/B: review thread .*t3-bbb.*: still running/);
  assert.match(dry, /skip 0001\/B: review thread .*other.*: the folder is not a worktree of this repository/);
  const out = await cleanCommand(root, ["--yes"], src, env);
  assert.match(out, /removed 0001\/B: review thread .*t3-aaa and branch t3\/aaa/);
  assert.equal(existsSync(folders["aaa"] as string), false);
  assert.equal(git(root, "branch", "--list", "t3/aaa"), "");
  assert.ok(existsSync(folders["bbb"] as string));
  assert.ok(existsSync(other));
  assert.deepEqual(loadReviews(root).map((r) => r.thread), [child(2), child(3)]);
});

test("clean never removes the main checkout, even when it is a recorded reviewer's folder", async () => {
  const { root, env, pr } = await mergedWithChildren([]);
  // A record made before braid review refused the main checkout.
  recordReview(root, "0001/B", child(1), undefined, { folder: root, branch: "main" });
  const out = await cleanCommand(root, ["--yes"], { gh: () => ok([pr]), t3: t3({}) }, env);
  assert.match(out, /skip 0001\/B: review thread .*: it is the main checkout/);
  assert.ok(existsSync(join(root, "BRAID.md")));
});

test("clean keeps the recorded reviewers' checkouts when T3 can't be read, and says so", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["aaa"], { aaa: child(1) });
  const down: T3Run = () => Promise.resolve({ status: 1, stdout: "", stderr: "connect ECONNREFUSED" });
  const out = await cleanCommand(root, ["--yes"], { gh: () => ok([pr]), t3: down }, env);
  assert.match(out, /skip 0001\/B: review thread .*: T3 could not be read, so its checkout is kept/);
  assert.ok(existsSync(folders["aaa"] as string));
  assert.equal(loadReviews(root).length, 1);
});

test("clean leaves the recorded reviewers of an unmerged item alone", async () => {
  const { root, env, folders } = await mergedWithChildren(["aaa"], { aaa: child(1) });
  const open = { number: 6, url: "https://github.com/o/r/pull/6", state: "OPEN", headRefName: "braid/0001/B-second", statusCheckRollup: [] };
  const shown = { [child(1)]: { status: "completed", relationshipToParent: "subagent", worktreePath: folders["aaa"], branch: "t3/aaa" } };
  const out = await cleanCommand(root, ["--yes"], { gh: () => ok([open]), t3: t3(shown) }, env);
  assert.doesNotMatch(out, /^(removed|skip) .*review thread/m);
  assert.match(out, /keep .*t3-aaa: the checkout of review thread .* of 0001\/B, whose PR is not merged/);
  assert.ok(existsSync(folders["aaa"] as string));
});

test("a record that can't be read is no record", () => {
  const { root } = repo();
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "reviews.json"), "not json");
  assert.deepEqual(loadReviews(root), []);
  assert.deepEqual(loadReviews(join(scratch, "no-repo-here")), []);
});

test("clean deletes a reviewer's t3/ branch whose tip is on origin or is the merged PR's head though HEAD lacks it, and keeps one with a commit of its own", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["aaa", "bbb", "ccc"], { aaa: child(1), bbb: child(2), ccc: child(3) });
  const commit = (folder: string, file: string) => {
    writeFileSync(join(folder, file), "x\n");
    git(folder, "add", "-A");
    git(folder, "commit", "-q", "-m", file);
    const sha = git(folder, "rev-parse", "HEAD");
    git(root, "branch", "-f", `t3/${folder.slice(-3)}`, sha);
    return sha;
  };
  // aaa: a commit that is on origin only (the reviewer's work, pushed); bbb: a commit nowhere else; ccc: the merged PR's head, not pushed under any ref here.
  commit(folders["aaa"] as string, "a.txt");
  git(folders["aaa"] as string, "push", "-q", "origin", "HEAD:refs/heads/other-a");
  git(root, "fetch", "-q", "origin");
  commit(folders["bbb"] as string, "b.txt");
  const head = commit(folders["ccc"] as string, "c.txt");
  const src = { gh: () => ok([{ ...pr, headRefOid: head }]), t3: t3({}) };
  const out = await cleanCommand(root, ["--yes"], src, env);
  assert.equal(git(root, "branch", "--list", "t3/aaa"), "", out);
  assert.equal(git(root, "branch", "--list", "t3/ccc"), "", out);
  assert.notEqual(git(root, "branch", "--list", "t3/bbb"), "", out);
  assert.match(out, /removed 0001\/B: review thread .*t3-bbb.*kept branch t3\/bbb: not fully merged here/);
});

// 0071/C (inbox 2h98): `thread list` leaves subagents out and `thread show` of the PM thread lists no children, so the PM records its checker.
test("a PM's checker recorded on its programme (pm/<slug>) keeps the programme running while T3 says it runs; no checkout is recorded", async () => {
  const { root } = repo();
  const run = t3({ [child(1)]: { status: "running", relationshipToParent: "subagent", worktreePath: join(scratch, "t3-pm"), branch: "t3/pm" }, [child(2)]: { status: "completed", relationshipToParent: "subagent" } });
  assert.equal(await reviewCommand(root, ["pm/working-product", "--thread", child(1)], { t3: run }), `pm/working-product: review thread ${child(1)} recorded (no checkout yet (T3 gives no folder); braid clean will ask T3)\n`);
  await reviewCommand(root, ["pm/working-product", "--thread", child(2)], { t3: run });
  await assert.rejects(reviewCommand(root, ["pm/Bad Slug", "--thread", child(1)], { t3: run }), /0001|Bad/);
  assert.deepEqual(loadReviews(root).map((r) => [r.id, r.folder]), [["pm/working-product", undefined]], "the newer record replaces the older one (ozjp)");
  await reviewCommand(root, ["pm/working-product", "--thread", child(1)], { t3: run });
  assert.deepEqual(loadReviews(root).map((r) => r.thread), [child(1)]);
  let read = await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root });
  assert.deepEqual([...read.threads.keys()], [], "a checker is no item's reviewer");
  assert.deepEqual(read.pmChecks, ["pm/working-product"], "it runs");
  assert.equal(loadReviews(root).length, 1, "a running checker's record stays");
  read = await t3mod.readT3(root, { run: t3({ [child(1)]: { status: "archived" } }), agents: join(scratch, "none"), project: root });
  assert.deepEqual(read.pmChecks, [], "it ended (archived)");
  assert.deepEqual(loadReviews(root), [], "the board dropped the record of the ended checker");
});

// 0075/A (inbox fwoa): the real timeline of a PM's checker. Each run is a task the PM starts; between runs T3 shows it completed.
const SHOWN = { relationshipToParent: "subagent", parentThreadId: "9b3a8157-f696-45de-ac39-f35a4a90cf9b", runCount: 3, activeRunId: null };

test("a PM's checker recorded while completed between runs is kept, counts only while running, and goes at archive or the 24 h cap", async () => {
  const { root } = repo();
  const read = (status: object, iso: string) => t3mod.readT3(root, { run: t3({ [child(1)]: { ...SHOWN, ...status } }), agents: join(scratch, "none"), project: root, now: new Date(iso) });
  recordReview(root, "pm/working-product", child(1), "2026-11-24T07:42:00Z");
  let r = await read({ status: "completed" }, "2026-11-24T07:42:30Z");
  assert.deepEqual([r.pmChecks, loadReviews(root).length], [[], 1], "recorded at 07:42 while completed: not counted, record kept");
  r = await read({ status: "running", activeRunId: "run-3" }, "2026-11-24T08:24:00Z");
  assert.deepEqual(r.pmChecks, ["pm/working-product"], "run 3 running at 08:24: counted");
  r = await read({ status: "completed" }, "2026-11-24T09:20:00Z");
  assert.deepEqual([r.pmChecks, loadReviews(root).length], [[], 1], "completed at 09:20: not counted, record kept");
  r = await read({ status: "completed" }, "2026-11-25T07:41:00Z");
  assert.equal(loadReviews(root).length, 1, "inside the cap");
  r = await read({ status: "completed" }, "2026-11-25T07:43:00Z");
  assert.deepEqual([r.pmChecks, loadReviews(root)], [[], []], "past the 24 h cap: dropped");
  recordReview(root, "pm/working-product", child(1), "2026-11-24T07:42:00Z");
  r = await read({ status: "idle", archived: true }, "2026-11-24T09:20:00Z");
  assert.deepEqual([r.pmChecks, loadReviews(root)], [[], []], "archived: dropped");
  recordReview(root, "pm/working-product", child(1), "2026-11-24T07:42:00Z");
  r = await t3mod.readT3(root, { run: t3({}), agents: join(scratch, "none"), project: root, now: new Date("2026-11-24T09:20:00Z") });
  assert.equal(loadReviews(root).length, 1, "a thread T3 can't be asked about keeps its record");
});

// 0077/J: a project gathers recorded subagent threads; a read under load can't afford a `thread show` for each finished one.
test("a finished record is not asked again at the next read; a running, idle or waiting one is", async () => {
  const { root } = repo();
  const id = (i: number) => `thread:finished-${i}`;
  const shown: Record<string, object> = {};
  const ended = ["done", "completed", "failed", "archived"];
  for (let i = 0; i < 30; i++) {
    recordReview(root, "0001/B", id(i));
    shown[id(i)] = { status: ended[i % ended.length] };
  }
  for (const [i, status] of [[30, "running"], [31, "idle"], [32, "waiting"]] as const) {
    recordReview(root, "0001/B", id(i));
    shown[id(i)] = { status };
  }
  const calls: string[][] = [];
  const read = () => t3mod.readT3(root, { run: t3(shown, calls), agents: join(scratch, "none"), project: root });
  const asked = () => calls.splice(0).filter((c) => c[1] === "show").map((c) => c[2]);
  await read();
  assert.equal(asked().length, 33, "the first read asks each record once");
  const second = await read();
  assert.deepEqual(asked().sort(), [id(30), id(31), id(32)]);
  assert.deepEqual(second.threads.get("0001/B")?.map((a) => a.id).sort(), [id(30), id(32)]);
});

test("a finished record is read again at once when it is recorded again or thread list shows it running, else after the interval", async () => {
  const { root } = repo();
  const [a, b, c] = ["thread:woken-a", "thread:woken-b", "thread:woken-c"] as const;
  for (const thread of [a, b, c]) {
    recordReview(root, "0001/B", thread, "2026-11-27T10:00:00.000Z");
  }
  let status = "completed";
  let listed: object[] = [];
  const asked: string[] = [];
  const run: T3Run = (_root, args) => {
    if (args[1] === "list") {
      return Promise.resolve(ok(listed));
    }
    asked.push(args[2] ?? "");
    return Promise.resolve(ok({ thread: { status } }));
  };
  const read = async (time: string) => {
    asked.length = 0;
    const result = await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root, now: new Date(`2026-11-27T${time}Z`) });
    return (result.threads.get("0001/B") ?? []).filter((t) => t.role === "reviewer").map((t) => t.id);
  };
  await read("10:00:00");
  status = "running";
  assert.deepEqual([await read("10:00:30"), [...asked]], [[], []], "remembered");
  recordReview(root, "0001/B", a, "2026-11-27T10:00:40.000Z");
  assert.deepEqual([await read("10:01:00"), [...asked]], [[a], [a]], "re-launched: running at the next read");
  listed = [{ threadId: b, status: "running" }];
  assert.ok((await read("10:01:30")).includes(b), "thread list shows it running");
  assert.ok(!asked.includes(c));
  listed = [];
  assert.deepEqual([(await read("10:04:59")).includes(c), asked.includes(c)], [false, false], "not yet due");
  assert.deepEqual([(await read("10:05:00")).includes(c), asked.includes(c)], [true, true], "due after five minutes");
});

test("finished records that come due together are re-checked a few per read, and one T3 can't answer waits its turn", async () => {
  const { root } = repo();
  for (let i = 0; i < 10; i++) {
    recordReview(root, "0001/B", `thread:due-${i}`);
  }
  let down = false;
  const asked: string[] = [];
  const run: T3Run = (_root, args) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    asked.push(args[2] ?? "");
    return Promise.resolve(down ? { status: 1, stdout: "", stderr: "T3 is not running" } : ok({ thread: { status: "completed" } }));
  };
  const read = async (time: string) => {
    asked.length = 0;
    // The board's read: only it goes by a remembered "no such thread" (0097/D).
    await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root, now: new Date(`2026-11-27T${time}Z`), firstShows: 12 });
    return asked.length;
  };
  assert.equal(await read("10:00:00"), 10);
  down = true;
  assert.equal(await read("10:06:00"), 6);
  assert.equal(await read("10:06:30"), 4, "the rest");
  assert.equal(await read("10:07:00"), 0, "unanswered ones wait for the next interval");
});

// 0077/L: after a board start the memory is empty, so the first read asks every record; under load that read alone passes the limit.
test("a fresh board with 31 finished records at 10 s a call recovers by itself: the first read times out, the second succeeds", async (t) => {
  const { root } = repo();
  for (let i = 0; i < 31; i++) {
    recordReview(root, "0001/B", `thread:fresh-${i}`);
  }
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const began = Date.now();
  const at = () => Date.now() - began;
  let shows = 0;
  // `thread list` answers at once (10 ms, as a process does), each `thread show` after 10 s.
  const run: T3Run = (_root, args) =>
    new Promise((done) => {
      const list = args[1] === "list";
      shows += list ? 0 : 1;
      setTimeout(() => done(ok(list ? [] : { thread: { status: "completed" } })), list ? 10 : 10_000);
    });
  const reads: { at: number; shows: number; good: boolean; failure: string | null }[] = [];
  const board = feed(
    { ...demoSources(), t3: () => t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root }) },
    { changed: () => reads.push({ at: at(), shows, good: board.good() !== undefined, failure: board.failure() }) },
  );
  t.after(() => board.close());
  const until = async (ms: number) => {
    while (at() < ms) {
      t.mock.timers.tick(10);
      await new Promise((done) => setImmediate(done));
    }
  };
  assert.equal(READ_TIMEOUT_MS, 60_000);
  await until(30_000);
  void board.refresh(); // the board's 30 s interval, while the first read still runs: it queues one read
  await until(70_000); // no `board.idle()`: with nothing remembered, read 2 waits on timers nobody advances
  assert.deepEqual(reads, [
    // Read 1: over the limit. Its calls go on, six at a time, and are remembered; its snapshot is dropped.
    { at: 60_000, shows: 31, good: false, failure: "the read took longer than 60 s" },
    // Read 2 starts when read 1 ends (60 010 ms) and takes only `thread list`: 10 ms, no `thread show`.
    { at: 60_020, shows: 31, good: true, failure: null },
  ]);
});

// 0060/B: a recorded `worker` child (`braid launch`) is its item's worker, seen as a worktree worker is.
const { runningProviders } = (await load("../dist/board/limits.js")) as { runningProviders: (t3: unknown) => string[] };
const { targetsOf } = (await load("../dist/board/steer.js")) as { targetsOf: (braid: string, provider: string, t3: unknown, pms: unknown[], project: string) => { thread: string; kind: string; item: string }[] };

/** `thread show --json` of a running worker child, in the shape T3 gives (sources.md S10). */
const kid = (extra: object = {}) => ({ status: "running", relationshipToParent: "subagent", pendingRequestCount: 0, providerInstanceId: "Claude_Everix", link: "t3code://thread/env/kid", worktreePath: null, branch: null, ...extra });

test("a recorded running worker child is its item's worker with T3's link and provider; a reviewer gets its link too; limits and pause targets count it", async () => {
  const { root } = repo();
  recordReview(root, "0001/B", child(1), undefined, null, "worker");
  await reviewCommand(root, ["0001/C", "--thread", child(2)], { t3: t3({}) });
  const run = t3({ [child(1)]: kid(), [child(2)]: kid({ providerInstanceId: "cursor", link: "t3code://thread/env/rev" }) });
  const read = await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root });
  assert.deepEqual(read.threads.get("0001/B"), [{ id: child(1), role: "worker", pending: 0, link: "t3code://thread/env/kid", provider: "Claude_Everix" }]);
  assert.deepEqual(read.threads.get("0001/C"), [{ id: child(2), role: "reviewer", pending: 0, link: "t3code://thread/env/rev", provider: "cursor" }]);
  assert.deepEqual(runningProviders(read).sort(), ["Claude_Everix", "cursor"]);
  assert.deepEqual(targetsOf("0001", "Claude_Everix", read, [], "proj").map((t) => [t.thread, t.kind, t.item]), [[child(1), "worker", "0001/B"]]);
  const noPr = { status: { state: "ok" }, prs: new Map() };
  assert.equal(model.derive("In Progress", [], "0001/B", noPr, read, { now: new Date(), requests: new Map(), alarm: () => null }).activity, "agent");
  const out = await statusCommand(root, ["1"], { gh: () => ok([]), t3: run });
  assert.match(out, /0001\/B {2}Working {2}Working .* thread running /);
});

test("an item whose worker child finished while its PR's checks are pending doesn't read stalled", async () => {
  const { root } = repo();
  recordReview(root, "0001/B", child(1), undefined, null, "worker");
  const run = t3({ [child(1)]: kid({ status: "completed" }) });
  const read = await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root });
  assert.equal(read.threads.has("0001/B"), false, "a finished child is no running agent");
  const NOW = new Date("2026-11-19T12:00:00Z");
  const held = { "0001/B stalled": new Date(NOW.getTime() - 60 * 60_000).toISOString() };
  const sig = () => ({ now: NOW, requests: new Map(), alarm: signals.brokeClock(held, NOW).alarm });
  const gh = (checks: string) => ({ status: { state: "ok" }, prs: new Map([["0001/B", { number: 7, url: "u", state: "open", checks, failed: [] }]]) });
  const d = model.derive("In Progress", [], "0001/B", gh("pending"), read, sig());
  assert.deepEqual([d.reason, d.activity], [null, "checks"]);
  assert.equal(model.derive("In Progress", [], "0001/B", { status: { state: "ok" }, prs: new Map() }, read, sig()).reason, "stalled", "without a PR the same item is stalled");
});

test("clean removes a merged item's worker child checkout, t3/ branch and record, and says worker thread", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["aaa"]);
  const folder = folders["aaa"] as string;
  recordReview(root, "0001/B", child(1), undefined, { folder, branch: "t3/aaa" }, "worker");
  useStore([{ id: child(1), folder, parent: "coord" }]);
  const src = { gh: () => ok([pr]), t3: t3({ [child(1)]: kid({ status: "completed", worktreePath: folder, branch: "t3/aaa" }) }) };
  const out = await cleanCommand(root, ["--yes"], src, env);
  assert.match(out, /removed 0001\/B: worker thread .*t3-aaa and branch t3\/aaa/);
  assert.equal(existsSync(folder), false);
  assert.equal(git(root, "branch", "--list", "t3/aaa"), "");
  assert.deepEqual(loadReviews(root), []);
});

const { launchCommand } = (await load("../dist/commands/launch.js")) as { launchCommand: (root: string, args: string[], opts?: object) => Promise<{ stdout: string }> };

test("a research child, shared with its parent, is recorded with no folder or branch, and clean leaves the coordinator's checkout and t3/ branch", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["coord"]);
  const coord = folders["coord"] as string;
  git(coord, "checkout", "-q", "t3/coord");
  const shown = { [child(1)]: { status: "completed", relationshipToParent: "subagent", worktreePath: coord, branch: "t3/coord" } };
  const out = await launchCommand(root, ["0001/B", "--role", "research", "--child", child(1)], { t3: t3(shown) });
  assert.equal(out.stdout, `0001/B: research thread ${child(1)} recorded (shared checkout: no folder or branch recorded)\n`);
  assert.deepEqual(loadReviews(root).map((r) => [r.folder, r.branch]), [[undefined, undefined]]);
  // An older record holds the parent's checkout and branch; the coordinator has since left that branch.
  recordReview(root, "0001/B", child(2), undefined, { folder: coord, branch: "t3/coord" }, "research");
  git(coord, "checkout", "-q", "--detach", "HEAD");
  const cleaned = await cleanCommand(root, ["--yes"], { gh: () => ok([pr]), t3: t3({ ...shown, [child(2)]: { status: "completed", worktreePath: coord, branch: "t3/coord" } }) }, env);
  for (const i of [1, 2]) {
    assert.match(cleaned, new RegExp(`removed 0001/B: research thread ${child(i)}: record only, kept checkout .*t3-coord: a research child shares its parent's checkout \\(PR #6 merged\\)`));
  }
  assert.ok(existsSync(coord));
  assert.notEqual(git(root, "branch", "--list", "t3/coord"), "");
  assert.deepEqual(loadReviews(root), []);
});

test("clean keeps a recorded folder or branch that a running thread or the caller's checkout uses", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["aaa", "bbb", "ccc"], { aaa: child(1), bbb: child(2), ccc: child(3) });
  // A running top-level thread sits in aaa; another one uses the branch t3/bbb from elsewhere.
  const live: T3Run = (_root, args) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([{ threadId: "coordinator-1", status: "running" }, { threadId: "other-2", status: "running" }]));
    }
    const shown: Record<string, object> = {
      "coordinator-1": { status: "running", worktreePath: folders["aaa"], branch: null },
      "other-2": { status: "running", worktreePath: null, branch: "t3/bbb" },
    };
    const t = shown[args[2] ?? ""];
    return Promise.resolve(t === undefined ? unknown : ok({ thread: t }));
  };
  const kids = ["aaa", "bbb", "ccc"].map((name, i) => ({ id: child(i + 1), folder: folders[name] as string, parent: "coord" }));
  useStore([...kids, { id: "coordinator-1", folder: folders["aaa"] as string, run: "running" }, { id: "other-2", folder: join(scratch, "elsewhere"), run: "running" }]);
  const out = await cleanCommand(folders["ccc"] as string, ["0001/B", "--yes"], { gh: () => ok([pr]), t3: live }, env);
  assert.match(out, /skip 0001\/B: review thread .*t3-aaa.*: running thread coordinator-1 uses the checkout/);
  assert.match(out, /removed 0001\/B: review thread .*t3-bbb.*; kept branch t3\/bbb: running thread other-2 uses the branch/);
  assert.match(out, /skip 0001\/B: review thread .*t3-ccc.*: checked out in this checkout/);
  assert.ok(existsSync(folders["aaa"] as string));
  assert.notEqual(git(root, "branch", "--list", "t3/aaa"), "");
  assert.notEqual(git(root, "branch", "--list", "t3/bbb"), "");
  assert.ok(existsSync(folders["ccc"] as string));
});

test("a running research child is labelled research in status, the T3 snapshot and the limits list", async () => {
  const { root } = repo();
  await launchCommand(root, ["0001/B", "--role", "research", "--child", child(1)], { t3: t3({}) });
  const run = t3({ [child(1)]: { status: "running", relationshipToParent: "subagent", providerInstanceId: "p1" } });
  const out = await statusCommand(root, ["1"], { gh: () => ok([]), t3: run });
  assert.match(out, /0001\/B .* thread research running /);
  const read = await t3mod.readT3(root, { run, agents: join(scratch, "none"), project: root });
  assert.equal(read.threads.get("0001/B")?.[0]?.role, "researcher");
  const { runningProviders, buildView } = (await load("../dist/board/limits.js")) as { runningProviders: (t3: unknown) => string[]; buildView: (readings: object[], limits: object, t3: unknown, pauses: Map<string, object>, now: Date) => { providers: { agents: { id: string; role: string; state: string }[] }[] } };
  assert.deepEqual(runningProviders(read), ["p1"]);
  const view = buildView([{ instanceId: "p1", roles: [], models: [], windows: [], verdict: "ok", reason: null, checkedAt: null, blindSince: null, resumeAt: null, pauseWindow: null }], {}, read, new Map(), new Date());
  assert.deepEqual(view.providers[0]?.agents.map((a) => `${a.id}:${a.role}:${a.state}`), ["0001/B:researcher:running"]);
});

test("braid review and braid launch --child refuse a child in the caller's, the main or its parent's checkout, and record nothing (0159/A)", async () => {
  const { root, folders } = await mergedWithChildren(["coord", "par"]);
  const coord = folders["coord"] as string;
  const par = folders["par"] as string;
  git(coord, "checkout", "-q", "t3/coord");
  git(par, "checkout", "-q", "t3/par");
  const sub = (worktreePath: string, branch: string | null, extra: object = {}) => ({ status: "completed", relationshipToParent: "subagent", worktreePath, branch, ...extra });
  const run = t3({
    [child(1)]: sub(coord, "t3/coord"),
    [child(2)]: sub(root, "main"),
    // The parent's checkout, recorded from the main checkout: only T3 says the folder is another thread's.
    [child(3)]: sub(par, "t3/par", { parentThreadId: "parent-thread" }),
    "parent-thread": { status: "idle", worktreePath: par, branch: "t3/par" },
  });
  await assert.rejects(reviewCommand(coord, ["0001/B", "--thread", child(1)], { t3: run }), /t3-coord, which is the caller's own checkout: nothing was recorded.*braid launch 0001\/B --role research --child /s);
  await assert.rejects(reviewCommand(coord, ["0001/B", "--thread", child(2)], { t3: run }), /which is the main checkout: nothing was recorded/);
  await assert.rejects(launchCommand(root, ["0001/B", "--role", "worker", "--child", child(3)], { t3: run }), /t3-par, which is its parent thread parent-thread's checkout: nothing was recorded.*isolation: worktree/s);
  assert.deepEqual(loadReviews(root), []);
});

test("a child on the caller's branch in a folder of its own is recorded as kept, and clean keeps that checkout and names it", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["coord", "kid"]);
  const coord = folders["coord"] as string;
  git(coord, "checkout", "-q", "t3/coord");
  const run = t3({ [child(1)]: { status: "completed", relationshipToParent: "subagent", worktreePath: folders["kid"], branch: "t3/coord" } });
  assert.match(await reviewCommand(coord, ["0001/B", "--thread", child(1)], { t3: run }), /recorded \(no folder or branch recorded; braid clean keeps checkout .*t3-kid: the caller's own checkout is on its branch t3\/coord\)/);
  const out = await cleanCommand(root, ["0001/B", "--yes"], { gh: () => ok([pr]), t3: run }, env);
  assert.match(out, /removed 0001\/B: review thread .*: record only, kept checkout .*t3-kid: the caller's own checkout is on its branch t3\/coord \(PR #6 merged\)/);
  assert.ok(existsSync(coord));
  assert.notEqual(git(root, "branch", "--list", "t3/coord"), "");
  assert.deepEqual(loadReviews(root), []);
});

test("braid review refuses a folder that is already another recorded thread's", async () => {
  const { root } = repo();
  const folder = join(scratch, "t3-shared");
  const run = t3({ [child(1)]: { status: "running", worktreePath: folder, branch: "t3/one" }, [child(2)]: { status: "running", worktreePath: folder, branch: "t3/two" } });
  assert.match(await reviewCommand(root, ["0001/B", "--thread", child(1)], { t3: run }), /recorded \(checkout .*t3-shared, branch t3\/one\)/);
  await assert.rejects(reviewCommand(root, ["0001/B", "--thread", child(2)], { t3: run }), /t3-shared, which is the checkout of review thread \S+ of 0001\/B: nothing was recorded/);
  assert.deepEqual(loadReviews(root).map((r) => r.folder), [folder]);
});

test("kw5d: braid review run for a shared researcher from the coordinator's checkout is refused and names braid launch --role research", async () => {
  const { root, folders } = await mergedWithChildren(["coord"]);
  const coord = folders["coord"] as string;
  git(coord, "checkout", "-q", "t3/coord");
  const run = t3({ [child(1)]: { status: "running", relationshipToParent: "subagent", parentThreadId: "coord-thread", worktreePath: coord, branch: "t3/coord" }, "coord-thread": { status: "running", worktreePath: coord, branch: "t3/coord" } });
  await assert.rejects(reviewCommand(coord, ["0001/B", "--thread", child(1)], { t3: run }), new RegExp(`a shared researcher is no review: braid launch 0001/B --role research --child ${child(1).replace(/[%:]/g, (c) => `\\${c}`)}`));
  assert.deepEqual(loadReviews(root), []);
  // The right command records it, sharing the checkout.
  assert.match((await launchCommand(coord, ["0001/B", "--role", "research", "--child", child(1)], { t3: run })).stdout, /research thread .* recorded \(shared checkout/);
});

test("wap4: an old record whose folder is another record's is never removed, though T3 has forgotten its child", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["aaa"]);
  const aaa = folders["aaa"] as string;
  // A worker of another item holds the folder; an older review record of 0001/B (made before refusals) holds it too. T3 knows neither thread.
  recordReview(root, "0002", child(1), undefined, { folder: aaa, branch: "t3/aaa" }, "worker");
  recordReview(root, "0001/B", child(2), undefined, { folder: aaa, branch: "t3/aaa" });
  const src = { gh: () => ok([pr]), t3: t3({}) };
  const dry = await cleanCommand(root, ["0001/B"], src, env);
  assert.match(dry, new RegExp(`skip 0001/B: review thread ${child(2)}: checkout .*t3-aaa and branch t3/aaa \\(PR #6 merged\\): it is the checkout of worker thread ${child(1)} of 0002`));
  const out = await cleanCommand(root, ["0001/B", "--yes"], src, env);
  assert.match(out, /skip 0001\/B: review thread .*t3-aaa.*: it is the checkout of worker thread /);
  assert.ok(existsSync(aaa), out);
  assert.notEqual(git(root, "branch", "--list", "t3/aaa"), "");
});

test("9ufl: an old record whose folder is an idle thread's checkout is never removed, though T3 has forgotten its child", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["par"]);
  const par = folders["par"] as string;
  git(par, "checkout", "-q", "t3/par");
  recordReview(root, "0001/B", child(1), undefined, { folder: par, branch: "t3/par" });
  // The child is gone from T3; its parent, the coordinator, is idle: T3 lists it with no folder, and only its database names the checkout.
  useStore([{ id: "coord-1", folder: par }]);
  const src = { gh: () => ok([pr]), t3: t3({}, [], [{ threadId: "coord-1", status: "idle", title: "a coordinator" }]) };
  const dry = await cleanCommand(root, [], src, env);
  assert.doesNotMatch(dry, /would remove 0001\/B: review thread/);
  assert.match(dry, /skip 0001\/B: review thread .*t3-par and branch t3\/par \(PR #6 merged\): T3's database has it as the checkout of thread coord-1/);
  const out = await cleanCommand(root, ["--yes"], src, env);
  assert.match(out, /skip 0001\/B: review thread .*t3-par.*: T3's database has it as the checkout of thread coord-1/);
  assert.ok(existsSync(par), out);
  assert.notEqual(git(root, "branch", "--list", "t3/par"), "");
});

test("clean keeps a parent's checkout that an older record, or T3 at clean time, gives as the child's", async () => {
  const { root, env, folders, pr } = await mergedWithChildren(["par"]);
  const par = folders["par"] as string;
  git(par, "checkout", "-q", "t3/par");
  recordReview(root, "0001/B", child(1), undefined, { folder: par, branch: "t3/par" });
  recordReview(root, "0001/B", child(2));
  const kid = { status: "completed", relationshipToParent: "subagent", parentThreadId: "parent-thread", worktreePath: par, branch: "t3/par" };
  const run = t3({ [child(1)]: kid, [child(2)]: kid, "parent-thread": { status: "idle", worktreePath: par, branch: "t3/par" } });
  const out = await cleanCommand(root, ["--yes"], { gh: () => ok([pr]), t3: run }, env);
  assert.equal(out.match(/record only, kept checkout .*t3-par: its parent thread parent-thread /g)?.length, 2, out);
  assert.ok(existsSync(par));
  assert.notEqual(git(root, "branch", "--list", "t3/par"), "");
  assert.deepEqual(loadReviews(root), []);
});

test("clean keeps a merged sprinter's record on the day of the merge, for the programme's Sprinters section, and drops it the next day (0134)", async () => {
  const { root, env } = await mergedWithChildren([]);
  recordReview(root, "0001/B", child(1), undefined, null, "sprinter");
  const pr = { ...merged(6, "braid/0001/B-second"), mergedAt: new Date(2026, 10, 19, 12, 0).toISOString() };
  const src = { gh: () => ok([pr]), t3: t3({ [child(1)]: kid({ status: "completed" }) }) };
  const same = await (cleanCommand as (...a: unknown[]) => Promise<string>)(root, ["--yes"], src, env, () => new Date(2026, 10, 19, 23, 0));
  assert.match(same, new RegExp(`keep the record of 0001/B: sprinter thread ${child(1).replace(/[%.]/g, "\$&")}: PR #6 merged today`));
  assert.equal(loadReviews(root).length, 1, "kept on the merge day");
  resetGithubMemory();
  const next = await (cleanCommand as (...a: unknown[]) => Promise<string>)(root, ["--yes"], src, env, () => new Date(2026, 10, 20, 8, 0));
  assert.match(next, /removed 0001\/B: sprinter thread .*\(PR #6 merged\)/);
  assert.deepEqual(loadReviews(root), [], "dropped the next day");
});
