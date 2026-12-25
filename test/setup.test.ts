// 0100/D: `braid doctor` and the checks before a start. Stand-ins for git, gh, t3, the secret store, T3's address and its providers,
// on a scratch home: never the real T3, its sign-in, the real skills folders or a running board.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, load, repo, scratch, src } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const S: any = await load("../../dist/braids/setup.js");
const D: any = await load("../../dist/commands/doctor.js");
const { skillsCommand }: any = await load("../../dist/commands/skills.js");
const { launchCommand }: any = await load("../../dist/commands/launch.js");
const { memoryStore, NoSecretStore }: any = await load("../../dist/t3/secret.js");
const { readinessAsync, problemLine }: any = await load("../../dist/braids/readiness.js");
const { statusCommand }: any = await load("../../dist/commands/coordinate.js");
const { t3RunnerWith }: any = await load("../../dist/board/t3.js");
const { onPath }: any = await load("../../dist/onpath.js");
const { initCommand }: any = await load("../../dist/commands/init.js");
const B: any = await load("../../dist/commands/board.js");
const { mainBranch }: any = await load("../../dist/commands/start.js");

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const caches = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
let n = 0;
function folder(name: string): string {
  const dir = join(scratch, `setup-${++n}-${name}`);
  mkdirSync(dir);
  return dir;
}

const GOOD = "---\ngate: npm test\nmain: main\nci: none\nmodels:\n  worker: codex / gpt-6-luna / effort=low\n  researcher: codex / gpt-6-luna / effort=low\n---\n";
const HOLES = GOOD.replace("gate: npm test", "gate: <command that proves a change>");

type Answer = { status?: number | null; stdout?: string; stderr?: string; missing?: boolean; timedOut?: boolean };
/** A stand-in for git, gh and t3, keyed by the command and its first argument; `over` replaces single answers. */
function fake(over: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    "git --version": { stdout: "git version 2.50.0\n" },
    "git remote": { stdout: "origin\n" },
    "git remote get-url": { stdout: "git@github.com:owner/repo.git\n" },
    "gh --version": { stdout: "gh version 2.70.0\n" },
    "gh auth status": { stdout: "Logged in\n" },
    "t3 --version": { stdout: "t3 0.1.2\n" },
    ...over,
  };
  return async (command: string, args: readonly string[]) => {
    const line = `${command} ${args.join(" ")}`;
    const key = Object.keys(answers).filter((k) => line === k || line.startsWith(`${k} `)).sort((a, b) => b.length - a.length)[0];
    return { status: 0, stdout: "", stderr: "", ...answers[key ?? ""] };
  };
}

const SIGN_IN = { token: "made-up", expiresAt: "2999-01-01T00:00:00Z", issuer: "http://127.0.0.1:1", mcpUrl: "http://127.0.0.1:1/mcp", clientId: "c" };

/** Everything present, on a scratch home with the skills installed; `over` replaces parts. */
function deps(over: Record<string, unknown> = {}, runs: Record<string, Answer> = {}) {
  const userHome = folder("home");
  mkdirSync(join(userHome, ".claude"));
  skillsCommand(["install"], { PATH: "" }, userHome);
  return {
    env: { PATH: "" },
    userHome,
    home: join(userHome, ".braid"),
    run: fake(runs),
    store: memoryStore(SIGN_IN),
    settings: () => ({ access: "auto", localOnly: true }),
    fetch: async () => new Response("ok"),
    providers: async () => ({ providers: [{ id: "codex", kind: "codex", name: null, line: "codex / m" }] }),
    boards: async () => 1,
    ...over,
  };
}

const of = (checks: any[], key: string): any => checks.find((c) => c.key === key);
const machine = async (over: Record<string, unknown> = {}, runs: Record<string, Answer> = {}) => S.machineChecks(deps(over, runs));
const failing = (error: Error) => async () => {
  throw error;
};

test("everything present reads fine", async () => {
  const checks = await machine();
  assert.deepEqual(checks.filter((c: any) => c.state !== "fine"), []);
  assert.equal(of(checks, "t3-version").note, "0.1.2");
});

test("git, gh and its sign-in: missing and unreadable", async () => {
  assert.equal(of(await machine({}, { "git --version": { missing: true } }), "git").state, "missing");
  assert.equal(of(await machine({}, { "git --version": { status: 1, stderr: "boom" } }), "git").state, "unknown");
  const noGh = await machine({}, { "gh --version": { missing: true }, "gh auth status": { missing: true } });
  assert.match(of(noGh, "gh").note, /cli\.github\.com/);
  assert.equal(of(noGh, "gh-auth").state, "unknown");
  assert.equal(of(await machine({}, { "gh --version": { status: null, timedOut: true } }), "gh").state, "unknown");
  assert.match(of(await machine({}, { "gh auth status": { status: 1, stderr: "You are not logged into any GitHub hosts" } }), "gh-auth").note, /gh auth login/);
  assert.equal(of(await machine({}, { "gh auth status": { status: 1, stderr: "error connecting to api.github.com" } }), "gh-auth").state, "unknown");
  assert.equal(of(await machine({}, { "gh auth status": { status: 1, stderr: "unknown flag: --active" } }), "gh-auth").state, "unknown");
});

test("the gh sign-in asks only about the remote's host and its active account", async () => {
  const asked: string[] = [];
  const stand = fake({ "git remote get-url": { stdout: "git@ghe.example.com:o/r.git\n" } });
  const run = async (command: string, args: readonly string[]) => {
    asked.push(`${command} ${args.join(" ")}`);
    return stand(command, args);
  };
  const checks = await S.projectChecks(project({ "BRAID.md": GOOD }), deps({ run }));
  assert.equal(of(checks, "gh-auth").note, "signed in to ghe.example.com");
  assert.deepEqual([...new Set(asked.filter((line) => line.startsWith("gh auth")))], ["gh auth status --active --hostname ghe.example.com"]);
});

test("T3: not installed, too old, unreadable version, not running", async () => {
  const gone = await machine({}, { "t3 --version": { missing: true } });
  assert.match(of(gone, "t3").note, /^T3 Code isn't installed, or `t3` isn't on PATH; get it from https:/);
  assert.equal(of(gone, "t3-version").state, "unknown");
  assert.equal(of(gone, "t3-running").state, "unknown");
  const old = of(await machine({}, { "t3 --version": { stdout: "0.1.1\n" } }), "t3-version");
  assert.equal(old.state, "missing");
  assert.match(old.note, /0\.1\.1 is older than 0\.1\.2/);
  assert.equal(of(await machine({}, { "t3 --version": { stdout: "dev\n" } }), "t3-version").state, "unknown");
  assert.equal(of(await machine({}, { "t3 --version": { status: 1, stderr: "x" } }), "t3-version").state, "unknown");
  const turnedAway = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
  assert.equal(of(await machine({ fetch: failing(turnedAway) }), "t3-running").state, "missing");
  assert.equal(of(await machine({ fetch: failing(new TypeError("fetch failed")) }), "t3-running").state, "unknown");
  assert.equal(of(await machine({ fetch: failing(Object.assign(new Error("slow"), { name: "TimeoutError" })) }), "t3-running").state, "unknown");
});

test("the sign-in and the providers: missing and unreadable", async () => {
  assert.match(of(await machine({ store: memoryStore(null) }), "t3-signin").note, /braid t3 login/);
  assert.equal(of(await machine({ store: memoryStore({ ...SIGN_IN, expiresAt: "2000-01-01T00:00:00Z" }) }), "t3-signin").state, "missing");
  const locked = { read: failing(new NoSecretStore("no secret store on this host")), write: async () => {}, remove: async () => false };
  assert.equal(of(await machine({ store: locked }), "t3-signin").state, "unknown");
  assert.equal(of(await machine({ providers: async () => ({ providers: [] }) }), "providers").state, "missing");
  assert.equal(of(await machine({ providers: async () => ({ why: "T3 refused the sign-in" }) }), "providers").state, "unknown");
});

test("skills: absent, not this braid's, no agent, unreadable", async () => {
  const d = deps();
  const skill = join(d.userHome, ".claude", "skills", "braid", "SKILL.md");
  writeFileSync(skill, "older\n");
  assert.match(of(await S.machineChecks(d), "skills").note, /not the ones of this braid.*braid skills install/);
  unlinkSync(skill);
  rmSync(join(d.userHome, ".claude", "skills", "braid-worker"), { recursive: true });
  assert.match(of(await S.machineChecks(d), "skills").note, /^not installed/);
  const none = folder("empty");
  assert.equal(of(await S.machineChecks({ ...d, userHome: none }), "skills").state, "unknown");
  assert.equal(of(await S.machineChecks({ ...d, packageRoot: join(none, "no") }), "skills").state, "unknown");
});

test("the board is advice: none running, or unreadable", async () => {
  const none = of(await machine({ boards: async () => 0 }), "board");
  assert.deepEqual([none.state, none.needed], ["missing", false]);
  assert.equal(of(await machine({ boards: failing(new Error("x")) }), "board").state, "unknown");
});

function project(files: Record<string, string>): string {
  const root = folder("project");
  for (const [file, text] of Object.entries(files)) {
    writeFileSync(join(root, file), text);
  }
  return root;
}

test("the GitHub remote: GitHub, another host by name, Enterprise, a folder, an alias, none", async () => {
  const root = project({ "BRAID.md": GOOD });
  const remote = async (runs: Record<string, Answer>) => of(await S.projectChecks(root, deps({}, runs)), "remote");
  assert.equal((await remote({})).state, "fine");
  const lab = await remote({ "git remote get-url": { stdout: "https://user:secret@gitlab.example.com/o/r.git\n" }, "gh auth status --active --hostname gitlab.example.com": { status: 1 } });
  assert.equal(lab.state, "missing");
  assert.match(lab.note, /gitlab\.example\.com, not GitHub/);
  assert.doesNotMatch(lab.note, /secret/);
  assert.equal((await remote({ "git remote get-url": { stdout: "git@ghe.example.com:o/r.git\n" } })).state, "fine");
  assert.equal((await remote({ "git remote get-url": { stdout: "C:/repos/bare.git\n" } })).state, "missing");
  assert.equal((await remote({ "git remote get-url": { stdout: "git@work:o/r.git\n" } })).state, "unknown");
  assert.match((await remote({ "git remote": { stdout: "" } })).note, /no remote/);
  assert.equal((await remote({ "git remote": { status: 128, stderr: "not a repository" } })).state, "unknown");
});

test("a GitHub Enterprise host gh can't ask says nothing about github.com", async () => {
  const unreachable = { "git remote get-url": { stdout: "git@ghe.example.com:o/r.git\n" }, "gh auth status --active --hostname ghe.example.com": { status: 1, stderr: "dial tcp: lookup ghe.example.com: no such host" } };
  const onlyEnterprise = { ...unreachable, "gh auth status --active --hostname github.com": { status: 1, stderr: "You are not logged into any accounts on github.com" } };
  for (const runs of [onlyEnterprise, unreachable]) {
    const checks = await S.projectChecks(project({ "BRAID.md": GOOD }), deps({}, runs));
    assert.equal(of(checks, "remote").state, "unknown");
    assert.equal(of(checks, "gh-auth").state, "unknown");
    assert.doesNotMatch(of(checks, "gh-auth").note, /github\.com/);
  }
  // An SSH alias names no host to ask about.
  const alias = await S.projectChecks(project({ "BRAID.md": GOOD }), deps({}, { "git remote get-url": { stdout: "git@work:o/r.git\n" } }));
  assert.equal(of(alias, "gh-auth").state, "unknown");
});

test("a gh without --active: success is fine, anything else can't be told, another host is still named", async () => {
  const old = { "gh auth status --active": { status: 1, stderr: "unknown flag: --active" } };
  const checks = async (runs: Record<string, Answer>) => S.projectChecks(project({ "BRAID.md": GOOD }), deps({}, { ...old, ...runs }));
  assert.equal(of(await checks({}), "gh-auth").state, "fine");
  const out = { status: 1, stderr: "You are not logged into any accounts on gitlab.example.com" };
  assert.equal(of(await checks({ "gh auth status": out }), "gh-auth").state, "unknown");
  const lab = await checks({ "git remote get-url": { stdout: "git@gitlab.example.com:o/r.git\n" }, "gh auth status": out });
  assert.match(of(lab, "remote").note, /gitlab\.example\.com, not GitHub/);
  assert.equal(of(lab, "remote").state, "missing");
});

test("BRAID.md, the Claude wait settings and the section in CLAUDE.md", async () => {
  const checks = async (files: Record<string, string>, over: Record<string, unknown> = {}) => S.projectChecks(project(files), deps(over));
  assert.equal(of(await checks({ "BRAID.md": GOOD }), "braid-md").state, "fine");
  assert.match(of(await checks({ "BRAID.md": HOLES }), "braid-md").note, /placeholders left: gate/);
  assert.equal(of(await checks({}), "braid-md").state, "missing");
  const unreadable = project({});
  mkdirSync(join(unreadable, "BRAID.md"));
  assert.equal(of(await S.projectChecks(unreadable, deps()), "braid-md").state, "unknown");

  const claude = GOOD.replace("worker: codex / gpt-6-luna", "worker: claude / claude-sonnet-5-5");
  const lacking = await checks({ "BRAID.md": claude, "AGENTS.md": "## braid\n" });
  assert.equal(of(lacking, "claude-waits").state, "missing");
  assert.equal(of(lacking, "claude-waits").needed, false);
  assert.equal(of(lacking, "claude-md").state, "missing");
  const long = await checks({ "BRAID.md": claude, "AGENTS.md": "## braid\n", "CLAUDE.md": "@AGENTS.md\n" }, { env: { PATH: "", BASH_MAX_TIMEOUT_MS: "1800000", CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: "1h" } });
  assert.equal(of(long, "claude-waits").state, "fine");
  assert.equal(of(long, "claude-md"), undefined);
  assert.equal(of(await checks({ "BRAID.md": GOOD, "AGENTS.md": "## braid\n" }), "claude-md"), undefined, "no Claude provider: nothing to say");

  // There, but unreadable or invalid: neither complete nor missing.
  const broken = project({ "BRAID.md": claude, "AGENTS.md": "## braid\n" });
  mkdirSync(join(broken, "CLAUDE.md"));
  mkdirSync(join(broken, ".claude"));
  const settings = join(broken, ".claude", "settings.json");
  writeFileSync(settings, "{");
  const invalid = await S.projectChecks(broken, deps());
  assert.equal(of(invalid, "claude-waits").state, "unknown");
  assert.equal(of(invalid, "claude-md").state, "unknown");
  rmSync(settings);
  mkdirSync(settings);
  assert.equal(of(await S.projectChecks(broken, deps()), "claude-waits").state, "unknown");
});

test("braid doctor exits 1 only when something needed is missing, prints the checks first and has them in --json", async () => {
  const w = repo();
  writeFileSync(join(w.root, "BRAID.md"), GOOD);
  const run = async (over: Record<string, unknown>, runs: Record<string, Answer>, args: string[] = []) => {
    const d = deps(over, runs);
    let code = 0;
    const out: string = await D.doctorCommand(w.root, args, { home: d.home, env: w.env, setup: d, exit: (c: number) => (code = c) });
    return { out, code };
  };
  const fine = await run({}, {});
  assert.equal(fine.code, 0, fine.out);
  assert.match(fine.out, /^this computer\n {2}fine {8}Git: /);
  assert.ok(fine.out.indexOf("GitHub remote") < fine.out.indexOf("leftovers:"), "the checks come first");
  assert.equal((await run({ boards: async () => 0 }, {})).code, 0, "advice doesn't fail");
  const gone = await run({}, { "t3 --version": { missing: true }, "gh auth status": { status: 1 } });
  assert.equal(gone.code, 1);
  assert.match(gone.out, /missing {5}T3 Code: T3 Code isn't installed/);
  assert.match(gone.out, /missing {5}gh sign-in: /);
  const json = JSON.parse((await run({}, {}, ["--json"])).out);
  assert.equal(of(json.setup, "t3").state, "fine");
  assert.equal(of(json.projects[0].setup, "braid-md").state, "fine");
  assert.ok(Array.isArray(json.projects[0].leftovers));
});

test("braid doctor --all goes on past a project whose BRAID.md can't be opened", async () => {
  const bad = repo();
  rmSync(join(bad.root, "BRAID.md"));
  mkdirSync(join(bad.root, "BRAID.md"));
  const good = repo();
  writeFileSync(join(good.root, "BRAID.md"), GOOD);
  const d = deps();
  mkdirSync(d.home, { recursive: true });
  writeFileSync(join(d.home, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "bad", path: bad.root }, { name: "good", path: good.root }] }));
  const out: string = await D.doctorCommand(bad.root, ["--all"], { home: d.home, env: bad.env, setup: d });
  assert.match(out, /^bad \(/m);
  assert.match(out, /^good \(/m);
  assert.match(out, /can't tell {2}BRAID\.md: BRAID\.md can't be read/);
});

test("braid doctor --all --clean: a dry run that can't open BRAID.md stays with its project, a programming error doesn't", async () => {
  const bad = repo();
  rmSync(join(bad.root, "BRAID.md"));
  mkdirSync(join(bad.root, "BRAID.md"));
  const good = repo();
  writeFileSync(join(good.root, "BRAID.md"), GOOD);
  const d = deps();
  mkdirSync(d.home, { recursive: true });
  writeFileSync(join(d.home, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "bad", path: bad.root }, { name: "good", path: good.root }] }));
  const say = (clean: (root: string) => Promise<unknown>) => D.doctorCommand(bad.root, ["--all", "--clean"], { home: d.home, env: bad.env, setup: d, clean });
  // What braid clean itself does first with BRAID.md.
  const out: string = await say(async (root) => {
    mainBranch(root);
    return { at: new Date().toISOString(), folders: [], homes: [] };
  });
  const [, broken = "", fine = ""] = out.split(/^(?:bad|good) \(/m);
  assert.match(broken, /warning: the dry run of braid clean failed: EISDIR/);
  assert.match(fine, /leftovers: none \(from a dry run of braid clean just now\)/);
  await assert.rejects(say(async () => Promise.reject(Object.assign(new TypeError("a bug"), { code: "ERR_INVALID_ARG_TYPE" }))), /a bug/);
});

test("braid init's and braid board's lines name what is missing, and say nothing about what can't be told", async () => {
  const root = project({ "BRAID.md": HOLES });
  const d = deps({ providers: async () => ({ why: "unsure" }) }, { "t3 --version": { missing: true } });
  const lines: string[] = await S.boardLines([{ name: "", root }], d);
  assert.deepEqual(lines, [`not ready: T3 Code: T3 Code isn't installed, or \`t3\` isn't on PATH; get it from https://github.com/pingdotgg/t3code`]);
  const init = S.notReadyLines(await S.startChecks(root, d));
  assert.deepEqual(init, lines, "BRAID.md and the board are listed by the commands themselves");
});

test("braid init ends with what is missing", async () => {
  const root = folder("init");
  git(root, "init", "-q");
  let out = "";
  const code = await initCommand(["--yes"], root, {
    ghDefaultBranch: () => null,
    say: (text: string) => (out += text),
    ask: null,
    providers: async () => ({ why: "no T3 here" }),
    setup: async () => [{ key: "t3", name: "T3 Code", state: "missing", needed: true, note: "install it" }],
  });
  assert.equal(code, 0);
  assert.match(out, /\nNext:[\s\S]*\nNot ready yet \(braid doctor checks again\):\n {2}not ready: T3 Code: install it\n$/);
});

test("braid board prints the lines and starts anyway, also when the checks fail", async () => {
  const home = folder("board-home");
  const root = folder("board-project");
  mkdirSync(join(root, "braids"));
  const saved = { HOME: process.env["HOME"], USERPROFILE: process.env["USERPROFILE"] };
  process.env["HOME"] = home;
  process.env["USERPROFILE"] = home;
  const ok = () => Promise.resolve({ status: 0, stdout: "[]", stderr: "" });
  const streams = { out: process.stdout.write, err: process.stderr.write };
  try {
    for (const [setup, said] of [
      [async () => ["not ready: T3 Code: install it"], /^not ready: T3 Code: install it$/m],
      [failing(new Error("boom")), /the setup checks failed \(boom\)/],
    ] as const) {
      let printed = "";
      const keep = (text: string | Uint8Array): boolean => {
        printed += String(text);
        return true;
      };
      process.stdout.write = keep as typeof process.stdout.write;
      process.stderr.write = keep as typeof process.stderr.write;
      const started = await B.runBoard(root, ["--no-open", "--no-pause"], undefined, { gh: ok, t3: ok, projects: () => [], notifier: () => () => {}, setup });
      process.stdout.write = streams.out;
      process.stderr.write = streams.err;
      try {
        assert.match(printed, /braid board: http:\/\/127\.0\.0\.1:\d+\//);
        assert.match(printed, said);
      } finally {
        await started.close();
      }
    }
  } finally {
    process.stdout.write = streams.out;
    process.stderr.write = streams.err;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});

test("on Windows a quoted PATH entry counts", { skip: process.platform !== "win32" }, () => {
  const bin = folder("quoted bin");
  writeFileSync(join(bin, "t3.cmd"), "");
  assert.equal(onPath("t3", { PATH: `"${bin}"` }), true);
});

test("on Windows t3RunnerWith reads no t3 as ENOENT, and keeps a failing t3's own answer", { skip: process.platform !== "win32" }, async () => {
  const home = folder("runner");
  const saved = { HOME: process.env["HOME"], USERPROFILE: process.env["USERPROFILE"], PATH: process.env["PATH"] };
  process.env["HOME"] = home;
  process.env["USERPROFILE"] = home;
  // cmd.exe itself, and no t3.
  process.env["PATH"] = join(process.env["SystemRoot"] ?? "C:\\Windows", "System32");
  try {
    const none = await t3RunnerWith(20_000)(home, ["--version"]);
    assert.equal((none.error as { code?: string } | undefined)?.code, "ENOENT");
    mkdirSync(join(home, ".t3", "bin"), { recursive: true });
    writeFileSync(join(home, ".t3", "bin", "t3.cmd"), "@echo no server 1>&2\r\n@exit 3\r\n");
    const failed = await t3RunnerWith(20_000)(home, ["thread", "list"]);
    assert.equal(failed.status, 3);
    assert.match(failed.stderr, /no server/);
    assert.equal(failed.error, undefined);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});

test("doctor, status, check and the board agree on whether BRAID.md is ready", async () => {
  for (const [md, ready] of [[GOOD, true], [HOLES, false]] as const) {
    const w = repo(false);
    writeFileSync(join(w.root, "BRAID.md"), md);
    const doctor = of(await S.projectChecks(w.root, deps()), "braid-md").state === "fine";
    const status = !/placeholders left/.test(await statusCommand(w.root, ["0002"], src()));
    // The command, not checkBraids: `braid check` adds BRAID.md's errors to what that returns.
    const home = folder("check");
    const ran = spawnSync(process.execPath, [cli, "check"], { cwd: w.root, encoding: "utf8", env: { ...process.env, ...w.env, HOME: home, USERPROFILE: home }, timeout: 60_000 });
    assert.equal(ran.error, undefined);
    const check = !/BRAID\.md: placeholders left/.test(ran.stderr);
    const board = !(await readinessAsync(w.root, null)).map(problemLine).some((l: string) => l.includes("BRAID.md"));
    assert.deepEqual([doctor, status, check, board], [ready, ready, ready, ready]);
  }
});

/** A project whose 0001/B a worker could be launched for, with a BRAID.md of the tests' own. */
function launchable(md: string) {
  const r = repo();
  writeFileSync(join(r.root, "BRAID.md"), md);
  return r;
}

test("braid launch stops before it changes anything when T3 is missing or too old, or a placeholder is left", async () => {
  for (const [md, runs, said] of [
    [GOOD, { "t3 --version": { missing: true } }, /T3 Code isn't installed/],
    [GOOD, { "t3 --version": { stdout: "0.1.0" } }, /older than 0\.1\.2/],
    [HOLES, {}, /placeholders left: gate/],
  ] as const) {
    const r = launchable(md);
    const before = [git(r.root, "for-each-ref", "refs/heads"), git(r.root, "ls-remote", "origin")];
    const d = deps({}, runs);
    await assert.rejects(
      launchCommand(r.root, ["0001/B", "--role", "worker", "--thread", "mcp:launch:coord1234"], { caches, src: src(), gh: src().gh, env: r.env, home: d.home, preflight: (root: string) => S.launchRefusals(root, d) }),
      (e: Error) => said.test(e.message) && /nothing was started/.test(e.message),
    );
    assert.deepEqual([git(r.root, "for-each-ref", "refs/heads"), git(r.root, "ls-remote", "origin")], before, "no branch and no record");
    assert.ok(!existsSync(join(r.wt, "proj", "0001-B")), "no folder");
  }
  assert.deepEqual(await S.launchRefusals(project({ "BRAID.md": GOOD }), deps({}, { "t3 --version": { status: null, timedOut: true } })), [], "what can't be told doesn't block");
});

/** `braid launch` as a user runs it, with a scratch home whose `t3` is a stand-in of the test's own. */
function cliLaunch(windows: string, posix: string) {
  const r = launchable(GOOD);
  const home = folder("cli");
  const bin = join(home, ".t3", "bin");
  mkdirSync(bin, { recursive: true });
  const win = process.platform === "win32";
  const t3 = join(bin, win ? "t3.cmd" : "t3");
  writeFileSync(t3, win ? `${windows}\r\n` : `#!/bin/sh\n${posix}\n`);
  chmodSync(t3, 0o755);
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData"), LOCALAPPDATA: join(home, "Local"), XDG_CONFIG_HOME: join(home, ".config"), T3CODE_HOME: join(home, ".t3") };
  const before = git(r.root, "ls-remote", "origin");
  const started = Date.now();
  const out = spawnSync(process.execPath, [cli, "launch", "0001/B", "--role", "research", "--question", "q"], { cwd: r.root, encoding: "utf8", env, timeout: 60_000 });
  return { out, took: Date.now() - started, unchanged: git(r.root, "ls-remote", "origin") === before };
}

test("the braid launch command runs the check: an old t3 starts nothing", () => {
  const { out, unchanged } = cliLaunch("@echo t3 0.1.0", "echo t3 0.1.0");
  assert.equal(out.status, 1, out.stderr);
  assert.match(out.stderr, /T3 0\.1\.0 is older than 0\.1\.2.*nothing was started/);
  assert.equal(out.stdout, "");
  assert.ok(unchanged);
});

test("a T3 that doesn't answer doesn't hold braid launch past the limit", () => {
  const { out, took } = cliLaunch("@ping -n 16 127.0.0.1 >nul", "sleep 15");
  assert.equal(out.status, 0, out.stderr);
  assert.ok(took >= 4_500, `the limit was not reached: ${took} ms`);
  assert.ok(took < 14_000, `took ${took} ms`);
});
