// The process budget (0152/A): how many `git` and `gh` processes each read command starts on a small generated
// project (scripts/make-braid-fixture.mjs, scale 0.05, no GitHub remote). Counts are exact, so this runs in CI where a
// timing would be flaky; timings are measured by hand with scripts/measure-braid.mjs (docs/development.md, "Measuring braid").
//
// A strand that makes a command start fewer processes lowers its budget here in the same PR; a change that starts more
// fails this test and names the command. The budget is exact: a count under its budget fails too, saying to lower the
// budget, so a gain is locked in and a later change can't quietly give it back.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const load = (path: string) => import(pathToFileURL(here(path)).href);
const { makeFixture }: any = await load("../scripts/make-braid-fixture.mjs");
const { commandsFor }: any = await load("../scripts/braid-commands.mjs");
const { withoutT3 }: any = await load("../scripts/measure-braid.mjs");
const CLI = here("../dist/cli.js");

/** The budget per command: how many `git` and `gh` processes it starts on the fixture, exactly. */
const BUDGET: Record<string, { git: number; gh: number }> = {
  "--version": { git: 0, gh: 0 },
  help: { git: 0, gh: 0 },
  limits: { git: 0, gh: 0 },
  decisions: { git: 3, gh: 0 },
  check: { git: 0, gh: 0 },
  view: { git: 8, gh: 1 },
  autonomy: { git: 8, gh: 0 },
  requests: { git: 11, gh: 1 },
  facts: { git: 0, gh: 1 },
  status: { git: 12, gh: 1 },
  inbox: { git: 4, gh: 0 },
  list: { git: 6, gh: 1 },
};

const scratch = mkdtempSync(join(tmpdir(), "braid-budget-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
let repo = "";
let env: NodeJS.ProcessEnv = {};

before(() => {
  repo = makeFixture(join(scratch, "fixture"), { scale: 0.05, seed: 1 });
  // No login, no real settings, nothing read from the user's home.
  const home = join(scratch, "home");
  mkdirSync(home);
  env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" };
  for (const key of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME"]) {
    env[key] = home;
  }
  delete env["GH_TOKEN"];
  delete env["GITHUB_TOKEN"];
  for (const key of Object.keys(env)) {
    // Nothing of the developer's braid or gh settings reaches the CLI under test.
    if (key.startsWith("BRAID_") || (key.startsWith("GH_") && key !== "GH_PROMPT_DISABLED" && key !== "GH_NO_UPDATE_NOTIFIER")) {
      delete env[key];
    }
  }
  // `braid status` asks T3 when a `t3` command is on the PATH (one more `git` process: it names the repository); a developer machine has one, CI has none.
  env = withoutT3(env);
});

/** What the read commands keep between runs (0152/J); a budget is a cold run, so each count starts without it unless it is the second of a pair. */
const KEPT = ["done-cache.json", "ancestry-cache.json", "tree-cache.json", "blob-cache.json", "fetch-cache.json", "t3-cache.json", "github-cache.json"];

function count(args: string[], warm = false): { git: number; gh: number; lines: string[] } {
  if (!warm) {
    for (const name of KEPT) {
      rmSync(join(repo, ".braid", name), { force: true });
    }
  }
  const file = join(scratch, `trace-${Math.random().toString(36).slice(2)}.txt`);
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: repo, env: { ...env, BRAID_TRACE_PROCESSES: file }, encoding: "utf8", windowsHide: true });
  assert.notEqual(r.status, null, `braid ${args.join(" ")} did not finish: ${r.error?.message ?? ""}`);
  assert.ok(!/Cannot find module/.test(r.stderr), `braid ${args.join(" ")} did not start: ${r.stderr}`);
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  return { git: lines.filter((l) => l.startsWith("git ")).length, gh: lines.filter((l) => l.startsWith("gh ")).length, lines };
}

for (const command of commandsFor() as { name: string; args: string[] }[]) {
  test(`braid ${command.args.join(" ")} stays within its process budget`, () => {
    const budget = BUDGET[command.name];
    assert.ok(budget !== undefined, `no budget for ${command.name}: add it to BUDGET in test/process-budget.test.ts`);
    const seen = count(command.args);
    const first = seen.lines.slice(0, 5).join(" | ");
    for (const tool of ["git", "gh"] as const) {
      assert.ok(seen[tool] <= budget[tool], `${command.name} started ${seen[tool]} ${tool} processes, the budget is ${budget[tool]}; first ones: ${first}`);
      assert.ok(seen[tool] >= budget[tool], `${command.name} started only ${seen[tool]} ${tool} processes, the budget is ${budget[tool]}: lower its ${tool} budget to ${seen[tool]} in BUDGET (test/process-budget.test.ts) so the gain stays`);
    }
  });
}

test("a second `braid requests` within 30 s asks origin for nothing (ls-remote and fetch), and --fresh does", () => {
  mkdirSync(join(repo, ".braid"), { recursive: true }); // a project that has state
  const network = (args: string[], warm: boolean): number => count(args, warm).lines.filter((l) => /^git (ls-remote|fetch)/.test(l)).length;
  assert.equal(network(["requests"], false), 2, "the first read asks origin");
  assert.equal(network(["requests"], true), 0, "the second read fetched again");
  assert.equal(network(["requests", "--fresh"], true), 2, "--fresh asks origin (ls-remote, fetch)");
});

test("a read command makes no .braid folder of its own", () => {
  rmSync(join(repo, ".braid"), { recursive: true, force: true });
  count(["view", "0150"]);
  count(["autonomy", "0150"]);
  assert.equal(existsSync(join(repo, ".braid")), false, "a read command created .braid");
  mkdirSync(join(repo, ".braid")); // a project that has state keeps what it learned
});

test("a second run asks Git for no ancestry it learned (--merged), and gets the same answer", () => {
  const output = (): string => spawnSync(process.execPath, [CLI, "autonomy", "0150"], { cwd: repo, env, encoding: "utf8", windowsHide: true }).stdout;
  const first = count(["autonomy", "0150"]);
  rmSync(join(repo, ".braid", "ancestry-cache.json"), { force: true });
  const cold = output();
  assert.ok(existsSync(join(repo, ".braid", "ancestry-cache.json")), "the cold run wrote what it learned");
  const second = count(["autonomy", "0150"], true);
  const was = first.lines.filter((l) => l.includes("--merged")).length;
  assert.ok(was > 0, "the first run asks for no ancestry at all: the test would pass for nothing");
  assert.equal(second.lines.filter((l) => l.includes("--merged")).length, 0, "the second run asked again");
  assert.ok(second.git <= first.git - was, "nothing else was added");
  assert.ok(cold.length > 50, "an empty output would be equal");
  assert.equal(output(), cold, "the cached ancestry gives the same output");
});

test("a second run reads no tree listing or blob it kept, the output is the same, and a damaged file is read as empty", () => {
  const output = (args: string[]): string => spawnSync(process.execPath, [CLI, ...args], { cwd: repo, env, encoding: "utf8", windowsHide: true }).stdout;
  const objects = (lines: string[]): number => lines.filter((l) => /diff-tree|cat-file|ls-tree|log -M/.test(l)).length;
  for (const args of [["view", "0150"], ["autonomy", "0150"], ["status", "0150"]]) {
    const cold = count(args);
    const coldOut = output(args);
    const warm = count(args, true);
    assert.ok(objects(cold.lines) > objects(warm.lines), `${args.join(" ")}: the warm run read as many objects as the cold one: ${warm.lines.join(" | ")}`);
    assert.equal(output(args), coldOut, `${args.join(" ")}: the kept objects change the output`);
    for (const name of ["tree-cache.json", "blob-cache.json", "ancestry-cache.json"]) {
      if (args[0] === "status" && !existsSync(join(repo, ".braid", name))) {
        continue; // the small fixture has no braid branches for status to list
      }
      assert.ok(existsSync(join(repo, ".braid", name)), `${name} was not written`);
      writeFileSync(join(repo, ".braid", name), name === "tree-cache.json" ? JSON.stringify({ ["a".repeat(40)]: [["x", 7]], ["nonsense"]: 1 }) : "[damaged");
    }
    assert.equal(output(args), coldOut, `${args.join(" ")}: damaged cache files change the output`);
  }
});

test("the counting sees the processes (a count of zero everywhere would pass every budget)", () => {
  const seen = count(["inbox", "--no-fetch"]);
  assert.ok(seen.git > 0, "inbox started no git process at all: BRAID_TRACE_PROCESSES counts nothing");
  assert.ok(seen.lines.every((l) => /^(git|gh) \S/.test(l)), `a trace line has the wrong shape: ${seen.lines.find((l) => !/^(git|gh) \S/.test(l))}`);
});

test("without BRAID_TRACE_PROCESSES the trace writes nothing", async () => {
  const { traceProcess }: any = await load("../dist/braids/processtrace.js");
  const file = join(scratch, "never.txt");
  const saved = process.env["BRAID_TRACE_PROCESSES"];
  delete process.env["BRAID_TRACE_PROCESSES"];
  try {
    traceProcess("git", ["status"]);
    assert.equal(existsSync(file), false);
    process.env["BRAID_TRACE_PROCESSES"] = file;
    traceProcess("git", ["cat-file", "--batch", "extra", "more"]);
    traceProcess("gh", ["pr", "list"]);
    assert.equal(readFileSync(file, "utf8"), "git cat-file --batch extra\ngh pr list\n");
  } finally {
    if (saved === undefined) delete process.env["BRAID_TRACE_PROCESSES"];
    else process.env["BRAID_TRACE_PROCESSES"] = saved;
  }
});
