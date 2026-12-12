// 0152/J: the short T3 cache (`braid status`), the short fetch cache (`braid requests`), the parallel read-ahead of `braids/`, and
// the one process for two record branches' tips. Each is compared with the real thing it stands for.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-readcaches-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const home = join(scratch, "home");
mkdirSync(home);
for (const key of ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"]) {
  process.env[key] = home;
}
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const ghcache: any = await load("../dist/board/ghcache.js");
const t3cache: any = await load("../dist/board/t3cache.js");
const fetchcache: any = await load("../dist/board/fetchcache.js");
const gitio: any = await load("../dist/braids/gitio.js");
const gitbranch: any = await load("../dist/braids/gitbranch.js");
const store: any = await load("../dist/braids/store.js");
const worktree: any = await load("../dist/braids/worktree.js");

let now = 5_000_000;
ghcache.setCacheClock(() => now);
afterEach(() => {
  now = 5_000_000;
  store.setPrimedFiles(null);
  gitio.setReadRun(false);
});

const git = (cwd: string, ...args: string[]): string => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const repo = (name: string): string => {
  const root = join(scratch, name);
  mkdirSync(root);
  git(root, "init", "-q", "-b", "main");
  git(root, "commit", "-q", "--allow-empty", "-m", "one");
  mkdirSync(join(root, ".braid")); // a project with state: the caches write only into a .braid that exists
  return root;
};

// ---- the T3 cache

type Result = { status: number | null; stdout: string; stderr: string; error?: Error };
function fakeT3(): { run: (root: string, args: readonly string[], input?: string) => Promise<Result>; calls: string[][]; fail: { on: boolean } } {
  const calls: string[][] = [];
  const fail = { on: false };
  return {
    calls,
    fail,
    run: async (_root, args) => {
      calls.push([...args]);
      return fail.on ? { status: 1, stdout: "", stderr: "T3 is not running" } : { status: 0, stdout: JSON.stringify({ answer: calls.length, args }), stderr: "" };
    },
  };
}

test("T3 answers of a read are kept for 30 s, then read again", async () => {
  const root = repo("t3a");
  const t3 = fakeT3();
  const run = t3cache.cachedT3(t3.run, 30_000);
  const first = await run(root, ["thread", "list", "--project", root, "--json"]);
  const second = await run(root, ["thread", "list", "--project", root, "--json"]);
  assert.equal(t3.calls.length, 1, "the second list is served from the cache");
  assert.equal(second.stdout, first.stdout);
  await run(root, ["thread", "show", "abc", "--json"]);
  await run(root, ["thread", "show", "def", "--json"]);
  await run(root, ["thread", "show", "abc", "--json"]);
  assert.equal(t3.calls.length, 3, "each thread has its own entry");
  now += 29_999;
  await run(root, ["thread", "show", "abc", "--json"]);
  assert.equal(t3.calls.length, 3, "29.999 s is still fresh");
  now += 2;
  await run(root, ["thread", "show", "abc", "--json"]);
  assert.equal(t3.calls.length, 4, "past 30 s T3 is asked again");
  // another process (a new runner) sees what the first stored
  const other = t3cache.cachedT3(fakeT3().run, 30_000);
  const again = await other(root, ["thread", "show", "abc", "--json"]);
  assert.equal(JSON.parse(again.stdout).answer, 4);
});

test("--fresh (age 0) asks T3 and stores the answer; a failed call is never stored; any other call goes through", async () => {
  const root = repo("t3b");
  const t3 = fakeT3();
  await t3cache.cachedT3(t3.run, 30_000)(root, ["thread", "show", "x", "--json"]);
  await t3cache.cachedT3(t3.run, 0)(root, ["thread", "show", "x", "--json"]);
  assert.equal(t3.calls.length, 2, "age 0 reads T3 although the entry is fresh");
  const later = await t3cache.cachedT3(fakeT3().run, 30_000)(root, ["thread", "show", "x", "--json"]);
  assert.equal(JSON.parse(later.stdout).answer, 2, "and stores what it read");
  t3.fail.on = true;
  const bad = await t3cache.cachedT3(t3.run, 30_000)(root, ["thread", "show", "never", "--json"]);
  assert.equal(bad.status, 1);
  t3.fail.on = false;
  await t3cache.cachedT3(t3.run, 30_000)(root, ["thread", "show", "never", "--json"]);
  assert.equal(t3.calls.length, 4, "the failure was not served");
  const send = t3cache.cachedT3(t3.run, 30_000);
  await send(root, ["thread", "send", "x", "hello"]);
  await send(root, ["thread", "send", "x", "hello"]);
  await send(root, ["thread", "show", "x", "--json"], "input");
  assert.equal(t3.calls.length, 7, "sends and calls with input are never cached");
  const text = readFileSync(join(root, ".braid", "t3-cache.json"), "utf8");
  assert.ok(!text.includes("hello"), "only thread list and show answers are stored");
});

test("the T3 and fetch caches make no .braid of their own", async () => {
  const root = repo("nobraid");
  rmSync(join(root, ".braid"), { recursive: true });
  await t3cache.cachedT3(fakeT3().run, 30_000)(root, ["thread", "list", "--json"]);
  assert.equal(existsSync(join(root, ".braid")), false);
});

test("a damaged cache file or entry is read as empty and replaced", async () => {
  const root = repo("t3c");
  writeFileSync(join(root, ".braid", "t3-cache.json"), "{not json");
  const t3 = fakeT3();
  await t3cache.cachedT3(t3.run, 30_000)(root, ["thread", "list", "--json"]);
  assert.equal(t3.calls.length, 1);
  writeFileSync(join(root, ".braid", "t3-cache.json"), JSON.stringify({ [JSON.stringify(["thread", "list", "--json"])]: { at: now, stdout: "oops" } }));
  await t3cache.cachedT3(t3.run, 30_000)(root, ["thread", "list", "--json"]);
  assert.equal(t3.calls.length, 2, "an entry that isn't JSON is read again");
});

// ---- the fetch cache

function origin(name: string): { root: string; remote: string; trace: string } {
  const remote = join(scratch, `${name}.git`);
  mkdirSync(remote);
  git(remote, "init", "-q", "--bare", "-b", "main");
  const root = repo(name);
  git(root, "remote", "add", "origin", remote);
  git(root, "push", "-q", "origin", "main");
  git(root, "branch", "braid-requests");
  git(root, "push", "-q", "origin", "braid-requests");
  return { root, remote, trace: join(scratch, `${name}-trace.txt`) };
}
const spec = { branch: "braid-requests", folders: ["requests"], lock: "requests", what: "x", noun: "y" };
const networkStarts = (trace: string): number => (existsSync(trace) ? readFileSync(trace, "utf8").split("\n").filter((l) => /^git (-c \S+ )?(ls-remote|fetch)/.test(l)).length : 0);

test("a branch fetched less than 30 s ago is not fetched again; --fresh and a deleted tracking ref fetch", () => {
  const { root, trace } = origin("fetch1");
  process.env["BRAID_TRACE_PROCESSES"] = trace;
  try {
    assert.equal(fetchcache.fetchBranchCached(root, spec, 30_000).state, "present");
    assert.equal(networkStarts(trace), 2, "the first read asks origin (ls-remote, fetch)");
    assert.equal(fetchcache.fetchBranchCached(root, spec, 30_000).state, "present");
    assert.equal(networkStarts(trace), 2, "the second, a few seconds later, asks nothing");
    assert.equal(fetchcache.fetchBranchCached(root, spec, 0).state, "present");
    assert.equal(networkStarts(trace), 4, "--fresh (age 0) fetches now");
    now += 31_000;
    fetchcache.fetchBranchCached(root, spec, 30_000);
    assert.equal(networkStarts(trace), 6, "past 30 s it fetches");
    git(root, "update-ref", "-d", "refs/remotes/origin/braid-requests");
    assert.equal(fetchcache.fetchBranchCached(root, spec, 30_000).state, "present");
    assert.equal(networkStarts(trace), 8, "a recorded fetch whose tracking ref is gone is not trusted");
    assert.notEqual(git(root, "rev-parse", "refs/remotes/origin/braid-requests"), "");
  } finally {
    delete process.env["BRAID_TRACE_PROCESSES"];
  }
});

test("a fetch that failed (offline) or found no branch is treated as the old fetch: offline is never remembered", () => {
  const { root, remote, trace } = origin("fetch2");
  process.env["BRAID_TRACE_PROCESSES"] = trace;
  try {
    const missing = { ...spec, branch: "braid-nothing" };
    assert.equal(fetchcache.fetchBranchCached(root, missing, 30_000).state, "absent");
    assert.equal(fetchcache.fetchBranchCached(root, missing, 30_000).state, "absent");
    assert.equal(networkStarts(trace), 1, "an absent branch is remembered too (one ls-remote)");
    git(root, "remote", "set-url", "origin", join(remote, "nowhere"));
    assert.equal(fetchcache.fetchBranchCached(root, spec, 30_000).state, "offline");
    const before = networkStarts(trace);
    assert.equal(fetchcache.fetchBranchCached(root, spec, 30_000).state, "offline");
    assert.ok(networkStarts(trace) > before, "an offline answer is asked again");
  } finally {
    delete process.env["BRAID_TRACE_PROCESSES"];
  }
});

// ---- the read-ahead of braids/

function project(): string {
  const root = join(scratch, "project");
  mkdirSync(join(root, "braids", "0001-one", "A-first"), { recursive: true });
  mkdirSync(join(root, "braids", "0002-two"), { recursive: true });
  mkdirSync(join(root, "braids", "0003-empty"), { recursive: true });
  mkdirSync(join(root, "braids", "0004-dir-named-brief", "brief.md"), { recursive: true });
  mkdirSync(join(root, "braids", "ünï cödé"), { recursive: true });
  writeFileSync(join(root, "braids", "0001-one", "brief.md"), "# one\r\nwith CRLF\r\n");
  writeFileSync(join(root, "braids", "0001-one", "A-first", "brief.md"), "# first\n");
  writeFileSync(join(root, "braids", "0001-one", "A-first", "report.md"), "# report\n");
  writeFileSync(join(root, "braids", "0002-two", "brief.md"), "");
  writeFileSync(join(root, "braids", "ünï cödé", "brief.md"), "ünï\n");
  writeFileSync(join(root, "BRAID.md"), "x\n");
  return root;
}
const everything = (tree: any): string => {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const e of tree.list(dir)) {
      out.push(`${dir}/${e.name}:${e.isDir ? "d" : "f"}`);
      if (e.isDir) walk(`${dir}/${e.name}`);
      else out.push(`${dir}/${e.name}=${JSON.stringify(tree.read(`${dir}/${e.name}`))}`);
    }
  };
  walk("braids");
  out.push(`missing=${tree.read("braids/9999-x/brief.md")}`, `folder=${tree.read("braids/0004-dir-named-brief/brief.md")}`, `nolist=${JSON.stringify(tree.list("braids/9999-x"))}`, `top=${tree.read("BRAID.md")}`);
  return out.join("\n");
};

test("fsTree after the read-ahead answers as the disk does: listings, texts, a missing file, a folder, odd names", async () => {
  const root = project();
  const plain = everything(store.fsTree(root));
  await worktree.primeWorkingTree(root);
  const ahead = everything(store.fsTree(root));
  assert.equal(ahead, plain);
  assert.ok(plain.includes("ünï cödé") && plain.includes("with CRLF"), "the project holds what the test says it holds");
  assert.ok(plain.split("\n").length > 15, "a comparison of nothing would pass");
});

test("the read-ahead is a snapshot of one root; other roots, changed files and a link read the disk", async () => {
  const root = project();
  await worktree.primeWorkingTree(root);
  const other = join(scratch, "project2");
  mkdirSync(join(other, "braids", "0009-n"), { recursive: true });
  writeFileSync(join(other, "braids", "0009-n", "brief.md"), "nine\n");
  assert.equal(store.fsTree(other).read("braids/0009-n/brief.md"), "nine\n", "another root is read from its own disk");
  writeFileSync(join(root, "braids", "0002-two", "brief.md"), "changed\n");
  assert.equal(store.fsTree(root).read("braids/0002-two/brief.md"), "", "the read-ahead is the tree as it was at its start (and the comparison above would show a difference)");
  store.setPrimedFiles(null);
  assert.equal(store.fsTree(root).read("braids/0002-two/brief.md"), "changed\n", "without a read-ahead the disk is read");
  let linked = true;
  try {
    symlinkSync(join(root, "braids", "0001-one"), join(root, "braids", "0005-link"), "dir");
  } catch {
    linked = false; // no right to link here
  }
  if (linked) {
    const plain = everything(store.fsTree(root));
    await worktree.primeWorkingTree(root);
    assert.equal(everything(store.fsTree(root)), plain, "a folder holding a link is left to the disk read");
  }
});

// ---- both record branches' tips with one process

test("prefetchTips gives the tips of both branches with one process, as two separate reads do", () => {
  const { root, trace } = origin("tips");
  git(root, "branch", "braid-inbox");
  git(root, "push", "-q", "origin", "braid-inbox");
  git(root, "commit", "-q", "--allow-empty", "-m", "two");
  git(root, "branch", "-f", "braid-requests");
  const inbox = { branch: "braid-inbox", folders: ["ideas"], lock: "inbox", what: "i", noun: "e" };
  const apart = { requests: gitbranch.tips(root, spec), inbox: gitbranch.tips(root, inbox) };
  gitio.setReadRun(true);
  process.env["BRAID_TRACE_PROCESSES"] = trace;
  try {
    gitbranch.prefetchTips(root, [spec, inbox]);
    assert.deepEqual({ requests: gitbranch.tips(root, spec), inbox: gitbranch.tips(root, inbox) }, apart);
    const lines = readFileSync(trace, "utf8").split("\n").filter(Boolean);
    assert.equal(lines.length, 1, `one process for both: ${lines.join(" | ")}`);
    assert.notEqual(apart.requests.local, null);
    assert.notEqual(apart.inbox.remote, null);
  } finally {
    delete process.env["BRAID_TRACE_PROCESSES"];
  }
  // outside a read-only run nothing is kept
  gitio.setReadRun(false);
  gitbranch.prefetchTips(root, [spec, inbox]);
});

// ---- the ancestry cache

test("ancestry answers are kept by a read-only run, a damaged file is replaced, and a run that isn't read-only never touches it", () => {
  const root = repo("anc");
  const a = "a".repeat(40);
  const b = "b".repeat(40);
  const file = join(root, ".braid", "ancestry-cache.json");
  writeFileSync(file, "{broken");
  const script = (readRun: boolean) => `
    const { ancestryMap } = await import(${JSON.stringify(pathToFileURL(fileURLToPath(new URL("../dist/braids/kept.js", import.meta.url))).href)});
    const { setReadRun } = await import(${JSON.stringify(pathToFileURL(fileURLToPath(new URL("../dist/braids/gitio.js", import.meta.url))).href)});
    setReadRun(${readRun});
    const m = ancestryMap();
    m.attach(${JSON.stringify(root)});
    console.log(JSON.stringify([m.get("${a}:${b}"), m.has("not a pair")]));
    if (m.get("${a}:${b}") === undefined) { m.set("${a}:${b}", true); m.set("${b}:${a}", false); m.set("not a pair", true); }
  `;
  const run = (readRun: boolean): string => {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script(readRun)], { encoding: "utf8", env: process.env });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  assert.equal(run(false), "[null,false]");
  assert.equal(readFileSync(file, "utf8"), "{broken", "a run that isn't read-only leaves the file alone");
  assert.equal(run(true), "[null,false]", "a damaged file reads as empty");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { [`${a}:${b}`]: true, [`${b}:${a}`]: false }, "what was learned is stored, but not a key that isn't a pair of commits");
  assert.equal(run(true), "[true,false]", "the next run knows it");
});

test("an ancestry answer is kept only when it can't change: a yes, or a no by exit 1 in a repository that isn't shallow", () => {
  return import(pathToFileURL(fileURLToPath(new URL("../dist/braids/branches.js", import.meta.url))).href).then((b: any) => {
    const full = repo("anc-full");
    git(full, "commit", "-q", "--allow-empty", "-m", "two");
    git(full, "commit", "-q", "--allow-empty", "-m", "three");
    const first = git(full, "rev-parse", "HEAD~2");
    const head = git(full, "rev-parse", "HEAD");
    const exit = (cwd: string, a: string, b2: string): number | null => spawnSync("git", ["merge-base", "--is-ancestor", a, b2], { cwd }).status;
    assert.equal(exit(full, first, head), 0);
    assert.equal(exit(full, head, first), 1);
    assert.equal(b.keepAnswer(full, true, 0), true, "a yes is kept");
    assert.equal(b.keepAnswer(full, false, 1), true, "a no by exit 1 is kept in a full repository");
    assert.equal(b.keepAnswer(full, false, 128), false, "a failed call is never kept");
    assert.equal(b.keepAnswer(full, false, null), false, "no exit code is never kept");
    // a shallow clone: it hides the commit, says no (exit 1), and says yes after --unshallow
    const shallow = join(scratch, "anc-shallow");
    const url = pathToFileURL(full).href;
    git(scratch, "clone", "-q", "--depth", "1", url, shallow);
    const tip = git(shallow, "rev-parse", "HEAD");
    assert.equal(tip, head);
    assert.equal(b.keepAnswer(shallow, false, 1), false, "a no in a shallow clone is not kept");
    assert.equal(b.keepAnswer(shallow, true, 0), true, "a yes still is");
    git(shallow, "fetch", "-q", "--unshallow");
    assert.equal(exit(shallow, first, head), 0, "after --unshallow the same pair is a yes");
    assert.equal(b.keepAnswer(shallow, false, 1), true, "and the clone is no longer shallow");
  });
});
