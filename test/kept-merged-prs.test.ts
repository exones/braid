import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { git } from "./support/done-fixtures.ts";

// A merged PR braid already knows isn't asked for again by any command, also one that writes (these tests run as one does:
// not a read-only run). Anything else is asked again.

type Run = (root: string, args: readonly string[]) => { status: number; stdout: string; stderr: string };
type Github = { status: { state: "ok" }; full: boolean; cacheMs?: number; prs: Map<string, { number: number; state: string }> };
type Life = Map<string, { events: object[] }>;

const dist = (name: string): string => new URL(`../dist/${name}`, import.meta.url).href;
const { withAcceptedPrs, withAcceptedPrsAsync, resetAcceptedPrs } = (await import(dist("board/accepted-prs.js"))) as {
  withAcceptedPrs: (root: string, gh: Github, life: Life, run: Run) => Github;
  withAcceptedPrsAsync: (root: string, gh: Github, life: Life, run: Run) => Promise<Github>;
  resetAcceptedPrs: () => void;
};

const scratch = mkdtempSync(join(tmpdir(), "braid-kept-prs-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
beforeEach(() => resetAcceptedPrs());

function project(): string {
  const root = mkdtempSync(join(scratch, "p-"));
  git(root, "init", "-q");
  mkdirSync(join(root, ".braid"));
  return root;
}

const gh = (cacheMs?: number): Github => ({ status: { state: "ok" }, full: true, prs: new Map(), ...(cacheMs === undefined ? {} : { cacheMs }) });
const started = (at = "2026-11-27T10:00:00Z") => ({ kind: "started", at, thread: "t", branch: "braid/0002-story" });
const accepted = { kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: "https://x/pull/5", thread: "t" };
/** 0001 was accepted with PR #5; 0002 was started and has no PR number. */
const life = (at?: string): Life => new Map([["0001", { events: [accepted] }], ["0002", { events: [started(at)] }]]);

/** A `gh` that answers both lookups with these states and records each call. */
function fake(state: "MERGED" | "OPEN" | "CLOSED" | "none" | "down") {
  const calls: string[] = [];
  const pr = (number: number, headRefName: string) => ({ number, url: `u/${number}`, state, headRefName, mergedAt: state === "MERGED" ? "2026-12-01T00:00:00Z" : null });
  const run: Run = (_root, args) => {
    const asked = args.includes("--search") ? `search ${args[args.indexOf("--search") + 1]?.split(" ")[0]}` : `head ${args[args.indexOf("--head") + 1]}`;
    calls.push(args[1] === "view" ? `view ${args[2]}` : asked);
    if (state === "down") {
      return { status: 1, stdout: "", stderr: "rate limit" };
    }
    // `gh pr list --head … --state merged` has no open or closed rows.
    const out = args[1] === "view" ? pr(5, "braid/0001-first") : state === "MERGED" ? [pr(6, "braid/0002-story")] : [];
    return { status: 0, stdout: JSON.stringify(out), stderr: "" };
  };
  return { run, calls };
}

const stored = (root: string, file: string): Record<string, { number?: number; pr?: { number: number } | null }> =>
  JSON.parse(readFileSync(join(root, ".braid", file), "utf8")) as Record<string, { number?: number; pr?: { number: number } | null }>;

/** A later command: what this process learned is gone, the files stay. */
function ask(root: string, f: ReturnType<typeof fake>, record = life(), g = gh()): Github {
  resetAcceptedPrs();
  return withAcceptedPrs(root, g, record, f.run);
}

test("a writing command keeps the merged PRs it finds and no later one asks for them", () => {
  const root = project();
  const first = fake("MERGED");
  ask(root, first);
  assert.deepEqual(first.calls, ["view 5", "head braid/0002-story"]);
  assert.equal(stored(root, "accepted-prs.json")["5"]?.number, 5);
  assert.equal(stored(root, "head-lookups.json")["0002 braid/0002-story"]?.pr?.number, 6);
  const later = fake("down");
  const read = ask(root, later);
  assert.deepEqual(later.calls, []);
  assert.deepEqual([read.prs.get("0001")?.number, read.prs.get("0002")?.number], [5, 6]);
});

for (const state of ["OPEN", "CLOSED", "none", "down"] as const) {
  test(`a writing command asks again when the answer was ${state}`, () => {
    const root = project();
    ask(root, fake(state));
    const later = fake(state);
    const read = ask(root, later);
    // A second question by the branch's start follows only an answered miss.
    assert.deepEqual(later.calls, ["view 5", "head braid/0002-story", ...(state === "down" ? [] : ["search head:braid/0002-"])]);
    assert.equal(read.prs.size, 0);
  });
}

test("a writing command asks again about a miss that a read command kept", () => {
  const root = project();
  ask(root, fake("none"), life(), gh(30_000));
  assert.equal(stored(root, "head-lookups.json")["0002 braid/0002-story"]?.pr, null);
  const reader = fake("MERGED");
  ask(root, reader, life(), gh(30_000));
  assert.deepEqual(reader.calls, ["view 5"], "a read command takes the miss");
  const writer = fake("MERGED");
  assert.equal(ask(root, writer).prs.get("0002")?.number, 6);
  assert.deepEqual(writer.calls, ["head braid/0002-story"]);
});

test("a kept PR that merged before the item was last started is asked again", () => {
  const root = project();
  ask(root, fake("MERGED"));
  const later = fake("down");
  const read = ask(root, later, life("2026-12-02T00:00:00Z"));
  assert.deepEqual(later.calls, ["head braid/0002-story"]);
  assert.equal(read.prs.has("0002"), false);
});

test("a PR of the item in the list comes before the kept one", () => {
  const root = project();
  ask(root, fake("MERGED"));
  const list = gh();
  list.prs.set("0002", { number: 9, state: "open" });
  assert.equal(ask(root, fake("down"), life(), list).prs.get("0002")?.number, 9);
});

test("a damaged file only means asking again", () => {
  const root = project();
  writeFileSync(join(root, ".braid", "accepted-prs.json"), "{not json");
  writeFileSync(join(root, ".braid", "head-lookups.json"), JSON.stringify({ "0002 braid/0002-story": { at: "x", pr: 6 } }));
  const f = fake("MERGED");
  ask(root, f);
  assert.equal(f.calls.length, 2);
  assert.equal(stored(root, "accepted-prs.json")["5"]?.number, 5);
});

test("what another command wrote meanwhile stays: other PRs, and a found PR against this one's miss", () => {
  const root = project();
  const theirs = { number: 6, url: "u/6", state: "merged", branch: "braid/0002-story", mergedAt: "2026-12-01T00:00:00Z" };
  const none = fake("none");
  const run: Run = (r, args) => {
    if (args[1] !== "view") {
      writeFileSync(join(root, ".braid", "head-lookups.json"), JSON.stringify({ "0002 braid/0002-story": { at: 1, pr: theirs } }));
    }
    return none.run(r, args);
  };
  withAcceptedPrs(root, gh(30_000), life(), run);
  assert.equal(stored(root, "head-lookups.json")["0002 braid/0002-story"]?.pr?.number, 6);

  writeFileSync(join(root, ".braid", "accepted-prs.json"), JSON.stringify({ "7": { ...theirs, number: 7 } }));
  ask(root, fake("MERGED"));
  assert.deepEqual(Object.keys(stored(root, "accepted-prs.json")).sort(), ["5", "7"]);
});

test("a lock that can't be had changes no answer, and the next command writes", () => {
  const root = project();
  const locks = ["accepted-prs.json.lock", "head-lookups.json.lock"].map((name) => join(root, ".braid", name));
  locks.forEach((lock) => writeFileSync(lock, "another process"));
  assert.equal(ask(root, fake("MERGED")).prs.size, 2);
  assert.equal(existsSync(join(root, ".braid", "accepted-prs.json")), false);
  locks.forEach((lock) => rmSync(lock));
  const later = fake("MERGED");
  ask(root, later);
  assert.equal(later.calls.length, 2);
  assert.equal(stored(root, "accepted-prs.json")["5"]?.number, 5);
});

test("an older PR found by one process doesn't replace a newer one another wrote meanwhile", () => {
  const root = project();
  const newer = { number: 9, url: "u/9", state: "merged", branch: "braid/0002-story", mergedAt: "2026-12-02T00:00:00Z" };
  const older = fake("MERGED");
  withAcceptedPrs(root, gh(), life(), (r, args) => {
    if (args[1] !== "view") {
      writeFileSync(join(root, ".braid", "head-lookups.json"), JSON.stringify({ "0002 braid/0002-story": { at: 1, pr: newer } }));
    }
    return older.run(r, args);
  });
  assert.equal(stored(root, "head-lookups.json")["0002 braid/0002-story"]?.pr?.number, 9);
});

test("a kept PR of another branch or another repository is asked again", () => {
  const root = project();
  const pr = (branch: string, url: string) => ({ at: 1, pr: { number: 3, url, state: "merged", branch, mergedAt: "2026-12-01T00:00:00Z" } });
  const list = (): Github => {
    const g = gh();
    g.prs.set("0009", { number: 1, state: "merged", url: "https://github.com/o/r/pull/1" } as { number: number; state: string });
    return g;
  };
  for (const entry of [pr("braid/0003-other", "https://github.com/o/r/pull/3"), pr("braid/0002-story", "https://github.com/o/else/pull/3")]) {
    writeFileSync(join(root, ".braid", "head-lookups.json"), JSON.stringify({ "0002 braid/0002-story": entry }));
    const f = fake("down");
    assert.equal(ask(root, f, life(), list()).prs.has("0002"), false);
    assert.deepEqual(f.calls, ["view 5", "head braid/0002-story"]);
  }
});

test("the board's read keeps and uses them too", async () => {
  const root = project();
  await withAcceptedPrsAsync(root, gh(), life(), fake("MERGED").run);
  resetAcceptedPrs();
  const later = fake("down");
  const read = await withAcceptedPrsAsync(root, gh(), life(), later.run);
  assert.deepEqual(later.calls, []);
  assert.equal(read.prs.size, 2);
});
