import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

const scratch = mkdtempSync(join(tmpdir(), "braid-facts-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { factsCommand, recapCommand, expectedSize } = (await load("../dist/commands/facts.js")) as {
  factsCommand: (root: string, args: string[], opts: object) => Promise<string>;
  recapCommand: (root: string, args: string[], opts: object) => Promise<string>;
  expectedSize: (brief: string) => number | null;
};
const { resetGithubMemory } = (await load("../dist/board/github.js")) as { resetGithubMemory: () => void };
beforeEach(() => resetGithubMemory());

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const ok = (data: unknown) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
const brief = (size: string, labels = "[]") => `---\nid: '0001'\ntitle: "Alpha story"\nstatus: In Progress\nlabels: ${labels}\ndependencies: []\n---\n\n## Goal\n\nx\n\nExpected size: ${size}\n`;

/** A repository with a bare remote and PR 7 from braid/0001-alpha into main; `change` edits the worker's clone before the commit. */
function world(size: string, change: (put: (path: string, text: string) => void, rm: (path: string) => void) => void, report = "", labels = "[]") {
  const base = mkdtempSync(join(scratch, "w-"));
  const root = join(base, "proj");
  const worker = join(base, "worker");
  git(base, "init", "-q", "--bare", "-b", "main", "remote.git");
  git(base, "init", "-q", "-b", "main", root);
  for (const dir of [root]) {
    configureRepo(dir, { user: ["t", "t@example.com"] });
  }
  const put = (dir: string) => (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  put(root)("BRAID.md", "---\nmain: main\nci: [verify]\n---\n");
  put(root)("test/old.test.ts", "test('a', () => {});\n");
  put(root)("braids/0001-alpha/brief.md", brief(size, labels));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "remote", "add", "origin", join(base, "remote.git"));
  git(root, "push", "-q", "origin", "main");
  git(base, "clone", "-q", join(base, "remote.git"), "worker");
  configureRepo(worker, { user: ["w", "w@example.com"] });
  git(worker, "checkout", "-q", "-b", "braid/0001-alpha");
  change(put(worker), (path) => rmSync(join(worker, path)));
  if (report !== "") {
    put(worker)("braids/0001-alpha/report.md", report);
  }
  git(worker, "add", "-A");
  git(worker, "commit", "-q", "-m", "feat: x");
  git(worker, "push", "-q", "origin", "braid/0001-alpha");
  const head = git(worker, "rev-parse", "HEAD");
  const rollup = [{ name: "verify", conclusion: "SUCCESS", status: "COMPLETED" }];
  const gh = (_r: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return ok([{ number: 7, url: "u/7", state: "OPEN", headRefName: "braid/0001-alpha", statusCheckRollup: rollup }]);
    }
    return ok({ number: 7, url: "u/7", state: "OPEN", baseRefName: "main", headRefName: "braid/0001-alpha", headRefOid: head, mergeable: "MERGEABLE", statusCheckRollup: rollup });
  };
  return { root, head, gh };
}

test("expectedSize takes the number of lines, the upper bound of a range", () => {
  assert.equal(expectedSize(brief("about 40 to 80 lines in 4 files")), 80);
  assert.equal(expectedSize(brief("about 250 to 400 lines with tests")), 400);
  assert.equal(expectedSize(brief("about 30 lines in 2 files")), 30);
  assert.equal(expectedSize(brief("about 10-20 lines")), 20);
  assert.equal(expectedSize(brief("about 3 files")), null);
  // 22hu, 9qef: a thousands comma is part of the number.
  assert.equal(expectedSize(brief("about 1,200 lines")), 1200);
  assert.equal(expectedSize(brief("about 1,050 lines in 9 files")), 1050);
  assert.equal(expectedSize(brief("about 800 to 1,500 lines")), 1500);
  assert.equal(expectedSize(brief("12 files, 40 lines")), 40);
  assert.equal(expectedSize("## Goal\n\nnothing\n"), null);
});

test("braid facts: a plain change shows no stop-case fact", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "export const a = 1;\n"));
  const out = await factsCommand(w.root, ["7"], { gh: w.gh });
  assert.match(out, /^PR #7: main <- braid\/0001-alpha at [0-9a-f]{40}\n/);
  assert.match(out, /no stop-case facts/);
});

test("braid facts: a change under autonomy/ is a process fact", async () => {
  const w = world("about 100 lines", (put) => put("autonomy/steady.md", "x\n"));
  const out = await factsCommand(w.root, ["7"], { gh: w.gh });
  assert.match(out, /^process: workflow, BRAID\.md, AGENTS\.md, CLAUDE\.md, skill or autonomy preset changed: autonomy\/steady\.md$/m);
});

test("braid facts: dependency, process, deleted test and skip markers each name their case", async () => {
  const w = world("about 100 lines", (put, rm) => {
    put("package.json", "{}\n");
    put(".agents/skills/x/SKILL.md", "x\n");
    put("AGENTS.md", "x\n");
    rm("test/old.test.ts");
    put("test/new.test.ts", "test.skip('a', () => {});\n");
  });
  const out = await factsCommand(w.root, ["#7"], { gh: w.gh });
  assert.match(out, /^dependency: manifest or lockfile changed: package\.json$/m);
  assert.match(out, /^process: workflow, BRAID\.md, AGENTS\.md, CLAUDE\.md, skill or autonomy preset changed: .*AGENTS\.md.*SKILL\.md|^process: workflow.*: .*SKILL\.md.*AGENTS\.md/m);
  assert.match(out, /^process: deleted test: test\/old\.test\.ts$/m);
  assert.match(out, /^process: skip or only marker added or removed: test\/new\.test\.ts$/m);
  assert.doesNotMatch(out, /quality or scope/);
});

test("braid facts: a diff over twice the expected size is a quality or scope fact", async () => {
  const w = world("about 10 lines", (put) => put("src/big.ts", "x\n".repeat(60)));
  const out = await factsCommand(w.root, ["7"], { gh: w.gh });
  assert.match(out, /^quality or scope: \d+ lines changed, over twice the brief's expected size of 10$/m);
});

test("braid facts: lines under braids/ are not counted in the size fact", async () => {
  const w = world("about 10 lines", (put) => {
    put("braids/0001-alpha/report.md", "x\n".repeat(200));
    put("src/small.ts", "x\n".repeat(5));
  });
  const out = await factsCommand(w.root, ["7"], { gh: w.gh });
  assert.doesNotMatch(out, /quality or scope/);
});

test("braid facts: names the merge gate and whether it runs on this PR's merge", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "a\n"));
  const out = await factsCommand(w.root, ["7"], { gh: w.gh });
  assert.doesNotMatch(out, /merge gate/);
  const gate = (on: string) => writeFileSync(join(w.root, "BRAID.md"), `---\nmain: main\nci: [verify]\nmerge-gate: "python gate.py --pr <pr>"\n${on}---\n`);
  gate("");
  assert.match(await factsCommand(w.root, ["7"], { gh: w.gh }), /^merge gate: python gate\.py --pr <pr> \(runs on this merge\)$/m);
  gate("merge-gate-on: [strand]\n");
  assert.match(await factsCommand(w.root, ["7"], { gh: w.gh }), /^merge gate: python gate\.py --pr <pr> \(not on this merge: merge-gate-on is \[strand\]\)$/m);
  gate("merge-gate-on: [main]\n");
  assert.match(await factsCommand(w.root, ["7"], { gh: w.gh }), /\(runs on this merge\)$/m);
});

test("braid facts: bad arguments are usage errors", async () => {
  const w = world("about 10 lines", (put) => put("a.txt", "a\n"));
  await assert.rejects(factsCommand(w.root, [], { gh: w.gh }), /usage: braid facts/);
  await assert.rejects(factsCommand(w.root, ["x"], { gh: w.gh }), /usage: braid facts/);
});

test("braid recap: drafts the recap from report.md, the PR head and checks, and the facts", async () => {
  const report = "# Report\n\n## What changed\n\n- added facts\n- added recap\n\nDecisions: none\n\nFor later items: none\n\nNeeds the user: `none`\n";
  const w = world("about 10 lines", (put) => put("package.json", "{}\n"), report);
  const out = await recapCommand(w.root, ["1"], { gh: w.gh });
  assert.match(out, /^\*\*0001: Alpha story\*\* — ready for your merge\. PR: u\/7 at [0-9a-f]{40}$/m);
  assert.match(out, /\*\*Done:\*\* - added facts\n- added recap/);
  assert.match(out, /^\*\*Needs the user:\*\* dependency \(facts\): manifest or lockfile changed: package\.json$/m);
  assert.match(out, /^checks: verify passing \(green on this head\)$/m);
  assert.match(out, /^braid log line: 0001 merged: PR #7, [0-9a-f]{7}\. Done: <edit: short report>\. For later items: none\. Plan changes: <edit: or none>\. User decided: <edit: or none>\. \(Alpha story; checks green; needs the user: see recap\)$/m);
  assert.match(out, /^\*\*Screenshots:\*\* none$/m);
});

test("braid recap: a report without a What changed or Done section gives its opening text as Done, not the placeholder", async () => {
  const report = "# 0001: Alpha\n\nFixed the thing and added a test.\n\n- one\n\n## Verified\n\n- gate\n\nNeeds the user: `none`\n";
  const w = world("about 10 lines", (put) => put("a.txt", "a\n"), report);
  const out = await recapCommand(w.root, ["1"], { gh: w.gh });
  assert.match(out, /\*\*Done:\*\* Fixed the thing and added a test\.\n\n- one\n/);
  assert.doesNotMatch(out, /Done:\*\* <edit/);
});

test("braid recap: a ui item gets a Screenshots placeholder and a size fact keeps the full case name", async () => {
  const w = world("about 10 lines", (put) => put("src/big.ts", "x\n".repeat(60)), "## What changed\n\n- a\n", "[ui]");
  const out = await recapCommand(w.root, ["0001"], { gh: w.gh });
  assert.match(out, /^\*\*Screenshots:\*\* <edit: /m);
  assert.match(out, /^\*\*Needs the user:\*\* quality or scope \(facts\): /m);
});

test("braid recap: no facts and a quiet worker gives Needs the user: none; a missing PR is refused", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "a\n"), "## What changed\n\n- a\n\nNeeds the user: none\n");
  const out = await recapCommand(w.root, ["0001"], { gh: w.gh });
  assert.match(out, /^\*\*Needs the user:\*\* none$/m);
  const none = (_r: string, args: readonly string[]) => (args[1] === "list" ? ok([]) : w.gh(_r, args));
  await assert.rejects(recapCommand(w.root, ["0001"], { gh: none }), /0001 has no PR/);
  await assert.rejects(recapCommand(w.root, ["nope"], { gh: w.gh }), /usage: braid recap/);
});

test("braid recap: Sweep due appears only at 3 or more open leftovers, with no entries or ideas", async () => {
  const w = world("about 10 lines", (put) => put("a.txt", "a\n"));
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const note = (...args: string[]) => {
    const r = spawnSync(process.execPath, [cli, "note", ...args], { cwd: w.root, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  };
  note("--idea", "An idea");
  note("Secret one", "--from", "0001/A");
  note("Secret two", "--from", "0001/A");
  const quiet = await recapCommand(w.root, ["1"], { gh: w.gh });
  assert.doesNotMatch(quiet, /Sweep due|inbox|Secret/i);
  note("Secret three", "--from", "user");
  const out = await recapCommand(w.root, ["1"], { gh: w.gh });
  assert.equal(out.trimEnd().split("\n").at(-1), "Sweep due: 3 open leftovers");
  assert.doesNotMatch(out, /Secret|idea/i);
});

test("braid recap: carries the item's Decided: entries under Decisions, a final PR's those of its strands too", async () => {
  const log = (at: string, text: string) => `## ${at}Z\n\n${text}\n`;
  const w = world("about 10 lines", (put) => {
    put("braids/0001-alpha/log-2026-11-19-abcdef01.md", `${log("2026-11-19 10:00", "Decided: kept the old flag.\nSecond line.")}\n${log("2026-11-20 09:00", "Merged strand A.")}\n${log("2026-11-21 08:00", "Decided: braid-level choice")}`);
    put("braids/0001-alpha/A-first/brief.md", "---\nid: '0001/A'\ntitle: \"A\"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
    put("braids/0001-alpha/A-first/log-2026-11-20-12345678.md", log("2026-11-20 11:30", "Decided: strand choice"));
  });
  const out = await recapCommand(w.root, ["0001"], { gh: w.gh });
  const decided = out.split("\n").filter((l) => /^- \d{4}-\d{2}-\d{2} /.test(l) && l.includes("Decided:"));
  assert.deepEqual(decided, ["- 2026-11-19 0001: Decided: kept the old flag. Second line.", "- 2026-11-20 0001/A: Decided: strand choice", "- 2026-11-21 0001: Decided: braid-level choice"]);
  assert.ok(out.indexOf("**Decisions:**") < out.indexOf("- 2026-11-19 0001"));
  assert.doesNotMatch(out, /Merged strand A/);
});

test("braid recap: a strand-only recap puts the Decided: lines first under Decisions, never below the placeholder", async () => {
  const log = "## 2026-11-20 11:30Z\n\nDecided: strand choice\n";
  const files = (put: (path: string, text: string) => void) => put("braids/0001-alpha/A-first/brief.md", "---\nid: '0001/A'\ntitle: \"A\"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  const recap = async (report: string) => {
    resetGithubMemory();
    const w = world("about 10 lines", (put) => {
      files(put);
      put("braids/0001-alpha/A-first/log-2026-11-20-12345678.md", log);
    }, report);
    const out = await recapCommand(w.root, ["0001"], { gh: w.gh });
    return out.slice(out.indexOf("**Decisions:**"), out.indexOf("**Deviations:**"));
  };
  const line = "- 2026-11-20 0001/A: Decided: strand choice\n";
  assert.equal(await recap(""), `**Decisions:**\n${line}`);
  assert.equal(await recap("# Report\n\nDecisions: None.\n"), `**Decisions:**\n${line}`);
  assert.equal(await recap("# Report\n\nDecisions: kept the name\n"), `**Decisions:**\n${line}- kept the name\n`);
});

test("braid facts: with ci: all, no reported check is not green, and all green is", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "export const a = 1;\n"));
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\nci: all\n---\n");
  const none = (_r: string, args: readonly string[]) => {
    const out = JSON.parse(w.gh(_r, args).stdout) as Record<string, unknown>;
    return ok(Array.isArray(out) ? out.map((p) => ({ ...p, statusCheckRollup: [] })) : { ...out, statusCheckRollup: [] });
  };
  assert.match(await recapCommand(w.root, ["1"], { gh: none }), /^checks: {2}\(ci: all, but no check is reported on [0-9a-f]{7}\)$/m);
  assert.match(await recapCommand(w.root, ["1"], { gh: w.gh }), /^checks: verify passing \(green on this head\)$/m);
});

test("braid recap: the git processes don't grow with the briefs and logs at the PR head (no `git show` per file)", async () => {
  const log = (at: string, text: string) => `## ${at}Z\n\n${text}\n`;
  const w = world("about 10 lines", (put) => {
    for (let i = 2; i < 14; i++) {
      put(`braids/00${String(i).padStart(2, "0")}-other/brief.md`, `---\nid: '00${String(i).padStart(2, "0")}'\ntitle: "O"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
    }
    for (const strand of ["A", "B", "C", "D"]) {
      put(`braids/0001-alpha/${strand}-s/brief.md`, `---\nid: '0001/${strand}'\ntitle: "S"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
      put(`braids/0001-alpha/${strand}-s/log-2026-11-20-1234567${strand.charCodeAt(0) % 10}.md`, log("2026-11-20 11:30", `Decided: choice ${strand}`));
    }
  });
  const file = join(scratch, "trace-recap.txt");
  const saved = process.env["BRAID_TRACE_PROCESSES"];
  process.env["BRAID_TRACE_PROCESSES"] = file;
  let out: string;
  try {
    out = await recapCommand(w.root, ["0001"], { gh: w.gh });
  } finally {
    if (saved === undefined) delete process.env["BRAID_TRACE_PROCESSES"];
    else process.env["BRAID_TRACE_PROCESSES"] = saved;
  }
  const seen = readFileSync(file, "utf8").split("\n").filter(Boolean);
  assert.ok(seen.length > 0, "the trace saw no process at all");
  assert.deepEqual(seen.filter((l) => /^git show \S+(brief\.md|log-\S+\.md)$/.test(l)), [], "a `git show` per brief or log is back");
  assert.equal(seen.filter((l) => l.startsWith("git cat-file --batch")).length, 2, "one batch for the briefs, one for the logs");
  assert.equal(out.split("\n").filter((l) => /^- \d{4}-\d{2}-\d{2} 0001\/[A-D]: Decided: choice/.test(l)).length, 4);
});

test("braid facts: a PR URL in another repository is refused, and --item refuses a bare number that isn't the item's PR", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "export const a = 1;\n"));
  const seen: string[][] = [];
  const gh = (r: string, args: readonly string[]) => (seen.push([...args]), w.gh(r, args));
  await assert.rejects(factsCommand(w.root, ["https://github.com/o/data/pull/7"], { gh }), /PR #7 is in o\/data, not in this repository/);
  assert.deepEqual(seen[0]?.slice(0, 5), ["pr", "view", "7", "--repo", "o/data"]);
  const moved = (r: string, args: readonly string[]) => {
    const out = w.gh(r, args);
    return { ...out, stdout: JSON.stringify({ ...JSON.parse(out.stdout), headRefName: "braid/0002-other" }) };
  };
  await assert.rejects(factsCommand(w.root, ["7", "--item", "0001"], { gh: moved }), /PR #7 in .* is not 0001's \(head braid\/0002-other is 0002's own branch\)/);
  assert.match(await factsCommand(w.root, ["7", "--item", "0001"], { gh: w.gh }), /^PR #7: main <- braid\/0001-alpha/);
  await assert.rejects(factsCommand(w.root, ["x"], { gh: w.gh }), /usage: braid facts <pr number or PR URL>/);
});

test("ixzl: a braid id given as the PR number is refused with the --item hint", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "export const a = 1;\n"));
  await assert.rejects(factsCommand(w.root, ["0108"], { gh: w.gh }), /"0108" looks like a braid id, not a PR number.*--item 0108/);
  await assert.rejects(factsCommand(w.root, ["#0108"], { gh: w.gh }), /looks like a braid id/);
});

test("bzvy: a PR URL of this repository is checked against --item; another repository's URL is used as given", async () => {
  const w = world("about 100 lines", (put) => put("src/a.ts", "export const a = 1;\n"));
  spawnSync("git", ["remote", "set-url", "origin", "https://github.com/o/r.git"], { cwd: w.root });
  const moved = (r: string, args: readonly string[]) => {
    const out = w.gh(r, args);
    return { ...out, stdout: JSON.stringify({ ...JSON.parse(out.stdout), headRefName: "braid/0002-other" }) };
  };
  await assert.rejects(factsCommand(w.root, ["https://github.com/o/r/pull/7", "--item", "0001"], { gh: moved }), /PR #7 in .* is not 0001's \(head braid\/0002-other is 0002's own branch\)/);
  // Another repository's PR: the item check doesn't apply (the existing refusal about the checkout does).
  await assert.rejects(factsCommand(w.root, ["https://github.com/o/data/pull/7", "--item", "0001"], { gh: moved }), /PR #7 is in o\/data, not in this repository/);
});
