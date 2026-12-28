import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, git, load, ok, scratch, statusCommand, world } from "./support/done-fixtures.ts";
import { useStore } from "./support/t3-store.ts";

// 0097/P: the commands ask GitHub and T3 side by side, with no more `gh` calls than before, and after a failed signed-in read
// start at most 20 `t3` processes, without reading a thread they didn't ask about as idle or gone.

/* eslint-disable @typescript-eslint/no-explicit-any */
const Coordinate: any = await load("../../dist/commands/coordinate.js");
const Clean: any = await load("../../dist/commands/clean.js");
const Launch: any = await load("../../dist/commands/launch.js");
const Github: any = await load("../../dist/board/github.js");
const Moves: any = await load("../../dist/commands/moves.js");
const Requests: any = await load("../../dist/braids/requests.js");

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const caches = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
const LINK = "https://github.com/o/r/pull/5";
const THREAD = "mcp:launch:abcdef0123";
const WIN = process.platform === "win32";

type World = ReturnType<typeof world>;
type Result = { status: number | null; stdout: string; stderr: string; error?: Error };

/** A remote that names GitHub: the two PR lists are then asked at the same time. Nothing is fetched from it. */
const onGithub = (w: World): void => void git(w.root, "remote", "add", "mirror", "https://github.com/o/r.git");

// Fake `gh` and `t3` programs. Each answers only once the other was asked, and says so in `late` when it waited in vain.
const FAKE = `const fs = require("node:fs");
const path = require("node:path");
function run(tool, args) {
  const at = (name) => path.join(__dirname, name);
  const meet = (mine, other) => {
    fs.writeFileSync(at(mine), "");
    const until = Date.now() + 15000;
    while (!fs.existsSync(at(other))) {
      if (Date.now() > until) {
        fs.appendFileSync(at("late"), tool + " " + args.slice(0, 2).join(" ") + "\\n");
        process.stderr.write("fake: the other program was not asked\\n");
        process.exit(1);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  };
  if (tool === "gh" && args[0] === "pr" && args[1] === "list") {
    meet("gh-asked", "t3-asked");
    fs.writeSync(1, fs.readFileSync(at("prs.json"), "utf8"));
  } else if (tool === "t3" && args[1] === "list") {
    meet("t3-asked", "gh-asked");
    fs.writeSync(1, "[]");
  } else {
    fs.writeSync(2, "fake: unexpected " + tool + " " + args.join(" ") + "\\n");
    process.exit(1);
  }
  process.exit(0);
}
if (path.basename(process.argv[1] || "") === "fake.cjs") {
  run(process.argv[2], process.argv.slice(3));
} else if (path.basename(process.execPath).toLowerCase() === "gh.exe") {
  run("gh", [path.basename(process.argv[1]), ...process.argv.slice(2)]);
}
`;

/** The folder with the fake programs and the environment the CLI runs in with them. */
function fakes(): { dir: string; env: NodeJS.ProcessEnv } {
  const dir = mkdtempSync(join(scratch, "fakes-"));
  const home = join(dir, "home");
  mkdirSync(join(home, ".braid"), { recursive: true });
  // The t3 command line only: no stored sign-in is looked for.
  writeFileSync(join(home, ".braid", "t3.json"), JSON.stringify({ access: "cli" }));
  const fake = join(dir, "fake.cjs");
  writeFileSync(fake, FAKE);
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if ((key.startsWith("BRAID_") && key !== "BRAID_WORKTREES_DIR") || key.startsWith("GH_") || key === "GITHUB_TOKEN") {
      delete env[key];
    }
  }
  for (const key of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME"]) {
    env[key] = home;
  }
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  env[pathKey] = `${dir}${delimiter}${env[pathKey] ?? ""}`;
  if (WIN) {
    // `gh` is started with no shell, so it must be a program: a copy of node that loads the fake before it looks for a script.
    copyFileSync(process.execPath, join(dir, "gh.exe"));
    env["NODE_OPTIONS"] = `--require "${fake.replaceAll("\\", "/")}"`;
    writeFileSync(join(dir, "t3.cmd"), `@"${process.execPath}" "${fake}" t3 %*\r\n`);
  } else {
    for (const tool of ["gh", "t3"]) {
      writeFileSync(join(dir, tool), `#!/bin/sh\nexec "${process.execPath}" "${fake}" ${tool} "$@"\n`);
      chmodSync(join(dir, tool), 0o755);
    }
  }
  return { dir, env };
}

test("status, next, launch and accept ask T3 before GitHub has answered", () => {
  const w = world();
  onGithub(w);
  const { dir, env } = fakes();
  writeFileSync(join(w.root, "BRAID.md"), ["---", "main: main", "ci: [verify]", "models:", "  worker: claude_ok / grok-4.6 / effort=high; skill braid-worker", "---", ""].join("\n"));
  writeFileSync(join(dir, "prs.json"), JSON.stringify([{ number: 5, url: LINK, state: "OPEN", headRefName: "braid/0001/A-first", baseRefName: "braid/0001-alpha", headRefOid: w.headOf("braid/0001/A-first"), statusCheckRollup: [] }]));
  for (const args of [["status", "0001"], ["next", "0001"], ["launch", "0001/A", "--role", "worker", "--thread", THREAD], ["accept", "0001/A", "--thread", THREAD]]) {
    for (const left of ["gh-asked", "t3-asked", "late"].map((n) => join(dir, n)).concat(["github-cache.json", "t3-cache.json"].map((n) => join(w.root, ".braid", n)))) {
      rmSync(left, { force: true });
    }
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: w.root, env, encoding: "utf8", windowsHide: true, timeout: 90_000 });
    const said = `${r.stdout}${r.stderr}`;
    assert.notEqual(r.status, null, `braid ${args.join(" ")} did not finish: ${said}`);
    assert.equal(existsSync(join(dir, "late")), false, `braid ${args.join(" ")}: ${existsSync(join(dir, "late")) ? readFileSync(join(dir, "late"), "utf8") : ""}${said}`);
    assert.ok(existsSync(join(dir, "gh-asked")) && existsSync(join(dir, "t3-asked")), `braid ${args.join(" ")} didn't ask both: ${said}`);
    assert.doesNotMatch(said, /could not be read|fake:/, `braid ${args.join(" ")}`);
  }
});

/** The `gh` calls of each command over a fresh memory, as arrays of `<command> <subcommand>`; `failure` answers every call. */
async function ghCalls(mirror: boolean, failure?: Result): Promise<Record<string, string[]>> {
  const w = world();
  if (mirror) {
    onGithub(w);
  }
  const calls: string[] = [];
  const counted = (of: World) => (root: string, args: readonly string[]) => {
    calls.push(`${args[0]} ${args[1]}`);
    return failure ?? of.opts.gh(root, args);
  };
  const gh = counted(w);
  const out: Record<string, string[]> = {};
  // The short cache is kept only where `.braid` is.
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  const run = async (name: string, command: () => unknown): Promise<void> => {
    Github.resetGithubMemory();
    calls.length = 0;
    try {
      await command();
    } catch {
      // a refusal: the calls before it count
    }
    out[name] = [...calls];
  };
  const src = { gh, t3: w.opts.t3 };
  await run("status, cold", () => statusCommand(w.root, ["0001"], { ...src, githubCacheMs: 30_000 }));
  await run("status, warm", () => statusCommand(w.root, ["0001"], { ...src, githubCacheMs: 30_000 }));
  await run("next", () => Coordinate.nextCommand(w.root, ["0001"], src));
  await run("accept", () => acceptCommand(w.root, ["0001/A", "--thread", THREAD], { ...w.opts, gh }));
  await run("clean", () => Clean.cleanCommand(w.root, ["0001"], { ...src, live: () => Promise.resolve({ threads: [] }) }));
  // `launch` in a project of its own: 0001/A not yet accepted, with a model for its worker.
  const l = world();
  if (mirror) {
    onGithub(l);
  }
  mkdirSync(join(l.root, ".braid"), { recursive: true });
  writeFileSync(join(l.root, "BRAID.md"), ["---", "main: main", "ci: [verify]", "models:", "  worker: claude_ok / grok-4.6 / effort=high; skill braid-worker", "---", ""].join("\n"));
  const counting = counted(l);
  const launch = () => Launch.launchCommand(l.root, ["0001/A", "--role", "worker", "--thread", THREAD], { caches, now: () => new Date("2026-11-21T18:05:00.000Z"), gh: counting, src: { gh: counting, t3: l.opts.t3 } });
  await run("launch, cold", launch);
  Github.resetGithubMemory();
  await statusCommand(l.root, ["0001"], { gh: counting, t3: l.opts.t3, githubCacheMs: 30_000 });
  await run("launch, warm", launch);
  return out;
}

test("the gh calls of each command are those of before, with a cold and a warm cache, on GitHub or not", async () => {
  // Counted on the source before 0097/P; `clean <id>` reads one list, the others the open PRs and all of them.
  const before = { "status, cold": ["pr list", "pr list"], "status, warm": [], next: ["pr list", "pr list"], accept: ["pr list", "pr list", "pr view"], clean: ["pr list"], "launch, cold": ["pr list", "pr list"], "launch, warm": ["pr list", "pr list"] };
  assert.deepEqual(await ghCalls(false), before);
  assert.deepEqual(await ghCalls(true), before);
});

test("a failing GitHub costs at most one gh call more than the lists in turn, refused, cut off or signed out", async () => {
  const failures: Record<string, Result> = {
    refused: { status: 1, stdout: "", stderr: "HTTP 403: Resource not accessible" },
    "cut off": { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ETIMEDOUT"), { code: "ETIMEDOUT" }) },
    "signed out": { status: 4, stdout: "", stderr: "To get started with GitHub CLI, please run:  gh auth login" },
  };
  for (const [how, failure] of Object.entries(failures)) {
    // Without a GitHub remote the lists are asked in turn, as before 0097/P.
    const turn = await ghCalls(false, failure);
    const beside = await ghCalls(true, failure);
    for (const [name, calls] of Object.entries(beside)) {
      const before = turn[name]?.length ?? 0;
      assert.ok(calls.length <= before + 1, `${how}, ${name}: ${calls.length} gh calls, ${before} in turn`);
    }
    // `accept` tries a read that was cut off once more: the list of open PRs twice and the other once.
    assert.equal(beside["accept"]?.length, how === "cut off" ? 3 : 2, `${how}: ${beside["accept"]?.join(", ")}`);
  }
});

test("on GitHub the list of open PRs and the list of all PRs are asked at the same time", async () => {
  const w = world();
  onGithub(w);
  let running = 0;
  let most = 0;
  const meeting = async (root: string, args: readonly string[]): Promise<Result> => {
    running += 1;
    most = Math.max(most, running);
    await wait(20);
    running -= 1;
    return w.opts.gh(root, args);
  };
  Github.resetGithubMemory();
  await Github.readGithubBeside(w.root, meeting);
  assert.equal(most, 2);
});

test("without a GitHub remote a failed first list is still the only call", async () => {
  const w = world();
  const calls: string[] = [];
  const gh = (_root: string, args: readonly string[]): Result => {
    calls.push(args.join(" "));
    return { status: 1, stdout: "", stderr: "none of the git remotes configured for this repository point to a known GitHub host" };
  };
  await statusCommand(w.root, ["0001"], { gh, t3: w.opts.t3 });
  assert.equal(calls.length, 1, calls.join("\n"));
});

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

test("GitHub or T3 failing while the other still runs: the same words, and every call has ended", async () => {
  const w = world();
  onGithub(w);
  let running = 0;
  const later = async <T>(ms: number, value: () => T): Promise<T> => {
    running += 1;
    await wait(ms);
    running -= 1;
    return value();
  };
  const t3Down = (ms: number) => () => later(ms, () => ({ status: 1, stdout: "", stderr: "t3 is not running" }));
  const bad: Result = { status: 1, stdout: "", stderr: "HTTP 502" };

  const slowT3 = { gh: () => bad, ghAsync: () => later(5, () => bad), t3: (root: string, args: readonly string[]) => later(100, () => w.opts.t3(root, args)) };
  await assert.rejects(acceptCommand(w.root, ["0001/A", "--thread", THREAD], { ...w.opts, gh: () => bad, t3: slowT3.t3 }), /0001\/A not accepted: GitHub could not be read \(gh failed: HTTP 502\); nothing changed/);
  assert.equal(running, 0);
  assert.match(await statusCommand(w.root, ["0001"], slowT3), /gh failed: HTTP 502/);
  assert.equal(running, 0);

  Github.resetGithubMemory();
  const slowGh = { gh: w.opts.gh, ghAsync: (root: string, args: readonly string[]) => later(100, () => w.opts.gh(root, args)), t3: t3Down(5) };
  const said = await statusCommand(w.root, ["0001"], slowGh);
  assert.match(said, /T3 could not be read \(T3 is not running \(t3 is not running\)\); threads show as \?/);
  assert.match(said, /PR #5 open/);
  assert.equal(running, 0);

  // A call that throws fails the read only once the one made beside it has ended.
  Github.resetGithubMemory();
  let n = 0;
  const throws = (): Promise<Result> => (n++ === 0 ? Promise.reject(new Error("spawn failed")) : later(50, () => ok([])));
  await assert.rejects(Github.readGithubBeside(w.root, throws), /spawn failed/);
  assert.equal(n, 2);
  assert.equal(running, 0);
});

/** A T3 sign-in that is there and whose every call fails. */
const failing = { call: () => Promise.reject(new Error("refused")), callTool: () => Promise.reject(new Error("refused")) };

// A process remembers the threads it saw finished, by id: each project's are its own.
let projects = 0;

/**
 * A project with `own` recorded threads of 0001/A and others of other braids, 220 in all, the oldest of 0001/A working in its own
 * checkout. `t3` counts the processes it would start.
 */
function crowded(own: number) {
  const w = world();
  const tag = projects++;
  const work = join(process.env.BRAID_WORKTREES_DIR as string, "proj", `review-${own}-${Math.random().toString(36).slice(2, 8)}`);
  git(w.root, "worktree", "add", "-q", "--detach", work, "origin/braid/0001/A-first");
  const at = (i: number): string => new Date(Date.parse("2026-12-01T00:00:00Z") + i * 60_000).toISOString();
  const records = [
    { id: "0001/A", thread: "working", at: at(0), folder: work, branch: null },
    ...Array.from({ length: own - 1 }, (_, i) => ({ id: "0001/A", thread: `own-${tag}-${i}`, at: at(i + 1) })),
    ...Array.from({ length: 220 - own }, (_, i) => ({ id: `${String(100 + i).padStart(4, "0")}`, thread: `other-${tag}-${i}`, at: at(1000 + i) })),
  ];
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  writeFileSync(join(w.root, ".braid", "reviews.json"), JSON.stringify(records));
  const calls: string[] = [];
  const t3 = async (_root: string, args: readonly string[]): Promise<Result> => {
    calls.push(`${args[1]} ${args[2] ?? ""}`);
    if (args[1] === "list") {
      return ok([]);
    }
    return ok({ thread: { status: args[2] === "working" ? "running" : "completed", ...(args[2] === "working" ? { worktreePath: work } : {}), pendingRequestCount: 0 } });
  };
  return { w, work, tag, records, calls, t3, src: { gh: w.opts.gh, t3, signIn: () => Promise.resolve(failing) } };
}

const NOT_ASKED = /wasn't asked about \d+ threads \(after a failed signed-in read a command starts at most 20 t3 processes\)/;

test("after a failed signed-in read status asks its braid's threads first and starts at most 20 t3 processes", async () => {
  const p = crowded(5);
  const said = await statusCommand(p.w.root, ["0001"], p.src);
  assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  for (const thread of ["working", ...[0, 1, 2, 3].map((i) => `own-${p.tag}-${i}`)]) {
    assert.ok(p.calls.includes(`show ${thread}`), `${thread} not asked: ${p.calls.join(", ")}`);
  }
  assert.match(said, /0001\/A .*thread review running/);
  assert.match(said, NOT_ASKED);
});

test("a working thread status didn't ask about shows as ?, never as -", async () => {
  const p = crowded(30);
  const said = await statusCommand(p.w.root, ["0001"], p.src);
  assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  assert.ok(!p.calls.includes("show working"));
  assert.match(said, /0001\/A .*thread \?/);
  assert.match(said, NOT_ASKED);
});

test("accept doesn't merge past a working thread it didn't ask about, both its tries in one limit", async () => {
  const p = crowded(30);
  const head = p.w.headOf("braid/0001/A-first");
  const refused: Error | null = await acceptCommand(p.w.root, ["0001/A", "--head", head, "--merge", "--review", LINK, "--thread", THREAD], { ...p.w.opts, ...p.src }).then(
    () => null,
    (e: Error) => e,
  );
  // The count first: on code with no limit it is what fails, whatever the refusal says.
  assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  assert.match(refused?.message ?? "", /0001\/A not accepted|T3 could not be read/);
  assert.match(refused?.message ?? "", NOT_ASKED);
  assert.deepEqual(p.w.merges, []);
});

test("launch starts at most 20 t3 processes and says how many threads it didn't ask about", async () => {
  const p = crowded(30);
  const strand = join(p.w.root, "braids", "0001-alpha", "B-second");
  mkdirSync(strand, { recursive: true });
  writeFileSync(join(strand, "brief.md"), "---\nid: '0001/B'\ntitle: \"T B\"\nstatus: Planned\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  git(p.w.root, "add", "braids");
  git(p.w.root, "commit", "-q", "-m", "strand B");
  git(p.w.root, "push", "-q", "origin", "braid/0001-alpha");
  writeFileSync(join(p.w.root, "BRAID.md"), ["---", "main: main", "ci: [verify]", "models:", "  worker: claude_ok / grok-4.6 / effort=high; skill braid-worker", "---", ""].join("\n"));
  const out = await Launch.launchCommand(p.w.root, ["0001/B", "--role", "worker", "--thread", THREAD], { caches, now: () => new Date("2026-11-21T18:05:00.000Z"), gh: p.w.opts.gh, src: p.src });
  assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  assert.match(out.stderr, NOT_ASKED);
});

test("drop says how many threads it didn't ask about, and what helps", async () => {
  const drop = async (pr: "OPEN" | "CLOSED", words: RegExp): Promise<void> => {
    const p = crowded(30);
    p.w.prs[0]!.state = pr;
    await assert.rejects(Moves.dropCommand(p.w.root, ["0001/A", "--why", "not needed", "--thread", THREAD], p.src), (e: Error) => {
      assert.match(e.message, words);
      assert.match(e.message, NOT_ASKED);
      return true;
    });
    assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  };
  // With no open PR and nothing seen running, only the unasked threads hold the drop.
  await drop("CLOSED", /can't be checked for work under way: .*try again once the T3 sign-in answers again/);
  await drop("OPEN", /has work under way: PR #5 of 0001\/A is open; /);
});

test("a sign-in that answers without listing the project is no failed read: no limit", async () => {
  const p = crowded(5);
  const unlisted = { call: () => Promise.resolve({}), callTool: () => Promise.resolve({ projects: [], nextCursor: null }) };
  const said = await statusCommand(p.w.root, ["0001"], { ...p.src, signIn: () => Promise.resolve(unlisted) });
  assert.equal(p.calls.length, 221);
  assert.doesNotMatch(said, NOT_ASKED);
});

/** Merges 0001/A into its braid branch, its PR shown merged. */
function merge(w: World): void {
  w.prs[0]!.state = "MERGED";
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "braid/0001-alpha", "origin/braid/0001-alpha");
  git(w.worker, "merge", "-q", "--no-ff", "-m", "merge A", "origin/braid/0001/A-first");
  git(w.worker, "push", "-q", "origin", "braid/0001-alpha");
  git(w.root, "fetch", "-q", "origin");
}

/** A folder name of its own in the braid worktree folder. */
const folder = (name: string): string => join(process.env.BRAID_WORKTREES_DIR as string, "proj", `${name}-${Math.random().toString(36).slice(2, 8)}`);

for (const args of [["0001", "--yes"], ["--yes"]]) {
  test(`clean ${args.join(" ")} keeps a merged item's worktree while a thread it didn't ask about may run in it`, async () => {
    const p = crowded(30);
    merge(p.w);
    const tree = folder("item-A");
    git(p.w.root, "worktree", "add", "-q", "-B", "braid/0001/A-first", tree, "origin/braid/0001/A-first");
    // The oldest record, asked last, names no folder: only T3 knows its thread runs in the item's worktree.
    const hidden = { id: "0002", thread: `hidden-${p.tag}`, at: "2026-11-01T00:00:00.000Z" };
    writeFileSync(join(p.w.root, ".braid", "reviews.json"), JSON.stringify([hidden, ...p.records]));
    const t3 = (root: string, a: readonly string[]) => (a[2] === hidden.thread ? Promise.resolve((p.calls.push(`show ${hidden.thread}`), ok({ thread: { status: "running", worktreePath: tree } }))) : p.t3(root, a));
    let asked = 0;
    const signIn = () => Promise.resolve(asked++ === 0 ? failing : null);
    const said = await Clean.cleanCommand(p.w.root, args, { ...p.src, t3, signIn, live: () => Promise.resolve({ threads: [] }) });
    assert.ok(!p.calls.includes(`show ${hidden.thread}`), said);
    assert.equal(existsSync(tree), true, said);
    assert.match(said, /0001\/A: .*wasn't asked about \d+ threads .*one may be running there/);
  });

  for (const elsewhere of [false, true]) {
    test(`clean ${args.join(" ")} ${elsewhere ? "removes a child's checkout when its unasked parent is recorded elsewhere" : "keeps the checkout of a parent thread it didn't ask about"}`, async () => {
      const w = world();
      merge(w);
      const tag = projects++;
      const shared = folder("parent");
      git(w.root, "worktree", "add", "-q", "--detach", shared, "origin/braid/0001/A-first");
      const child = { id: "0001/A", thread: `child-${tag}`, at: "2026-12-01T00:00:00.000Z", folder: shared, branch: null };
      const parent = `parent-${tag}`;
      const other = { id: "0002", thread: parent, at: "2026-12-01T00:00:00.000Z", folder: join(scratch, `else-${tag}`), branch: "other" };
      mkdirSync(join(w.root, ".braid"), { recursive: true });
      writeFileSync(join(w.root, ".braid", "reviews.json"), JSON.stringify(elsewhere ? [child, other] : [child]));
      // T3's database knows both, the parent in another folder: `clean` keeps a folder for a recorded child it lacks (0088/K).
      useStore([{ id: parent, folder: other.folder }, { id: child.thread, folder: shared, parent }]);
      // The read asks about the child, then `clean` asks again before it judges the checkout: the limit is used up right there.
      const budget: { left: number | null } = { left: null };
      let childShows = 0;
      const t3 = async (_root: string, a: readonly string[]): Promise<Result> => {
        if (a[1] === "list") {
          return ok([]);
        }
        if (a[2] !== child.thread) {
          return ok({ thread: { status: "completed" } });
        }
        if (++childShows === 2) {
          budget.left = 0;
        }
        return ok({ thread: { status: "completed", worktreePath: shared, relationshipToParent: "subagent", parentThreadId: parent } });
      };
      const said = await Clean.cleanCommand(w.root, args, { gh: w.opts.gh, t3, t3Budget: budget, signIn: () => Promise.resolve(null), live: () => Promise.resolve({ threads: [] }) });
      assert.equal(childShows, 2, said);
      assert.equal(existsSync(shared), !elsewhere, said);
      if (!elsewhere) {
        assert.match(said, /wasn't asked about 1 thread .*one may be running there/);
      }
    });
  }

  // The sign-in gives the failing read its client and is gone for the shows after it, so those go to the command line.
  test(`clean ${args.join(" ")} starts at most 20 t3 processes and keeps a working thread's folder`, async () => {
    const p = crowded(30);
    merge(p.w);
    let asked = 0;
    const signIn = () => Promise.resolve(asked++ === 0 ? failing : null);
    const said = await Clean.cleanCommand(p.w.root, args, { ...p.src, signIn, live: () => Promise.resolve({ threads: [] }) });
    assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes: ${said}`);
    assert.ok(!p.calls.includes("show working"), said);
    assert.equal(existsSync(p.work), true, said);
    assert.match(said, /thread working.*(T3|record is kept)/);
    assert.ok(readFileSync(join(p.w.root, ".braid", "reviews.json"), "utf8").includes('"working"'), said);
  });
}

test("clean --yes leaves the open cleanup request as it is while a thread is unasked", async () => {
  const p = crowded(30);
  merge(p.w);
  const tree = folder("item-A");
  git(p.w.root, "worktree", "add", "-q", "-B", "braid/0001/A-first", tree, "origin/braid/0001/A-first");
  writeFileSync(join(tree, "scratch.txt"), "x");
  const open = (): string[] => Requests.loadRecord(p.w.root).requests.filter((r: any) => r.key === "cleanup" && r.state === "open").map((r: any) => `${r.code}\n${r.context}`);
  // T3's database has every recorded thread, or `clean` keeps the folder for that alone (0088/K). The thread of the working checkout has stopped here: a
  // running child keeps the item's branch without asking the user (0088/K), and the first run is to open the request. It gets an id of this project: the
  // process remembers a thread it saw finished by its id, and the other projects' "working" must still be asked about.
  p.records[0]!.thread = `stopped-${p.tag}`;
  writeFileSync(join(p.w.root, ".braid", "reviews.json"), JSON.stringify(p.records));
  useStore(p.records.map((r: any) => ({ id: r.thread, folder: r.folder ?? join(scratch, "elsewhere") })));
  const options = { ...p.src, live: () => Promise.resolve({ threads: [] }) };
  await Clean.cleanCommand(p.w.root, ["--yes"], { ...options, signIn: () => Promise.resolve(null) });
  const before = open();
  assert.equal(before.length, 1);
  assert.match(before[0]!, /item-A-/);
  // Records written since: the process asks about them again, whatever it saw finished.
  writeFileSync(join(p.w.root, ".braid", "reviews.json"), JSON.stringify(p.records.map((r) => ({ ...r, at: r.at.replace("2026-12-01", "2026-12-02") }))));
  let asked = 0;
  const signIn = () => Promise.resolve(asked++ === 0 ? failing : null);
  const said = await Clean.cleanCommand(p.w.root, ["--yes"], { ...options, signIn });
  assert.equal(existsSync(tree), true, said);
  assert.match(said, /one may be running there/);
  assert.match(said, /cleanup request left as it is: T3 wasn't asked about \d+ threads/);
  assert.deepEqual(open(), before, said);
});

test("an unasked running thread with no title or folder leaves the command's own item unknown, not without a thread", async () => {
  const p = crowded(1);
  writeFileSync(join(p.w.root, ".braid", "reviews.json"), "[]");
  const rows = Array.from({ length: 30 }, (_, i) => ({ threadId: `bare-${p.tag}-${i}`, status: "running" }));
  const t3 = async (_root: string, args: readonly string[]): Promise<Result> => {
    p.calls.push(`${args[1]} ${args[2] ?? ""}`);
    return args[1] === "list" ? ok(rows) : ok({ thread: { status: "running" } });
  };
  const said = await statusCommand(p.w.root, ["0001"], { ...p.src, t3 });
  assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  assert.match(said, /0001\/A .*thread \?/);
  assert.match(said, NOT_ASKED);
});

test("a listed thread that doesn't work needs no show under the limit, and signed out there is no limit", async () => {
  const p = crowded(5);
  const rows = p.records.filter((r) => r.id === "0001/A" && r.thread !== "working").map((r) => ({ threadId: r.thread, status: "completed", pendingBackgroundTasks: [] }));
  const listed = (root: string, args: readonly string[]) => (args[1] === "list" ? (p.calls.push("list "), Promise.resolve(ok(rows))) : p.t3(root, args));
  await statusCommand(p.w.root, ["0001"], { ...p.src, t3: listed });
  assert.ok(!p.calls.some((c) => c.startsWith("show own-")), p.calls.join(", "));
  const out = crowded(5);
  const said = await statusCommand(out.w.root, ["0001"], { ...out.src, signIn: () => Promise.resolve(null) });
  assert.equal(out.calls.length, 221);
  assert.doesNotMatch(said, NOT_ASKED);
});

test("under the limit a listed thread that is about to work is still shown: T3 may say it has no such thread (0088/R)", async () => {
  const p = crowded(5);
  const thread = `own-${p.tag}-0`;
  const rows = [{ threadId: thread, status: "queued", pendingBackgroundTasks: [] }];
  const listed = (root: string, args: readonly string[]) => (args[1] === "list" ? (p.calls.push("list "), Promise.resolve(ok(rows))) : p.t3(root, args));
  await statusCommand(p.w.root, ["0001"], { ...p.src, t3: listed });
  assert.ok(p.calls.length <= 20, `${p.calls.length} t3 processes`);
  assert.ok(p.calls.includes(`show ${thread}`), p.calls.join(", "));
});

test("clean --yes asks a thread a second time only within the limit, and keeps its checkout when it can't (0088/G, 0097/P)", async () => {
  const w = world();
  merge(w);
  const tag = projects++;
  const shared = folder("child");
  git(w.root, "worktree", "add", "-q", "--detach", shared, "origin/braid/0001/A-first");
  const child = { id: "0001/A", thread: `again-${tag}`, at: "2026-12-01T00:00:00.000Z", folder: shared, branch: null };
  const reviews = join(w.root, ".braid", "reviews.json");
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  writeFileSync(reviews, JSON.stringify([child]));
  // T3's database has the child as a stopped subagent, so nothing but the unanswered second ask keeps the folder.
  const parent = `parent-${tag}`;
  useStore([{ id: parent, folder: join(scratch, `else-${tag}`) }, { id: child.thread, folder: shared, parent }]);
  // The read's `show` of the child is the last process the limit allows.
  const budget: { left: number | null } = { left: null };
  let childShows = 0;
  const t3 = async (_root: string, a: readonly string[]): Promise<Result> => {
    if (a[1] === "list") {
      return ok([]);
    }
    childShows += 1;
    budget.left = 0;
    return ok({ thread: { status: "completed", worktreePath: shared } });
  };
  const said = await Clean.cleanCommand(w.root, ["--yes"], { gh: w.opts.gh, t3, t3Budget: budget, signIn: () => Promise.resolve(null), live: () => Promise.resolve({ threads: [] }) });
  assert.equal(childShows, 1, said);
  assert.equal(existsSync(shared), true, said);
  assert.ok(readFileSync(reviews, "utf8").includes(child.thread), said);
  assert.match(said, /record is kept/);
});
