import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { beforeEach } from "node:test";
import { acceptCommand, git, load, ok, resetGithubMemory, scratch, statusCommand, world } from "./support/done-fixtures.ts";

const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, e: object) => unknown };

const { resetAcceptedPrs } = (await load("../../dist/board/accepted-prs.js")) as { resetAcceptedPrs: () => void };
const { editItem } = (await load("../../dist/commands/edit.js")) as { editItem: (root: string, args: readonly string[], gh: (r: string, a: readonly string[]) => object) => { stdout: string } };
beforeEach(() => resetAcceptedPrs());
const { cleanCommand } = (await load("../../dist/commands/clean.js")) as { cleanCommand: (root: string, args: readonly string[], src: object) => Promise<string> };

type Gh = (r: string, a: readonly string[]) => { status: number; stdout: string; stderr: string };
/** `gh` whose PR list comes back full (500 rows), so a PR can have left it (0187/G): the lookup by head branch runs only then. */
const fullList = (gh: Gh): Gh => (r, a) => {
  const out = gh(r, a);
  if (a[1] !== "list" || a.includes("--head") || a.includes("--search") || a[a.indexOf("--state") + 1] === "open") {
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
  // Not `--input-type=module`: the eval worker behind the progress line takes it too, and its `require` then fails.
  const script = `
    (async () => {
    const { setReadRun } = await import(${JSON.stringify(dist("braids/gitio.js"))});
    const { withAcceptedPrs } = await import(${JSON.stringify(dist("board/accepted-prs.js"))});
    setReadRun();
    let calls = 0;
    const life = new Map([["0001", { events: [{ kind: "started", at: "2026-11-27T10:00:00Z", thread: "t", branch: "braid/0001-x" }] }]]);
    const cacheMs = process.argv[2] === "decides" ? undefined : Number(process.argv[2]);
    withAcceptedPrs(process.argv[1], { status: { state: "ok" }, full: true, cacheMs, prs: new Map() }, life, () => (calls++, { status: 0, stdout: "[]", stderr: "" }));
    process.stdout.write(String(calls));
    })();`;
  const run = (cache = "30000") => {
    const r = spawnSync(process.execPath, ["--input-type=commonjs", "-e", script, root, cache], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  // Two calls a lookup: by the branch, then by its start.
  assert.equal(run(), "2");
  assert.equal(run(), "0", "the second run reads the miss from .braid");
  assert.equal(run("0"), "2", "--fresh asks again");
  assert.equal(run("decides"), "2", "a command that decides never reads the file");
  const file = join(root, ".braid", "head-lookups.json");
  writeFileSync(file, readFileSync(file, "utf8").replace(/"at":\d+/, `"at":${Date.now() - 11 * 60_000}`));
  assert.equal(run(), "2", "an old miss is asked again");
});

test("braid status remembers a missed lookup for the next run", () => {
  const w = twoStarted();
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  const dist = (name: string) => new URL(`../dist/${name}`, import.meta.url).href;
  // Not `--input-type=module`: the eval worker behind the progress line takes it too, and its `require` then fails.
  const script = `
    (async () => {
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
    process.stdout.write(String(lookups));
    })();`;
  const run = () => {
    const r = spawnSync(process.execPath, ["--input-type=commonjs", "-e", script, w.root], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  assert.equal(run(), "2", "both started items are asked");
  assert.equal(run(), "0", "the second run reads the misses from .braid");
});

// A braid with strands: an early PR from the braid branch into main (#4), then its strand's PR (#5), then its final PR (#9).
const MERGED = [
  { number: 4, url: "u/4", state: "MERGED", headRefName: "braid/0001-alpha", mergedAt: "2026-11-28T10:00:00Z" },
  { number: 5, url: "u/5", state: "MERGED", headRefName: "braid/0001/A-first", mergedAt: "2026-11-29T10:00:00Z" },
  { number: 9, url: "u/9", state: "MERGED", headRefName: "braid/0001-alpha", mergedAt: "2026-11-30T10:00:00Z" },
];

/** The world with all of `merged` gone from the full PR list, and `kept` as the head-branch hits of an earlier run. */
function left(merged: readonly number[], kept: readonly number[]) {
  const w = world();
  for (const [id, branch] of [["0001", "braid/0001-alpha"], ["0001/A", "braid/0001/A-first"]] as const) {
    recordEvent(w.root, id, { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch });
  }
  const hits = MERGED.filter((p) => kept.includes(p.number)).map((p) => {
    const id = p.number === 5 ? "0001/A" : "0001";
    const pr = { number: p.number, url: p.url, state: "merged", checks: "passing", branch: p.headRefName, mergedAt: p.mergedAt };
    return [`${id} ${p.headRefName}`, { at: Date.now() - 60 * 60_000, pr }];
  });
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  writeFileSync(join(w.root, ".braid", "head-lookups.json"), JSON.stringify(Object.fromEntries(hits)));
  const asked: string[] = [];
  const there = MERGED.filter((p) => merged.includes(p.number));
  const gh = fullList((_r, a) => {
    if (a[1] === "list") {
      const head = a.includes("--head") ? a[a.indexOf("--head") + 1] : undefined;
      if (head !== undefined) {
        asked.push(head);
      }
      return ok(head === undefined ? [] : there.filter((p) => p.headRefName === head));
    }
    if (a[1] === "view") {
      return ok(there.find((p) => p.number === Number(a[2])));
    }
    return ok("");
  });
  resetGithubMemory();
  return { w, gh, asked };
}
const accept = (p: ReturnType<typeof left>) => acceptCommand(p.w.root, ["0001", "--thread", "mcp:launch:abcdef0123"], { ...p.w.opts, gh: p.gh });

test("a kept early PR doesn't hide the final PR from accept", async () => {
  const p = left([4, 5, 9], [4]);
  assert.match(await accept(p), /0001 is Done: PR #9 is merged/);
});

test("a kept early PR doesn't hide the final PR from list", () => {
  const p = left([4, 5, 9], [4, 5]);
  assert.match(listBraids(p.w.root, p.gh), /^0001 +Done/m);
  assert.deepEqual(p.asked, ["braid/0001-alpha"]);
});

test("with only the early PR merged the braid stays Working, and accept names what is in the way", async () => {
  const p = left([4, 5], [4, 5]);
  assert.match(listBraids(p.w.root, p.gh), /^0001 +Working/m);
  await assert.rejects(accept(p), /PR #4 merged into main before its strands were all merged, so it doesn't make 0001 Done/);
});

test("accept names the strands still open next to an early PR", async () => {
  const p = left([4], [4]);
  await assert.rejects(accept(p), /PR #4 merged into main while strands were open \(0001\/A\)/);
});

test("a kept final PR makes the braid Done with no call", () => {
  const p = left([4, 5, 9], [9, 5]);
  assert.match(listBraids(p.w.root, p.gh), /^0001 +Done/m);
  assert.deepEqual(p.asked, []);
});

// 0228: the merged PR came from a branch with the item's id and another slug.
const Accepted = (await load("../../dist/board/accepted-prs.js")) as {
  withAcceptedPrs: (root: string, gh: object, life: object, run: Gh) => { prs: Map<string, { number: number }> };
  withAcceptedPrsAsync: (root: string, gh: object, life: object, run: Gh) => Promise<{ prs: Map<string, { number: number }> }>;
};
const startedAt = (branch: string, at = "2026-11-27T10:00:00Z") => ({ events: [{ kind: "started", at, thread: "t", branch }] });
const fullGh = () => ({ status: { state: "ok" }, full: true, prs: new Map() });

/** `gh` with one merged PR from `head`, unseen by the recorded branch's question; the search answers whatever the start, so the id decides. */
function otherSlug(head: string, fails = false) {
  const calls: string[] = [];
  const run: Gh = (_r, a) => {
    const search = a.includes("--search");
    calls.push(search ? "search" : "head");
    if (fails && !search) {
      return { status: 1, stdout: "", stderr: "HTTP 502" };
    }
    return ok(search ? [{ number: 7, url: "u/7", state: "MERGED", headRefName: head, mergedAt: "2026-11-28T10:00:00Z" }] : []);
  };
  return { run, calls };
}

function lookedUp(head: string, o: { at?: string; fails?: boolean } = {}) {
  const root = mkdtempSync(join(scratch, "slug-"));
  git(root, "init", "-q");
  mkdirSync(join(root, ".braid"));
  const life = new Map([["0021/B", startedAt("braid/0021/B-mine", o.at)]]);
  const f = otherSlug(head, o.fails);
  const ask = () => (resetAcceptedPrs(), Accepted.withAcceptedPrs(root, fullGh(), life, f.run).prs.get("0021/B")?.number);
  return { ask, calls: f.calls };
}

test("a merged PR from another slug of the item's branch is found, and stays from the kept answer", () => {
  const l = lookedUp("braid/0021/B-other");
  assert.equal(l.ask(), 7);
  assert.equal(l.ask(), 7);
  assert.deepEqual(l.calls, ["head", "search"]);
});

test("another item's PR, a merge before the last start and a failed first lookup find nothing", () => {
  for (const head of ["braid/0021/BA-other", "braid/00210-other"]) {
    assert.equal(lookedUp(head).ask(), undefined, head);
  }
  assert.equal(lookedUp("braid/0021/B-other", { at: "2026-11-29T10:00:00Z" }).ask(), undefined);
  const down = lookedUp("braid/0021/B-other", { fails: true });
  assert.equal(down.ask(), undefined);
  assert.deepEqual(down.calls, ["head"]);
});

test("the board's read and a batched read ask the second question too", async () => {
  const root = mkdtempSync(join(scratch, "batch-"));
  const one = new Map([["0021/B", startedAt("braid/0021/B-mine")]]);
  assert.equal((await Accepted.withAcceptedPrsAsync(root, fullGh(), one, otherSlug("braid/0021/B-other").run)).prs.get("0021/B")?.number, 7);

  resetAcceptedPrs();
  const many = new Map(Array.from({ length: 9 }, (_, i) => [`${31 + i}`.padStart(4, "0"), startedAt(`braid/00${31 + i}-mine`)] as const));
  const queries: (readonly string[])[] = [];
  const run: Gh = (_r, a) => {
    queries.push(a);
    const aliases = [...(a.at(-1) ?? "").matchAll(/(a\d+):(search|pullRequests)\(/g)];
    const searched = aliases[0]?.[2] === "search";
    const answers = Object.fromEntries(
      aliases.map(([, alias], i) => {
        const id = searched ? /head:braid\/(\d{4})-/.exec(a.find((x) => x.startsWith(`q${i}=`)) ?? "")?.[1] : undefined;
        return [alias, { nodes: id === undefined ? [] : [{ number: Number(id), url: "u", state: "MERGED", headRefName: `braid/${id}-other`, mergedAt: "2026-11-28T10:00:00Z" }] }];
      }),
    );
    return ok({ data: searched ? answers : { repository: answers } });
  };
  const found = Accepted.withAcceptedPrs(mkdtempSync(join(scratch, "batch-")), fullGh(), many, run).prs;
  assert.deepEqual([...found.keys()].sort(), [...many.keys()].sort());
  assert.equal(queries.length, 2);
});

test("braid clean keeps the item's own branch and worktree when its PR merged from another one", async () => {
  const w = world();
  // A squash merge of another branch that holds this one's commit and one more: the base has neither.
  git(w.worker, "checkout", "-q", "-b", "braid/0001/A-other", "origin/braid/0001/A-first");
  git(w.worker, "commit", "-q", "--allow-empty", "-m", "more");
  git(w.worker, "push", "-q", "origin", "braid/0001/A-other");
  git(w.root, "fetch", "-q", "origin");
  git(w.root, "worktree", "add", "-q", "-b", "braid/0001/A-first", join(scratch, "worktrees", "proj", "0001-A"), "origin/braid/0001/A-first");
  recordEvent(w.root, "0001/A", { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch: "braid/0001/A-first" });
  w.prs[0]!.branch = "braid/0001/A-other";
  w.prs[0]!.state = "MERGED";
  w.hidden.add(5);
  w.opts.gh = fullList(w.opts.gh);
  resetGithubMemory();
  const out = await cleanCommand(w.root, ["0001"], w.opts);
  assert.match(out, /skip 0001\/A: worktree .* and branch braid\/0001\/A-first \(PR #5 merged\): merged on GitHub, but its commits are not in/);
});
