// 0088/H: the whole-project `braid clean` prunes a finished braid's run artifacts in `~/.braid/artifacts/<repo>/`. Only an entry of a braid that
// reads Done or Dropped and whose folder's last commit is past the days goes; every file a text under `braids/` cites stays, with its folders;
// a dry run removes nothing. A scratch home and scratch repositories; nothing here is the real ~/.braid.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, repo, scratch, src } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const A: any = await load("../../dist/braids/artifacts.js");
const S: any = await load("../../dist/braids/sizes.js");
const R: any = await load("../../dist/braids/leftover-record.js");

const { dropCommand }: any = await load("../../dist/commands/moves.js");

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-22T12:00:00Z");

/** A scratch `~/.braid` with `artifacts/<repo>/` holding `files` (relative paths). */
function home(repo: string, files: readonly string[]): string {
  const h = mkdtempSync(join(scratch, "home-"));
  for (const f of files) {
    const p = join(h, "artifacts", repo, ...f.split("/"));
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, "x".repeat(100));
  }
  return h;
}

/** A folder with `braids/` texts; `cites` go into a log of braid 0005. */
function project(cites = ""): string {
  const root = mkdtempSync(join(scratch, "proj-"));
  mkdirSync(join(root, "braids", "0005-old"), { recursive: true });
  writeFileSync(join(root, "braids", "0005-old", "log-1.md"), `Measured: see ${cites}\n`);
  return root;
}

const braid = (number: string, status: string) => ({ number, folder: `braids/${number}-x`, brief: { status } });
const run = (root: string, h: string, opts: object = {}) =>
  A.pruneArtifacts(root, { home: h, repo: "proj", braids: [{ ...braid("0005", "Done"), folder: "braids/0005-old" }, braid("0006", "Working"), braid("0007", "Dropped")], yes: true, now: NOW, since: () => NOW - 30 * DAY, keep: () => 14, ...opts });
const at = (h: string, rel: string) => join(h, "artifacts", "proj", ...rel.split("/"));

test("a finished braid's entries past the days go, a running braid's and an unknown number's stay", () => {
  const h = home("proj", ["0005/a.png", "0005-notes.txt", "0006/b.png", "0007/c/d.log", "0099/e.txt", "misc.txt"]);
  const r = run(project(), h);
  assert.equal(existsSync(at(h, "0005")), false);
  assert.equal(existsSync(at(h, "0005-notes.txt")), false);
  assert.equal(existsSync(at(h, "0007")), false, "a Dropped braid's go too");
  assert.equal(existsSync(at(h, "0006/b.png")), true, "a braid still going keeps its artifacts");
  assert.equal(existsSync(at(h, "0099/e.txt")), true, "a number the project has no braid of is kept");
  assert.equal(existsSync(at(h, "misc.txt")), true, "a name with no braid number is kept");
  assert.equal(r.removed, 3);
});

test("a braid finished lately keeps its artifacts", () => {
  const h = home("proj", ["0005/a.png"]);
  run(project(), h, { since: () => NOW - 3 * DAY });
  assert.equal(existsSync(at(h, "0005/a.png")), true);
});

test("when git can't tell the folder's age, the artifacts stay", () => {
  const h = home("proj", ["0005/a.png"]);
  run(project(), h, { since: () => null });
  assert.equal(existsSync(at(h, "0005/a.png")), true);
});

test("a cited file stays with its folders, and a cited folder keeps all it holds; the rest goes", () => {
  const h = home("proj", ["0005/keep/shot.png", "0005/drop.png", "0005/run/a.log", "0005/run/sub/b.log", "0007/dir/x.txt"]);
  const r = run(project("`~/.braid/artifacts/proj/0005/keep/shot.png`, and the run in ~\\.braid\\artifacts\\proj\\0005\\run\\. Also artifacts/proj/0007/dir/x.txt."), h);
  assert.equal(existsSync(at(h, "0005/keep/shot.png")), true);
  assert.equal(existsSync(at(h, "0005/run/a.log")), true);
  assert.equal(existsSync(at(h, "0005/run/sub/b.log")), true);
  assert.equal(existsSync(at(h, "0005/drop.png")), false);
  assert.equal(existsSync(at(h, "0007/dir/x.txt")), true, "an entry whose every file is cited is kept whole");
  assert.match(r.lines.join("\n"), /removed artifacts .*0005.*; kept 3 cited files/);
  assert.match(r.lines.join("\n"), /keep artifacts .*0007.*: every file in it is cited/);
});

test("a dry run names what would go and removes nothing", () => {
  const h = home("proj", ["0005/a.png"]);
  const r = run(project(), h, { yes: false });
  assert.equal(existsSync(at(h, "0005/a.png")), true);
  assert.match(r.lines[0] ?? "", /^would remove artifacts .*0005 \(0005 Done, finished 30 days ago, 100 B to free\)/);
});

test("a citation cut at a space or a wildcard, and a bare file name in the braid's own texts, keep the files they may mean", () => {
  const h = home("proj", ["0005/my shot.png", "0005/run-1.log", "0005/x/gate-3.log", "0005/3.log", "0005/other.txt"]);
  run(project("artifacts/proj/0005/my shot.png and artifacts/proj/0005/run-*.log; the gate is in gate-3.log"), h);
  assert.deepEqual(["my shot.png", "run-1.log", "x/gate-3.log", "3.log", "other.txt"].map((f) => existsSync(at(h, `0005/${f}`))), [true, true, true, false, false]);
});

test("an entry with a git worktree in it is kept; a linked folder is removed as a link, what it points at stays", () => {
  const h = home("proj", ["0005/tree/.git", "0005/tree/work.txt", "0007/a.txt"]);
  const outside = mkdtempSync(join(scratch, "outside-"));
  writeFileSync(join(outside, "precious.txt"), "x");
  writeFileSync(join(outside, "cited.txt"), "x");
  symlinkSync(outside, at(h, "0007-link"), "junction");
  symlinkSync(outside, at(h, "0007/inner"), "junction");
  const r = run(project("cited.txt"), h, { braids: [{ ...braid("0005", "Done"), folder: "braids/0005-old" }, { ...braid("0007", "Done"), folder: "braids/0005-old" }] });
  assert.equal(existsSync(at(h, "0005/tree/work.txt")), true);
  assert.match(r.lines.join("\n"), /keep artifacts .*0005 .*it holds a git worktree/);
  assert.equal(existsSync(at(h, "0007")), false);
  assert.equal(existsSync(at(h, "0007-link")), false);
  assert.equal(existsSync(join(outside, "precious.txt")), true);
});

test("finished since: the record's newest event counts over an old folder commit, and a checkout that differs from origin/main tells nothing", async () => {
  const r = repo(false);
  const b = { number: "0002", folder: "braids/0002-story" };
  const since = () => A.finishedSince("main")(r.root, b);
  const committed = since();
  assert.ok(committed !== null);
  const before = Date.now();
  await new Promise((done) => setTimeout(done, 1100));
  await dropCommand(r.root, ["0002", "--why", "not needed", "--force"], src());
  assert.ok(since() > committed && since() >= before, "a Drop commits nothing to the folder, but counts from its event");
  writeFileSync(join(r.root, "braids", "0002-story", "report.md"), "newer here");
  git(r.root, "add", "-A");
  assert.equal(since(), null);
});

test("BRAID.md artifacts-keep: absent is 14 days, a longer number keeps longer, never and an unreadable value prune nothing", () => {
  const r = repo(false);
  const put = (line: string) => writeFileSync(join(r.root, "BRAID.md"), `---\nmain: main\n${line}---\n`);
  const pruned = (line: string) => {
    put(line);
    const h = home("proj", ["0005/a.png"]);
    const out = run(project(), h, { keep: () => A.artifactsKeep(r.root, "main") });
    return [!existsSync(at(h, "0005/a.png")), out.lines.join("\n")];
  };
  assert.equal(pruned("")[0], true);
  assert.equal(pruned("artifacts-keep: 29 days\n")[0], true);
  assert.equal(pruned("artifacts-keep: 31 days\n")[0], false);
  assert.deepEqual(pruned("artifacts-keep: never\n"), [false, ""]);
  for (const bad of ["soon", "", "0 days", "30"]) {
    const [gone, line] = pruned(`artifacts-keep: ${bad}\n`);
    assert.equal(gone, false, bad);
    assert.match(line as string, /^keep artifacts .*artifacts-keep: ".*" is not a number of days \(30 days\) or never, so nothing is pruned$/);
  }
  // Merged on origin/main, not yet in this checkout: it holds here too.
  put("artifacts-keep: never\n");
  git(r.root, "commit", "-q", "-am", "keep");
  git(r.root, "push", "-q", "origin", "main");
  assert.equal(pruned("")[0], false);
});

test("the size cache measures the stalest first within its budget, and keeps the rest's older size", () => {
  const h = mkdtempSync(join(scratch, "sizes-"));
  const dirs = ["a", "b", "c"].map((n) => {
    const d = join(h, n);
    mkdirSync(d);
    return d;
  });
  let t = 0;
  const walked: string[] = [];
  const walk = (p: string) => {
    walked.push(p);
    t += 10;
    return 7;
  };
  const asks = dirs.map((path) => ({ path, maxAgeMs: 100 }));
  const first = S.measure(asks, { home: h, budgetMs: 15, now: () => t, walk });
  assert.equal(walked.length, 2, "the budget stops new walks; one started finishes");
  assert.equal(first.size, 2);
  const second = S.measure(asks, { home: h, budgetMs: 5, now: () => t, walk });
  assert.equal(walked.at(-1), dirs[2], "the one never measured goes first");
  assert.equal(second.size, 3, "fresh sizes come from the cache");
  assert.equal(walked.length, 3);
});

test("the whole-project clean with ~/.braid prunes old artifacts of a Done braid and records what it kept", async () => {
  const r = repo(false);
  // 0002 is Done, set by a commit 30 days old: its artifacts go.
  const brief = join(r.root, "braids", "0002-story", "brief.md");
  writeFileSync(brief, "---\nid: '0002'\ntitle: \"T 0002\"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  git(r.root, "add", "-A");
  const old = new Date(Date.now() - 30 * DAY).toISOString();
  const { spawnSync } = await import("node:child_process");
  spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "done"], { cwd: r.root, env: { ...process.env, GIT_COMMITTER_DATE: old, GIT_AUTHOR_DATE: old } });
  git(r.root, "push", "-q", "origin", "main");
  const repoName = "proj";
  const h = home(repoName, ["0002/shot.png"]);
  let got: any = null;
  const dry = await cleanCommand(r.root, [], { ...src(), home: h, report: (x: unknown) => (got = x) } as object, r.env);
  assert.match(dry, /would remove artifacts .*0002/);
  assert.match(dry, /^artifacts: 1 would be removed .*0 kept$/m);
  assert.equal(existsSync(at(h, "0002/shot.png")), true, "a dry run removes nothing");
  assert.notEqual(got, null, "the dry run hands its report to the caller");
  assert.equal(R.readLeftovers(r.root), null, "a dry run writes no record");
  const md = readFileSync(join(r.root, "BRAID.md"), "utf8");
  writeFileSync(join(r.root, "BRAID.md"), md.replace("---\n", "---\nartifacts-keep: never\n"));
  assert.doesNotMatch(await cleanCommand(r.root, ["--yes"], { ...src(), home: h } as object, r.env), /artifacts/);
  assert.equal(existsSync(at(h, "0002/shot.png")), true, "never holds with --yes, which the board's sweep runs");
  writeFileSync(join(r.root, "BRAID.md"), md);
  const done = await cleanCommand(r.root, ["--yes"], { ...src(), home: h } as object, r.env);
  assert.match(done, /^artifacts: 1 removed/m);
  assert.equal(existsSync(at(h, "0002/shot.png")), false);
  const rec = R.readLeftovers(r.root);
  assert.ok(rec !== null, "--yes records what it kept");
  assert.ok(Array.isArray(rec.folders) && rec.storage !== undefined);
});
