import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { compareLetters, letterAfter } from "../dist/braids/letters.js";
import { STRAND_BRANCH } from "../dist/braids/branches.js";
import { STRAND_ID } from "../dist/braids/brief.js";
import { STRAND_FOLDER } from "../dist/braids/store.js";
import { itemOfFolder } from "../dist/braids/worktrees.js";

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
