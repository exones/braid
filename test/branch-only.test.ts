// A braid whose folder exists only on its braid branch (0120): `braid title`, `braid next` and `braid handoff` from the main checkout.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-branch-only-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { nextCommand } = (await load("../dist/commands/coordinate.js")) as { nextCommand: (root: string, args: string[], src: object) => Promise<string> };
const { titleCommand } = (await load("../dist/commands/braids.js")) as { titleCommand: (root: string, args: string[]) => string };
const { handoffCommand } = (await load("../dist/commands/handoff.js")) as { handoffCommand: (root: string, args: string[]) => string };

const git = (root: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const brief = (id: string, title: string, status: string, extra = "") => `---\nid: '${id}'\ntitle: "${title}"\nstatus: ${status}\nlabels: []\ndependencies: []\n${extra}---\n\n## Goal\n\nx\n`;

/** main holds no braid; branch `braid/0002-story` holds a story with two hand-offs, `braid/0003-goal` a goal with a strand. */
function repo(): string {
  const root = join(scratch, "repo");
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put("BRAID.md", "---\ngate: x\nmain: main\nci: none\nmodels: {}\n---\n");
  put("README.md", "x\n");
  git(scratch, "init", "-q", "-b", "main", root);
  git(root, "config", "user.email", "t@example.com");
  git(root, "config", "user.name", "t");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "switch", "-q", "-c", "braid/0002-story");
  put("braids/0002-story/brief.md", brief("0002", "Only on its branch", "In Progress"));
  put("braids/0002-story/handoffs/2026-12-03T1015Z-after-A.md", "older hand-off\n");
  put("braids/0002-story/handoffs/2026-12-03T1630Z-daily.md", "newer hand-off\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "story");
  git(root, "switch", "-q", "main");
  git(root, "switch", "-q", "-c", "braid/0003-goal");
  put("braids/0003-goal/brief.md", brief("0003", "A goal on its branch", "In Progress"));
  put("braids/0003-goal/A-s/brief.md", brief("0003/A", "First strand", "To Do", "order: 10\n"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "goal");
  git(root, "switch", "-q", "main");
  return root;
}

const ok = (data: unknown) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
const src = { gh: () => ok([]), t3: () => Promise.resolve(ok([])) };
const root = repo();

test("braid title works for a braid that exists only on its braid branch", { timeout: 60_000 }, () => {
  assert.match(titleCommand(root, ["0002", "--role", "coordinator"]), /0002 coordinator: Only on its branch\n$/);
  assert.match(titleCommand(root, ["0003/A", "--role", "worker"]), /0003\/A worker: First strand\n$/);
  assert.throws(() => titleCommand(root, ["0009", "--role", "coordinator"]), /no item 0009/);
});

test("braid next finishes for a branch-only story and says it is a story", { timeout: 60_000 }, async () => {
  const out = await nextCommand(root, ["2"], src);
  assert.match(out, /^none: 0002 is a story \(no strands\); status In Progress, no PR\n/);
  assert.doesNotMatch(out, /all strands/);
});

test("braid next finishes for a branch-only goal and names its next strand", { timeout: 60_000 }, async () => {
  assert.match(await nextCommand(root, ["3"], src), /^0003\/A {2}First strand\n/);
});

test("braid next goes on without T3 when its read doesn't finish in the limit", { timeout: 60_000 }, async () => {
  const hung = { gh: () => ok([]), t3: () => new Promise<never>(() => {}), t3Limit: 200 };
  const out = await nextCommand(root, ["3"], hung);
  assert.match(out, /^0003\/A {2}First strand\n/);
  assert.match(out, /note: T3 could not be read \(T3 didn't answer within 0.2 s\)/);
});

test("braid handoff prints the newest hand-off of a branch-only braid and the branch it read", { timeout: 60_000 }, () => {
  const out = handoffCommand(root, ["2"]);
  assert.match(out, /^Read from: braid\/0002-story {2}braids\/0002-story\/handoffs\/2026-12-03T1630Z-daily\.md\n\nnewer hand-off\n$/);
  assert.throws(() => handoffCommand(root, ["3"]), /braid 0003 has no hand-off/);
  assert.throws(() => handoffCommand(root, ["0002/A"]), /not a strand/);
});
