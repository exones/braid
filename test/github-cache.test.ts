// 0152/E: the short cache of GitHub reads in .braid/github-cache.json. A read command may use an answer up to 30 s
// old (--fresh: none); a command that decides something (accept, merges, launch, answering a wait) never reads it.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, git, load, resetGithubMemory, statusCommand, world as bareWorld } from "./support/done-fixtures.ts";

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}
type Runner = (root: string, args: readonly string[]) => Result;
/** A project that has run braid before: its `.braid` state folder exists (the cache never makes one, 75r8). */
function world(...args: Parameters<typeof bareWorld>): ReturnType<typeof bareWorld> {
  const w = bareWorld(...args);
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  return w;
}

const cache = (await load("../../dist/board/ghcache.js")) as {
  cachedGh: (run: Runner, root: string, args: readonly string[], maxAgeMs: number | undefined) => Result;
  setCacheClock: (now?: () => number) => void;
  setFresh: (value?: boolean) => void;
  readCacheMs: () => number;
};
const gh = (await load("../../dist/board/github.js")) as {
  readPrStates: (root: string, run: Runner, cacheMs?: number) => { status: { state: string }; prs: Map<string, { state: string }> };
  readGithub: (root: string, run: Runner, ttlMs?: number, cacheMs?: number) => { status: { state: string }; prs: Map<string, { state: string; checks: string }> };
};

let now = 1_000_000;
cache.setCacheClock(() => now);
afterEach(() => {
  cache.setFresh(false);
  now = 1_000_000;
  resetGithubMemory();
});

const pr = (number: number, state: string, branch: string, rollup: object[] | undefined = undefined) => ({ number, url: `https://x/${number}`, state, headRefName: branch, headRefOid: "a".repeat(40), baseRefName: "main", mergedAt: null, ...(rollup === undefined ? {} : { statusCheckRollup: rollup }) });
const green = [{ name: "verify", conclusion: "SUCCESS", status: "COMPLETED" }];
const red = [{ name: "verify", conclusion: "FAILURE", status: "COMPLETED" }];

/** A fake `gh pr list` over PRs that change; counts its calls. */
function fakeGh(prs: () => ReturnType<typeof pr>[]): { run: Runner; calls: string[][] } {
  const calls: string[][] = [];
  const run: Runner = (_root, args) => {
    calls.push([...args]);
    const state = args[args.indexOf("--state") + 1];
    const withChecks = (args[args.indexOf("--json") + 1] ?? "").includes("statusCheckRollup");
    const list = prs()
      .filter((p) => state === "all" || p.state === "OPEN")
      .map((p) => (withChecks ? p : { ...p, statusCheckRollup: undefined }));
    return { status: 0, stdout: JSON.stringify(list), stderr: "" };
  };
  return { run, calls };
}

test("a read within 30 s comes from the cache, an older one and --fresh read GitHub", () => {
  const w = world();
  const g = fakeGh(() => [pr(1, "OPEN", "braid/0001/A-first", green), pr(2, "MERGED", "braid/0002-story")]);
  assert.equal(gh.readGithub(w.root, g.run, 0, 30_000).prs.get("0001/A")?.checks, "passing");
  // The first read lists the open PRs (with their checks) and every PR (without): two calls.
  assert.equal(g.calls.length, 2);
  assert.ok(existsSync(join(w.root, ".braid", "github-cache.json")));
  resetGithubMemory();
  now += 29_999;
  assert.equal(gh.readGithub(w.root, g.run, 0, 30_000).prs.get("0001/A")?.checks, "passing");
  assert.equal(g.calls.length, 2, "29.999 s old: served from the cache, no gh process");
  resetGithubMemory();
  now += 1;
  gh.readGithub(w.root, g.run, 0, 30_000);
  assert.equal(g.calls.length, 4, "30 s old: read again");
  resetGithubMemory();
  gh.readGithub(w.root, g.run, 0, 0);
  assert.equal(g.calls.length, 6, "--fresh (age 0): read again, whatever is stored");
  resetGithubMemory();
  gh.readGithub(w.root, g.run, 0, 30_000);
  assert.equal(g.calls.length, 6, "and what --fresh read is stored for the next read");
});

test("the check rollup comes from the open PRs only, and a PR opened between the two reads falls back to one full read", () => {
  const w = world();
  const calls: string[][] = [];
  let race = true;
  const run: Runner = (_root, args) => {
    calls.push([...args]);
    const state = args[args.indexOf("--state") + 1];
    const withChecks = (args[args.indexOf("--json") + 1] ?? "").includes("statusCheckRollup");
    if (state === "open") {
      return { status: 0, stdout: JSON.stringify([pr(1, "OPEN", "braid/0001/A-first", green)]), stderr: "" };
    }
    const all = [pr(1, "OPEN", "braid/0001/A-first"), ...(race ? [pr(3, "OPEN", "braid/0001/B-new")] : []), pr(2, "MERGED", "braid/0002-story")];
    return { status: 0, stdout: JSON.stringify(withChecks ? all.map((p) => ({ ...p, statusCheckRollup: green })) : all), stderr: "" };
  };
  const read = gh.readGithub(w.root, run, 0);
  assert.equal(read.prs.get("0001/B")?.checks, "passing", "the fallback read has B's checks");
  assert.equal(calls.length, 4);
  resetGithubMemory();
  race = false;
  calls.length = 0;
  const plain = gh.readGithub(w.root, run, 0);
  assert.equal(calls.length, 2);
  assert.equal(plain.prs.get("0001/A")?.checks, "passing");
  assert.equal(plain.prs.get("0002")?.state, "merged");
});

test("75r8: a read with an age makes no .braid folder in a project that has none", async () => {
  const { rmSync } = await import("node:fs");
  const w = world();
  rmSync(join(w.root, ".braid"), { recursive: true, force: true });
  const g = fakeGh(() => [pr(1, "OPEN", "braid/0001/A-first")]);
  gh.readPrStates(w.root, g.run, 30_000);
  assert.equal(existsSync(join(w.root, ".braid")), false);
});

test("without an age the cache is neither read nor written; a failure is never stored", () => {
  const w = world();
  const g = fakeGh(() => [pr(1, "OPEN", "braid/0001/A-first")]);
  gh.readPrStates(w.root, g.run);
  assert.equal(existsSync(join(w.root, ".braid", "github-cache.json")), false);
  const down: Runner = () => ({ status: 1, stdout: "", stderr: "error connecting to api.github.com" });
  assert.equal(gh.readPrStates(w.root, down, 30_000).status.state, "unavailable");
  assert.equal(existsSync(join(w.root, ".braid", "github-cache.json")), false);
});

test("a corrupt or foreign cache file costs one fresh read and is replaced", () => {
  const w = world();
  const g = fakeGh(() => [pr(1, "OPEN", "braid/0001/A-first")]);
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  for (const text of ["{ not json", "[]", JSON.stringify({ k: 5 }), ""]) {
    writeFileSync(join(w.root, ".braid", "github-cache.json"), text);
    const before = g.calls.length;
    assert.equal(gh.readPrStates(w.root, g.run, 30_000).prs.get("0001/A")?.state, "open");
    assert.equal(g.calls.length, before + 1);
    gh.readPrStates(w.root, g.run, 30_000);
    assert.equal(g.calls.length, before + 1, "now warm");
  }
  assert.ok(JSON.parse(readFileSync(join(w.root, ".braid", "github-cache.json"), "utf8")));
});

test("--fresh turns the age to 0", () => {
  assert.equal(cache.readCacheMs(), 30_000);
  cache.setFresh();
  assert.equal(cache.readCacheMs(), 0);
});

test("a cache that says the checks are green never lets braid accept merge: accept reads GitHub itself", async () => {
  const w = world();
  const head = w.headOf("braid/0002-story");
  // Warm the cache while checks are green: the cache now answers "green" to every cached reader.
  const listing = (): ReturnType<typeof pr>[] => w.prs.map((p) => pr(p.number, p.state, p.branch, p.checks === "SUCCESS" ? green : red));
  const g = fakeGh(listing);
  assert.equal(gh.readGithub(w.root, g.run, 0, 30_000).prs.get("0002")?.checks, "passing");
  w.prs[1]!.checks = "FAILURE";
  resetGithubMemory();
  assert.equal(gh.readGithub(w.root, g.run, 0, 30_000).prs.get("0002")?.checks, "passing", "a reader that allows a cached answer sees the stale green");
  const before = git(w.root, "rev-parse", "HEAD");
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", head, "--merge"], w.opts), /0002 not accepted: ci checks not green .*verify failing/);
  assert.equal(w.merges.length, 0);
  assert.equal(git(w.root, "rev-parse", "HEAD"), before);
});

test("--fresh is taken by list, view, requests and status only", () => {
  const w = world();
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: w.root, encoding: "utf8", env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_TOKEN: "", GITHUB_TOKEN: "" } });
  for (const args of [["list", "--fresh"], ["view", "0001", "--fresh"], ["requests", "--fresh"], ["status", "0001", "--fresh"]]) {
    const r = run(...args);
    assert.doesNotMatch(r.stderr, /--fresh/, `braid ${args.join(" ")}: ${r.stderr}`);
  }
  assert.match(run("check", "--fresh").stderr, /--fresh/, "another command still refuses it");
  assert.match(run("help").stdout, /--fresh reads them now/);
});

test("an entry that isn't JSON inside a valid file is read again, not served", () => {
  const w = world();
  const g = fakeGh(() => [pr(1, "OPEN", "braid/0001/A-first")]);
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  const key = JSON.stringify(["pr", "list", "--state", "all", "--limit", "500", "--json", "number,url,state,headRefName,headRefOid,baseRefName,mergedAt"]);
  writeFileSync(join(w.root, ".braid", "github-cache.json"), JSON.stringify({ [key]: { at: now, stdout: "not json {" } }));
  assert.equal(gh.readPrStates(w.root, g.run, 30_000).prs.get("0001/A")?.state, "open");
  assert.equal(g.calls.length, 1);
  gh.readPrStates(w.root, g.run, 30_000);
  assert.equal(g.calls.length, 1, "the fresh answer replaced the damaged one");
});

test("an `all` entry that knows an open PR the cached `open` doesn't makes one fresh `open` read (0.7 s), stored for the next command", () => {
  const w = world();
  let prs = [pr(1, "OPEN", "braid/0001/A-first", green)];
  const g = fakeGh(() => prs);
  const ALL = ["pr", "list", "--state", "all", "--limit", "500", "--json", "number,url,state,headRefName,headRefOid,baseRefName,mergedAt"];
  gh.readGithub(w.root, g.run, 0, 30_000); // stores `open` and `all` at t0
  resetGithubMemory();
  now += 25_000;
  prs = [...prs, pr(3, "OPEN", "braid/0001/B-new", green)];
  cache.cachedGh(g.run, w.root, ALL, 0); // `all` is now newer than `open` and knows PR 3
  g.calls.length = 0;
  now += 4_000; // `open` is 29 s old and still valid, without PR 3
  const read = gh.readGithub(w.root, g.run, 0, 30_000);
  assert.equal(read.prs.get("0001/B")?.checks, "passing");
  assert.deepEqual(g.calls.map((c) => c[c.indexOf("--state") + 1]), ["open"], "one `open` read, no 8 s full read");
  resetGithubMemory();
  g.calls.length = 0;
  gh.readGithub(w.root, g.run, 0, 30_000);
  assert.equal(g.calls.length, 0, "the next command in the window makes no gh call");
});

test("the commands that write or decide never read or write the cache", async () => {
  const w = world();
  const file = join(w.root, ".braid", "github-cache.json");
  rmSync(file, { force: true });
  const head = w.headOf("braid/0002-story");
  await acceptCommand(w.root, ["0002", "--head", head], w.opts);
  resetGithubMemory();
  await (await load("../../dist/commands/coordinate.js")).nextCommand(w.root, ["0001"], w.opts);
  resetGithubMemory();
  await statusCommand(w.root, ["0001"], w.opts); // a test's own gh never passes an age
  assert.equal(existsSync(file), false, "a deciding command, or a read with a fake gh, left a cache file");
  // The rest (launch, clean, start, handover, answering a wait) are guarded by name: only the four read commands' modules pass an age.
  // `clean` asks for an age in a dry run only (0152/F): `--yes` removes things and reads GitHub now.
  const users = ["braids", "clean", "requests", "coordinate"].map((n) => `src/commands/${n}.ts`);
  const all = readdirSync(fileURLToPath(new URL("../src", import.meta.url)), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".ts"))
    .map((e) => join(e.parentPath, e.name).replace(/\\/g, "/"));
  const passing = all.filter((f) => /readCacheMs\(/.test(readFileSync(f, "utf8")) && !f.endsWith("ghcache.ts")).map((f) => f.slice(f.indexOf("src/")));
  assert.deepEqual(passing.sort(), users.sort(), "only the read commands ask for an age");
});
