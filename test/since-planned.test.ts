// What came into main since a braid was planned (src/commands/since-planned.ts): facts from Git, for the owner to judge.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { git, load, scratch } from "./support/done-fixtures.ts";

const { namedFiles, sincePlanned }: any = await load("../../dist/commands/since-planned.js");

const diff = [
  { path: "scripts/oracle/Run-Oracle.ps1", gone: false },
  { path: "docs/oracle/notes.md", gone: true },
  { path: "src/a/index.ts", gone: false },
  { path: "src/b/index.ts", gone: false },
];

test("the files a brief names: by path, by the end of one, by folder, or by a name only one changed file has", () => {
  assert.deepEqual(namedFiles("See `Run-Oracle.ps1`, oracle/notes.md and index.ts.", diff), { changed: ["scripts/oracle/Run-Oracle.ps1"], gone: ["docs/oracle/notes.md"] });
  assert.deepEqual(namedFiles("Everything in src/a/ and nothing in lib/x.ts", diff), { changed: ["src/a/"], gone: [] });
  assert.deepEqual(namedFiles("The user wants it faster, e.g. on Node.js.", diff), { changed: [], gone: [] });
});

test("what came in since the plan: pull requests by title, braid's own records left out, nothing when nothing came", () => {
  const root = mkdtempSync(join(scratch, "since-"));
  const put = (path: string, text: string, ...message: string[]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
    git(root, "add", "-A");
    git(root, "commit", "-q", ...message.flatMap((m) => ["-m", m]));
  };
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "t");
  git(root, "config", "user.email", "t@example.com");
  put("src/old.ts", "1\n", "feat: old");
  git(root, "switch", "-q", "-c", "braid/0007-pdf");
  const brief = "braids/0007-pdf/brief.md";
  put(brief, "Change src/old.ts.\n", "docs(braids): plan 0007");
  const say = (more = {}) => sincePlanned({ id: "0007", folder: root, brief, text: "Change src/old.ts.", main: "main", built: false, programme: false, now: new Date(Date.now() + 61 * 86_400_000), ...more });
  assert.equal(say(), null);

  git(root, "switch", "-q", "main");
  put("braids/0008-x/brief.md", "x\n", "docs(braids): plan 0008");
  assert.equal((git(root, "switch", "-q", "braid/0007-pdf"), say()), null, "a plan of another braid is no change");
  git(root, "switch", "-q", "main");
  git(root, "switch", "-q", "-c", "other");
  rmSync(join(root, "src/old.ts"));
  put("src/new.ts", "2\n", "refactor: new");
  git(root, "switch", "-q", "main");
  git(root, "merge", "-q", "--no-ff", "other", "-m", "Merge pull request #12 from o/other", "-m", "Old is new");
  put("src/fix.ts", "3\n", "fix: a direct one");
  git(root, "switch", "-q", "braid/0007-pdf");

  const told = say();
  assert.match(told, /^\nPlanned 61 days ago\. Came into main since then:\n {2}fix: a direct one\n {2}#12 Old is new\nOf the files the brief names, gone: src\/old\.ts\.\n/);
  assert.match(told, /you judge whether the brief still holds/);
  assert.match(told, /ask the user, end your turn/);
  // Brought up to main, and asked again before anything is built: still said, since nobody may have looked.
  git(root, "merge", "-q", "main", "-m", "chore: merge main");
  assert.equal(say(), told);
  assert.equal(say({ built: true }), null, "code on the branch: only what it doesn't have yet");
  assert.match(say({ programme: true }), /ask the PM \(braid ask 0007 "<what>" --to pm/);
});
