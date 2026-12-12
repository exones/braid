// 0152/E: the short cache of GitHub reads in .braid/github-cache.json. A read command may use an answer up to 30 s
// old (--fresh: none); a command that decides something (accept, merges, launch, answering a wait) never reads it.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, git, load, resetGithubMemory, world } from "./support/done-fixtures.ts";

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}
type Runner = (root: string, args: readonly string[]) => Result;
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
  assert.equal(calls.length, 3);
  resetGithubMemory();
  race = false;
  calls.length = 0;
  const plain = gh.readGithub(w.root, run, 0);
  assert.equal(calls.length, 2);
  assert.equal(plain.prs.get("0001/A")?.checks, "passing");
  assert.equal(plain.prs.get("0002")?.state, "merged");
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
