// 0088/H: the whole-project `braid clean` prunes a finished braid's run artifacts in `~/.braid/artifacts/<repo>/`. These files can't be got back and
// the board's sweep runs it unattended, so each rule that keeps one has a test: cited on any branch, the braid or a strand still going, finished or
// written lately, a git repository inside, a folder another project may use, and anything that can't be read. Scratch homes and repositories only.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { configureRepo } from "./support/git-setup.ts";
import { cleanCommand, git, load, repo, scratch, src } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const A: any = await load("../../dist/braids/artifacts.js");
const C: any = await load("../../dist/braids/citations.js");
const O: any = await load("../../dist/braids/artifact-owner.js");
const P: any = await load("../../dist/braids/pruned-record.js");
const S: any = await load("../../dist/braids/sizes.js");
const R: any = await load("../../dist/braids/leftover-record.js");

const { dropCommand }: any = await load("../../dist/commands/moves.js");

const DAY = 86_400_000;
/** The scratch files are written now, so the prune looks from 60 days on. */
const NOW = Date.now() + 60 * DAY;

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

/** A repository with `braids/` texts; `cites` go into a log of braid 0005. */
function project(cites = ""): string {
  const root = mkdtempSync(join(scratch, "proj-"));
  git(root, "init", "-q", "-b", "main");
  configureRepo(root, { user: ["Test", "test@example.com"] });
  mkdirSync(join(root, "braids", "0005-old"), { recursive: true });
  writeFileSync(join(root, "braids", "0005-old", "log-1.md"), `Measured: see ${cites}\n`);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "x");
  return root;
}

/** Commits `text` as `path` on a new branch `ref`, and goes back to `main`. */
function onBranch(root: string, ref: string, path: string, text: string): void {
  git(root, "checkout", "-q", "-b", ref);
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), text);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "cite");
  git(root, "checkout", "-q", "main");
}

const braid = (number: string, status: string) => ({ number, folder: `braids/${number}-x`, brief: { status }, strands: [] as object[] });
const run = (root: string, h: string, opts: object = {}) =>
  A.pruneArtifacts(root, { home: h, repo: "proj", braids: [{ ...braid("0005", "Done"), folder: "braids/0005-old" }, braid("0006", "Working"), braid("0007", "Dropped")], yes: true, now: NOW, since: () => NOW - 30 * DAY, keep: () => 14,
    owner: () => ({ state: "mine" }), fetch: () => null, cited: (numbers: Set<string>) => C.citations(root, "proj", numbers), record: () => undefined, ...opts });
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
  const r = run(project(), h, { since: (_: string, b: any) => (b.number === "0005" ? { why: "its folder here differs from origin/main" } : NOW - 30 * DAY) });
  assert.equal(existsSync(at(h, "0005/a.png")), true);
  assert.deepEqual(r.lines, ["keep artifacts of 0005 (Done): its folder here differs from origin/main"]);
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
  assert.match(r.lines.join("\n"), /keep artifacts .*0007.*: every file in it is cited$/m);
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
  assert.match(r.lines.join("\n"), /keep artifacts .*0005 .*it holds a git repository or worktree/);
  assert.equal(existsSync(at(h, "0007")), false);
  assert.equal(existsSync(at(h, "0007-link")), false);
  assert.equal(existsSync(join(outside, "precious.txt")), true);
});

test("finished since: the record's newest event counts over an old folder commit, and a checkout that differs from origin/main tells nothing", async () => {
  const r = repo(false);
  const b = { number: "0002", folder: "braids/0002-story" };
  const since = () => A.finishedSince("main")(r.root, b);
  const committed = since();
  assert.equal(typeof committed, "number");
  const before = Date.now();
  await new Promise((done) => setTimeout(done, 1100));
  await dropCommand(r.root, ["0002", "--why", "not needed", "--force"], src());
  assert.ok(since() > committed && since() >= before, "a Drop commits nothing to the folder, but counts from its event");
  writeFileSync(join(r.root, "braids", "0002-story", "report.md"), "newer here");
  git(r.root, "add", "-A");
  assert.match(since().why, /differs from origin\/main/);
  git(r.root, "reset", "-q", "--hard");
  assert.ok(since() >= before);
  // One lifecycle file that can't be read: its event may be the newest.
  const wt = mkdtempSync(join(scratch, "record-"));
  git(r.root, "worktree", "add", "-q", "--detach", wt, "braid-records");
  writeFileSync(join(wt, "lifecycle", "0002.json"), "{");
  git(wt, "commit", "-q", "-am", "broken");
  git(r.root, "update-ref", "refs/heads/braid-records", git(wt, "rev-parse", "HEAD").trim());
  git(r.root, "update-ref", "refs/remotes/origin/braid-records", git(wt, "rev-parse", "HEAD").trim());
  assert.match(since().why, /braid-records can't be read/);
});

test("finished since: an event that is only on the earlier braid-requests counts", async () => {
  const r = repo(false);
  const b = { number: "0002", folder: "braids/0002-story" };
  const since = () => A.finishedSince("main")(r.root, b);
  const committed = since();
  const before = Date.now();
  await new Promise((done) => setTimeout(done, 1100));
  await dropCommand(r.root, ["0002", "--why", "not needed", "--force"], src());
  git(r.root, "update-ref", "refs/heads/braid-requests", git(r.root, "rev-parse", "braid-records").trim());
  git(r.root, "update-ref", "-d", "refs/heads/braid-records");
  git(r.root, "update-ref", "-d", "refs/remotes/origin/braid-records");
  assert.ok(since() > committed && since() >= before, String(since().why ?? since()));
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
  const clean = (args: string[], extra: object = {}): Promise<string> => (cleanCommand as any)(r.root, args, { ...src(), home: h, ...extra }, r.env, () => new Date(NOW));
  const there = () => existsSync(at(h, "0002/shot.png"));
  let got: any = null;
  // No record says the folder is this project's alone: a dry run shows the list, `--yes` (which the board's sweep runs) removes nothing.
  const unclaimed = await clean([]);
  assert.match(unclaimed, /^not removed, but would be: artifacts .*0002/m);
  assert.match(unclaimed, /^artifacts: nothing would be removed \(no record says .*braid clean --own-artifacts writes it\); without that, 1 \(100 B\) would be, 0 kept$/m);
  assert.match(await clean(["--yes"]), /^keep artifacts .*no record says/m);
  assert.equal(there(), true);
  const dry = await clean(["--own-artifacts"], { report: (x: unknown) => (got = x) });
  assert.match(dry, /^recorded: .* is this project's alone$/m);
  assert.match(dry, /would remove artifacts .*0002/);
  assert.match(dry, /^artifacts: 1 would be removed .*0 kept$/m);
  assert.equal(there(), true, "a dry run removes nothing");
  assert.notEqual(got, null, "the dry run hands its report to the caller");
  await assert.rejects(clean(["2", "--own-artifacts"]), /usage: braid clean/);
  const md = readFileSync(join(r.root, "BRAID.md"), "utf8");
  writeFileSync(join(r.root, "BRAID.md"), md.replace("---\n", "---\nartifacts-keep: never\n"));
  assert.doesNotMatch(await clean(["--yes"]), /artifacts/);
  assert.equal(there(), true, "never holds with --yes, which the board's sweep runs");
  const never = await clean([]);
  assert.match(never, /^not removed, but would be: artifacts .*0002/m, "a dry run under never lists what the 14 days would remove");
  assert.match(never, /^artifacts: nothing would be removed \(BRAID\.md artifacts-keep: never\); without that, 1 /m);
  writeFileSync(join(r.root, "BRAID.md"), md);
  const said: string[] = [];
  await clean([], { progress: (l: string) => said.push(l) });
  assert.ok(said.some((l) => /^checking old run artifacts in /.test(l)), "the step is named before it starts");
  // Origin can't be fetched: a branch there may cite the file.
  const url = git(r.root, "remote", "get-url", "origin");
  git(r.root, "remote", "set-url", "origin", join(r.root, "gone"));
  assert.match(await clean(["--yes"]), /^keep artifacts .*origin's branches can't be fetched/m);
  assert.equal(there(), true);
  git(r.root, "remote", "set-url", "origin", url);
  assert.deepEqual(P.readPruned(r.root), [], "nothing deleted, nothing recorded");
  const done = await clean(["--yes"]);
  assert.match(done, /^artifacts: 1 removed \(100 B\), 0 kept$/m);
  assert.equal(there(), false);
  assert.deepEqual(P.readPruned(r.root), [{ name: "0002", item: "0002", bytes: 100, at: new Date(NOW).toISOString(), kept: 0 }]);
  const rec = R.readLeftovers(r.root);
  assert.ok(rec !== null, "--yes records what it kept");
  assert.ok(Array.isArray(rec.folders) && rec.storage !== undefined);
});

test("a file cited on another branch stays: an open braid's branch, origin/main ahead of this checkout, a plan on a pm/ branch, the record", () => {
  const files = ["0005/open.png", "0005/ahead.png", "0005/plan.png", "0005/asked.png", "0005/own.png", "0005/none.png"];
  const h = home("proj", files);
  const root = project();
  onBranch(root, "braid/0006-open", "braids/0006-open/report.md", "see artifacts/proj/0005/open.png");
  onBranch(root, "ahead", "braids/0008-new/report.md", "see artifacts/proj/0005/ahead.png");
  git(root, "update-ref", "refs/remotes/origin/main", "ahead");
  git(root, "branch", "-q", "-D", "ahead");
  onBranch(root, "pm/goal", "braids/plan.md", "see artifacts/proj/0005/plan.png");
  onBranch(root, "braid-records", "requests/q-abcd.json", JSON.stringify({ context: "~\\.braid\\artifacts\\proj\\0005\\asked.png" }));
  onBranch(root, "follow-up", "braids/0005-old/report.md", "the shot is own.png");
  run(root, h);
  assert.deepEqual(files.map((f) => existsSync(at(h, f))), [true, true, true, true, true, false]);
});

/** A hand-off or checkpoint of braid `number` on `braid-records`, the only text there. */
function handoff(number: string, name: string, text: string): string {
  const root = project();
  onBranch(root, "braid-records", `handoffs/${number}/${name}.md`, text);
  return root;
}

test("a finished braid's old file that only a hand-off on braid-records cites by path stays", () => {
  const h = home("proj", ["0005/handed.png", "0005/none.png"]);
  run(handoff("0005", "2026-12-24T000000Z-limit", "see artifacts/proj/0005/handed.png"), h);
  assert.deepEqual(["handed.png", "none.png"].map((f) => existsSync(at(h, `0005/${f}`))), [true, false]);
});

test("a file that only a text on the earlier braid-requests cites stays, with or without a braid-records beside it", () => {
  for (const beside of [false, true]) {
    const h = home("proj", ["0005/handed.png", "0005/none.png"]);
    const root = project();
    onBranch(root, "braid-requests", "handoffs/0005/2026-12-24T000000Z-limit.md", "see artifacts/proj/0005/handed.png");
    if (beside) {
      onBranch(root, "braid-records", "handoffs/0005/2026-12-25T000000Z-limit.md", "nothing cited here");
    }
    run(root, h);
    assert.deepEqual(["handed.png", "none.png"].map((f) => existsSync(at(h, `0005/${f}`))), [true, false], `braid-records beside: ${beside}`);
  }
});

test("a finished braid's old file that only its own hand-off or checkpoint names, without a path, stays", () => {
  for (const name of ["2026-12-24T000000Z-limit", "2026-12-24T000000Z-checkpoint"]) {
    const h = home("proj", ["0005/gate.log", "0005/none.png"]);
    run(handoff("0005", name, "the failure is in gate.log"), h);
    assert.deepEqual(["gate.log", "none.png"].map((f) => existsSync(at(h, `0005/${f}`))), [true, false], name);
  }
});

test("another braid's hand-off that names a file without a path keeps nothing of this braid", () => {
  const h = home("proj", ["0005/gate.log"]);
  run(handoff("0006", "2026-12-24T000000Z-limit", "the failure is in gate.log"), h);
  assert.equal(existsSync(at(h, "0005/gate.log")), false);
});

test("a citation with anything after the path keeps the file, and the folder; a sibling file goes", () => {
  const cited = ["gate.log", "a.png", "b.png", "c.png", "d.png", "e.png", "shots/x.png", "clips/y/z.mp4"].map((f) => `0005/${f}`);
  const gone = ["0005/other.log", "0005/shotsb/x.png", "0005/sho/x.png"];
  const h = home("proj", [...cited, ...gone]);
  const p = "artifacts/proj/0005";
  const root = project();
  // In another braid's text on a branch, where no bare name helps.
  onBranch(root, "braid/0006-open", "braids/0006-open/log.md", `${p}/gate.log:12 ${p}/a.png#top \u201c${p}/b.png\u201d _${p}/c.png_ ${p}/d.png\u2014the failing one ${p}/e.png\u2026 ${p}/shots:3 ${p}/clips/y\u2014all\n`);
  run(root, h);
  assert.deepEqual([...cited, ...gone].map((f) => existsSync(at(h, f))), [...cited.map(() => true), ...gone.map(() => false)]);
});

test("a folder the braid's own text names keeps what it holds; the entry's own name and another word don't", () => {
  const h = home("proj", ["0005/shots/a.png", "0005/run/b.log", "0005/c.txt"]);
  run(project("0005/ holds it all; screenshots in `shots/`, made by the run"), h);
  assert.deepEqual(["shots/a.png", "run/b.log", "c.txt"].map((f) => existsSync(at(h, `0005/${f}`))), [true, false, false]);
});

test("only what was listed goes: a file written or changed while the entry was judged stays, and empty folders go", () => {
  const h = home("proj", ["0005/old/a.txt", "0005/b.txt", "0007/c.txt", "0007/deep/d.txt"]);
  const since = at(h, "0005/new/late.txt");
  // `record` runs after the listing and just before the deletion.
  const record = (p: any) => {
    if (p.name === "0005" && p.failed === undefined) {
      mkdirSync(join(since, ".."));
      writeFileSync(since, "late");
      utimesSync(at(h, "0005/b.txt"), new Date(), new Date(Date.now() + DAY));
    }
  };
  const r = run(project(), h, { record });
  assert.deepEqual([existsSync(since), existsSync(at(h, "0005/b.txt")), existsSync(at(h, "0005/old"))], [true, true, false]);
  assert.match(r.lines.join("\n"), /^keep artifacts .*0005 .*: a file was written in it meanwhile and stays$/m);
  assert.equal(existsSync(at(h, "0007")), false, "an entry with nothing left goes with its folders");
});

test("a text that can't be read prunes nothing in the run, on a branch or in this checkout", () => {
  const h = home("proj", ["0005/a.png", "0007/b.png"]);
  const root = project();
  onBranch(root, "braid/0006-open", "braids/0006-open/report.md", "see artifacts/proj/0005/a.png");
  const blob = git(root, "rev-parse", "braid/0006-open:braids/0006-open/report.md");
  const object = join(root, ".git", "objects", blob.slice(0, 2), blob.slice(2));
  chmodSync(object, 0o600);
  rmSync(object);
  const branch = run(root, h);
  assert.match(branch.lines.at(-1), /^keep artifacts .*the texts that may cite the files can't all be read: .*so nothing is pruned$/);
  // The text is there but broken, so it is listed and then fails.
  const torn = project();
  onBranch(torn, "braid/0006-open", "braids/0006-open/report.md", Array.from({ length: 4000 }, (_, i) => (i * 7919 % 100_003).toString(36)).join(" "));
  const id = git(torn, "rev-parse", "braid/0006-open:braids/0006-open/report.md");
  const loose = join(torn, ".git", "objects", id.slice(0, 2), id.slice(2));
  chmodSync(loose, 0o600);
  writeFileSync(loose, readFileSync(loose).subarray(0, 4000));
  assert.match(run(torn, h).lines.at(-1), /the branches' texts can't be read \(git cat-file failed\)/);
  const here = project();
  // A link to nowhere can't be read on any system, whoever runs the test.
  symlinkSync(join(here, "nowhere"), join(here, "braids", "0005-old", "gone"), "junction");
  assert.match(run(here, h).lines.at(-1), /braids\/0005-old\/gone can't be read/);
  assert.match(run(mkdtempSync(join(scratch, "nogit-")), h).lines.at(-1), /the branches' texts can't be listed/);
  assert.equal(existsSync(at(h, "0005/a.png")) && existsSync(at(h, "0007/b.png")), true);
});

test("a git call that runs out of time prunes nothing in the run, whichever reader made it", () => {
  const h = home("proj", ["0005/a.png", "0007/b.png"]);
  // 0007 is told at once; 0005 asks git, which has no time: neither goes.
  const root = project();
  const since = (r: string, b: any) => (b.number === "0007" ? NOW - 30 * DAY : A.finishedSince("main")(r, b));
  const cited = () => ({ paths: [], words: new Map() });
  const slow = run(root, h, { gitMs: 1, since, cited });
  assert.match(slow.lines.at(-1), /^keep artifacts .*: git \S+ ran out of time, so nothing is pruned$/);
  assert.equal(slow.removed, 0);
  assert.match(run(root, h, { gitMs: 1 }).lines.at(-1), /git \S+ ran out of time, so nothing is pruned$/);
  assert.equal(existsSync(at(h, "0005/a.png")) && existsSync(at(h, "0007/b.png")), true);
});

test("an entry stays while a strand of the braid is going, when a file in it is newer than the days, and when it holds a git repository", () => {
  const h = home("proj", ["0005/a.png", "0007/new.png", "0008/clone/.git/HEAD", "0008/clone/a.txt", "0009/bare.git/HEAD", "0009/bare.git/objects/pack/p.pack", "0010/HEAD"]);
  const done = (n: string) => ({ ...braid(n, "Done"), folder: "braids/0005-old" });
  const r = run(project(), h, { braids: [{ ...done("0005"), strands: [{ letter: "A", brief: { status: "Done" } }, { letter: "B", brief: { status: "Working" } }] }, done("0008"), done("0009"), done("0010")] });
  assert.equal(existsSync(at(h, "0005/a.png")), true);
  assert.match(r.lines.join("\n"), /keep artifacts of 0005 \(Done\): its strand 0005\/B is Working/);
  assert.equal(r.lines.filter((l: string) => /holds a git repository/.test(l)).length, 2);
  assert.deepEqual(["0008/clone/a.txt", "0009/bare.git/HEAD", "0010/HEAD"].map((f) => existsSync(at(h, f))), [true, true, false]);
  // Written 5 days before the run, though the braid finished 30 days before it.
  run(project(), h, { now: Date.now() + 5 * DAY, since: () => Date.now() - 25 * DAY });
  assert.equal(existsSync(at(h, "0007/new.png")), true);
  run(project(), h);
  assert.equal(existsSync(at(h, "0007/new.png")), false);
});

test("the folder is this project's alone only by its record: no record, another project seen or recorded there, or a listed one of the same name keeps everything", () => {
  const h = home("api", ["0005/a.png"]);
  const folder = join(h, "artifacts", "api");
  const [a, b] = ["clientA", "clientB"].map((c) => join(scratch, `own-${c}`, "api")) as [string, string];
  const ask = (main: string, o: object = {}) => O.artifactOwner(h, folder, main, { yes: false, claim: false, ...o });
  assert.equal(ask(a).state, "unclaimed");
  assert.equal(existsSync(O.ownerFile(folder)), false, "a dry run writes nothing");
  assert.equal(ask(a, { yes: true }).state, "unclaimed", "a --yes run doesn't take the folder");
  assert.equal(ask(a, { claim: true }).state, "mine");
  assert.equal(ask(a).state, "mine");
  // The other project's own sweep is seen, and from then on neither prunes.
  const other = ask(b, { yes: true, claim: true });
  assert.equal(other.state, "shared");
  assert.ok(other.why.includes(a), other.why);
  assert.equal(ask(a, { yes: true }).state, "shared");
  // A listed project of the same name, seen or not.
  rmSync(O.ownerFile(folder));
  const list = (path: string) => writeFileSync(join(h, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "b", path }] }));
  list(b);
  assert.match(ask(a, { claim: true }).why, /the listed project b .* has the same folder name/);
  assert.equal(ask(a).state, "shared");
  list(a);
  assert.equal(ask(a, { claim: true }).state, "mine", "the project itself in the list is no other");
  writeFileSync(join(h, "projects.json"), "{");
  assert.match(ask(a).why, /can't be told/);
  rmSync(join(h, "projects.json"));
  for (const bad of ["{", "null", "[]", '{"owner":3,"seen":[]}']) {
    writeFileSync(O.ownerFile(folder), bad);
    assert.equal(ask(a, { yes: true, claim: true }).state, "shared", bad);
  }
  // The prune asks it before anything else.
  const hp = home("proj", ["0005/a.png"]);
  const r = run(project(), hp, { owner: () => ({ state: "shared", why: "another uses it" }) });
  assert.equal(existsSync(at(hp, "0005/a.png")), true);
  assert.match(r.lines[0], /another uses it, so nothing is pruned$/);
});

test("the record of what was deleted: an entry that can't be recorded isn't deleted, 30 days are kept, doctor's reader skips what isn't an entry", () => {
  const h = home("proj", ["0005/a.png"]);
  const r = run(project(), h, { record: () => { throw new Error("disk full"); } });
  assert.equal(existsSync(at(h, "0005/a.png")), true);
  assert.match(r.lines[0], /what is deleted can't be recorded \(disk full\), so nothing more is pruned$/);
  const root = project();
  const entry = (name: string, days: number) => ({ name, item: name.slice(0, 4), bytes: 1, at: new Date(NOW - days * DAY).toISOString(), kept: 0 });
  P.recordPruned(root, entry("0001", 40));
  P.recordPruned(root, entry("0002", 20));
  P.recordPruned(root, entry("0003", 0));
  assert.deepEqual(P.readPruned(root).map((p: any) => p.name), ["0003", "0002"]);
  writeFileSync(P.prunedFile(root), JSON.stringify([null, 3, { name: "x" }, entry("0004", 0)]));
  assert.deepEqual(P.readPruned(root).map((p: any) => p.name), ["0004"]);
});

test("a citation with a pattern or an ellipsis after a folder keeps the files it may mean; a file no text cites goes", () => {
  const cited = ["ell/a.png", "dots/x/gate.log", "count/a.png", "set/1.log", "gate-2.log"].map((f) => `0005/${f}`);
  const gone = ["0005/other/a.png", "0005/uncited.log"];
  const h = home("proj", [...cited, ...gone]);
  const p = "artifacts/proj/0005";
  const root = project();
  // Only in another braid's text, where no bare name helps.
  onBranch(root, "braid/0006-open", "braids/0006-open/log.md", `${p}/ell/\u2026 ${p}/dots/.../gate.log ${p}/count/(12 files) ${p}/set/[1-3].log ${p}/gate-?.log artifacts/proj/\u2026\n`);
  run(root, h);
  assert.deepEqual([...cited, ...gone].map((f) => existsSync(at(h, f))), [...cited.map(() => true), ...gone.map(() => false)]);
});

const prunedEntry = (name: string) => ({ name, item: name.slice(0, 4), bytes: 1, at: new Date(NOW).toISOString(), kept: 0 });

test("two runs recording at once keep every entry of both", async () => {
  const root = project();
  const go = join(root, "go");
  const mod = new URL("../dist/braids/pruned-record.js", import.meta.url).href;
  const script = `const [mod, root, go, prefix] = process.argv.slice(2);
    const { existsSync, writeFileSync } = await import("node:fs");
    const P = await import(mod);
    writeFileSync(go + "." + prefix, "");
    while (!existsSync(go)) await new Promise((done) => setTimeout(done, 5));
    for (let i = 0; i < 60; i++) P.recordPruned(root, { name: prefix + i, item: "0005", bytes: 1, at: "${new Date(NOW).toISOString()}", kept: 0 });`;
  // A file, not `-e --input-type=module`: the lock's worker thread inherits that flag and its script would load as a module.
  const file = join(mkdtempSync(join(scratch, "two-")), "record.mjs");
  writeFileSync(file, script);
  const done = ["a", "b"].map((prefix) => {
    const child = spawn(process.execPath, [file, mod, root, go, prefix], { stdio: ["ignore", "ignore", "inherit"] });
    return new Promise((resolve) => child.on("close", resolve));
  });
  // Both loaded before either records, so they overlap.
  for (let waited = 0; !(existsSync(`${go}.a`) && existsSync(`${go}.b`)) && waited < 60_000; waited += 20) {
    await new Promise((next) => setTimeout(next, 20));
  }
  writeFileSync(go, "");
  assert.deepEqual(await Promise.all(done), [0, 0]);
  assert.equal(P.readPruned(root).length, 120);
});

test("a second run after a partial delete adds its entry beside the first one's; a file gone before its turn counts as removed", () => {
  const h = home("proj", ["0005/a.txt", "0005/b.txt", "0005/gone.txt"]);
  const root = project();
  // Between the listing and the deletion: one file is changed, one is removed by someone else.
  const record = (p: any) => {
    P.recordPruned(root, p);
    if (p.failed === undefined) {
      utimesSync(at(h, "0005/b.txt"), new Date(), new Date(Date.now() + DAY));
      rmSync(at(h, "0005/gone.txt"));
    }
  };
  const first = run(root, h, { record });
  assert.match(first.lines.join("\n"), /: a file was written in it meanwhile and stays$/m);
  utimesSync(at(h, "0005/b.txt"), new Date(), new Date());
  const second = run(root, h, { now: NOW + DAY, record: (p: any) => P.recordPruned(root, p) });
  assert.equal(second.removed, 1);
  assert.equal(existsSync(at(h, "0005")), false);
  assert.deepEqual(P.readPruned(root).map((p: any) => [p.name, p.bytes, p.failed]), [["0005", 100, undefined], ["0005", 200, "a file was written in it meanwhile and stays"]]);
  // Gone alone is no failure.
  const other = home("proj", ["0005/a.txt", "0005/b.txt"]);
  const r = run(project(), other, { record: () => rmSync(at(other, "0005/a.txt"), { force: true }) });
  assert.match(r.lines.join("\n"), /^removed artifacts .*0005/);
  assert.equal(r.removed, 1);
});

test("a prune stopped half-way and finished later is one entry, with what the first run listed (0088/O)", () => {
  const h = home("proj", ["0005/a.txt", "0005/b.txt"]);
  const root = project();
  // The run is stopped after its record and one of the two files.
  run(root, h, { record: (p: any) => {
    P.recordPruned(root, p);
    rmSync(at(h, "0005/a.txt"));
    throw new Error("stopped");
  } });
  assert.deepEqual(P.readPruned(root).map((p: any) => p.bytes), [200]);
  const later = run(root, h, { now: NOW + DAY, record: (p: any) => P.recordPruned(root, p) });
  assert.equal(later.removed, 1);
  assert.deepEqual(P.readPruned(root), [{ name: "0005", item: "0005", bytes: 200, at: new Date(NOW + DAY).toISOString(), kept: 0 }]);
  // New artifacts of the same name, deleted later still, are another deletion.
  const again = home("proj", ["0005/c.txt"]);
  run(root, again, { now: NOW + 2 * DAY, record: (p: any) => P.recordPruned(root, p) });
  assert.deepEqual(P.readPruned(root).map((p: any) => p.bytes), [100, 200]);
});

test("a record that can't be read is not written over, and the prune says which file and what to do", () => {
  const root = project();
  P.recordPruned(root, prunedEntry("0001"));
  for (const bad of ["", '[{"name":"00', "{}"]) {
    writeFileSync(P.prunedFile(root), bad);
    const h = home("proj", ["0005/a.png"]);
    const r = run(root, h, { record: (p: any) => P.recordPruned(root, p) });
    assert.equal(existsSync(at(h, "0005/a.png")), true);
    assert.equal(readFileSync(P.prunedFile(root), "utf8"), bad);
    assert.ok(r.lines[0].includes(`${P.prunedFile(root)} can't be read, so nothing is deleted: check it, then rename or remove it; the earlier entries are lost with it`), r.lines[0]);
  }
});
