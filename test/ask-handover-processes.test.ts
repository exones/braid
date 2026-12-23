// 0097/H: the `git` processes an ordinary `braid ask` and `braid handover` start in a clone where the same command ran before,
// and the "blocks …" line for a braid and a dependency that live only on a branch. Each command is its own CLI process, as a
// user runs it, so only what `.braid/` keeps is warm. `gh` is stood in for by a preload: no GitHub.
// The pins count braid's own processes (BRAID_TRACE_PROCESSES). The diagnostic lines count every `git` process, git's own
// children included (GIT_TRACE2_EVENT), as braids/0097-*/H-*/run/measure.ps1 does.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const load = (path: string) => import(pathToFileURL(here(path)).href);
const R: any = await load("../dist/braids/requests.js");
const { withoutT3 }: any = await load("../scripts/measure-braid.mjs");
const CLI = here("../dist/cli.js");
const THREAD = "mcp:launch:aaaaaaaa11111111";

const scratch = mkdtempSync(join(tmpdir(), "braid-ask-handover-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};

const brief = (id: string, dependencies: string): string => `---\nid: '${id}'\ntitle: "Item ${id}"\nstatus: Working\nlabels: []\ndependencies: ${dependencies}\n---\n\n## Goal\n\nx\n`;

let repo = "";
let head = "";
let env: NodeJS.ProcessEnv = {};
let stub = "";

before(() => {
  const origin = join(scratch, "origin.git");
  const seed = join(scratch, "seed");
  git(scratch, "init", "-q", "--bare", "-b", "main", "origin.git");
  git(scratch, "init", "-q", "-b", "main", "seed");
  configureRepo(seed, { user: ["t", "t@example.com"] });
  const commit = (files: Record<string, string>, message: string) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(seed, path)), { recursive: true });
      writeFileSync(join(seed, path), text);
    }
    git(seed, "add", "-A");
    git(seed, "commit", "-q", "-m", message);
  };
  commit({ "braids/0001-alpha/brief.md": brief("0001", "[]") }, "init");
  git(seed, "remote", "add", "origin", origin);
  git(seed, "push", "-q", "origin", "main");
  // Item 0001's branch, for the handover: a report and a log with a decision.
  git(seed, "switch", "-q", "-c", "braid/0001-alpha");
  commit({ "braids/0001-alpha/report.md": "# 0001\n\n## What changed\n\n- x\n", "braids/0001-alpha/log-2026-12-23-aaaaaaaa.md": "- 10:00 Decided: keep x.\n" }, "work");
  head = git(seed, "rev-parse", "HEAD");
  // Braid 0002 and its dependency on 0001 live only on its branch.
  git(seed, "switch", "-q", "-c", "braid/0002-beta", "main");
  commit({ "braids/0002-beta/brief.md": brief("0002", "['0001']") }, "plan 0002");
  git(seed, "push", "-q", "origin", "braid/0001-alpha", "braid/0002-beta");
  // An answer on 0001, which the handover's recap lists.
  const { code } = R.openRequest(seed, { id: "0001", kind: "question", text: "which way", at: "2026-12-23T08:00:00.000Z", thread: THREAD });
  R.endRequest(seed, code, { state: "answered", who: "user", text: "this way" });

  git(scratch, "clone", "-q", origin, "repo");
  repo = join(scratch, "repo");
  configureRepo(repo, { user: ["t", "t@example.com"] });
  mkdirSync(join(repo, ".braid"));

  const home = join(scratch, "home");
  mkdirSync(home);
  env = { ...process.env, GH_PROMPT_DISABLED: "1" };
  for (const key of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME"]) {
    env[key] = home;
  }
  for (const key of Object.keys(env)) {
    if (key.startsWith("BRAID_") || key === "GITHUB_TOKEN" || (key.startsWith("GH_") && key !== "GH_PROMPT_DISABLED")) {
      delete env[key];
    }
  }
  env = withoutT3(env);
  const pr = { number: 1, url: "https://example.invalid/pr/1", state: "OPEN", headRefName: "braid/0001-alpha", headRefOid: head, baseRefName: "main", mergedAt: null, mergeable: "MERGEABLE", statusCheckRollup: [{ name: "verify", status: "COMPLETED", conclusion: "SUCCESS" }] };
  const preload = join(scratch, "gh-stub.mjs");
  writeFileSync(
    preload,
    `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const pr = ${JSON.stringify(pr)};
const real = cp.spawnSync;
cp.spawnSync = (command, args, options) => command === "gh" ? { status: 0, stdout: JSON.stringify(args[1] === "list" ? [pr] : pr), stderr: "" } : real(command, args, options);
syncBuiltinESMExports();
`,
  );
  stub = pathToFileURL(preload).href;
});

/** Runs the CLI once: its output, and the subcommands of the `git` processes braid started. */
function braid(t: TestContext, name: string, args: string[]): { out: string; started: string[] } {
  const trace = mkdtempSync(join(scratch, "trace-"));
  const own = join(trace, "braid.txt");
  const all = join(trace, "git");
  mkdirSync(all);
  const r = spawnSync(process.execPath, ["--import", stub, CLI, ...args], { cwd: repo, env: { ...env, BRAID_TRACE_PROCESSES: own, GIT_TRACE2_EVENT: all.replaceAll("\\", "/") }, encoding: "utf8", windowsHide: true });
  assert.equal(r.status, 0, `braid ${args.join(" ")}: ${r.stderr}`);
  const started = readFileSync(own, "utf8").split("\n").filter((l) => l.startsWith("git ")).map((l) => l.split(" ")[1] ?? "");
  t.diagnostic(`${name}: ${started.length} git processes by braid, ${readdirSync(all).length} in all`);
  return { out: r.stdout, started };
}

/** The processes of the one write that opens a request. */
const ONE_WRITE = ["fetch", "for-each-ref", "ls-tree", "cat-file", "var", "fast-import", "push", "update-ref"];
const sorted = (names: readonly string[]): string[] => [...names].sort();

test("an ask of a decision in a used clone: its blocks line, and the record read by the write alone", (t) => {
  const ask = (text: string) => ["ask", "0001", text, "--kind", "decision", "--context", "c", "--thread", THREAD];
  braid(t, "ask, first", ask("first"));
  const used = braid(t, "ask, used clone", ask("second"));
  assert.match(used.out, /\nblocks 0001, 0002 · decide\n/);
  // The write, then the braid branches and the plan branches for the "blocks …" line: no second read of the record.
  assert.deepEqual(sorted(used.started), sorted([...ONE_WRITE, "for-each-ref", "for-each-ref"]), used.started.join(" "));
});

test("a handover in a used clone: the recap has the recorded answer, and the record is read by the write alone", (t) => {
  const handover = ["handover", "0001", "--head", head, "--context", "c", "--thread", THREAD];
  braid(t, "handover, first", handover);
  const used = braid(t, "handover, used clone", handover);
  assert.match(used.out, /answered by the user: which way -> this way/);
  // The write; the recap's fetch of the PR's branches, the item at its head, five diffs, the report and the logs; the inbox's tip.
  const recap = ["fetch", "ls-tree", "cat-file", "diff", "diff", "diff", "diff", "diff", "show", "ls-tree", "cat-file", "for-each-ref"];
  assert.deepEqual(sorted(used.started), sorted([...ONE_WRITE, ...recap]), used.started.join(" "));
});
