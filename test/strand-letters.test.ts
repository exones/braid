import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const { compareIds, compareLetters, letterAfter } = (await import(new URL("../dist/braids/letters.js", import.meta.url).href)) as typeof import("../src/braids/letters.ts");
const { STRAND_BRANCH } = (await import(new URL("../dist/braids/branches.js", import.meta.url).href)) as typeof import("../src/braids/branches.ts");
const { STRAND_ID } = (await import(new URL("../dist/braids/brief.js", import.meta.url).href)) as typeof import("../src/braids/brief.ts");
const { STRAND_FOLDER } = (await import(new URL("../dist/braids/store.js", import.meta.url).href)) as typeof import("../src/braids/store.ts");
const { itemOfFolder } = (await import(new URL("../dist/braids/worktrees.js", import.meta.url).href)) as typeof import("../src/braids/worktrees.ts");

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "braid-letters-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const home = join(scratch, "home");
mkdirSync(home);
const env: NodeJS.ProcessEnv = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  APPDATA: join(home, "AppData"),
  LOCALAPPDATA: join(home, "AppData", "Local"),
  XDG_CONFIG_HOME: join(home, ".config"),
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.invalid",
};
const braid = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", cwd, env });
const git = (cwd: string, ...args: string[]): void => {
  const r = spawnSync("git", args, { encoding: "utf8", cwd, env });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
};

test("letterAfter goes A to Z, then AA to ZZ, then stops", () => {
  assert.equal(letterAfter(undefined), "A");
  assert.equal(letterAfter("A"), "B");
  assert.equal(letterAfter("Y"), "Z");
  assert.equal(letterAfter("Z"), "AA");
  assert.equal(letterAfter("AA"), "AB");
  assert.equal(letterAfter("AZ"), "BA");
  assert.equal(letterAfter("YZ"), "ZA");
  assert.equal(letterAfter("ZY"), "ZZ");
  assert.equal(letterAfter("ZZ"), null);
});

test("shorter letters sort first, then alphabetically", () => {
  assert.deepEqual(["BA", "Z", "AA", "AZ", "A", "Y"].sort(compareLetters), ["A", "Y", "Z", "AA", "AZ", "BA"]);
});

test("item ids sort by braid, the braid before its strands, strands shorter letter first", () => {
  assert.deepEqual(["0151/AA", "0151/B", "0151", "0150/Z", "0151/Z"].sort(compareIds), ["0150/Z", "0151", "0151/B", "0151/Z", "0151/AA"]);
});

test("one and two letter strand ids, folders, branches and worktree folders match; three do not", () => {
  for (const ok of ["0046/A", "0046/Z", "0046/AA", "0046/ZZ"]) {
    assert.ok(STRAND_ID.test(ok), ok);
  }
  for (const bad of ["0046/AAA", "0046/a", "0046/"]) {
    assert.ok(!STRAND_ID.test(bad), bad);
  }
  assert.equal(STRAND_FOLDER.exec("AA-slug")?.[1], "AA");
  assert.equal(STRAND_FOLDER.exec("D-slug")?.[1], "D");
  assert.equal(STRAND_FOLDER.exec("AAA-slug"), null);
  assert.equal(STRAND_BRANCH.exec("braid/0046/AA-slug")?.[2], "AA");
  assert.equal(STRAND_BRANCH.exec("braid/0046/D-slug")?.[2], "D");
  assert.equal(STRAND_BRANCH.exec("braid/0046/AAA-slug"), null);
  assert.deepEqual(itemOfFolder("0046-AB"), { key: "0046/AB" });
  assert.deepEqual(itemOfFolder("0046-D"), { key: "0046/D" });
  assert.equal(itemOfFolder("0046-AAA"), null);
});

function strand(root: string, letter: string): void {
  const dir = join(root, "braids", "0001-long", `${letter}-s${letter.toLowerCase()}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brief.md"), `---\nid: '0001/${letter}'\ntitle: "Strand ${letter}"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
}

test("braid strand new continues after Z with AA, after AZ with BA, and refuses after ZZ; two letters list, check and view in order", () => {
  const root = join(scratch, "repo");
  mkdirSync(root);
  git(root, "init", "-q", "-b", "main");
  writeFileSync(join(root, "README.md"), "t\n");
  writeFileSync(join(root, "BRAID.md"), "---\ngate: x\nmain: main\nci: none\nmodels:\n  worker: a / b\n---\n");
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "init");
  assert.equal(braid(root, "new", "Long").status, 0);
  for (const l of ["Y", "Z"]) {
    strand(root, l);
  }
  let r = braid(root, "strand", "new", "1", "After Z", "--no-fetch");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /0001\/AA/);
  assert.match(r.stdout, /braids\/0001-long\/AA-after-z/);
  assert.equal(braid(root, "check").status, 0);
  const list = braid(root, "list").stdout;
  assert.ok(list.indexOf("0001/Y") < list.indexOf("0001/Z") && list.indexOf("0001/Z") < list.indexOf("0001/AA"), list);
  assert.match(braid(root, "view", "0001/AA").stdout, /Strand|After Z/);
  assert.equal(braid(root, "status", "0001").status, 0);
  strand(root, "AZ");
  r = braid(root, "strand", "new", "1", "After AZ", "--no-fetch");
  assert.match(r.stdout, /0001\/BA/);
  strand(root, "ZZ");
  r = braid(root, "strand", "new", "1", "Too many", "--no-fetch");
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /no strand letters left in 0001 \(ZZ used\)/);
});

test("braid start makes the branch and records the start for a two-letter strand", () => {
  const origin = join(scratch, "origin.git");
  mkdirSync(origin);
  git(origin, "init", "-q", "--bare");
  const root = join(scratch, "start-repo");
  mkdirSync(root);
  git(root, "init", "-q", "-b", "main");
  git(root, "remote", "add", "origin", origin);
  writeFileSync(join(root, "README.md"), "t\n");
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "init");
  assert.equal(braid(root, "new", "Long").status, 0);
  const dir = join(root, "braids", "0001-long", "AA-first");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brief.md"), `---\nid: '0001/AA'\ntitle: "First"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "braid");
  git(root, "push", "-q", "origin", "main");
  git(root, "branch", "braid/0001-long");
  git(root, "push", "-q", "origin", "braid/0001-long");
  const r = braid(root, "start", "0001/AA", "--no-worktree", "--force");
  assert.equal(r.status, 0, r.stderr);
  const branches = spawnSync("git", ["branch", "-a"], { encoding: "utf8", cwd: root, env }).stdout;
  assert.match(branches, /braid\/0001\/AA-first/);
});
