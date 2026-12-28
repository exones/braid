import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, load, ok, repo, src } from "./support/start-fixtures.ts";

// `braid launch`: one call prepares a subagent launch (limits, a worker's branch, the delegate_task input) and a second records the child.
const { launchCommand } = (await load("../../dist/commands/launch.js")) as {
  launchCommand: (root: string, args: string[], opts?: object) => Promise<{ stdout: string; stderr: string; code: number }>;
};
const { reviewCommand } = (await load("../../dist/commands/requests.js")) as { reviewCommand: (root: string, args: string[], opts?: object) => Promise<string> };
const { loadReviews, childRole, reviewsFile } = (await load("../../dist/braids/reviews.js")) as {
  loadReviews: (root: string) => { id: string; thread: string; role?: string; folder?: string }[];
  childRole: (r: object) => string;
  reviewsFile: (root: string) => string;
};

const caches = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
// A braid home of the tests' own (never the real ~/.braid): the pace is off there.
const homes = mkdtempSync(join(tmpdir(), "braid-launch-homes-"));
after(() => rmSync(homes, { recursive: true, force: true }));
function home(mode: "off" | "shadow" = "off"): string {
  const h = mkdtempSync(join(homes, "h-"));
  writeFileSync(join(h, "pace.json"), JSON.stringify({ version: 1, mode, settings: {}, providers: {} }));
  return h;
}
const NOW = new Date("2026-11-21T18:05:00.000Z");
const MODELS = [
  "---",
  "main: main",
  "ci: none",
  "models:",
  "  worker:",
  "    task: claude_ok / claude-sonnet-5-5 / effort=medium",
  "    L: claude_session_over / claude-opus-5-5 / effort=high",
  "  reviewer: claude_ok / grok-4.6 / effort=high, fastMode=false; skill braid-reviewer",
  "  researcher: claude_ok / claude-opus-5-5 / effort=medium; skill braid-researcher",
  "---",
  "",
].join("\n");

/** The start fixture's repository with a test BRAID.md (never the real one) and labels on 0001/B. */
function project(tier = "M", extra = "") {
  const r = repo();
  // The briefs are read from the braid branch, so the labels are committed there.
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  const file = join(r.root, "braids/0001-alpha/B-second-one/brief.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("labels: []", `labels: ['kind:task', 'tier:${tier}'${extra}]`));
  git(r.root, "commit", "-q", "-am", "labels");
  git(r.root, "push", "-q", "origin", "braid/0001-alpha");
  git(r.root, "checkout", "-q", "main");
  writeFileSync(join(r.root, "BRAID.md"), MODELS);
  const opts = { caches, now: () => NOW, src: src(), env: r.env, home: home() };
  return { ...r, opts };
}

const run = async (root: string, args: string[], opts: object) => {
  const out = await launchCommand(root, args, opts);
  return { ...out, json: out.stdout === "" ? null : (JSON.parse(out.stdout) as Record<string, unknown>) };
};
const events = (root: string) => {
  try {
    return (JSON.parse(git(root, "show", "origin/braid-records:lifecycle/0001-B.json")) as { events: { kind: string }[] }).events;
  } catch {
    return [];
  }
};

test("a worker launch starts the branch with no worktree and prints the delegate_task input", async () => {
  const { root, wt, opts } = project();
  const tipCommit = git(root, "rev-parse", "braid/0001-alpha");
  const { json, code } = await run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], opts);
  assert.equal(code, 0);
  assert.ok(json);
  assert.equal(json["role"], "implementation");
  assert.equal(json["isolation"], "worktree");
  assert.equal(json["mode"], "async");
  assert.match(json["title"] as string, /^\S+ \S+ 0001\/B worker: T 0001\/B$/);
  assert.deepEqual(json["target"], { providerInstanceId: "claude_ok", model: "claude-sonnet-5-5", options: { effort: "medium" } });
  const task = json["task"] as string;
  assert.match(task, /braid-worker skill/);
  assert.ok(task.includes(`Branch: braid/0001/B-second-one at ${tipCommit.slice(0, 8)}. Open the PR into braid/0001-alpha.`));
  assert.ok(task.includes("`git fetch`, `git switch braid/0001/B-second-one`"));
  assert.ok(task.includes("Your thread id: `parentThreadId` from `orchestrator_capabilities`. Your final message is your report: send nothing with `t3_thread_send`."));
  assert.ok(!task.includes("Send your result"), "no second report by t3_thread_send");
  assert.ok(task.includes("PR <url>, head <sha>, checks <state>"));
  assert.equal(git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one").split("\t")[0], tipCommit);
  assert.equal(existsSync(join(wt, "proj", "0001-B")), false, "no worktree");
  assert.equal(git(root, "branch", "--list", "braid/0001/B-second-one"), "", "no local branch either");
  assert.equal(events(root).length, 1);
});

test("a launch on a braid with a wait for the PM's go recorded before 0171 lifts it (0145): the go has come", async () => {
  const { root, opts } = project();
  const Rec = (await load("../../dist/braids/requests.js")) as { openRequest: (root: string, r: object) => unknown; loadRequests: (root: string) => { state: string; queue?: object }[]; loadRecord: (root: string) => { requests: { queue?: object; state: string; events: { by: string; text?: string }[] }[] } };
  // The record as `braid wait --for pm` wrote it before 0171.
  Rec.openRequest(root, { id: "0001", kind: "question", text: "the PM's go for 0001/B", at: NOW.toISOString(), thread: "mcp:launch:coord1234", to: "self", doneWhen: "queued", queue: { for: "pm", until: null } });
  assert.equal(Rec.loadRequests(root).filter((r) => r.queue !== undefined).length, 1);
  const { code, stderr } = await run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], opts);
  assert.equal(code, 0);
  assert.match(stderr, /^lifted the queue of 0001: \S+\n$/);
  const lifted = Rec.loadRecord(root).requests.find((r) => r.queue !== undefined);
  assert.deepEqual([lifted?.state, lifted?.events.at(-1)?.by, lifted?.events.at(-1)?.text], ["met", "coordinator", "launched worker 0001/B"]);
  const again = await run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], opts);
  assert.equal(again.stderr, "", "nothing left to lift");
});

test("a worker launch on a started braid in its programme's line is refused; a reviewer launch is not and leaves the line as it was (0171)", async () => {
  const { root, opts } = project();
  // pm/demo on origin, with 0001 (started) in its rows and its line.
  const plan = ["---", "programme: demo", "title: Demo", "goal: g", "state: running", "rows:", "  - P1 | 0001 | Alpha | running", "queue:", "  - 0001", "---", ""].join("\n");
  git(root, "switch", "-q", "-c", "pm/demo");
  mkdirSync(join(root, "pm"), { recursive: true });
  writeFileSync(join(root, "pm", "demo.md"), plan);
  git(root, "add", "pm/demo.md");
  git(root, "commit", "-q", "-m", "docs(pm): demo plan");
  git(root, "push", "-q", "origin", "pm/demo");
  git(root, "switch", "-q", "main");
  const commits = () => git(root, "rev-list", "--count", "origin/pm/demo").trim();
  const before = commits();
  // Marked Working but never launched: the refusal says so and names the way out (xzc8).
  await assert.rejects(run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], { ...opts, gh: () => ok([]) }), /0001 is marked Working and stands in the line of pm\/demo, at place 1 of 1, but the record as this checkout has it holds no start for it \(a start made on another machine and not fetched doesn't show\): if it was never launched, braid unqueue 0001 takes it out of the line, then launch a Planned strand; nothing was started/);
  const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, event: object) => unknown };
  recordEvent(root, "0001/A", { kind: "started", at: NOW.toISOString(), thread: null, branch: "braid/0001/A-first-one" });
  await assert.rejects(run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], { ...opts, gh: () => ok([]) }), /0001 has started and stands in the line of pm\/demo, at place 1 of 1: wait for the PM's continue \(braid queue --take takes it out\); a reviewer or researcher may still launch; nothing was started/);
  assert.equal(git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one"), "", "no branch was made");
  const pr = { number: 7, url: "https://github.com/x/y/pull/7", state: "OPEN", baseRefName: "b", headRefName: "braid/0001/B-second-one", headRefOid: "abcdef0123456789abcdef0123456789abcdef01" };
  const review = await run(root, ["0001/B", "--role", "review", "--thread", "mcp:launch:coord1234", "--pr", "7"], { ...opts, gh: () => ok(pr) });
  assert.equal(review.code, 0);
  git(root, "fetch", "-q", "origin");
  assert.equal(commits(), before, "the line is as it was");
  assert.ok(git(root, "show", "origin/pm/demo:pm/demo.md").includes("queue:\n  - 0001"));
});
test("a second worker launch is a no-op start and prints the same input", async () => {
  const { root, opts } = project();
  const args = ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"];
  const first = await run(root, args, opts);
  const remote = git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one");
  const second = await run(root, args, opts);
  assert.equal(second.code, 0);
  assert.equal(second.stdout, first.stdout);
  assert.equal(git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one"), remote);
  assert.equal(events(root).length, 1, "started once");
});

test("the model follows the item's tier: a tier L worker reads the L line, and on pause nothing is started", async () => {
  const { root, opts } = project("L");
  const out = await run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], opts);
  assert.equal(out.code, 3);
  assert.equal(out.stdout, "");
  assert.match(out.stderr, /claude_session_over/);
  assert.match(out.stderr, /verdict: pause: .*resume at \d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
  assert.equal(git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one"), "", "no branch");
  assert.equal(events(root).length, 0, "no start recorded");
});

test("a review launch prints the PR, head and focus, with the reviewer's options as an object", async () => {
  const { root, opts } = project();
  const pr = { number: 7, url: "https://github.com/x/y/pull/7", state: "OPEN", baseRefName: "b", headRefName: "braid/0001/B-second-one", headRefOid: "abcdef0123456789abcdef0123456789abcdef01" };
  const { json, code } = await run(root, ["0001/B", "--role", "review", "--thread", "mcp:launch:coord1234", "--pr", "7", "--focus", "the edge cases"], { ...opts, gh: () => ok(pr) });
  assert.equal(code, 0);
  assert.ok(json);
  assert.equal(json["role"], "review");
  assert.equal(json["isolation"], "worktree");
  assert.match(json["title"] as string, / 0001\/B review: /);
  assert.deepEqual(json["target"], { providerInstanceId: "claude_ok", model: "grok-4.6", options: { effort: "high", fastMode: false } });
  const task = json["task"] as string;
  assert.ok(task.includes("braid-reviewer skill"));
  assert.ok(task.includes("https://github.com/x/y/pull/7, head abcdef01. Focus: the edge cases."));
  assert.equal(git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one"), "", "a review starts nothing");
  await assert.rejects(run(root, ["0001/B", "--role", "review"], opts), /needs --pr/);
});

test("a review launch with a PR URL names that repository's PR; a bare number whose head isn't the item's branch is refused", async () => {
  const { root, opts } = project();
  const other = { number: 16, url: "https://github.com/o/data/pull/16", state: "OPEN", baseRefName: "main", headRefName: "braid/0001/B-second-one", headRefOid: "0123456789abcdef0123456789abcdef01234567" };
  const calls: string[][] = [];
  const gh = (_r: string, a: readonly string[]) => (calls.push([...a]), ok(other));
  const out = await run(root, ["0001/B", "--role", "review", "--pr", "https://github.com/o/data/pull/16"], { ...opts, gh });
  assert.ok((out.json?.["task"] as string).includes("PR: https://github.com/o/data/pull/16, head 01234567."));
  assert.deepEqual(calls[0]?.slice(0, 5), ["pr", "view", "16", "--repo", "o/data"]);
  // The same number here is another item's PR in this repository: refused, nothing started.
  const here = { ...other, url: "https://github.com/x/y/pull/16", headRefName: "braid/0002-other" };
  await assert.rejects(run(root, ["0001/B", "--role", "review", "--pr", "16"], { ...opts, gh: () => ok(here) }), /PR #16 in x\/y is not 0001\/B's \(head braid\/0002-other is 0002's own branch\)/);
  await assert.rejects(run(root, ["0001/B", "--role", "review", "--pr", "nope"], opts), /PR number or a PR URL/);
});

test("a research launch is shared, carries the question, and starts nothing", async () => {
  const { root, opts } = project();
  const { json } = await run(root, ["0001/B", "--role", "research", "--question", "Which library?"], opts);
  assert.ok(json);
  assert.equal(json["role"], "research");
  assert.equal(json["isolation"], "shared");
  assert.match(json["title"] as string, / 0001\/B research: /);
  assert.deepEqual(json["target"], { providerInstanceId: "claude_ok", model: "claude-opus-5-5", options: { effort: "medium" } });
  assert.ok((json["task"] as string).includes("Question: Which library?."));
  assert.equal(events(root).length, 0);
  await assert.rejects(run(root, ["0001/B", "--role", "research"], opts), /needs --question/);
});

test("a research launch takes its own decision and time box, and defaults to the plan and 20 minutes", async () => {
  const { root, opts } = project();
  const dflt = (await run(root, ["0001/B", "--role", "research", "--question", "Q?"], opts)).json?.["task"] as string;
  assert.ok(dflt.includes("Decision it feeds: the plan of 0001/B. Time box: 20 minutes."));
  const own = (await run(root, ["0001/B", "--role", "research", "--question", "Q?", "--decision", "which store", "--time-box", "45 minutes"], opts)).json?.["task"] as string;
  assert.ok(own.includes("Decision it feeds: which store. Time box: 45 minutes."));
});

test("an item labelled experiment names braid-experimenter in its worker and review tasks; research and unlabelled items don't", async () => {
  const line = "Also use the braid-experimenter skill (sibling folder): this item measures or compares.";
  const pr = { number: 7, url: "https://github.com/x/y/pull/7", state: "OPEN", baseRefName: "b", headRefName: "braid/0001/B-second-one", headRefOid: "abcdef0123456789abcdef0123456789abcdef01" };
  const task = async (root: string, opts: object, role: string) => {
    const extra = role === "review" ? ["--pr", "7"] : role === "research" ? ["--question", "Which?"] : ["--thread", "mcp:launch:coord1234"];
    const { json } = await run(root, ["0001/B", "--role", role, ...extra], { ...opts, gh: () => ok(pr) });
    return (json?.["task"] as string).split("\n");
  };
  const labelled = project("M", ", 'experiment'");
  for (const role of ["worker", "review"]) {
    assert.ok((await task(labelled.root, labelled.opts, role)).includes(line), `${role} task names the skill`);
  }
  assert.ok(!(await task(labelled.root, labelled.opts, "research")).includes(line), "research is unchanged");
  const plain = project();
  for (const role of ["worker", "review", "research"]) {
    assert.ok(!(await task(plain.root, plain.opts, role)).some((l) => l.includes("braid-experimenter")), `unlabelled ${role} task doesn't`);
  }
});

test("--child records the child with its role and the checkout T3 gives; braid review records a review; old records read as review", async () => {
  const { root, opts } = project();
  // Each child has a checkout of its own: a second child in the worker's folder is refused (0159/A).
  const t3 = (_root: string, args: readonly string[]) => Promise.resolve(ok({ thread: args[2] === "mcp:child:worker0001" ? { branch: "t3/abc", worktreePath: "C:/t3/wt", pendingRequestCount: 0 } : { branch: "t3/def", worktreePath: "C:/t3/wt2", pendingRequestCount: 0 } }));
  const out = await launchCommand(root, ["0001/B", "--role", "worker", "--child", "mcp:child:worker0001"], { ...opts, t3 });
  assert.match(out.stdout, /0001\/B: worker thread mcp:child:worker0001 recorded \(checkout C:\/t3\/wt, branch t3\/abc\)/);
  await reviewCommand(root, ["0001/B", "--thread", "mcp:child:review0001"], { t3 });
  const [worker, review] = loadReviews(root);
  assert.deepEqual([worker?.role, worker?.folder, review?.role], ["worker", "C:/t3/wt", undefined]);
  assert.deepEqual([childRole(worker as object), childRole(review as object)], ["worker", "review"]);
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(reviewsFile(root), JSON.stringify([{ id: "0001/B", thread: "old-thread-1", at: "2026-01-01T00:00:00.000Z" }]));
  assert.equal(childRole(loadReviews(root)[0] as object), "review");
});

test("--child for a research child records its role; it works in its parent's checkout", async () => {
  const { root, opts } = project();
  const t3 = () => Promise.resolve(ok({ thread: { branch: null, worktreePath: null, pendingRequestCount: 0 } }));
  const out = await launchCommand(root, ["0001/B", "--role", "research", "--child", "mcp:child:research0001"], { ...opts, t3 });
  assert.match(out.stdout, /0001\/B: research thread mcp:child:research0001 recorded \(shared checkout/);
  assert.deepEqual(loadReviews(root).map((r) => [r.id, r.thread, r.role, childRole(r)]), [["0001/B", "mcp:child:research0001", "research", "research"]]);
});

test("bad arguments are usage errors that start nothing", async () => {
  const { root, opts } = project();
  await assert.rejects(run(root, ["0001/B"], opts), /usage: braid launch/);
  await assert.rejects(run(root, ["0001/B", "--role", "boss"], opts), /^UsageError: unknown role boss: worker, review, research or sprinter\nusage: braid launch/);
  assert.equal(git(root, "ls-remote", "--heads", "origin", "braid/0001/B-second-one"), "");
});

// The fast lane: `--role sprinter` launches a sprinter, a subagent of the PM, for a tier S `sprinter` story.
const FAST_MODELS = MODELS.replace("  reviewer:", "  coordinator: claude_ok / claude-opus-5-5 / effort=medium\n  reviewer:");
const PM = "mcp:launch:pm0001abc";

/** A repository whose stories 0002..0006 carry the given labels on `main`, with a BRAID.md that has a coordinator model. */
function fastProject(labels: Record<string, string> = {}, models = FAST_MODELS) {
  const r = repo(false);
  const brief = (n: string, l: string, status = "To Do") => `---\nid: '${n}'\ntitle: "T ${n}"\nstatus: ${status}\nlabels: ${l}\ndependencies: []\n---\n\n## Goal\n\nx\n`;
  for (const n of ["0002", "0003", "0004", "0005", "0006"]) {
    mkdirSync(join(r.root, `braids/${n}-story`), { recursive: true });
    writeFileSync(join(r.root, `braids/${n}-story/brief.md`), brief(n, labels[n] ?? "['kind:story', 'tier:S', 'sprinter']"));
  }
  writeFileSync(join(r.root, "BRAID.md"), models);
  git(r.root, "add", "-A");
  git(r.root, "commit", "-q", "-m", "sprinter stories");
  return { ...r, opts: { caches, now: () => NOW, src: src(), env: r.env } };
}
const t3shows = () => Promise.resolve(ok({ thread: { branch: null, worktreePath: "C:/pm/wt", pendingRequestCount: 0 } }));

test("a sprinter launch prints a coordinator subagent on the coordinator model, titled as a sprinter, and starts nothing", async () => {
  const { root, opts } = fastProject();
  const { json, code } = await run(root, ["0002", "--role", "sprinter", "--thread", PM], opts);
  assert.equal(code, 0);
  assert.ok(json);
  assert.equal(json["isolation"], "shared");
  assert.equal(json["mode"], "async");
  assert.match(json["title"] as string, /^🏃 \S+ 0002 sprinter: T 0002$/);
  assert.deepEqual(json["target"], { providerInstanceId: "claude_ok", model: "claude-opus-5-5", options: { effort: "medium" } });
  const task = json["task"] as string;
  assert.ok(task.includes("braid skill"));
  assert.ok(task.includes("the braid skill's fast-lane reference"));
  assert.ok(!task.includes(".agents/skills"), "no repository path other projects lack");
  assert.ok(task.includes(PM));
  assert.equal(events(root).length, 0, "a sprinter launch records no start");
});

test("the role `fix` is unknown: it was never released, so there is no alias", async () => {
  const { root, opts } = fastProject();
  await assert.rejects(run(root, ["0002", "--role", "fix", "--thread", PM], opts), /unknown role fix: worker, review, research or sprinter/);
});

test("a sprinter launch reads models.sprinter when BRAID.md has one", async () => {
  const { root, opts } = fastProject({}, FAST_MODELS.replace("  reviewer:", "  sprinter: claude_ok / claude-haiku-5-5 / effort=low\n  reviewer:"));
  const { json } = await run(root, ["0002", "--role", "sprinter", "--thread", PM], opts);
  assert.deepEqual(json?.["target"], { providerInstanceId: "claude_ok", model: "claude-haiku-5-5", options: { effort: "low" } });
});

test("a sprinter launch refuses an item that isn't a tier S sprinter story, a strand, and a launch without --thread", async () => {
  const { root, opts } = fastProject({ "0003": "['kind:story', 'tier:S']", "0004": "['kind:story', 'tier:M', 'sprinter']", "0005": "['kind:task', 'tier:S', 'sprinter']" });
  await assert.rejects(run(root, ["0003", "--role", "sprinter", "--thread", PM], opts), /no sprinter item.*kind:story, tier:S and sprinter/);
  await assert.rejects(run(root, ["0004", "--role", "sprinter", "--thread", PM], opts), /no sprinter item/);
  await assert.rejects(run(root, ["0005", "--role", "sprinter", "--thread", PM], opts), /no sprinter item/);
  await assert.rejects(run(root, ["0002", "--role", "sprinter"], opts), /needs --thread/);
  const old = fastProject({ "0002": "['kind:story', 'tier:S', 'fast']" });
  await assert.rejects(run(old.root, ["0002", "--role", "sprinter", "--thread", PM], old.opts), /no sprinter item.*labelled kind:story, tier:S and sprinter/, "the old `fast` label is refused, naming the label needed");
  const strands = project();
  await assert.rejects(run(strands.root, ["0001/B", "--role", "sprinter", "--thread", PM], strands.opts), /no sprinter item/);
});

/** The gh answer for `pr list`: braid branches of sprinter stories `n`, merged or open (`braid/<number>-story`). */
const prList = (...prs: [string, "MERGED" | "OPEN"][]) => () =>
  ok(prs.map(([n, state], i) => ({ number: 50 + i, url: `https://github.com/x/y/pull/${50 + i}`, state, headRefName: `braid/${n}-story`, headRefOid: "abcdef0123", baseRefName: "main", mergedAt: state === "MERGED" ? "2026-11-20T10:00:00Z" : null, statusCheckRollup: [] })));

async function threeInFlight() {
  const p = fastProject();
  for (const n of ["0002", "0003", "0004"]) {
    const out = await launchCommand(p.root, [n, "--role", "sprinter", "--thread", PM, "--child", `mcp:child:sprinter${n}`], { ...p.opts, t3: t3shows });
    assert.ok(out.stdout.includes(`${n}: sprinter thread mcp:child:sprinter${n} recorded (shared checkout`), out.stdout);
  }
  return p;
}

test("a fourth fast-lane sprinter in flight under one PM is refused naming the three; another PM doesn't count", async () => {
  const { root, opts } = await threeInFlight();
  assert.deepEqual(loadReviews(root).map((r) => [r.id, r.role, (r as { pm?: string }).pm]), [["0002", "sprinter", PM], ["0003", "sprinter", PM], ["0004", "sprinter", PM]]);
  assert.equal((loadReviews(root)[0] as { kept?: { why: string } }).kept?.why, "a sprinter shares its parent's checkout");
  await assert.rejects(run(root, ["0005", "--role", "sprinter", "--thread", PM], opts), /3 fast-lane fixes are already in flight under this PM \(0002, 0003, 0004\)/);
  assert.equal((await run(root, ["0005", "--role", "sprinter", "--thread", "mcp:launch:otherpm99"], opts)).code, 0, "another PM has its own three");
});

test("Done is read as the board reads it: a merged PR frees a slot though the brief says To Do; a stored Done beside an open PR does not", async () => {
  const { root, opts } = await threeInFlight();
  const merged = await run(root, ["0005", "--role", "sprinter", "--thread", PM], { ...opts, gh: prList(["0002", "MERGED"]) });
  assert.equal(merged.code, 0, "0002's PR merged, its brief still To Do");
  const file = join(root, "braids/0003-story/brief.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("status: To Do", "status: Done"));
  git(root, "commit", "-q", "-am", "0003 stored Done");
  await assert.rejects(run(root, ["0005", "--role", "sprinter", "--thread", PM], { ...opts, gh: prList(["0003", "OPEN"]) }), /already in flight/);
});

test("a dropped fast-lane fix frees its slot like a merged one (0162/A)", async () => {
  const { root, opts } = await threeInFlight();
  const file = join(root, "braids/0003-story/brief.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("status: To Do", "status: Dropped"));
  git(root, "commit", "-q", "-am", "0003 dropped");
  assert.equal((await run(root, ["0005", "--role", "sprinter", "--thread", PM], opts)).code, 0, "0003 dropped: two in flight");
});

test("a sprinter --child without --thread is refused and records nothing", async () => {
  const { root, opts } = fastProject();
  await assert.rejects(launchCommand(root, ["0002", "--role", "sprinter", "--child", "mcp:child:sprinter0002"], { ...opts, t3: t3shows }), /needs --thread/);
  assert.deepEqual(loadReviews(root), []);
});

// 0134: a sprinter launch warns when no running programme names its PM thread, and refuses while the story's branch is checked out.
test("a sprinter launch warns on stderr when no running plan has the PM thread, still printing the launch; a plan that names it is quiet", async () => {
  const { root, opts } = fastProject();
  const bare = await run(root, ["0002", "--role", "sprinter", "--thread", PM], opts);
  assert.equal(bare.code, 0);
  assert.ok(bare.json, "the launch is still printed");
  assert.equal(bare.stderr, `warning: no running programme has the PM thread ${PM} in its plan, so the board ties this sprinter to none\n`);
  git(root, "switch", "-q", "-c", "pm/p");
  mkdirSync(join(root, "pm"), { recursive: true });
  writeFileSync(join(root, "pm/p.md"), ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | - | Later | planned", "---", ""].join("\n"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  assert.equal((await run(root, ["0002", "--role", "sprinter", "--thread", PM], opts)).stderr, "");
});

test("a sprinter launch is refused, starting nothing, while the story's branch is checked out in a worktree, naming the folder", async () => {
  const { root, opts } = fastProject();
  const folder = join(root, "..", "wt-0002");
  git(root, "branch", "braid/0002-story");
  git(root, "worktree", "add", "-q", folder, "braid/0002-story");
  await assert.rejects(launchCommand(root, ["0002", "--role", "sprinter", "--thread", PM], opts), (e: Error) => {
    assert.match(e.message, /braid\/0002-story is checked out in .*wt-0002, so the sprinter's worker can't switch to it.*git worktree remove.*nothing was started/);
    return true;
  });
  assert.deepEqual(loadReviews(root), [], "no record");
  git(root, "worktree", "remove", folder);
  assert.equal((await run(root, ["0002", "--role", "sprinter", "--thread", PM], opts)).code, 0, "freed, it launches");
});

test("braid pr wait: a PR URL names its repository; --item refuses a bare number whose head isn't the item's branch", async () => {
  const { prWaitCommand } = (await load("../../dist/commands/pr-wait.js")) as { prWaitCommand: (root: string, args: string[], opts: object) => Promise<{ code: number; stdout: string }> };
  const { root } = project();
  let clock = 0;
  const calls: string[][] = [];
  const view = (head: string) => ({ state: "OPEN", headRefOid: "a".repeat(40), statusCheckRollup: [], number: 3, url: "https://github.com/x/y/pull/3", headRefName: head });
  const gh = (head: string) => (_r: string, a: readonly string[]) => (calls.push([...a]), ok(view(head)));
  const bad = await prWaitCommand(root, ["3", "--item", "0001/B"], { gh: gh("braid/0002-other") });
  assert.equal(bad.code, 2);
  assert.match(bad.stdout, /PR #3 in x\/y is not 0001\/B's \(head braid\/0002-other is 0002's own branch\)/);
  const url = await prWaitCommand(root, ["https://github.com/o/data/pull/3", "--item", "0001/B", "--timeout", "0.001"], { gh: gh("braid/0002-other"), sleep: async (ms: number) => void (clock += ms), now: () => clock });
  assert.notEqual(url.code, 2, url.stdout);
  assert.deepEqual(calls.at(-1)?.slice(0, 5), ["pr", "view", "3", "--repo", "o/data"]);
});

test("a strand of an experiment-labelled braid gets the experimenter line too", async () => {
  const { root, opts } = project();
  git(root, "checkout", "-q", "braid/0001-alpha");
  const file = join(root, "braids/0001-alpha/brief.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("labels: []", "labels: ['experiment']"));
  git(root, "commit", "-q", "-m", "braid label", "braids");
  git(root, "push", "-q", "origin", "braid/0001-alpha");
  git(root, "checkout", "-q", "main");
  const { json } = await run(root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], opts);
  assert.match(json?.["task"] as string, /Also use the braid-experimenter skill/);
});

test("a launch of an item that is not ready names a command that accepts --force, and a wrong --item names the command asked for", async () => {
  const { root, opts } = project();
  // 0001/C waits for 0001/B; it needs labels, or the limits check stops before the ready check.
  git(root, "checkout", "-q", "braid/0001-alpha");
  const third = join(root, "braids/0001-alpha/C-third/brief.md");
  writeFileSync(third, readFileSync(third, "utf8").replace("labels: []", "labels: ['kind:task', 'tier:M']"));
  git(root, "commit", "-q", "-m", "labels of C", "braids");
  git(root, "push", "-q", "origin", "braid/0001-alpha");
  git(root, "checkout", "-q", "main");
  await assert.rejects(run(root, ["0001/C", "--role", "worker", "--thread", "mcp:launch:coord1234"], opts), /0001\/C is not ready: .* \(braid start 0001\/C --no-worktree --force starts it anyway\)/);
  const pr = { number: 7, url: "https://github.com/x/y/pull/7", state: "OPEN", baseRefName: "b", headRefName: "other", headRefOid: "abcdef0123456789abcdef0123456789abcdef01" };
  await assert.rejects(run(root, ["9999", "--role", "review", "--pr", "7"], { ...opts, gh: () => ok(pr) }), /no .*9999/);
  const { itemBranch } = (await load("../../dist/commands/pr-ref.js")) as { itemBranch: (root: string, id: string, command: string) => string };
  assert.throws(() => itemBranch(root, "9999", "facts"), (error: Error) => error.message.includes("braid facts takes") && !error.message.includes("braid braid") && !error.message.includes("pr takes"));
});

test("braid launch --help prints its help line, and an unreadable brief names its file instead of an unexpected failure", () => {
  const { root } = project();
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const help = spawnSync(process.execPath, [cli, "launch", "--help"], { cwd: root, encoding: "utf8" });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /^ {2}launch <id> --role /);
  writeFileSync(join(root, "braids/0001-alpha/brief.md"), "---\nid: '0001'\ndelivery: story\n---\n");
  git(root, "checkout", "-q", "-b", "bad");
  git(root, "commit", "-q", "-m", "bad brief", "braids");
  const bad = spawnSync(process.execPath, [cli, "launch", "0001/B", "--role", "research", "--question", "q"], { cwd: root, encoding: "utf8" });
  assert.equal(bad.status, 2, bad.stderr);
  assert.match(bad.stderr, /^error: braids\/0001-alpha\/brief\.md: /m);
  assert.doesNotMatch(bad.stderr, /unexpected failure/);
});

// 0135/J: with the pace `on` a worker's launch needs a free place.
const THREAD = "mcp:launch:coord1234";
const WORKER = ["0001/B", "--role", "worker", "--thread", THREAD];
const BRANCH_B = "braid/0001/B-second-one";
const { projectName } = (await load("../../dist/pace/gate.js")) as { projectName: (root: string, home: string) => string };
const { recordReview } = (await load("../../dist/braids/reviews.js")) as { recordReview: (root: string, id: string, thread: string, at: string, where: null, role: string) => boolean };
interface Paced {
  readonly mode?: string;
  readonly places?: number | null;
  readonly taken?: readonly { project: string; id: string }[];
  readonly takenAt?: string;
  readonly unread?: readonly string[];
  readonly lease?: boolean;
}
const FULL = [{ project: "shop", id: "0009" }];
/** A home whose acting board counted these places of claude_ok; by default one place, taken by another project's story. */
function pacedHome({ mode = "on", places = 1, taken = FULL, takenAt = NOW.toISOString(), unread = [], lease = true }: Paced = {}): string {
  const h = home();
  if (lease) {
    mkdirSync(join(h, "acting"), { recursive: true });
    writeFileSync(join(h, "acting", "provider-claude_ok.json"), JSON.stringify({ key: "provider-claude_ok", label: "claude_ok", board: "b", pid: process.pid, port: 1, started: NOW.toISOString(), heartbeat: NOW.toISOString() }));
  }
  writeFileSync(join(h, "pace.json"), JSON.stringify({ version: 1, mode, settings: { aimUsed: 95 }, providers: { claude_ok: { places, taken, takenAt, unread } } }));
  return h;
}
const paceText = (h: string) => readFileSync(join(h, "pace.json"), "utf8");
const claimsOf = (h: string) => ((JSON.parse(paceText(h)) as { providers: Record<string, { claims?: { id: string }[] }> }).providers["claude_ok"]?.claims ?? []).map((c) => c.id);
const branchB = (root: string) => git(root, "ls-remote", "--heads", "origin", BRANCH_B);
/** pm/demo on origin with 0001 in its rows and an empty line. */
function inProgramme(root: string): void {
  git(root, "switch", "-q", "-c", "pm/demo");
  mkdirSync(join(root, "pm"), { recursive: true });
  writeFileSync(join(root, "pm", "demo.md"), ["---", "programme: demo", "title: Demo", "goal: g", "state: running", "rows:", "  - P1 | 0001 | Alpha | running", "---", ""].join("\n"));
  git(root, "add", "pm/demo.md");
  git(root, "commit", "-q", "-m", "docs(pm): demo plan");
  git(root, "push", "-q", "origin", "pm/demo");
  git(root, "switch", "-q", "main");
}

test("with the pace only measuring or off, a launch with no free place prints nothing about it and writes nothing", async () => {
  const before = project();
  const plain = await run(before.root, WORKER, before.opts);
  for (const mode of ["shadow", "off"]) {
    const paced = project();
    const h = pacedHome({ mode });
    const file = paceText(h);
    const opts = { ...paced.opts, home: h };
    const out = await run(paced.root, WORKER, opts);
    assert.equal(out.code, 0);
    assert.equal(out.stderr, plain.stderr);
    // The same input, but for the branch's commit, which each repository has its own of.
    const strip = (j: Record<string, unknown> | null) => ({ ...j, task: String(j?.["task"]).replace(/ at [0-9a-f]{8}\./, ".") });
    assert.deepEqual(strip(out.json), strip(plain.json));
    const t3 = () => Promise.resolve(ok({ thread: { branch: "t3/one", worktreePath: "C:/t3/wt-one", pendingRequestCount: 0 } }));
    const child = await launchCommand(paced.root, ["0001/B", "--role", "worker", "--child", "mcp:child:worker0042"], { ...opts, t3 });
    assert.doesNotMatch(child.stdout + child.stderr, /pace/);
    assert.equal(paceText(h), file);
  }
});

test("without a free place a worker's launch exits 4: no branch, no start recorded, pace.json as it was, the braid in its programme's line", async () => {
  const { root, opts } = project();
  inProgramme(root);
  const h = pacedHome();
  const file = paceText(h);
  const out = await run(root, WORKER, { ...opts, home: h, gh: () => ok([]) });
  assert.deepEqual([out.code, out.stdout], [4, ""]);
  assert.equal(out.stderr, "no free place on claude_ok: 1 allowed, 1 taken (shop 0009). Nothing launched.\n0001 waits in its programme's line; its PM is told when a place is free.\n");
  assert.equal(branchB(root), "", "no branch");
  assert.equal(events(root).length, 0, "no start recorded");
  assert.equal(paceText(h), file);
  git(root, "fetch", "-q", "origin");
  assert.match(git(root, "show", "origin/pm/demo:pm/demo.md"), /queue:\n {2}- 0001 /);
  assert.match(git(root, "log", "-1", "--format=%s", "origin/pm/demo"), /queue 0001 at 1: a free place \(by the coordinator\)$/);
});

test("a refused braid outside every programme is told that nobody will tell it; --over-places launches it and takes a place", async () => {
  const { root, opts } = project();
  const h = pacedHome();
  const o = { ...opts, home: h, gh: () => ok([]) };
  const refused = await run(root, WORKER, o);
  assert.equal(refused.code, 4);
  assert.match(refused.stderr, /0001 is in no line, so nobody is told when a place is free: launch it again later, or with --over-places/);
  assert.equal(branchB(root), "");
  const out = await run(root, [...WORKER, "--over-places"], o);
  assert.equal(out.code, 0);
  assert.match(out.stderr, /1 allowed, 1 taken \(shop 0009\); launched all the same \(--over-places\)/);
  assert.deepEqual(claimsOf(h), ["0001/B"]);
  await assert.rejects(run(root, ["0001/B", "--role", "research", "--question", "q", "--over-places"], o), /--over-places goes with --role worker/);
});

test("a free place is taken at the launch, and let go when the branch can't be made", async () => {
  const { root, opts } = project();
  const h = pacedHome({ places: 2 });
  const out = await run(root, WORKER, { ...opts, home: h });
  assert.deepEqual([out.code, out.stderr, claimsOf(h)], [0, "", ["0001/B"]]);
  const broken = project();
  const h2 = pacedHome({ places: 2 });
  git(broken.root, "remote", "set-url", "--push", "origin", join(homes, "no-such.git"));
  await assert.rejects(run(broken.root, WORKER, { ...broken.opts, home: h2 }), /can't push/);
  assert.deepEqual(claimsOf(h2), []);
});

test("with every place taken, a review, a research and a relaunch of an item that had a worker go ahead", async () => {
  const { root, opts } = project();
  const h = pacedHome();
  const file = paceText(h);
  const pr = { number: 7, url: "https://github.com/x/y/pull/7", state: "OPEN", baseRefName: "b", headRefName: BRANCH_B, headRefOid: "abcdef0123456789abcdef0123456789abcdef01" };
  for (const args of [["--role", "review", "--pr", "7"], ["--role", "research", "--question", "q"]]) {
    const out = await run(root, ["0001/B", ...args, "--thread", THREAD], { ...opts, home: h, gh: () => ok(pr) });
    assert.deepEqual([out.code, out.stderr], [0, ""], args.join(" "));
  }
  assert.equal(paceText(h), file);
  recordReview(root, "0001/B", "mcp:child:worker0042", NOW.toISOString(), null, "worker");
  const again = await run(root, WORKER, { ...opts, home: h });
  assert.equal(again.code, 0);
  assert.match(again.stderr, /launched all the same \(it had its place before\)/);
  // An item the count shows has its place: nothing to say.
  const counted = project();
  const h2 = pacedHome({ taken: [{ project: projectName(counted.root, home()), id: "0001/B" }] });
  for (const time of ["first", "second"]) {
    const out = await run(counted.root, WORKER, { ...counted.opts, home: h2 });
    assert.deepEqual([out.code, out.stderr], [0, ""], time);
  }
});

test("a quiet item waits for a place at its next launch like a new one, with a worker record or an open PR; with a free place it goes", async () => {
  const hours = (n: number) => new Date(NOW.getTime() - n * 3_600_000).toISOString();
  const lost = project();
  recordReview(lost.root, "0001/B", "mcp:child:worker0042", hours(25), null, "worker");
  const h = pacedHome();
  const file = paceText(h);
  const refused = await run(lost.root, WORKER, { ...lost.opts, home: h });
  assert.deepEqual([refused.code, refused.stdout, branchB(lost.root), paceText(h)], [4, "", "", file]);
  assert.match(refused.stderr, /^no free place on claude_ok: 1 allowed, 1 taken \(shop 0009\)\. Nothing launched\.\n/);
  for (const mode of ["shadow", "off"]) {
    const other = project();
    recordReview(other.root, "0001/B", "mcp:child:worker0042", hours(25), null, "worker");
    const out = await run(other.root, WORKER, { ...other.opts, home: pacedHome({ mode }) });
    assert.deepEqual([out.code, out.stderr], [0, ""], mode);
  }
  const free = pacedHome({ places: 2 });
  const out = await run(lost.root, WORKER, { ...lost.opts, home: free });
  assert.deepEqual([out.code, out.stderr, claimsOf(free)], [0, "", ["0001/B"]]);
  // No worker on the record here, but its PR is open: the commit on its branch says when it was worked on.
  for (const [age, code] of [[25, 4], [23, 0]] as const) {
    const pr = project();
    git(pr.root, "checkout", "-q", "-b", BRANCH_B, "braid/0001-alpha");
    const commit = spawnSync("git", ["commit", "-q", "--allow-empty", "-m", "work"], { cwd: pr.root, encoding: "utf8", env: { ...process.env, GIT_COMMITTER_DATE: hours(age).replace(".000Z", "Z") } });
    assert.equal(commit.status, 0, commit.stderr);
    git(pr.root, "push", "-q", "origin", BRANCH_B);
    git(pr.root, "checkout", "-q", "main");
    const open = { number: 7, url: "https://github.com/x/y/pull/7", state: "OPEN", headRefName: BRANCH_B, headRefOid: git(pr.root, "rev-parse", BRANCH_B), baseRefName: "braid/0001-alpha", mergedAt: null, statusCheckRollup: [] };
    const said = await run(pr.root, WORKER, { ...pr.opts, src: src([open]), home: pacedHome() });
    assert.equal(said.code, code, `${age} hours: ${said.stderr}`);
  }
});

test("with every place taken, also overbooked, a relaunch after 3 hours or after an answer goes ahead and a new item is refused", async () => {
  const hours = (n: number) => new Date(NOW.getTime() - n * 3_600_000).toISOString();
  const overbooked = [...FULL, { project: "shop", id: "0010" }];
  const recent = project();
  recordReview(recent.root, "0001/B", "mcp:child:worker0042", hours(3), null, "worker");
  const paused = await run(recent.root, WORKER, { ...recent.opts, home: pacedHome({ taken: overbooked }) });
  assert.equal(paused.code, 0, paused.stderr);
  // Two days without work, then the braid's question is answered: it goes ahead on the answer alone.
  const answered = project();
  recordReview(answered.root, "0001/B", "mcp:child:worker0042", hours(48), null, "worker");
  const Rec = (await load("../../dist/braids/requests.js")) as { recordEnded: (root: string, r: object, end: object) => unknown };
  Rec.recordEnded(answered.root, { id: "0001", kind: "question", text: "which one?", at: hours(47), thread: null }, { state: "answered", who: "user", text: "the first", at: hours(0.1) });
  const after = await run(answered.root, WORKER, { ...answered.opts, home: pacedHome({ taken: overbooked }) });
  assert.equal(after.code, 0, after.stderr);
  assert.match(after.stderr, /launched all the same \(it had its place before\)/);
  const fresh = project();
  const refused = await run(fresh.root, WORKER, { ...fresh.opts, home: pacedHome({ taken: overbooked }) });
  assert.equal(refused.code, 4, refused.stderr);
});

test("a count that still shows the braid's finished strand doesn't hold its next one back", async () => {
  const { root, opts } = project();
  const h = pacedHome({ taken: [{ project: projectName(root, home()), id: "0001/A" }] });
  assert.equal((await run(root, WORKER, { ...opts, home: h })).code, 0);
});

const UNKNOWN: readonly (readonly [string, Paced | null, string])[] = [
  ["no acting board", { lease: false }, "no board acts for it"],
  ["no count yet", { places: null }, "no board has counted them yet"],
  ["an old count", { takenAt: "2026-11-21T17:55:00.000Z" }, "the last count is too old"],
  ["a project that can't be read", { taken: [], unread: ["api"] }, "api can't be read"],
  ["an unreadable pace.json", null, "pace.json can't be read"],
];
for (const [name, paced, why] of UNKNOWN) {
  test(`with ${name} a launch goes ahead and says so in one line`, async () => {
    const { root, opts } = project();
    const h = pacedHome(paced ?? {});
    if (paced === null) {
      writeFileSync(join(h, "pace.json"), "{half");
    }
    const file = paceText(h);
    const out = await run(root, WORKER, { ...opts, home: h });
    assert.equal(out.code, 0);
    assert.equal(out.stderr, `note: the places on claude_ok aren't known (${why}), so nothing waited for one\n`);
    assert.equal(paceText(h), file);
  });
}

test("a marked braid's next strand is refused and the braid goes to the front of its line (0135/K)", async () => {
  const { root, opts } = project();
  inProgramme(root);
  git(root, "switch", "-q", "pm/demo");
  const plan = join(root, "pm", "demo.md");
  writeFileSync(plan, readFileSync(plan, "utf8").replace("  - P1 | 0001 | Alpha | running", "  - P1 | 0001 | Alpha | running\n  - P2 | 0002 | Beta | planned\nqueue:\n  - 0002"));
  git(root, "commit", "-q", "-m", "docs(pm): a line", "pm/demo.md");
  git(root, "push", "-q", "origin", "pm/demo");
  git(root, "switch", "-q", "main");
  const marked = [{ project: projectName(root, home()), id: "0001/A", goesBack: true }];
  const out = await run(root, WORKER, { ...opts, home: pacedHome({ taken: marked }), gh: () => ok([]) });
  assert.equal(out.code, 4, out.stderr);
  assert.match(out.stderr, /^0001 goes back to the queue: more braids are at work on claude_ok than it has places \(1\), and it is among the lowest\. Nothing launched\./);
  assert.equal(branchB(root), "");
  git(root, "fetch", "-q", "origin");
  assert.match(git(root, "show", "origin/pm/demo:pm/demo.md"), /queue:\n {2}- 0001 .*\n {2}- 0002/);
});

test("a quiet item whose timed wait has passed, still open on the record, goes ahead without a free place (0135/K)", async () => {
  const hours = (n: number) => new Date(NOW.getTime() - n * 3_600_000).toISOString();
  const { root, opts } = project();
  recordReview(root, "0001/B", "mcp:child:worker0042", hours(48), null, "worker");
  const Rec = (await load("../../dist/braids/requests.js")) as { openRequest: (root: string, r: object) => unknown };
  Rec.openRequest(root, { id: "0001/B", kind: "question", text: "until the release", at: hours(47), thread: null, to: "self", doneWhen: `time:${hours(0.1)}` });
  const out = await run(root, WORKER, { ...opts, home: pacedHome() });
  assert.equal(out.code, 0, out.stderr);
});

// 0135/P: after a refused launch the take, the board and the launch agree that the braid waits for a place.
const { queueCommand } = (await load("../../dist/commands/queue.js")) as { queueCommand: (root: string, args: string[], opts: object) => { stdout: string; stderr: string } };
const Qw: any = await load("../../dist/board/queuewake.js");
const Gate: any = await load("../../dist/pace/gate.js");
const PaceState: any = await load("../../dist/pace/state.js");
const PARALLEL_PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";

/** 0001 with B at work (its worker recorded) and C not started, beside it or waiting for it; a programme whose PM the board can tell. */
async function parallel(beside = true) {
  const p = project();
  git(p.root, "checkout", "-q", "braid/0001-alpha");
  const file = join(p.root, "braids/0001-alpha/C-third/brief.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("'0001/B'", beside ? "'0001/A'" : "'0001/B'").replace("labels: []", "labels: ['kind:task', 'tier:M']"));
  git(p.root, "commit", "-q", "-am", "labels on C", "--allow-empty");
  git(p.root, "push", "-q", "origin", "braid/0001-alpha", `braid/0001-alpha:refs/heads/${BRANCH_B}`);
  git(p.root, "switch", "-q", "-c", "pm/demo");
  mkdirSync(join(p.root, "pm"), { recursive: true });
  writeFileSync(join(p.root, "pm", "demo.md"), ["---", "programme: demo", "title: Demo", "goal: g", `thread: ${PARALLEL_PM}`, "limit: 2", "state: running", "rows:", "  - P1 | 0001 | Alpha | running", "---", ""].join("\n"));
  git(p.root, "add", "pm/demo.md");
  git(p.root, "commit", "-q", "-m", "docs(pm): demo plan");
  git(p.root, "push", "-q", "origin", "pm/demo");
  git(p.root, "switch", "-q", "main");
  writeFileSync(join(p.root, "BRAID.md"), "---\nmain: main\nci: none\nmodels:\n  worker: claude_ok / claude-sonnet-5-5 / effort=medium\n---\n");
  const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, event: object) => unknown };
  recordEvent(p.root, "0001/B", { kind: "started", at: NOW.toISOString(), thread: null, branch: "braid/0001/B-second-one" });
  recordReview(p.root, "0001/B", "mcp:child:worker0042", NOW.toISOString(), null, "worker");
  return p;
}

for (const marked of [true, false]) {
  test(`a refused braid waits for a place, is told once one is free and then launches (${marked ? "marked to go back" : "no mark, the places full"})`, async () => {
    const { root, opts } = await parallel();
    const project = projectName(root, home());
    const mine = { project, id: "0001/B" };
    const h = pacedHome({ places: 1, taken: marked ? [{ ...mine, goesBack: true } as typeof mine, { project: "api", id: "0009" }] : [mine] });
    const sent: string[] = [];
    const wake = Qw.queueWaker(async (_r: string, args: string[]) => (sent.push(args[3] ?? ""), { status: 0, stdout: "", stderr: "" }), () => false, { home: h });
    const { readPlans } = (await load("../../dist/board/plans.js")) as { readPlans: (root: string) => Promise<unknown> };
    const { loadKnownBraids } = (await load("../../dist/braids/branches.js")) as { loadKnownBraids: (root: string) => unknown };
    const { loadLifecycle } = (await load("../../dist/braids/lifecycle.js")) as { loadLifecycle: (root: string) => unknown };
    const good = async () => ({
      board: { programmes: [{ slug: "demo", limit: 2, running: 1, held: null, paused: false }], braids: [{ id: "0001", status: "Working", done: 1 }] },
      sig: { now: NOW, plans: await readPlans(root), lifecycle: loadLifecycle(root), closed: [] },
      t3: { states: new Map() },
      braids: loadKnownBraids(root),
      github: { prs: new Map() },
    });
    const tick = async () => wake({ root, good: await good(), name: project }, NOW, () => undefined);
    const take = () => queueCommand(root, ["--take"], { gh: () => ok([]), now: () => NOW, env: {}, limited: () => false, home: h });
    const launch = () => run(root, ["0001/C", "--role", "worker", "--thread", THREAD], { ...opts, home: h, gh: () => ok([]) });

    await tick();
    assert.equal((await launch()).code, 4);
    assert.equal(take().stdout, "", "no go without a place");
    assert.throws(() => queueCommand(root, ["--take", "1"], { gh: () => ok([]), now: () => NOW, env: {}, limited: () => false, home: h }), /so 0001 stays in the line/);
    await tick();
    assert.deepEqual(sent, [], "the board doesn't say it can go on");

    PaceState.updatePace((pace: any) => ({ pace: { ...pace, providers: { claude_ok: { ...pace.providers.claude_ok, places: 3, taken: pace.providers.claude_ok.taken.map((t: any) => ({ project: t.project, id: t.id })) } } }, result: undefined }), h);
    const waiters = Qw.waitersOf([{ name: project, root, good: await good() }], () => false);
    assert.deepEqual(waiters.map((w: any) => [w.braid, w.started]), [["0001", true]]);
    const state = PaceState.readPace(h).providers.claude_ok;
    const turns = Gate.turnsAfter(state.turns, { places: state.places, taken: state.taken, waiters, stay: false }, NOW).turns;
    PaceState.updatePace((pace: any) => ({ pace: { ...pace, providers: { claude_ok: { ...state, turns } } }, result: undefined }), h);
    await tick();
    await tick();
    assert.equal(sent.length, 1, sent.join("\n"));
    assert.match(sent[0] ?? "", /a place is free on claude_ok; the next is 0001 of pm\/demo \(already started\)/);
    assert.equal(take().stdout, "0001\n");
    const out = await launch();
    assert.deepEqual([out.code, claimsOf(h)], [0, ["0001/C"]], out.stderr);
  });
}

for (const marked of [true, false]) {
  test(`the strand at work is relaunched while its braid waits in the line for another (${marked ? "marked to go back" : "no mark"}) (0135/P)`, async () => {
    const { root, opts } = await parallel();
    const mine = { project: projectName(root, home()), id: "0001/B" };
    const full = (mode: string) => pacedHome({ mode, places: 1, taken: marked ? [{ ...mine, goesBack: true } as typeof mine, { project: "api", id: "0009" }] : [mine] });
    const h = full("on");
    const launch = (item: string, over: object) => run(root, [item, "--role", "worker", "--thread", THREAD], { ...opts, gh: () => ok([]), ...over });
    assert.equal((await launch("0001/C", { home: h })).code, 4);
    git(root, "fetch", "-q", "origin");
    const tip = git(root, "rev-parse", "origin/pm/demo");
    const out = await launch("0001/B", { home: h });
    assert.equal(out.code, 0, out.stderr);
    assert.ok(out.json);
    git(root, "fetch", "-q", "origin");
    assert.equal(git(root, "rev-parse", "origin/pm/demo"), tip, "the braid stays in the line, at its position");
    // Only the item that goes on passes: the strand to start is refused by the line, with the places full and with one free.
    for (const places of [1, 3]) {
      await assert.rejects(launch("0001/C", { home: pacedHome({ places, taken: [mine, { project: "api", id: "0009" }].slice(0, places === 1 ? 1 : 2) }) }), /stands in the line/, `${places} places`);
    }
    for (const mode of ["shadow", "off"]) {
      await assert.rejects(launch("0001/B", { home: full(mode) }), /has started and stands in the line/, mode);
    }
    const Holds: any = await load("../../dist/braids/holds.js");
    Holds.holdBraid(root, "0001", { words: "freeze", who: "user", waitsFor: null, thread: "", at: NOW });
    await assert.rejects(launch("0001/B", { home: h }), /freeze/);
  });
}

test("a relaunch from the line leaves the braid's turn for the free place (0135/P)", async () => {
  const { root, opts } = await parallel();
  const mine = { project: projectName(root, home()), id: "0001/B" };
  const h = pacedHome({ places: 1, taken: [mine] });
  const launch = (item: string) => run(root, [item, "--role", "worker", "--thread", THREAD], { ...opts, home: h, gh: () => ok([]) });
  assert.equal((await launch("0001/C")).code, 4);
  const turn = { project: mine.project, programme: "demo", braid: "0001", started: true, state: "told", at: NOW.toISOString() };
  PaceState.updatePace((pace: any) => ({ pace: { ...pace, providers: { claude_ok: { ...pace.providers.claude_ok, places: 2, turns: [turn] } } }, result: undefined }), h);
  assert.equal((await launch("0001/B")).code, 0);
  assert.deepEqual(PaceState.readPace(h).providers.claude_ok.turns, [turn]);
  assert.equal(queueCommand(root, ["--take"], { gh: () => ok([]), now: () => NOW, env: {}, limited: () => false, home: h }).stdout, "0001\n");
  const out = await launch("0001/C");
  assert.deepEqual([out.code, PaceState.readPace(h).providers.claude_ok.turns], [0, []], out.stderr);
});

test("finishing never waits: a braid in the line with only a recent item is taken and relaunched without a place (0135/P)", async () => {
  const { root, opts } = await parallel(false);
  const h = pacedHome();
  queueCommand(root, ["1"], { gh: () => ok([]), now: () => NOW, env: {} });
  assert.equal(queueCommand(root, ["--take"], { gh: () => ok([]), now: () => NOW, env: {}, limited: () => false, home: h }).stdout, "0001\n");
  const out = await run(root, WORKER, { ...opts, home: h });
  assert.equal(out.code, 0, out.stderr);
});

test("with the pace only measuring or off, a braid in the line with a strand beside one at work is taken and launches as before (0135/P)", async () => {
  for (const mode of ["shadow", "off"]) {
    const { root, opts } = await parallel();
    const h = pacedHome({ mode });
    const file = paceText(h);
    queueCommand(root, ["1"], { gh: () => ok([]), now: () => NOW, env: {} });
    const taken = queueCommand(root, ["--take"], { gh: () => ok([]), now: () => NOW, env: {}, limited: () => false, home: h });
    assert.equal(taken.stdout, "0001\n", mode);
    assert.doesNotMatch(taken.stderr, /place/);
    const out = await run(root, ["0001/C", "--role", "worker", "--thread", THREAD], { ...opts, home: h });
    assert.deepEqual([out.code, out.stderr, paceText(h)], [0, "", file], mode);
  }
});

test("an item whose start is on the record, with no worker recorded, relaunches without a place (0135/P)", async () => {
  const { root, opts } = project();
  const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, event: object) => unknown };
  recordEvent(root, "0001/B", { kind: "started", at: NOW.toISOString(), thread: null, branch: BRANCH_B });
  git(root, "push", "-q", "origin", `braid/0001-alpha:refs/heads/${BRANCH_B}`);
  const out = await run(root, WORKER, { ...opts, home: pacedHome() });
  assert.equal(out.code, 0, out.stderr);
});

// 0214: an item's extra PR (an early part, a follow-up) on a branch that isn't its own.
/** `project()` with a Done story 0002 and an origin that reads as github.com/x/y. */
function extraProject() {
  const r = project();
  mkdirSync(join(r.root, "braids/0002-done"), { recursive: true });
  writeFileSync(join(r.root, "braids/0002-done/brief.md"), "---\nid: '0002'\ntitle: \"Done one\"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  git(r.root, "add", "braids/0002-done");
  git(r.root, "commit", "-q", "-m", "a done story");
  const bare = join(r.root, "..", "github.com", "x", "y.git");
  mkdirSync(join(bare, ".."), { recursive: true });
  renameSync(join(r.root, "..", "remote.git"), bare);
  git(r.root, "remote", "set-url", "origin", bare.replaceAll("\\", "/"));
  git(r.root, "push", "-q", "origin", "main", "main:early/0002-part");
  return r;
}
const EXTRA_URL = "https://github.com/x/y/pull/9";
const extraPr = (headRefName: string, headRefOid = "b".repeat(40)) => ({ number: 9, url: EXTRA_URL, state: "OPEN", baseRefName: "main", headRefName, headRefOid, statusCheckRollup: [] });

test("0214: a review launches for an extra PR by its URL, also of a Done braid, and goes on its record", async () => {
  for (const head of ["early/0002-part", "docs/0002-notes"]) {
    const { root, opts } = extraProject();
    const out = await run(root, ["0002", "--role", "review", "--pr", EXTRA_URL], { ...opts, gh: () => ok(extraPr(head)) });
    assert.ok((out.json?.["task"] as string).includes(`PR: ${EXTRA_URL}`));
    assert.match(out.json?.["task"] as string, /This is an extra PR of 0002, not the item's own/);
    assert.ok(out.stderr.includes(`PR #9's head ${head} is not 0002's own branch (braid/0002-done): taken for 0002 by its URL\n`), out.stderr);
    const t3 = () => Promise.resolve(ok({ thread: { branch: "t3/x", worktreePath: "C:/t3/x", pendingRequestCount: 0 } }));
    await launchCommand(root, ["0002", "--role", "review", "--child", "mcp:child:review0214"], { ...opts, t3 });
    assert.deepEqual(loadReviews(root).map((r) => [r.id, r.thread]), [["0002", "mcp:child:review0214"]]);
  }
});

test("0214: a bare number on a branch that isn't the item's is refused, and the URL it gives works", async () => {
  const { root, opts } = extraProject();
  const gh = () => ok(extraPr("early/0002-part"));
  let hint = "";
  await assert.rejects(run(root, ["0002", "--role", "review", "--pr", "9"], { ...opts, gh }), (e: Error) => {
    hint = /pass its full URL, (\S+?);/.exec(e.message)?.[1] ?? "";
    return /is not 0002's \(head early\/0002-part\)/.test(e.message);
  });
  assert.equal(hint, EXTRA_URL);
  assert.equal((await run(root, ["0002", "--role", "review", "--pr", hint], { ...opts, gh })).code, 0);
  // A branch that `accept` reads as the item's own gets no extra-PR line.
  const own = await run(root, ["0002", "--role", "review", "--pr", EXTRA_URL], { ...opts, gh: () => ok(extraPr("braid/0002-again")) });
  assert.ok(!(own.json?.["task"] as string).includes("extra PR"));
});

test("0214: another braid's or strand's own branch is refused by number and by URL, with no URL advised", async () => {
  const { root, opts } = extraProject();
  for (const [id, head, owner] of [["0002", "braid/0001-alpha", "0001"], ["0001/B", "braid/0001/A-first-one", "0001/A"], ["0001/B", "braid/0001-alpha", "0001"]] as const) {
    for (const raw of ["9", EXTRA_URL]) {
      await assert.rejects(run(root, [id, "--role", "review", "--pr", raw], { ...opts, gh: () => ok(extraPr(head)) }), (e: Error) => e.message.includes(`head ${head} is ${owner}'s own branch`) && !e.message.includes("URL"));
    }
  }
});

test("0214: braid facts takes an extra PR by its URL and refuses its bare number", async () => {
  const { factsCommand } = (await load("../../dist/commands/facts.js")) as { factsCommand: (root: string, args: string[], opts: object) => Promise<string> };
  const { root } = extraProject();
  const gh = () => ok(extraPr("early/0002-part", git(root, "rev-parse", "main").trim()));
  await assert.rejects(factsCommand(root, ["9", "--item", "0002"], { gh }), /pass its full URL, https:\/\/github\.com\/x\/y\/pull\/9; nothing was changed$/);
  assert.match(await factsCommand(root, [EXTRA_URL, "--item", "0002"], { gh }), /\nPR #9's head early\/0002-part is not 0002's own branch \(braid\/0002-done\): taken for 0002 by its URL\n/);
  assert.doesNotMatch(await factsCommand(root, [EXTRA_URL, "--item", "0002"], { gh }), /no braid item found/);
  await assert.rejects(factsCommand(root, [EXTRA_URL, "--item", "0002"], { gh: () => ok(extraPr("braid/0001-alpha")) }), /is 0001's own branch/);
});

test("0214: braid pr wait takes an extra PR by its URL and refuses its bare number", async () => {
  const { prWaitCommand } = (await load("../../dist/commands/pr-wait.js")) as { prWaitCommand: (root: string, args: string[], opts: object) => Promise<{ code: number; stdout: string }> };
  const { root } = extraProject();
  let clock = 0;
  const wait = (raw: string, head: string) => prWaitCommand(root, [raw, "--item", "0002", "--timeout", "0.001"], { gh: () => ok(extraPr(head)), sleep: async (ms: number) => void (clock += ms), now: () => clock });
  const bare = await wait("9", "early/0002-part");
  assert.equal(bare.code, 2);
  assert.match(bare.stdout, /pass its full URL, https:\/\/github\.com\/x\/y\/pull\/9;/);
  const url = await wait(EXTRA_URL, "early/0002-part");
  assert.notEqual(url.code, 2, url.stdout);
  assert.match(url.stdout, /taken for 0002 by its URL\n$/);
  assert.equal((await wait(EXTRA_URL, "braid/0001-alpha")).code, 2);
});

test("0214: braid launch takes reviewer for review, and braid limits takes review for reviewer", async () => {
  const { limitsCommand } = (await load("../../dist/commands/limits.js")) as { limitsCommand: (root: string, args: string[], opts: object) => { stdout: string; code: number } };
  const { root, opts } = project();
  const gh = () => ok(extraPr("braid/0001/B-second-one"));
  const { json } = await run(root, ["0001/B", "--role", "reviewer", "--pr", "9"], { ...opts, gh });
  assert.equal(json?.["role"], "review");
  const at = { caches, now: NOW, home: opts.home };
  assert.equal(limitsCommand(root, ["--role", "review"], at).stdout, limitsCommand(root, ["--role", "reviewer"], at).stdout);
});
