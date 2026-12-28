// 0100/A: `braid skills install` and `braid init`, on scratch homes and scratch repositories, with a stand-in `gh`.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { git, load } from "./support/done-fixtures.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { skillsCommand }: any = await load("../../dist/commands/skills.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { initCommand, SECTION }: any = await load("../../dist/commands/init.js");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { checkBraids }: any = await load("../../dist/braids/check.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-init-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

let count = 0;
function folder(name: string): string {
  const dir = join(scratch, `${++count} ${name}`);
  mkdirSync(dir);
  return dir;
}

function put(root: string, file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

const read = (root: string, file: string): string => readFileSync(join(root, file), "utf8");

/** Every file under `root` but Git's, with its text. */
function snapshot(root: string): Record<string, string> {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
  return Object.fromEntries(files.filter((f) => !/[\\/]\.git[\\/]/.test(f)).sort().map((f) => [f, readFileSync(f, "utf8")]));
}

const noAgents = { PATH: "" };
const stamp = (home: string, skills: string, name: string): string => join(home, skills, name, ".braid-install.json");

test("skills install: one agent gets the skills, and braid's own folder", () => {
  const home = folder("home");
  mkdirSync(join(home, ".claude"));
  const out: string = skillsCommand(["install"], noAgents, home);
  for (const skills of [".claude/skills", ".braid/skills"]) {
    assert.ok(existsSync(join(home, skills, "braid", "SKILL.md")), skills);
    assert.ok(existsSync(join(home, skills, "braid-worker", "SKILL.md")), skills);
    const written = JSON.parse(readFileSync(stamp(home, skills, "braid"), "utf8")) as { cliVersion?: string };
    assert.match(written.cliVersion ?? "", /^\d+\.\d+\.\d+/);
  }
  for (const absent of [".cursor", ".codex", ".gemini"]) {
    assert.ok(!existsSync(join(home, absent)), absent);
  }
  assert.match(out, /installed braid, /);
});

test("skills install: several agents, one found by its command on PATH", () => {
  const home = folder("home");
  mkdirSync(join(home, ".codex"));
  const bin = folder("bin");
  const gemini = join(bin, process.platform === "win32" ? "gemini.cmd" : "gemini");
  writeFileSync(gemini, "");
  chmodSync(gemini, 0o755);
  skillsCommand(["install"], { PATH: bin }, home);
  for (const skills of [".codex/skills", ".gemini/skills", ".braid/skills"]) {
    assert.ok(existsSync(stamp(home, skills, "braid")), skills);
  }
  assert.ok(!existsSync(join(home, ".claude")));
  assert.ok(!existsSync(join(home, ".gemini", "config")));
});

test("skills install: an Antigravity-only home gets no Gemini CLI folder, on a second run too", () => {
  const home = folder("home");
  mkdirSync(join(home, ".gemini", "antigravity"), { recursive: true });
  for (let run = 0; run < 2; run++) {
    skillsCommand(["install"], noAgents, home);
    assert.ok(existsSync(stamp(home, ".gemini/antigravity/skills", "braid")));
    assert.ok(!existsSync(join(home, ".gemini", "skills")));
  }
  put(home, ".gemini/settings.json", "{}");
  skillsCommand(["install"], noAgents, home);
  assert.ok(existsSync(stamp(home, ".gemini/skills", "braid")));
});

test("skills install: no agent says so, names --target and writes nothing", () => {
  const home = folder("home");
  assert.throws(() => skillsCommand(["install"], noAgents, home), /no agent found.*--target/);
  assert.deepEqual(readdirSync(home), []);
  const target = join(home, "my skills");
  skillsCommand(["install", "--target", target], noAgents, home);
  assert.deepEqual(readdirSync(home), ["my skills"]);
  assert.ok(existsSync(join(target, "braid", "SKILL.md")));
});

test("skills install: a folder braid did not install is refused before anything is copied, and --force replaces it", () => {
  const home = folder("home");
  mkdirSync(join(home, ".claude"));
  put(home, ".braid/skills/braid-worker/SKILL.md", "mine");
  assert.throws(() => skillsCommand(["install"], noAgents, home), /braid did not install it/);
  assert.ok(!existsSync(join(home, ".claude", "skills")));
  assert.equal(read(home, ".braid/skills/braid-worker/SKILL.md"), "mine");
  skillsCommand(["install", "--force"], noAgents, home);
  assert.notEqual(read(home, ".braid/skills/braid-worker/SKILL.md"), "mine");
});

test("skills install: the old script's stamped folders are updated, a stale stamped skill is removed, others stay", () => {
  const home = folder("home");
  mkdirSync(join(home, ".claude"));
  const oldStamp = JSON.stringify({ ref: "origin/main", commit: "0".repeat(40), installedAt: "2026-01-01T00:00:00Z", source: "x" });
  for (const name of ["braid", "braid-coordinate"]) {
    put(home, `.claude/skills/${name}/.braid-install.json`, oldStamp);
    put(home, `.claude/skills/${name}/old.md`, "old");
  }
  put(home, ".claude/skills/braid-mine/SKILL.md", "mine");
  put(home, ".claude/skills/other/SKILL.md", "other");
  const out: string = skillsCommand(["install"], noAgents, home);
  assert.match(out, /removed braid-coordinate/);
  assert.ok(!existsSync(join(home, ".claude", "skills", "braid", "old.md")));
  assert.ok(existsSync(join(home, ".claude", "skills", "braid", "SKILL.md")));
  const left = readdirSync(join(home, ".claude", "skills"));
  assert.ok(!left.includes("braid-coordinate") && left.includes("braid-mine") && left.includes("other"), left.join());
  assert.deepEqual(left.filter((n) => n.startsWith(".")), []);
});

test("skills install --from: that folder's braid skills are installed, each with its own stamp when it has one", () => {
  const home = folder("home");
  const from = folder("from");
  const own = '{ "ref": "origin/main", "commit": "abc" }\n';
  put(from, "braid/SKILL.md", "another version");
  put(from, "braid/.braid-install.json", own);
  put(from, "braid-new/SKILL.md", "new");
  put(from, "other/SKILL.md", "not braid");
  put(home, "t/braid-worker/.braid-install.json", "{}");
  skillsCommand(["install", "--from", from, "--target", join(home, "t")], noAgents, home);
  assert.deepEqual(readdirSync(join(home, "t")).sort(), ["braid", "braid-new"]);
  assert.equal(read(home, "t/braid/SKILL.md"), "another version");
  assert.equal(read(home, "t/braid/.braid-install.json"), own);
  // Braid's own commit says nothing about files from elsewhere.
  assert.deepEqual(Object.keys(JSON.parse(read(home, "t/braid-new/.braid-install.json")) as object), ["cliVersion", "installedAt"]);
});

test("skills install --from: a folder without braid skills is refused and nothing changes", () => {
  const home = folder("home");
  put(home, "t/braid/.braid-install.json", "{}");
  for (const from of [folder("empty"), join(home, "absent"), join(home, "t", "braid", ".braid-install.json")]) {
    assert.throws(() => skillsCommand(["install", "--from", from, "--target", join(home, "t")], noAgents, home), /no braid skills .* nothing was installed/);
  }
  assert.deepEqual(readdirSync(join(home, "t")), ["braid"]);
});

test("skills install: wrong arguments are refused", () => {
  for (const args of [[], ["remove"], ["install", "--target"], ["install", "--target", ""], ["install", "--from"], ["install", "--from", ""], ["install", "--nope"]]) {
    assert.throws(() => skillsCommand(args, noAgents, folder("home")), /usage: braid skills install/);
  }
});

function repo(branch = "main"): string {
  const root = folder("repo");
  git(root, "init", "-q");
  git(root, "symbolic-ref", "HEAD", `refs/heads/${branch}`);
  return root;
}

interface Ran {
  readonly code: number;
  readonly out: string;
}

async function init(root: string, args: string[] = ["--yes"], more: { gh?: string; answer?: string } = {}): Promise<Ran> {
  let out = "";
  const code: number = await initCommand(args, root, {
    ghDefaultBranch: () => more.gh ?? null,
    say: (text: string) => {
      out += text;
    },
    ask: more.answer === undefined ? null : async () => more.answer ?? "",
    // No T3 here: the models it fills are init-models.test.ts.
    providers: async () => ({ why: "braid isn't signed in to T3" }),
  });
  return { code, out };
}

test("init: an empty repository without a commit; unknown values stay placeholders and are listed", async () => {
  const root = repo("trunk");
  const { code, out } = await init(root);
  assert.equal(code, 0);
  const md = read(root, "BRAID.md");
  assert.match(md, /^ {2}worker: <command /m);
  assert.match(md, /^ {2}braid: none$/m);
  assert.match(md, /^main: trunk$/m);
  assert.match(md, /^ {2}checks: none$/m);
  assert.match(md, /^evidence-from: 0001$/m);
  assert.match(md, /^ {2}coordinator: <provider \/ model \/ options>$/m);
  assert.doesNotMatch(md, /optional|braids-only|autonomy|review-bots|merge-gate|^docs:|^run:|^pm:|^ {4}L:/m);
  for (const key of ["gate.worker", "models.coordinator", "models.worker.story", "models.reviewer", "models.steering.fallback"]) {
    assert.ok(out.includes(`  ${key}\n`), `${key} not listed in: ${out}`);
  }
  assert.match(out, /Fill in[\s\S]*push to GitHub[\s\S]*T3[\s\S]*braid board[\s\S]*goal/);
  assert.ok(existsSync(join(root, "braids")));
  assert.equal(read(root, ".gitignore"), "braids/**/temp/\n.braid/\n");
  assert.equal(git(root, "status", "--porcelain").includes("??"), true);
});

test("init: --gate and --model fill every role, and braid check accepts the result", async () => {
  const root = repo();
  const { out } = await init(root, ["--yes", "--gate", "make check", "--model", "codex / m / effort=low"]);
  const md = read(root, "BRAID.md");
  assert.match(md, /^ {2}worker: make check$/m);
  assert.match(md, /^ {2}reviewer: codex \/ m \/ effort=low; skill braid-reviewer$/m);
  assert.match(md, /^ {4}first: codex \/ m \/ effort=low$/m);
  assert.doesNotMatch(md, /<[a-zA-Z]/);
  assert.doesNotMatch(out, /Still to fill in/);
  assert.deepEqual(checkBraids(root).errors, []);
});

test("init: the gate comes from verify, else a real test script", async () => {
  for (const [scripts, worker] of [
    [{ verify: "x", test: "node --test" }, "npm run verify"],
    [{ test: "node --test" }, "npm test"],
    [{ test: 'echo "Error: no test specified" && exit 1' }, null],
    [{ build: "x" }, null],
  ] as const) {
    const root = repo();
    put(root, "package.json", JSON.stringify({ scripts }));
    await init(root);
    assert.match(read(root, "BRAID.md"), worker === null ? /^ {2}worker: <command /m : new RegExp(`^  worker: ${worker}$`, "m"));
  }
});

test("init: workflows give ci all; GitHub's default branch wins over the local HEAD, then origin/HEAD", async () => {
  const root = repo("develop");
  put(root, ".github/workflows/ci.yml", "on: push\n");
  await init(root, ["--yes"], { gh: "main" });
  assert.match(read(root, "BRAID.md"), /^ {2}checks: all$/m);
  assert.match(read(root, "BRAID.md"), /^main: main$/m);
  const cloned = repo("develop");
  git(cloned, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk");
  await init(cloned);
  assert.match(read(cloned, "BRAID.md"), /^main: trunk$/m);
});

test("init: the section goes into AGENTS.md, and into a CLAUDE.md that doesn't import it", async () => {
  assert.ok(SECTION.split("\n").length <= 6);
  const own = "# Mine\n";
  const cases = [
    { before: {}, after: { "AGENTS.md": `${SECTION}\n`, "CLAUDE.md": "@AGENTS.md\n" } },
    { before: { "AGENTS.md": own }, after: { "AGENTS.md": `${own}\n${SECTION}\n`, "CLAUDE.md": null } },
    { before: { "CLAUDE.md": own }, after: { "AGENTS.md": `${SECTION}\n`, "CLAUDE.md": `${own}\n${SECTION}\n` } },
    { before: { "AGENTS.md": own, "CLAUDE.md": "@AGENTS.md\n" }, after: { "AGENTS.md": `${own}\n${SECTION}\n`, "CLAUDE.md": "@AGENTS.md\n" } },
    { before: { "AGENTS.md": own, "CLAUDE.md": "# Claude\r\n" }, after: { "AGENTS.md": `${own}\n${SECTION}\n`, "CLAUDE.md": `# Claude\r\n\r\n${SECTION.replaceAll("\n", "\r\n")}\r\n` } },
  ];
  for (const { before, after: expected } of cases) {
    const root = repo();
    for (const [file, text] of Object.entries(before)) {
      put(root, file, text as string);
    }
    await init(root);
    for (const [file, text] of Object.entries(expected)) {
      assert.equal(existsSync(join(root, file)) ? read(root, file) : null, text, `${file} with ${Object.keys(before).join()}`);
    }
    const first = snapshot(root);
    const again = await init(root);
    assert.deepEqual(snapshot(root), first);
    assert.match(again.out, /nothing to write/);
    assert.match(again.out, /gate\.worker/);
  }
});

test("init: a filled BRAID.md stays byte for byte; a placeholder is filled only with a known value", async () => {
  const root = repo("other");
  const filled = "---\r\ngate: make\r\nmain: main\r\nci: all\r\nmodels:\r\n  coordinator: a / b / c\r\n---\r\n\r\nMine.\r\n";
  put(root, "BRAID.md", filled);
  await init(root, ["--yes", "--gate", "npm test", "--model", "x / y / z"]);
  assert.equal(read(root, "BRAID.md"), filled);

  const half = repo();
  await init(half);
  const before = read(half, "BRAID.md");
  await init(half, ["--yes", "--gate", "make"]);
  assert.equal(read(half, "BRAID.md"), before.replace(/worker: <command [^\n]*>/, "worker: make"));
});

test("init: a file that isn't UTF-8 stays byte for byte, and the text to add is printed", async () => {
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("# Mine\r\n", "utf16le")]);
  const bare16 = Buffer.from("node_modules/\r\n", "utf16le");
  const cp1252 = Buffer.from([...Buffer.from("# Mine "), 0x93, 0x96, 0xe9, 0x0a]);
  const root = repo();
  writeFileSync(join(root, "AGENTS.md"), utf16);
  writeFileSync(join(root, "CLAUDE.md"), cp1252);
  writeFileSync(join(root, ".gitignore"), bare16);
  const { code, out } = await init(root);
  assert.equal(code, 0);
  assert.deepEqual(readFileSync(join(root, "AGENTS.md")), utf16);
  assert.deepEqual(readFileSync(join(root, "CLAUDE.md")), cp1252);
  assert.deepEqual(readFileSync(join(root, ".gitignore")), bare16);
  assert.match(out, /add this by hand:[\s\S]*braids\/\*\*\/temp\/[\s\S]*AGENTS\.md:\n## braid[\s\S]*CLAUDE\.md:\n## braid/);
  assert.ok(existsSync(join(root, "BRAID.md")));
});

test("init: a valid file's original bytes are kept, BOM and CRLF too", async () => {
  const root = repo();
  const own = Buffer.from("\uFEFF# Mine é\r\n", "utf8");
  for (const file of ["AGENTS.md", "CLAUDE.md", ".gitignore"]) {
    writeFileSync(join(root, file), own);
  }
  await init(root);
  for (const file of ["AGENTS.md", "CLAUDE.md", ".gitignore"]) {
    const after = readFileSync(join(root, file));
    assert.deepEqual(after.subarray(0, own.length), own, file);
    assert.ok(after.length > own.length, file);
  }
  const first = snapshot(root);
  await init(root);
  assert.deepEqual(snapshot(root), first);

  const headed = repo();
  put(headed, "AGENTS.md", "\uFEFF## braid\n");
  await init(headed);
  assert.equal(read(headed, "AGENTS.md"), "\uFEFF## braid\n");
});

test("init: with backlog/ and no braids/ it says to import, and makes no braids/; the root is named", async () => {
  const root = repo();
  mkdirSync(join(root, "backlog"));
  const { out } = await init(root);
  assert.ok(!existsSync(join(root, "braids")));
  assert.match(out, /braid import-backlog/);
  assert.match(out, /braid init will, in .*repo[\s\S]*written in .*repo/);
});

test("init: asks once, and writes nothing on no", async () => {
  const root = repo();
  const no = await init(root, [], { answer: "" });
  assert.equal(no.code, 1);
  assert.deepEqual(snapshot(root), {});
  assert.ok(!existsSync(join(root, "braids")));
  assert.match(no.out, /write BRAID\.md:[\s\S]*write AGENTS\.md:/);
  const yes = await init(root, [], { answer: "y" });
  assert.equal(yes.code, 0);
  assert.ok(existsSync(join(root, "BRAID.md")));
});

test("init: outside a Git repository it says to run git init", async () => {
  const root = folder("plain");
  await assert.rejects(init(root), /^UsageError: .*git init|git init/);
  assert.deepEqual(readdirSync(root), []);
});
