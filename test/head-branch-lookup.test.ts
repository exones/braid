import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { beforeEach } from "node:test";
import { git, load, resetGithubMemory, scratch, statusCommand, world } from "./support/done-fixtures.ts";

const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, e: object) => unknown };

const { resetAcceptedPrs } = (await load("../../dist/board/accepted-prs.js")) as { resetAcceptedPrs: () => void };
const { editItem } = (await load("../../dist/commands/edit.js")) as { editItem: (root: string, args: readonly string[], gh: (r: string, a: readonly string[]) => object) => { stdout: string } };
beforeEach(() => resetAcceptedPrs());

type Gh = (r: string, a: readonly string[]) => { status: number; stdout: string; stderr: string };
/** `gh` whose PR list comes back full (500 rows), so a PR can have left it (0187/G): the lookup by head branch runs only then. */
const fullList = (gh: Gh): Gh => (r, a) => {
  const out = gh(r, a);
  if (a[1] !== "list" || a.includes("--head") || a[a.indexOf("--state") + 1] === "open") {
    return out;
  }
  const rows = JSON.parse(out.stdout) as object[];
  const filler = Array.from({ length: 500 - rows.length }, (_, i) => ({ number: 2000 + i, url: "u", state: "MERGED", headRefName: `feature/${i}`, mergedAt: "2026-12-01T00:00:00Z" }));
  return { ...out, stdout: JSON.stringify([...rows, ...filler]) };
};

// 0187/A, y0sm: a started item whose merged PR left the 500 newest PRs `gh pr list` returns, with no `accepted` and no
// `done` on the record, is looked up by its head branch instead of reading Working again.

function aged() {
  const w = world();
  const head = w.headOf("braid/0001/A-first");
  w.opts.gh(w.root, ["pr", "merge", "5", "--merge", "--match-head-commit", head]);
  recordEvent(w.root, "0001/A", { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch: "braid/0001/A-first" });
  w.hidden.add(5);
  w.opts.gh = fullList(w.opts.gh);
  resetGithubMemory();
  return w;
}

test("a started item whose merged PR is outside the list reads Done, found by its head branch, asked once", async () => {
  const w = aged();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  assert.deepEqual(w.headLists, ["braid/0001/A-first"]);
  resetGithubMemory();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  assert.equal(w.headLists.length, 1, "the merged hit is kept");
});

test("braid edit --status Done finds that PR by its head branch and records Done", async () => {
  const w = aged();
  const out = editItem(w.root, ["0001/A", "--status", "Done"], w.opts.gh);
  assert.match(out.stdout, /Done|recorded/);
});

test("an item whose branch has no merged PR keeps reading Working and isn't asked again at once", async () => {
  const w = world();
  recordEvent(w.root, "0001/A", { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch: "braid/0001/A-first" });
  w.hidden.add(5);
  w.opts.gh = fullList(w.opts.gh);
  resetGithubMemory();
  assert.doesNotMatch(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  resetGithubMemory();
  await statusCommand(w.root, ["0001"], w.opts);
  assert.equal(w.headLists.length, 1, "a miss isn't asked again within the retry window");
});

// 0187/G, fdx1: `braid list` and `braid view` ask by head branch only when the PR list came back full.
const { listBraids, viewItem } = (await load("../../dist/commands/braids.js")) as {
  listBraids: (root: string, gh: Gh) => string;
  viewItem: (root: string, id: string, links: boolean, gh: Gh) => string;
};

/** Two started items (0001/A and story 0002) whose PRs the list lacks. */
function twoStarted() {
  const w = world();
  for (const [id, branch] of [["0001/A", "braid/0001/A-first"], ["0002", "braid/0002-story"]] as const) {
    recordEvent(w.root, id, { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch });
  }
  w.hidden.add(5);
  w.hidden.add(6);
  resetGithubMemory();
  return w;
}

test("braid list and view make no head-branch lookup when the PR list isn't full", () => {
  const w = twoStarted();
  listBraids(w.root, w.opts.gh);
  viewItem(w.root, "0001/A", false, w.opts.gh);
  assert.deepEqual(w.headLists, []);
});

test("with a full list each started item is asked once, and a later command asks none", () => {
  const w = twoStarted();
  const gh = fullList(w.opts.gh);
  listBraids(w.root, gh);
  listBraids(w.root, gh);
  viewItem(w.root, "0001/A", false, gh);
  assert.deepEqual([...w.headLists].sort(), ["braid/0001/A-first", "braid/0002-story"]);
});

test("a miss is remembered across CLI runs for ten minutes", () => {
  const root = mkdtempSync(join(scratch, "runs-"));
  git(root, "init", "-q");
  mkdirSync(join(root, ".braid"));
  const dist = (name: string) => new URL(`../dist/${name}`, import.meta.url).href;
  const script = `
    const { setReadRun } = await import(${JSON.stringify(dist("braids/gitio.js"))});
    const { withAcceptedPrs } = await import(${JSON.stringify(dist("board/accepted-prs.js"))});
    setReadRun();
    let calls = 0;
    const life = new Map([["0001", { events: [{ kind: "started", at: "2026-11-27T10:00:00Z", thread: "t", branch: "braid/0001-x" }] }]]);
    const cacheMs = process.argv[2] === "decides" ? undefined : Number(process.argv[2]);
    withAcceptedPrs(process.argv[1], { status: { state: "ok" }, full: true, cacheMs, prs: new Map() }, life, () => (calls++, { status: 0, stdout: "[]", stderr: "" }));
    process.stdout.write(String(calls));`;
  const run = (cache = "30000") => {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script, root, cache], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  assert.equal(run(), "1");
  assert.equal(run(), "0", "the second run reads the miss from .braid");
  assert.equal(run("0"), "1", "--fresh asks again");
  assert.equal(run("decides"), "1", "a command that decides never reads the file");
  const file = join(root, ".braid", "head-lookups.json");
  writeFileSync(file, readFileSync(file, "utf8").replace(/"at":\d+/, `"at":${Date.now() - 11 * 60_000}`));
  assert.equal(run(), "1", "an old miss is asked again");
});

test("braid status remembers a missed lookup for the next run", () => {
  const w = twoStarted();
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  const dist = (name: string) => new URL(`../dist/${name}`, import.meta.url).href;
  const script = `
    const { setReadRun } = await import(${JSON.stringify(dist("braids/gitio.js"))});
    const { statusCommand } = await import(${JSON.stringify(dist("commands/coordinate.js"))});
    setReadRun();
    let lookups = 0;
    const filler = Array.from({ length: 500 }, (_, i) => ({ number: 2000 + i, url: "u", state: "MERGED", headRefName: "feature/" + i }));
    const gh = (_r, a) => {
      if (a[1] !== "list") return { status: 1, stdout: "", stderr: "no" };
      if (a.includes("--head")) lookups++;
      const rows = a.includes("--head") || a[a.indexOf("--state") + 1] === "open" ? [] : filler;
      return { status: 0, stdout: JSON.stringify(rows), stderr: "" };
    };
    const t3 = async () => ({ status: 1, stdout: "", stderr: "t3 is not running" });
    await statusCommand(process.argv[1], ["0001"], { gh, t3, githubCacheMs: 30_000 });
    process.stdout.write(String(lookups));`;
  const run = () => {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script, w.root], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  assert.equal(run(), "2", "both started items are asked");
  assert.equal(run(), "0", "the second run reads the misses from .braid");
});
