import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cleanCommand, git, gone, load, ok, repo, scratch, src, startCommand } from "./support/start-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// 0097/G: `braid clean` names the step it is on, and no step hangs it: git calls and the record push have a limit, a folder delete without
// progress is given up in a state the same command finishes, a T3 read out of time stops its calls and keeps what it got. Temp repositories
// and fakes only; no real `t3`, `gh` or sign-in.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { fakeGitForTest }: any = await load("../../dist/braids/gitio.js");
const { failRemovalForTest, setDeleteForTest }: any = await load("../../dist/braids/remove-worktree.js");
const { setRemoteLimit }: any = await load("../../dist/braids/gitbranch.js");
const { recordReview }: any = await load("../../dist/braids/reviews.js");
const { recordEvent }: any = await load("../../dist/braids/lifecycle.js");
const { resetAcceptedPrs }: any = await load("../../dist/board/accepted-prs.js");
const { mainCheckout }: any = await load("../../dist/board/t3.js");

afterEach(() => {
  fakeGitForTest(undefined);
  failRemovalForTest(undefined);
  setDeleteForTest();
  setRemoteLimit();
  resetAcceptedPrs();
});

const BRANCH = "braid/0001/A-first";
const merged = { number: 5, url: "https://github.com/o/r/pull/5", state: "MERGED", headRefName: BRANCH, mergedAt: new Date().toISOString(), statusCheckRollup: [] };
const HANG = 60_000;

/** Strand 0001/A, its PR merged, with its item worktree still there. */
async function world() {
  const r = repo();
  await startCommand(r.root, ["0001/A", "--force"], src(), r.env);
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const tree = join(r.wt, "proj", "0001-A");
  const listed = () => git(r.root, "worktree", "list", "--porcelain").includes("0001-A");
  const clean = (more: object = {}, args: string[] = ["0001/A", "--yes"]) => cleanCommand(r.root, args, { ...src([merged]), ...more }, r.env);
  return { ...r, tree, listed, clean };
}

/** Keeps the process alive while only unreferenced timers (a limit's) are pending. */
async function alive<T>(run: () => Promise<T>): Promise<T> {
  const timer = setInterval(() => undefined, 1000);
  try {
    return await run();
  } finally {
    clearInterval(timer);
  }
}

test("each step is named before it starts, and the heartbeat is told that name", async () => {
  const w = await world();
  let step = "";
  const seen = new Map<string, string>();
  const see = (what: string) => {
    if (!seen.has(what)) {
      seen.set(what, step);
    }
  };
  failRemovalForTest(() => {
    see("folder");
    return false;
  });
  fakeGitForTest((args: readonly string[]) => {
    if ((args.includes("update-ref") && args.includes("-d")) || (args.includes("branch") && (args.includes("-d") || args.includes("-D")))) {
      see("branch");
    }
    if (args.includes("push")) {
      see("push");
    }
    return undefined;
  });
  const t3 = async (_r: string, args: readonly string[]) => {
    if (args[1] === "list") {
      await new Promise((done) => setTimeout(done, 100));
      see("t3");
      return ok([]);
    }
    return ok({ thread: { branch: null, worktreePath: null, pendingRequestCount: 0 } });
  };
  const beat = () => ({ touch: () => undefined, step: (line: string) => void (step = line), stop: () => undefined });
  await w.clean({ t3, beat, progress: () => undefined });
  assert.match(seen.get("t3") ?? "", /^reading T3/);
  assert.match(seen.get("folder") ?? "", /^removing .*0001-A/);
  assert.equal(seen.get("branch"), `deleting branch ${BRANCH}`);
  assert.match(seen.get("push") ?? "", /^pushing the record \(0001\/A Done/);
});

test("the heartbeat thread repeats the step it was told", () => {
  const url = pathToFileURL(fileURLToPath(new URL("../dist/braids/heartbeat.js", import.meta.url))).href;
  const file = join(mkdtempSync(join(scratch, "beat-")), "beat.mjs");
  writeFileSync(
    file,
    `import { startThreadBeat } from ${JSON.stringify(url)};
    const beat = startThreadBeat();
    beat.step("deleting x");
    const end = Date.now() + 5500;
    while (Date.now() < end) { /* blocked */ }
    beat.stop();`,
  );
  const r = spawnSync(process.execPath, [file], { encoding: "utf8", timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^still deleting x, [4-6] s\n$/);
});

test("a git read that hangs ends at its limit, is named, and keeps the checkout, its branch and its record", async () => {
  const w = await world();
  fakeGitForTest((args: readonly string[]) => (args.includes("status") ? HANG : undefined));
  const out = await w.clean({ gitLimitMs: 8000 });
  assert.match(out, /git status didn't finish within 8 s/);
  assert.ok(existsSync(join(w.tree, ".git")), out);
  assert.ok(!gone(w.root, BRANCH), out);
  assert.ok(w.listed(), out);
  fakeGitForTest(undefined);
  const again = await w.clean();
  assert.ok(!existsSync(w.tree) && gone(w.root, BRANCH), again);
});

test("a record push that hangs ends at its limit and is named, and the next run finishes", async () => {
  const w = await world();
  // Long enough for the real fetches beside it on a busy machine.
  setRemoteLimit(8000);
  fakeGitForTest((args: readonly string[]) => (args.includes("push") ? HANG : undefined));
  const out = await w.clean();
  assert.match(out, /didn't finish within 8 s/);
  fakeGitForTest(undefined);
  setRemoteLimit();
  const again = await w.clean();
  assert.doesNotMatch(again, /didn't finish/);
  assert.ok(!existsSync(w.tree) && gone(w.root, BRANCH), again);
});

// `temp/` is deleted before `.git`. The last one counts deletions, and stops well after `.git` however many go before it here.
for (const [name, stuck, gitLeft] of [
  ["before `.git`, after the files that go first", { stuckAt: "before-git" }, true],
  ["right after `.git` is deleted", { stuckAt: "after-git" }, false],
  ["in the middle of the folder", { stuckAfter: 6 }, false],
] as const) {
  test(`a delete stuck ${name} stops with git's record kept, and the same command finishes it`, async () => {
    const w = await world();
    mkdirSync(join(w.tree, "temp"));
    writeFileSync(join(w.tree, "temp", "gate.txt"), "scratch");
    setDeleteForTest({ stallMs: 3000, ...stuck });
    const out = await w.clean();
    assert.match(out, /nothing more of its folder was deleted for 3 s/);
    assert.ok(existsSync(w.tree) && !existsSync(join(w.tree, "temp")), out);
    assert.equal(existsSync(join(w.tree, ".git")), gitLeft, out);
    assert.ok(w.listed(), out);
    assert.ok(!gone(w.root, BRANCH), out);
    setDeleteForTest();
    const again = await w.clean();
    assert.ok(!existsSync(w.tree), again);
    assert.ok(!w.listed(), again);
    assert.ok(gone(w.root, BRANCH), again);
  });
}

test("a slow delete that keeps deleting outlasts the limit and completes", async () => {
  const w = await world();
  setDeleteForTest({ stallMs: 3000, pauseMs: 500 });
  const began = Date.now();
  const out = await w.clean();
  assert.ok(Date.now() - began > 3000, "the control: the run outlasted the limit");
  assert.doesNotMatch(out, /nothing more of its folder/);
  assert.ok(!existsSync(w.tree) && !w.listed(), out);
});

test("work found by the last check keeps the folder, with `.git`, and no `removing` line", async () => {
  const w = await world();
  const told: string[] = [];
  const progress = (line: string) => {
    told.push(line);
    if (/^checking .*0001-A/.test(line)) {
      writeFileSync(join(w.tree, "work.txt"), "new work");
    }
  };
  const out = await w.clean({ progress });
  assert.ok(told.some((l) => /^checking .*0001-A/.test(l)), told.join(" | "));
  assert.ok(!told.some((l) => /^removing .*0001-A/.test(l)), told.join(" | "));
  assert.ok(existsSync(join(w.tree, ".git")) && existsSync(join(w.tree, "work.txt")), out);
});

test("braid's own delete removes a link and never what it points at", () => {
  const base = mkdtempSync(join(scratch, "delete-"));
  const outside = join(base, "outside");
  const folder = join(base, "folder");
  mkdirSync(outside);
  writeFileSync(join(outside, "keep.txt"), "keep");
  mkdirSync(join(folder, "temp"), { recursive: true });
  mkdirSync(join(folder, "sub"));
  writeFileSync(join(folder, ".git"), "gitdir: nowhere\n");
  writeFileSync(join(folder, ".gitignore"), "x\n");
  symlinkSync(outside, join(folder, "temp", "link"), "junction");
  symlinkSync(outside, join(folder, "sub", "link"), "junction");
  const script = fileURLToPath(new URL("../dist/braids/delete-folder.js", import.meta.url));
  // The first of `first` goes through a link: the link goes, not the file behind it.
  const job = { path: folder, first: ["temp/link/keep.txt", "temp"], stallMs: 30_000 };
  const r = spawnSync(process.execPath, [script, JSON.stringify(job)], { cwd: tmpdir(), encoding: "utf8", timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!existsSync(folder));
  assert.ok(existsSync(join(outside, "keep.txt")));
});

test("a `t3` call still running when clean's T3 read hits its limit is told to stop", async () => {
  const w = await world();
  const signals: (AbortSignal | undefined)[] = [];
  const t3 = (_r: string, _args: readonly string[], _input?: string, options?: { signal?: AbortSignal }) => {
    signals.push(options?.signal);
    return new Promise<never>(() => undefined);
  };
  const out = await alive(() => w.clean({ t3, t3Limit: 300 }, ["0001/A"]));
  assert.ok(signals.length > 0, out);
  assert.ok(signals.every((s) => s?.aborted === true), `${signals.length} calls, running on: ${signals.filter((s) => s?.aborted !== true).length}`);
});

test("when T3's budget runs out, clean uses the answers it has, asks no thread twice and names the checkout it keeps", async () => {
  const w = await world();
  const home = join(dirname(w.wt), "t3home");
  mkdirSync(home);
  const child = (name: string) => {
    const path = join(home, `t3-${name}`);
    git(w.root, "worktree", "add", "-q", "--detach", path, "origin/main");
    return path;
  };
  const folders = { rev1: child("one"), rev2: child("two"), rev3: child("three") };
  writeFileSync(join(folders.rev2, "work.txt"), "unpushed work");
  for (const [thread, folder] of Object.entries(folders)) {
    // The unreached one names its branch too: a record that says where it works holds only that.
    recordReview(w.root, "0001/A", thread, undefined, { folder, branch: thread === "rev3" ? "t3/three" : null }, "review");
  }
  useStore([{ id: "coord", folder: w.root }, ...Object.entries(folders).map(([id, folder]) => ({ id, folder, parent: "coord" }))]);
  const reads: string[] = [];
  const answer = (id: string) =>
    id === "coord"
      ? { thread: { status: "completed", worktreePath: w.root, branch: "main", pendingRequestCount: 0 } }
      : { thread: { status: "completed", worktreePath: folders[id as keyof typeof folders] ?? null, branch: null, relationshipToParent: "subagent", parentThreadId: "coord", pendingRequestCount: 0 } };
  const signIn = async (signal?: AbortSignal) => ({
    call: async () => ({}),
    callTool: async (tool: string, args: any) => {
      if (tool === "t3_project_list") {
        return { projects: [{ id: "p1", workspaceRoot: mainCheckout(w.root) }] };
      }
      if (tool === "t3_thread_list") {
        return { threads: [] };
      }
      reads.push(args.threadId);
      if (args.threadId === "rev3") {
        return new Promise((_done, refuse) => signal?.addEventListener("abort", () => refuse(new Error("aborted")), { once: true }));
      }
      return answer(args.threadId);
    },
  });
  const t3 = async (_r: string, args: readonly string[]) => {
    assert.equal(args[1], "show", `no list by the command line: ${args.join(" ")}`);
    reads.push(args[2] ?? "");
    return ok(answer(args[2] ?? ""));
  };
  const out = await alive(() => w.clean({ t3, signIn, signedBudgetMs: 5000 }, ["0001"]));
  assert.match(out, /would remove 0001\/A: review thread rev1/);
  assert.doesNotMatch(out, /would remove 0001\/A: review thread rev2/);
  assert.match(out, /skip 0001\/A: review thread rev3: T3's reads ran out of time before the thread was reached, so the record is kept/);
  for (const id of ["rev1", "rev2", "rev3"]) {
    assert.equal(reads.filter((r) => r === id).length, 1, reads.join(","));
  }
  assert.ok(reads.filter((r) => r === "coord").length <= 1, reads.join(","));
});

test("a branch lookup that answers `null` beside an error is no answer: clean refuses and removes nothing", async () => {
  const w = await world();
  // Nine started items with no PR in a full list: more than are asked one by one, so they go in one query.
  for (const letter of "CDEFGHIJK") {
    recordEvent(w.root, `0001/${letter}`, { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch: `braid/0001/${letter}-x` });
  }
  const filler = Array.from({ length: 499 }, (_, i) => ({ number: 2000 + i, url: "u", state: "MERGED", headRefName: `feature/${i}`, mergedAt: "2026-12-01T00:00:00Z" }));
  let queries = 0;
  const gh = (_r: string, args: readonly string[]) => {
    if (args[1] === "graphql") {
      queries += 1;
      const aliases = [...(args.at(-1) ?? "").matchAll(/(a\d+):pullRequests\(/g)].map((m) => m[1] ?? "");
      const repository = Object.fromEntries(aliases.map((a, i) => [a, { nodes: i === 0 ? [null] : [] }]));
      return { status: 1, stdout: JSON.stringify({ data: { repository }, errors: [{ type: "INTERNAL", path: ["repository", aliases[0], "nodes", 0] }] }), stderr: "GraphQL: something went wrong" };
    }
    if (args[1] === "view") {
      return ok(merged);
    }
    return ok(args.includes("open") || args.includes("--head") ? [] : [merged, ...filler]);
  };
  let said = "";
  try {
    said = await w.clean({ gh }, ["0001", "--yes"]);
  } catch (error) {
    said = error instanceof Error ? error.message : String(error);
  }
  assert.ok(queries > 0, said);
  assert.match(said, /GitHub could not be read/);
  assert.ok(existsSync(join(w.tree, ".git")) && !gone(w.root, BRANCH), said);
});

