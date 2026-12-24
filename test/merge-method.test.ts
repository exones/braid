import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { acceptCommand, brief, git, load, ok, resetGithubMemory, statusCommand, TICKED, world } from "./support/done-fixtures.ts";

// How `braid accept --merge` and `--plan` merge (0193/B): the repository's settings narrowed by the base's rules, and what braid
// reads after a squash merge. The commits are real squash commits in a scratch repository; GitHub is the fixtures' fake.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { mergeMethod }: any = await load("../../dist/commands/merge-method.js");
const { waitCommand }: any = await load("../../dist/commands/wait.js");
const { cleanCommand }: any = await load("../../dist/commands/clean.js");
const { loadLifecycle }: any = await load("../../dist/braids/lifecycle.js");

type World = ReturnType<typeof world>;
const squashOnly = (w: World) => (w.repo.settings = { mergeCommitAllowed: false, squashMergeAllowed: true, rebaseMergeAllowed: false });
const events = (w: World, id: string): { kind: string; merge?: string | null }[] => loadLifecycle(w.root).get(id)?.events ?? [];
const strandArgs = (w: World) => ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge"];
const storyArgs = (w: World) => ["0002", "--head", w.headOf("braid/0002-story"), "--merge"];
const parents = (w: World, branch: string) => git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%P", branch).split(" ").length;

const CASES: { name: string; set: (w: World) => void; flag: string; said: string }[] = [
  { name: "all three allowed: a merge commit, as before", set: () => {}, flag: "--merge", said: "" },
  { name: "squash only by the settings", set: (w) => void squashOnly(w), flag: "--squash", said: " (squash)" },
  { name: "squash only by a branch rule", set: (w) => void (w.repo.rules = [{ type: "pull_request", parameters: { allowed_merge_methods: ["squash"] } }]), flag: "--squash", said: " (squash)" },
  { name: "required linear history", set: (w) => void (w.repo.rules = [{ type: "required_linear_history" }]), flag: "--squash", said: " (squash)" },
  { name: "rebase only", set: (w) => void (w.repo.settings = { mergeCommitAllowed: false, squashMergeAllowed: false, rebaseMergeAllowed: true }), flag: "--rebase", said: " (rebase)" },
  { name: "unreadable rules: the settings decide", set: (w) => void (squashOnly(w), (w.repo.rules = null)), flag: "--squash", said: " (squash)" },
  { name: "unreadable settings: a merge commit, as before", set: (w) => void (w.repo.settings = null), flag: "--merge", said: "" },
];

for (const c of CASES) {
  test(`a story's merge: ${c.name}`, async () => {
    const w = world();
    c.set(w);
    const head = w.headOf("braid/0002-story");
    const out = await acceptCommand(w.root, storyArgs(w), w.opts);
    assert.ok(out.includes(`merged PR #6${c.said} at ${head}\n`), out);
    assert.deepEqual(w.merges, [["pr", "merge", "6", c.flag, "--match-head-commit", head]]);
    assert.equal(parents(w, "main"), c.flag === "--merge" ? 2 : 1);
  });
}

test("the rules are read for the PR's base, and several rulesets narrow each other", async () => {
  const w = world();
  await acceptCommand(w.root, strandArgs(w), w.opts);
  assert.deepEqual(w.ruleReads, ["repos/{owner}/{repo}/rules/branches/braid/0001-alpha?per_page=100"]);
  const rules = (...list: unknown[]) => (_r: string, args: readonly string[]) => ok(args[0] === "repo" ? { mergeCommitAllowed: true, squashMergeAllowed: true, rebaseMergeAllowed: true } : list);
  const only = (...methods: string[]) => ({ type: "pull_request", parameters: { allowed_merge_methods: methods } });
  assert.equal(mergeMethod(rules(only("squash", "rebase"), only("merge", "rebase")), w.root, "main"), "rebase");
  assert.equal(mergeMethod(rules(only("merge"), { type: "required_linear_history" }), w.root, "main"), null);
});

test("nothing allowed refuses the accept: no merge, no accepted event, no comment", async () => {
  const w = world();
  w.repo.settings = { mergeCommitAllowed: true, squashMergeAllowed: false, rebaseMergeAllowed: false };
  w.repo.rules = [{ type: "required_linear_history" }];
  await assert.rejects(acceptCommand(w.root, storyArgs(w), w.opts), /0002 not accepted: no merge method is allowed into main .*; nothing changed/);
  await assert.rejects(acceptCommand(w.root, strandArgs(w), w.opts), /0001\/A not accepted: no merge method is allowed into braid\/0001-alpha/);
  assert.deepEqual(events(w, "0002"), []);
  assert.deepEqual(events(w, "0001/A"), []);
  assert.equal(w.merges.length, 0);
  assert.deepEqual(w.comments, []);
});

test("with unreadable settings GitHub's own refusal of the merge commit is shown", async () => {
  const w = world();
  squashOnly(w);
  const gh = (root: string, args: readonly string[]) => (args[0] === "repo" ? { status: 1, stdout: "", stderr: "HTTP 502" } : w.opts.gh(root, args));
  await assert.rejects(acceptCommand(w.root, strandArgs(w), { ...w.opts, gh }), /PR #5 not merged: GraphQL: merge merges are not allowed on this repository/);
});

/** `w.opts.gh` whose PR lists carry each PR's head and base, as GitHub's do: how a squash-merged branch is told. */
const listing = (w: World) => (root: string, args: readonly string[]) => {
  const r = w.opts.gh(root, args);
  if (args[1] !== "list") {
    return r;
  }
  const rows = (JSON.parse(r.stdout) as { number: number }[]).map((p) => {
    const pr = w.prs.find((x) => x.number === p.number);
    return pr === undefined ? p : { ...p, headRefOid: w.headOf(pr.branch), baseRefName: pr.base };
  });
  return ok(rows);
};

test("after squash merges a strand and its braid read Done, braid ci answers from the PR's head, and clean removes the branches", async () => {
  const w = world();
  squashOnly(w);
  const strandHead = w.headOf("braid/0001/A-first");
  const tree = join(process.env.BRAID_WORKTREES_DIR as string, "proj", `${Date.now()}-A`);
  git(w.root, "branch", "braid/0001/A-first", "origin/braid/0001/A-first");
  git(w.root, "worktree", "add", "-q", tree, "braid/0001/A-first");
  const log = join(w.root, "..", "entry.md");
  writeFileSync(log, "0001/A merged: PR #5.\n");
  const out = await acceptCommand(w.root, [...strandArgs(w), "--log", log, "--thread", "mcp:launch:abcdef01-2345-4678-9abc-def012345678"], w.opts);
  assert.match(out, new RegExp(`merged PR #5 \\(squash\\) at ${strandHead}`));
  // The done event names the squash commit.
  const squash = w.prs[0]!.mergeCommit;
  assert.equal(events(w, "0001/A").find((e) => e.kind === "done")?.merge, squash);
  resetGithubMemory();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /^ {2}0001\/A {2}Done {2}Done /m);
  // The squash commit has no run and no second parent: the strand's head, which its PR's run tested, answers.
  w.green.add(strandHead);
  const ci = await waitCommand(w.root, ["1", "--once"], { gh: w.opts.gh });
  assert.equal(ci.code, 0, ci.stdout);
  assert.match(ci.stdout, new RegExp(`green at ${strandHead.slice(0, 7)} on braid/0001-alpha: verify`));

  // The final PR: the braid's boxes and report on its branch, then squashed into main.
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "braid/0001-alpha", "origin/braid/0001-alpha");
  for (const [path, text] of [["braids/0001-alpha/brief.md", brief("0001", "In Progress", TICKED)], ["braids/0001-alpha/report.md", "# report\n"]] as const) {
    mkdirSync(dirname(join(w.worker, path)), { recursive: true });
    writeFileSync(join(w.worker, path), text);
  }
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "docs(braids): 0001 report");
  git(w.worker, "push", "-q", "origin", "braid/0001-alpha");
  git(w.root, "pull", "-q", "--ff-only", "origin", "braid/0001-alpha");
  w.prs.push({ number: 7, branch: "braid/0001-alpha", base: "main", state: "OPEN", checks: "SUCCESS", mergeable: "MERGEABLE" });
  resetGithubMemory();
  const final = await acceptCommand(w.root, ["0001", "--head", w.headOf("braid/0001-alpha"), "--merge"], w.opts);
  assert.match(final, /merged PR #7 \(squash\) at [0-9a-f]{40}\n/);

  git(w.root, "checkout", "-q", "main");
  git(w.root, "pull", "-q", "--ff-only", "origin", "main");
  resetGithubMemory();
  const src = { gh: listing(w), t3: w.opts.t3, live: () => Promise.resolve({ threads: [] }) };
  const cleaned = await cleanCommand(w.root, ["0001", "--yes"], src);
  assert.match(cleaned, /removed 0001\/A: worktree .* and branch braid\/0001\/A-first \(PR #5 merged\)/);
  assert.match(cleaned, /removed 0001: branch braid\/0001-alpha \(PR #7 merged\)/);
  assert.equal(existsSync(tree), false);
  assert.equal(git(w.root, "branch", "--list", "braid/*"), "");
});

/** A planning PR #8, `plan/alpha` into the braid branch, with these files changed. */
function planned(files: Record<string, string> = { "braids/0001-alpha/B-next/brief.md": brief("0001/B", "To Do") }) {
  const w = world();
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-b", "plan/alpha", "origin/braid/0001-alpha");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(w.worker, path)), { recursive: true });
    writeFileSync(join(w.worker, path), text);
  }
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "docs(braids): plan 0001");
  git(w.worker, "push", "-q", "origin", "plan/alpha");
  w.prs.push({ number: 8, branch: "plan/alpha", base: "braid/0001-alpha", state: "OPEN", checks: "SUCCESS", mergeable: "MERGEABLE" });
  return { w, head: w.headOf("plan/alpha"), pr: w.prs[w.prs.length - 1]! };
}

test("--plan merges the planning PR the way the repository allows, records nothing and runs no merge gate", async () => {
  const { w, head } = planned();
  squashOnly(w);
  // A gate that would refuse every merge it is run for.
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\nci: [verify]\nmerge-gate: node -e \"process.exit(3)\"\n---\n");
  const out = await acceptCommand(w.root, ["1", "--plan", "--head", head.slice(0, 7)], w.opts);
  assert.equal(out, `merged planning PR #8 (squash) at ${head} into braid/0001-alpha\n`);
  assert.deepEqual(w.merges, [["pr", "merge", "8", "--squash", "--match-head-commit", head]]);
  assert.deepEqual(events(w, "0001"), []);
  assert.deepEqual(w.comments, []);
});

const REFUSALS: { name: string; files?: Record<string, string>; set?: (p: ReturnType<typeof planned>) => void; head?: string; why: RegExp }[] = [
  { name: "a moved head", head: "abcdef0", why: /head is [0-9a-f]{7}, not the approved abcdef0/ },
  { name: "red checks", set: (p) => void (p.pr.checks = "FAILURE"), why: /ci checks not green on [0-9a-f]{7}: verify failing/ },
  { name: "pending checks", set: (p) => void (p.pr.checks = "PENDING"), why: /verify pending/ },
  { name: "no check and no green commit below", set: (p) => void (p.pr.checks = "NONE"), why: /verify pending/ },
  { name: "conflicts", set: (p) => void (p.pr.mergeable = "CONFLICTING"), why: /PR #8 has conflicts/ },
  { name: "a file outside braids/", files: { "braids/0001-alpha/note.md": "x\n", "src.txt": "x\n" }, why: /PR #8 changes files outside braids\/: src\.txt; nothing changed/ },
  { name: "nothing allowed", set: (p) => void (p.w.repo.settings = { mergeCommitAllowed: false, squashMergeAllowed: false, rebaseMergeAllowed: false }), why: /no merge method is allowed into braid\/0001-alpha/ },
  { name: "no open planning PR", set: (p) => void (p.pr.state = "CLOSED"), why: /no open PR from a plan\/ branch into 0001's braid branch/ },
];

for (const c of REFUSALS) {
  test(`--plan refuses ${c.name}`, async () => {
    const p = planned(c.files);
    c.set?.(p);
    await assert.rejects(acceptCommand(p.w.root, ["0001", "--plan", "--head", c.head ?? p.head], p.w.opts), c.why);
    assert.equal(p.w.merges.length, 0);
  });
}

test("--plan passes a head with no check on a green braid branch, and takes no other flags", async () => {
  const { w, head, pr } = planned();
  await assert.rejects(acceptCommand(w.root, ["0001", "--plan"], w.opts), /usage: braid accept <number> --plan --head <sha>/);
  await assert.rejects(acceptCommand(w.root, ["0001/A", "--plan", "--head", head], w.opts), /usage: braid accept <number> --plan/);
  await assert.rejects(acceptCommand(w.root, ["0001", "--plan", "--head", head, "--merge"], w.opts), /--merge/);
  pr.checks = "NONE";
  w.green.add(w.headOf("braid/0001-alpha"));
  const out = await acceptCommand(w.root, ["0001", "--plan", "--head", head], w.opts);
  assert.match(out, /checks skipped on [0-9a-f]{7}: only braids\/ changed since [0-9a-f]{7}, which is green\nmerged planning PR #8 at /);
});
