// `braid drop` in the braid's own folder changes the brief too, and a command run outside the project says where to run it.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { brief, git, load, scratch } from "./support/done-fixtures.ts";

const { dropCommand }: any = await load("../../dist/commands/moves.js");
const { whereToRun }: any = await load("../../dist/commands/outside.js");

const src = { gh: () => ({ status: 0, stdout: "[]", stderr: "" }) };

test("drop changes the brief in the folder that holds it, and only when asked from there", async () => {
  const origin = mkdtempSync(join(scratch, "drop-origin-"));
  git(origin, "init", "-q", "--bare", "-b", "main");
  const root = mkdtempSync(join(scratch, "drop-"));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "t");
  git(root, "config", "user.email", "t@example.com");
  git(root, "remote", "add", "origin", origin);
  const put = (folder: string, id: string) => {
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, folder, "brief.md"), brief(id, "Planned"));
  };
  put("braids/0007-pdf", "0007");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "docs(braids): plan 0007");
  git(root, "push", "-q", "origin", "main");
  git(root, "switch", "-q", "-c", "braid/0007-pdf");
  for (const letter of ["A", "B", "C"]) {
    put(`braids/0007-pdf/${letter}-x`, `0007/${letter}`);
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "docs(braids): strands");
  git(root, "push", "-q", "origin", "braid/0007-pdf");
  const said = (letter: string) => /^status: .*$/m.exec(readFileSync(join(root, `braids/0007-pdf/${letter}-x/brief.md`), "utf8"))?.[0];
  const drop = (letter: string, here: boolean) => dropCommand(root, [`0007/${letter}`, "--why", "not needed", "--force"], src, here);

  assert.match((await drop("A", true)).stdout, /recorded on braid-records and in its brief here: commit it/);
  assert.equal(said("A"), "status: Dropped");
  assert.match((await dropCommand(root, ["0007/A", "--undo"], src, true)).stdout, /Dropped → Backlog, .*commit it/);
  assert.equal(said("A"), "status: Backlog");

  // The board moves from the user's checkout, which is never written; and a checkout on another branch is left alone.
  assert.match((await drop("B", false)).stdout, /catches up at the next commit/);
  assert.equal(said("B"), "status: Planned");
  git(root, "checkout", "-q", "--", ".");
  git(root, "switch", "-q", "main");
  assert.match((await drop("C", true)).stdout, /catches up at the next commit/);
  assert.equal(git(root, "status", "--porcelain"), "");
});

test("outside the project: where to run it, by name from the braid's scratch folder; any other message stays", () => {
  const top = mkdtempSync(join(scratch, "outside-"));
  const home = join(top, "home");
  const at = join(home, "scratch", "shop", "0007-A", "logs");
  const folder = join(top, "trees", "shop", "0007-A");
  const env = { BRAID_WORKTREES_DIR: join(top, "trees") };
  mkdirSync(at, { recursive: true });
  const lost = "git for-each-ref failed: fatal: not a git repository (or any of the parent directories): .git";
  assert.equal(whereToRun(at, lost, home, env), "this folder (logs) is in no project; run it in the braid's folder; nothing changed");
  mkdirSync(folder, { recursive: true });
  assert.equal(whereToRun(at, "no braid 0007", home, env), `this folder (logs) is in no project; run it in the braid's folder: cd "${folder}"; nothing changed`);
  assert.equal(whereToRun(at, "--why must be one line", home, env), "--why must be one line");
  mkdirSync(join(folder, "braids"));
  assert.equal(whereToRun(folder, "no braid 0009", home, env), "no braid 0009");
});
