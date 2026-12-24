import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { acceptCommand, brief, git, load, resetGithubMemory, scratch, TICKED, world } from "./support/done-fixtures.ts";

// The two checks in code of what 0090 asks for (0091): `braid check` on a brief's proof lines, `braid accept`
// on a report's `## Verified` and `## Assumed or not checked`, from braid 0091 or BRAID.md's `evidence-from`.

const { checkBraids } = (await load("../../dist/braids/check.js")) as {
  checkBraids: (root: string, opts?: object) => { errors: string[] };
};

/** A folder with the given files, checked. */
function check(files: Record<string, string>): string[] {
  const root = mkdtempSync(join(scratch, "check-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return checkBraids(root, { related: false }).errors;
}

const completion = (...lines: string[]) => `\n\n## Completion\n\n${lines.join("\n")}\n`;
const BARE = completion("- [ ] The gate passes", "- [x] A test covers it");
const WHY = "(checked from braid 0091; set evidence-from in BRAID.md to move the cutoff)";
const md = (...keys: string[]) => ["---", "main: main", "ci: [verify]", ...keys, "---", ""].join("\n");

test("a Completion box without a Proof: line is an error from braid 0091, naming the file, line and box; 0090 is not checked", () => {
  assert.deepEqual(check({ "braids/0090-old/brief.md": brief("0090", "To Do", BARE) }), []);
  assert.deepEqual(check({ "braids/0091-new/brief.md": brief("0091", "To Do", BARE) }), [
    `braids/0091-new/brief.md: line 16: Completion box has no Proof: line on the next line (indent it two spaces: "  Proof: <how it is proved>"): "The gate passes" ${WHY}`,
    `braids/0091-new/brief.md: line 17: Completion box has no Proof: line on the next line (indent it two spaces: "  Proof: <how it is proved>"): "A test covers it" ${WHY}`,
  ]);
});

test("the proof must be the very next line, two spaces in from the box, and start with Proof:", () => {
  const at = (...lines: string[]) => check({ "braids/0091-new/brief.md": brief("0091", "To Do", completion(...lines)) }).length;
  assert.equal(at("- [ ] a", "  Proof: the gate.", "- [X] b", "  Proof: a test.", "  - held equal: data", "  - [ ] a nested box", "    Proof: more."), 0);
  assert.equal(at("- [ ] a", "", "  Proof: after a blank line."), 1);
  assert.equal(at("- [ ] a", "  - held equal: data, machine", "  Proof: too late."), 1);
  assert.equal(at("- [ ] a", "Proof: not indented."), 1);
  assert.equal(at("- [ ] a", "    Proof: indented too far."), 1);
  assert.equal(at("- [x] a"), 1);
  // CRLF files read the same.
  assert.equal(check({ "braids/0091-new/brief.md": brief("0091", "To Do", completion("- [ ] a", "  Proof: x.")).replaceAll("\n", "\r\n") }).length, 0);
});

test("only boxes under ## Completion are checked, and a box in a code fence is an example", () => {
  const body = "\n\n## Plan\n\n- [ ] a step\n\n```markdown\n## Completion\n- [ ] quoted\n```\n\n## Acceptance\n\n- [ ] old\n\n## Completion\n\n```markdown\n- [ ] an example\n```\n";
  assert.deepEqual(check({ "braids/0091-new/brief.md": brief("0091", "To Do", body) }), []);
});

test("an indented fence is a fence; inline backticks and a longer fence holding a shorter one don't hide a section", () => {
  const at = (body: string) => check({ "braids/0091-new/brief.md": brief("0091", "To Do", body) }).length;
  assert.equal(at(completion("- [ ] a", "  Proof: x.", "", "  ```markdown", "  - [ ] an example", "  ```")), 0);
  assert.equal(at(completion("- [ ] a", "  Proof: x.", "", "    ~~~", "    - [ ] an example", "    ~~~", "- [ ] bare")), 1);
  assert.equal(at(`\n\n\`\`\`npm test\`\`\` passes.\n${completion("- [ ] bare")}`), 1);
  assert.equal(at(`\n\n\`\`\`\`markdown\n\`\`\`\n\`\`\`\`\n${completion("- [ ] bare")}`), 1);
});

test("a strand goes by its braid's number", () => {
  const files = (number: string) => ({
    [`braids/${number}-x/brief.md`]: brief(number, "In Progress"),
    [`braids/${number}-x/A-part/brief.md`]: brief(`${number}/A`, "To Do", completion("- [ ] part")),
  });
  assert.deepEqual(check(files("0085")), []);
  assert.deepEqual(check(files("0091")), [`braids/0091-x/A-part/brief.md: line 16: Completion box has no Proof: line on the next line (indent it two spaces: "  Proof: <how it is proved>"): "part" ${WHY}`]);
});

test("evidence-from in BRAID.md moves the cutoff, down or up; an invalid value is an error on BRAID.md and the default stays", () => {
  const old = { "braids/0002-x/brief.md": brief("0002", "To Do", BARE) };
  const next = { "braids/0091-x/brief.md": brief("0091", "To Do", BARE) };
  assert.match(check({ ...old, "BRAID.md": md("evidence-from: 0002") }).join("\n"), /line 16: .*\(checked from braid 0002; /);
  assert.equal(check({ ...old, "BRAID.md": md("evidence-from: '0002'") }).length, 2);
  assert.equal(check({ ...old, "BRAID.md": md("evidence-from: 0002   # the cutoff") }).length, 2, "a trailing YAML comment is not part of the value");
  assert.deepEqual(check({ ...next, "BRAID.md": md("evidence-from: 0200") }), []);
  for (const bad of ["91", "soon", "", "00910"]) {
    const errors = check({ ...next, "BRAID.md": md(`evidence-from: ${bad}`) });
    assert.equal(errors.length, 3, errors.join("\n"));
    assert.ok(errors.includes(`BRAID.md: evidence-from must be a 4-digit braid number like 0091; got: ${bad === "" ? "nothing" : bad}`), errors.join("\n"));
  }
  assert.deepEqual(check({ "BRAID.md": md("evidence-from: x") }), ["BRAID.md: evidence-from must be a 4-digit braid number like 0091; got: x"]);
});

const GOOD = "# r\n\n## Verified\n\n- it works: the gate\n\n## Assumed or not checked\n\nnone\n";

/** The fixture's story 0002 with its checks on (`evidence-from: <from>`) and the given report on its branch. */
function reported(report: string, from = "0002") {
  const w = world();
  writeFileSync(join(w.root, "BRAID.md"), md(`evidence-from: ${from}`));
  w.workerCommit("braid/0002-story", "braids/0002-story/report.md", report);
  resetGithubMemory();
  return { w, head: w.headOf("braid/0002-story") };
}

test("a report with both sections is accepted, `none` alone included", async () => {
  const { w, head } = reported(GOOD);
  assert.match(await acceptCommand(w.root, ["0002", "--head", head], w.opts), /^0002 accepted at /);
});

test("a report lacking a section, or with an empty one, is refused naming it, and nothing is recorded or merged", async () => {
  const at = "at [0-9a-f]{7}";
  const why = " \\(checked from braid 0002; set evidence-from in BRAID\\.md to move the cutoff\\); nothing changed$";
  const cases: [string, string][] = [
    ["## Verified\n\n- x\n", "lacks ## Assumed or not checked"],
    ["## Assumed or not checked\n\nnone\n", "lacks ## Verified"],
    ["# nothing\n", "lacks ## Verified and ## Assumed or not checked"],
    ["```\n## Verified\n\n- x\n```\n\n## Assumed or not checked\n\nnone\n", "lacks ## Verified"],
    ["### Verified\n\n- x\n\n## Assumed or not checked\n\nnone\n", "lacks ## Verified"],
    ["## Verified claims\n\n- x\n\n## Assumed or not checked\n\nnone\n", "lacks ## Verified"],
    ["## Verified\n\n## Assumed or not checked\n\nnone\n", "has an empty ## Verified"],
    ["## Verified\n\n- x\n\n## Assumed or not checked\n\n  \n", "has an empty ## Assumed or not checked"],
    ["## Verified\n", "lacks ## Assumed or not checked and has an empty ## Verified"],
  ];
  for (const [report, problem] of cases) {
    const { w, head } = reported(report);
    await assert.rejects(acceptCommand(w.root, ["0002", "--head", head, "--merge"], w.opts), new RegExp(`0002 not accepted: report\\.md ${at} ${problem}${why}`), report);
    assert.equal(w.merges.length, 0);
    assert.deepEqual(w.comments, []);
  }
});

test("a report below the cutoff is not checked; a strand goes by its braid's number; an invalid cutoff refuses", async () => {
  const { w, head } = reported("# nothing\n", "0003");
  assert.match(await acceptCommand(w.root, ["0002", "--head", head], w.opts), /^0002 accepted at /);

  const strand = world();
  const sha = strand.headOf("braid/0001/A-first");
  const merge = ["0001/A", "--head", sha, "--merge"];
  writeFileSync(join(strand.root, "BRAID.md"), md("evidence-from: 0001"));
  await assert.rejects(acceptCommand(strand.root, merge, strand.opts), /0001\/A not accepted: report\.md at [0-9a-f]{7} lacks ## Verified and ## Assumed/);
  writeFileSync(join(strand.root, "BRAID.md"), md("evidence-from: next"));
  resetGithubMemory();
  await assert.rejects(acceptCommand(strand.root, merge, strand.opts), /0001\/A not accepted: BRAID\.md: evidence-from must be a 4-digit braid number like 0091; got: next; nothing changed/);
  assert.equal(strand.merges.length, 0);
  writeFileSync(join(strand.root, "BRAID.md"), md("evidence-from: 0002"));
  resetGithubMemory();
  assert.match(await acceptCommand(strand.root, merge, strand.opts), /merged PR #5/);
});

test("without evidence-from, a story numbered 0091 is checked", async () => {
  const w = world();
  const branch = "braid/0091-new";
  const folder = join("braids", "0091-new");
  mkdirSync(join(w.root, folder), { recursive: true });
  writeFileSync(join(w.root, folder, "brief.md"), brief("0091", "In Progress", TICKED));
  writeFileSync(join(w.root, folder, "report.md"), "# report\n");
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "story 0091");
  git(w.root, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
  git(w.root, "fetch", "-q", "origin");
  w.prs.push({ number: 9, branch, base: "main", state: "OPEN", checks: "SUCCESS", mergeable: "MERGEABLE" });
  await assert.rejects(acceptCommand(w.root, ["0091", "--head", w.headOf(branch)], w.opts), /0091 not accepted: report\.md at [0-9a-f]{7} lacks ## Verified and ## Assumed or not checked \(checked from braid 0091;/);
});

const IMPACT_WHY = (from: string) => `(checked from braid ${from}; set evidence-from in BRAID.md to move the cutoff)`;
const withReport = (number: string, report: string, strand = false) => ({
  [`braids/${number}-x/brief.md`]: brief(number, "In Progress"),
  ...(strand
    ? { [`braids/${number}-x/A-part/brief.md`]: brief(`${number}/A`, "To Do"), [`braids/${number}-x/A-part/report.md`]: report }
    : { [`braids/${number}-x/report.md`]: report }),
});

test("braid check reports a report without ## Impact, or an empty one, from braid 0124; a report that has it, below the cutoff or missing passes", () => {
  const lacks = "# r\n\n## Verified\n\n- x: y\n";
  assert.deepEqual(check(withReport("0124", lacks)), [`braids/0124-x/report.md: lacks ## Impact ${IMPACT_WHY("0124")}`]);
  assert.deepEqual(check(withReport("0124", `${lacks}\n## Impact\n\n`)), [`braids/0124-x/report.md: has an empty ## Impact ${IMPACT_WHY("0124")}`]);
  assert.deepEqual(check(withReport("0124", `${lacks}\n## Impact\n\nnone: no impact outside its own code.\n`)), []);
  assert.deepEqual(check(withReport("0123", lacks)), []);
  assert.deepEqual(check({ "braids/0124-x/brief.md": brief("0124", "In Progress") }), []);
});

test("a strand's report goes by its braid's number, and a later evidence-from moves the impact cutoff up", () => {
  assert.deepEqual(check(withReport("0124", "# r\n", true)), [`braids/0124-x/A-part/report.md: lacks ## Impact ${IMPACT_WHY("0124")}`]);
  assert.deepEqual(check(withReport("0123", "# r\n", true)), []);
  const later = { "BRAID.md": md("evidence-from: 0130") };
  assert.deepEqual(check({ ...withReport("0125", "# r\n"), ...later }), []);
  assert.deepEqual(check({ ...withReport("0130", "# r\n"), ...later }), [`braids/0130-x/report.md: lacks ## Impact ${IMPACT_WHY("0130")}`]);
  // An earlier evidence-from does not pull the cutoff below 0124.
  assert.deepEqual(check({ ...withReport("0100", "# r\n"), "BRAID.md": md("evidence-from: 0002") }), []);
});

test("a goal's own report without ## Impact passes while its strand's report fails; a story's is checked", () => {
  const files = {
    ...withReport("0124", "# r\n", true),
    "braids/0124-x/report.md": "# goal total\n",
  };
  assert.deepEqual(check(files), [`braids/0124-x/A-part/report.md: lacks ## Impact ${IMPACT_WHY("0124")}`]);
  assert.deepEqual(check(withReport("0124", "# r\n")), [`braids/0124-x/report.md: lacks ## Impact ${IMPACT_WHY("0124")}`]);
});

const { checkBraids: checkAll } = (await load("../../dist/braids/check.js")) as {
  checkBraids: (root: string, opts?: object) => { errors: string[]; warnings: string[] };
};
/** The warnings of a folder with the given files. */
function warned(files: Record<string, string>): string[] {
  const root = mkdtempSync(join(scratch, "warn-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return checkAll(root, { related: false }).warnings;
}
const IMPACTED = "# r\n\n## Impact\n\nnone.\n";

test("unticked boxes beside a finished report warn; a Done item, a goal's report, an item without a report and one below the cutoff don't (zfcm)", () => {
  const boxes = completion("- [ ] a", "  Proof: x.", "- [ ] CI green", "  Proof: x.", "- [x] done", "  Proof: x.");
  const at = (number: string, status: string, report = true) => ({
    [`braids/${number}-x/brief.md`]: brief(number, status, boxes),
    ...(report ? { [`braids/${number}-x/report.md`]: IMPACTED } : {}),
  });
  assert.deepEqual(warned(at("0124", "Working")), ["braids/0124-x/brief.md: report.md is written but the brief has unticked boxes (tick each one proved; braid accept refuses them): a"]);
  assert.deepEqual(warned(at("0124", "Done")), []);
  assert.deepEqual(warned(at("0124", "Dropped")), []);
  assert.deepEqual(warned(at("0124", "Working", false)), []);
  assert.deepEqual(warned(at("0090", "Working")), []);
  assert.deepEqual(check(at("0124", "Working")), [], "a warning, not an error");
  const strand = { "braids/0124-x/brief.md": brief("0124", "Working", boxes), "braids/0124-x/report.md": IMPACTED, "braids/0124-x/A-part/brief.md": brief("0124/A", "Working", boxes), "braids/0124-x/A-part/report.md": IMPACTED };
  assert.deepEqual(warned(strand).map((w) => w.split(":")[0]), ["braids/0124-x/A-part/brief.md"]);
});

test("a kind:goal braid with a report and no strands is not checked as a story (97hb)", () => {
  const files = {
    "braids/0124-x/brief.md": brief("0124", "Working", completion("- [ ] a", "  Proof: x.")).replace("labels: []", "labels: ['kind:goal']"),
    "braids/0124-x/report.md": "# goal total\n",
  };
  assert.deepEqual(check(files), []);
  assert.deepEqual(warned(files), []);
});

test("an Impact heading that differs in level or case is named in the error (97hb)", () => {
  const at = (heading: string) => check(withReport("0124", `# r\n\n${heading}\n\n- x\n`));
  for (const heading of ["## impact", "### Impact", "# IMPACT:"]) {
    assert.deepEqual(at(heading), [`braids/0124-x/report.md: lacks ## Impact (it has "${heading}": write the heading exactly as "## Impact") ${IMPACT_WHY("0124")}`]);
  }
  assert.deepEqual(at("```\n### Impact\n```"), [`braids/0124-x/report.md: lacks ## Impact ${IMPACT_WHY("0124")}`]);
  assert.deepEqual(at("## Impact on users"), [`braids/0124-x/report.md: lacks ## Impact ${IMPACT_WHY("0124")}`]);
});

test("an unknown dependency and a circle of dependencies warn (m0fi)", () => {
  const item = (id: string, status: string, ...deps: string[]) => brief(id, status).replace("dependencies: []", `dependencies: [${deps.map((d) => `'${d}'`).join(", ")}]`);
  const files = (second: string) => ({
    "braids/0001-a/brief.md": item("0001", "To Do", "0002", "0009"),
    "braids/0002-b/brief.md": item("0002", second, "0003/A"),
    "braids/0003-c/brief.md": item("0003", "To Do"),
    "braids/0003-c/A-p/brief.md": item("0003/A", "To Do", "0001"),
  });
  const root = mkdtempSync(join(scratch, "deps-"));
  for (const [path, text] of Object.entries(files("To Do"))) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  assert.deepEqual(checkAll(root).warnings, [
    "braids/0001-a/brief.md: dependency 0009 is not in the working tree or on any braid or plan/ branch here (fetch, or check the id)",
    "braids/0001-a/brief.md: dependencies go in a circle: 0001 -> 0002 -> 0003/A -> 0001 (none of them can start: change a dependency)",
  ]);
  assert.deepEqual(checkAll(root).errors, []);
  // A Done item releases its dependants: no circle, and its own dependencies hold nothing.
  assert.deepEqual(warned(files("Done")), []);
  // A circle of finished items holds nothing; one with an unfinished member still warns.
  const pair = (first: string, second: string) => ({ "braids/0001-a/brief.md": item("0001", first, "0002"), "braids/0002-b/brief.md": item("0002", second, "0001") });
  assert.deepEqual(warned(pair("Dropped", "Dropped")), []);
  assert.deepEqual(warned(pair("Dropped", "Done")), []);
  assert.equal(warned(pair("Dropped", "To Do")).length, 1);
});
