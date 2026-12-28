import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// `braid gate`: BRAID.md's gate with at most two at once on a machine (0077/D), or the command after `--` (0192). Every run uses a temporary home.

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

// The fake gate: says it started, then runs until `<project>/release` exists and exits with the code written there.
const FAKE = `import { existsSync, readFileSync, writeFileSync } from "node:fs";
writeFileSync("started", String(process.pid));
console.log("gate output");
while (!existsSync("release")) await new Promise((r) => setTimeout(r, 20));
process.exit(Number(readFileSync("release", "utf8")));
`;

// A light stand-in for a full suite: only sleeps, until `<machine>/open` exists and half a second more, and records when it ran,
// under a name of its own: a process id comes back to a later run.
const SLEEPER = `import { randomUUID } from "node:crypto";
import { existsSync, renameSync, writeFileSync } from "node:fs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const start = Date.now();
const id = randomUUID();
writeFileSync("ran-" + id, "");
while (!existsSync("../open")) await sleep(50);
await sleep(500);
writeFileSync("part-" + id, JSON.stringify([start, Date.now()]));
renameSync("part-" + id, "ran-" + id);
`;

// Prints the arguments it got and exits 5.
const ECHO = `console.log(JSON.stringify(process.argv.slice(2)));
process.exit(5);
`;

function machine(t: TestContext) {
  const base = mkdtempSync(join(tmpdir(), "braid-gate-"));
  const home = join(base, "home");
  const braid = join(home, ".braid");
  mkdirSync(braid, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_CONFIG_HOME: home };
  writeFileSync(join(base, "fake.mjs"), FAKE);
  writeFileSync(join(base, "sleeper.mjs"), SLEEPER);
  writeFileSync(join(base, "echo.mjs"), ECHO);
  const ended: Promise<unknown>[] = [];
  const projects: string[] = [];
  t.after(async () => {
    writeFileSync(join(base, "open"), "");
    for (const dir of projects) {
      writeFileSync(join(dir, "release"), "0");
    }
    // Until the output closes: a command that outlives its killed braid gate still has to see `release`.
    await Promise.all(ended);
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const project = (name: string, gate = "node ../fake.mjs"): string => {
    const dir = join(base, name);
    mkdirSync(join(dir, "braids"), { recursive: true });
    writeFileSync(join(dir, "BRAID.md"), `---\ngate: ${gate}\nmain: main\n---\n`);
    projects.push(dir);
    return dir;
  };
  const node = (cwd: string, args: readonly string[]) => {
    const child = spawn(process.execPath, args, { cwd, env });
    const out = { stdout: "", stderr: "" };
    child.stdout.on("data", (d: Buffer) => (out.stdout += d.toString()));
    child.stderr.on("data", (d: Buffer) => (out.stderr += d.toString()));
    const done = new Promise<number | null>((r) => child.on("close", r));
    ended.push(done);
    return { child, out, done };
  };
  const run = (cwd: string, ...args: string[]) => node(cwd, [cli, "gate", ...args]);
  // The same command with a shorter wait, which has no setting.
  const runWaiting = (waitMs: number, cwd: string, ...args: string[]) => {
    const module = pathToFileURL(fileURLToPath(new URL("../dist/commands/gate.js", import.meta.url))).href;
    return node(cwd, ["--input-type=module", "-e", `process.exitCode = await (await import(${JSON.stringify(module)})).gateCommand(process.cwd(), ${JSON.stringify(args)}, ${JSON.stringify(braid)}, ${waitMs});`]);
  };
  const slot = (n: number): string => join(braid, `gate-${n}.lock`);
  const hold = (n: number, pid: number): void => writeFileSync(slot(n), JSON.stringify({ pid, project: `other${n}`, worktree: `/work/other${n}`, since: "2026-11-26T00:00:00.000Z" }));
  return { base, env, project, run, runWaiting, slot, hold };
}

async function until(what: string, met: () => boolean): Promise<void> {
  const give = Date.now() + 60_000;
  while (!met()) {
    assert.ok(Date.now() < give, `timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

const started = (dir: string): boolean => existsSync(join(dir, "started"));

function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("two gates run at once, a third waits and says who holds the slots, and the exit code passes through", async (t) => {
  const m = machine(t);
  const [a, b, c] = [m.project("a"), m.project("b"), m.project("c")];
  const first = m.run(a);
  const second = m.run(b);
  await until("two gates", () => started(a) && started(b));
  const third = m.run(c);
  await until("the waiting note", () => third.out.stderr.includes("waiting for one"));
  // Longer than one poll of the waiter: it stays out and doesn't repeat itself.
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(started(c), false);
  assert.equal(third.out.stderr.match(/both gate slots are held/g)?.length, 1);
  for (const [name, dir] of [["a", a], ["b", b]] as const) {
    assert.ok(third.out.stderr.includes(`  ${name} (${dir}) since 20`), third.out.stderr);
  }

  writeFileSync(join(a, "release"), "7");
  assert.equal(await first.done, 7);
  assert.match(first.out.stdout, /gate output/);
  await until("the third gate", () => started(c));
  writeFileSync(join(b, "release"), "0");
  writeFileSync(join(c, "release"), "0");
  assert.equal(await second.done, 0);
  assert.equal(await third.done, 0);
  assert.equal(existsSync(m.slot(1)), false);
  assert.equal(existsSync(m.slot(2)), false);
});

test("--no-wait exits 75 while both slots are held by running processes", async (t) => {
  const m = machine(t);
  const dir = m.project("a");
  m.hold(1, process.pid);
  m.hold(2, process.pid);
  const run = m.run(dir, "--no-wait");
  assert.equal(await run.done, 75);
  assert.match(run.out.stderr, /both gate slots are held:\n {2}other1 \(\/work\/other1\) since 2026-11-26T00:00:00\.000Z, pid \d+\n {2}other2 /);
  assert.equal(started(dir), false);
  assert.equal(JSON.parse(readFileSync(m.slot(1), "utf8")).project, "other1");
});

test("a slot whose process is gone is taken over, and released after a failing gate", async (t) => {
  const m = machine(t);
  const dir = m.project("a", `node -e "process.exit(3)"`);
  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  m.hold(1, gone);
  m.hold(2, process.pid);
  const run = m.run(dir, "--no-wait");
  assert.equal(await run.done, 3);
  assert.equal(run.out.stderr, "");
  assert.equal(existsSync(m.slot(1)), false);
  assert.equal(existsSync(m.slot(2)), true);
});

test("a SIGTERM to braid gate ends the gate's processes and releases the slot", { skip: process.platform === "win32" && "Windows has no SIGTERM to catch", timeout: 60_000 }, async (t) => {
  const m = machine(t);
  // A compound command, so the shell stays between braid and the gate's process.
  const dir = m.project("a", "node ../fake.mjs && true");
  const run = m.run(dir);
  await until("the gate", () => started(dir));
  run.child.kill("SIGTERM");
  assert.equal(await run.done, 143);
  assert.equal(existsSync(m.slot(1)), false);
  const gate = Number(readFileSync(join(dir, "started"), "utf8"));
  await until("the gate's process to end", () => !running(gate));
});

test("no gate in BRAID.md is a usage error that takes no slot", async (t) => {
  const m = machine(t);
  const dir = m.project("a", "");
  const run = m.run(dir);
  assert.equal(await run.done, 1);
  assert.match(run.out.stderr, /names no gate/);
  assert.equal(existsSync(m.slot(1)), false);
});

test("gateValue reads the single-line gate as both gates and the section form per gate", async () => {
  const { gateValue } = (await import(new URL("../dist/commands/gate.js", import.meta.url).href)) as typeof import("../src/commands/gate.ts");
  assert.equal(gateValue("gate: npm run verify\nmain: main", "worker"), "npm run verify");
  assert.equal(gateValue("gate: \"npm run verify\"\nmain: main", "braid"), "npm run verify");
  const section = "gate:\n  worker: npm run verify\n  braid: none\nmain: main\nci:\n  braid: not-this";
  assert.equal(gateValue(section, "worker"), "npm run verify");
  assert.equal(gateValue(section, "braid"), "none");
  assert.equal(gateValue("gate:\n  worker: npm test\nmain: main", "braid"), null);
  assert.equal(gateValue("main: main", "worker"), null);
});

test("the section form runs the worker gate, and --braid with braid: none runs nothing and takes no slot", async (t) => {
  const m = machine(t);
  const dir = m.project("a", "\n  worker: node ../fake.mjs\n  braid: none");
  const braid = m.run(dir, "--braid");
  assert.equal(await braid.done, 0);
  assert.match(braid.out.stdout, /braid gate in BRAID.md is none/);
  assert.equal(started(dir), false);
  assert.equal(existsSync(m.slot(1)), false);
  const worker = m.run(dir);
  await until("the worker gate", () => started(dir));
  writeFileSync(join(dir, "release"), "0");
  assert.equal(await worker.done, 0);
});

test("six gates of two projects: at most two run at a time, the others name the holders, and all finish", async (t) => {
  const m = machine(t);
  const dirs = [m.project("a", "node ../sleeper.mjs"), m.project("b", "node ../sleeper.mjs")];
  const runs = dirs.flatMap((dir) => [m.run(dir), m.run(dir), m.run(dir)]);
  const ran = (): string[] => dirs.flatMap((dir) => readdirSync(dir).filter((f) => f.startsWith("ran-")).map((f) => join(dir, f)));
  const waiting = () => runs.filter((r) => r.out.stderr.includes("waiting for one"));
  // Nothing ends before `open` exists, so the waiting runs all see both holders.
  await until("two gates running and four waiting", () => ran().length > 2 || (ran().length === 2 && waiting().length === 4));
  const waited = waiting();
  writeFileSync(join(m.base, "open"), "");
  assert.deepEqual(await Promise.all(runs.map((r) => r.done)), [0, 0, 0, 0, 0, 0]);

  const times = ran().map((f) => JSON.parse(readFileSync(f, "utf8")) as [number, number]);
  assert.equal(times.length, 6);
  const most = Math.max(...times.map(([at]) => times.filter(([from, to]) => from <= at && at < to).length));
  assert.equal(most, 2, JSON.stringify(times));
  assert.equal(waited.length, 4);
  for (const r of waited) {
    assert.equal(r.out.stderr.match(/^ {2}[ab] \(.+\) since 20\S+, pid \d+$/gm)?.length, 2, r.out.stderr);
  }
  assert.equal(existsSync(m.slot(1)), false);
  assert.equal(existsSync(m.slot(2)), false);
});

test("a slot whose braid gate was killed stays held while its command runs, and frees when the command ends", async (t) => {
  const m = machine(t);
  const [a, b] = [m.project("a"), m.project("b", `node -e "process.exit(4)"`)];
  m.hold(2, process.pid);
  const killed = m.run(a);
  await until("the gate", () => started(a) && readFileSync(join(a, "started"), "utf8") !== "");
  await until("the command's id in the slot file", () => /"command":\d+/.test(readFileSync(m.slot(1), "utf8")));
  const command = Number(readFileSync(join(a, "started"), "utf8"));
  const gone = new Promise((r) => killed.child.on("exit", r));
  killed.child.kill("SIGKILL");
  await gone;
  assert.equal(running(command), true, "the command outlives its braid gate");

  const refused = m.run(b, "--no-wait");
  assert.equal(await refused.done, 75, refused.out.stderr);
  assert.match(refused.out.stderr, /^ {2}a \(.+\) since 20\S+, pid \d+ \(its command; its braid gate is gone\)$/m);

  writeFileSync(join(a, "release"), "0");
  await until("the command to end", () => !running(command));
  const next = m.run(b);
  assert.equal(await next.done, 4);
  assert.equal(existsSync(m.slot(1)), false);
});

// The last one: every printable character Windows doesn't refuse.
const ARGS = ["two words", "", "--", "-Tests", "--braid", "a.ts,b.ts", "k=v;w", "a&b|c>d<e", "&", "back\\slash\\", "(x)^!", Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("").replace(/["%]/g, "")];

test("braid gate -- <command> runs that command under a slot and passes its arguments and exit code on", async (t) => {
  const m = machine(t);
  // No gate in BRAID.md: the command after -- needs none.
  const dir = m.project("a", "");
  const args = [...ARGS, ...(process.platform === "win32" ? [] : ["say \"hi\"", "one\ntwo", "100%PATH%"])];
  const run = m.run(dir, "--", "node", "../echo.mjs", ...args);
  assert.equal(await run.done, 5, run.out.stderr);
  assert.deepEqual(JSON.parse(run.out.stdout), args);
  assert.equal(existsSync(m.slot(1)), false);

  // Also a program whose path is quoted, and one held slot is seen by the others.
  const held = m.run(dir, "--", process.execPath, join(m.base, "fake.mjs"));
  await until("the command", () => started(dir));
  m.hold(2, process.pid);
  const refused = m.run(dir, "--no-wait", "--", "node", "../echo.mjs");
  assert.equal(await refused.done, 75);
  assert.equal(refused.out.stdout, "");
  writeFileSync(join(dir, "release"), "0");
  assert.equal(await held.done, 0);
});

test("braid gate -- npm passes on spaces, commas and &", async (t) => {
  const m = machine(t);
  const dir = m.project("a", "");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, scripts: { echo: "node ../echo.mjs" } }));
  const run = m.run(dir, "--", "npm", "run", "--silent", "echo", "--", "two words", "a.ts,b.ts", "-Tests", "a&b");
  assert.equal(await run.done, 5, run.out.stderr);
  assert.deepEqual(JSON.parse(run.out.stdout), ["two words", "a.ts,b.ts", "-Tests", "a&b"]);
});

test("a batch file that forwards its arguments gets them as given, and a command with a quote, a percent sign or a line break is refused", { skip: process.platform !== "win32" && "batch files are Windows'" }, async (t) => {
  const m = machine(t);
  const dir = m.project("a", "");
  mkdirSync(join(m.base, "my tools"));
  const forward = join(m.base, "my tools", "forward.cmd");
  writeFileSync(forward, '@node "%~dp0..\\echo.mjs" %*\r\n');
  const run = m.run(dir, "--", forward, ...ARGS);
  assert.equal(await run.done, 5, run.out.stderr);
  assert.deepEqual(JSON.parse(run.out.stdout), ARGS);

  const files = readdirSync(dir);
  // With both slots held, only a refusal before the look for a slot exits 1.
  m.hold(1, process.pid);
  m.hold(2, process.pid);
  const node = ["node", "../echo.mjs"];
  const cases: [string, string[]][] = [
    ["a double quote", [forward, 'q" & echo INJECTED> injected.txt & "']],
    ["a double quote", [forward, 'x "y>injected.txt" z']],
    ["a line break", [forward, "one\ntwo"]],
    ["a line break", [...node, "one\rtwo"]],
    ["a percent sign", [...node, "%OS:Windows=X%"]],
    ["a percent sign", [...node, "%CMDCMDLINE:^=%", "^&mkdir pwndir"]],
    ["a percent sign", [...node, "100%"]],
    ["a percent sign", ["%ComSpec%", "/c", "ver"]],
  ];
  for (const [name, words] of cases) {
    const refused = m.run(dir, "--no-wait", "--", ...words);
    assert.equal(await refused.done, 1, JSON.stringify(words));
    assert.ok(refused.out.stderr.includes(`the command has ${name}, which can't be passed on safely on Windows; nothing was run. Put the command in a script file`), refused.out.stderr);
    assert.equal(refused.out.stdout, "");
  }
  assert.deepEqual(readdirSync(dir), files);
});

test("a failed look for a killed gate's command keeps the slot held, and isn't repeated at once", { skip: process.platform !== "win32" && "only Windows needs the look" }, async (t) => {
  const m = machine(t);
  const dir = m.project("a", `node -e "process.exit(4)"`);
  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  writeFileSync(m.slot(1), JSON.stringify({ pid: gone, command: gone, project: "other1", worktree: "/work/other1", since: "2026-11-26T00:00:00.000Z" }));
  m.hold(2, process.pid);
  // A powershell.exe that doesn't know the arguments and fails.
  const bin = join(m.base, "bin");
  mkdirSync(bin);
  copyFileSync(join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "where.exe"), join(bin, "powershell.exe"));
  m.env.PATH = `${bin}${delimiter}${process.env["PATH"] ?? ""}`;
  const run = m.runWaiting(3000, dir);
  await until("the waiting note", () => run.out.stderr.includes("waiting for one"));
  // From here a second look would find the real one and take the slot.
  rmSync(bin, { recursive: true, maxRetries: 10, retryDelay: 100 });
  assert.equal(await run.done, 75, run.out.stderr);
  // A new run asks anew: nothing is left running, so it takes the slot over.
  assert.equal(await m.run(dir).done, 4);
});

test("the wait for a slot ends: exit 75, the holders named again, nothing started and no slot file changed", async (t) => {
  const m = machine(t);
  const dir = m.project("a");
  m.hold(1, process.pid);
  m.hold(2, process.pid);
  const before = [1, 2].map((n) => readFileSync(m.slot(n), "utf8"));
  const run = m.runWaiting(1200, dir, "--", "node", "../fake.mjs");
  assert.equal(await run.done, 75);
  assert.match(run.out.stderr, /waiting for one:\n {2}other1 .+\n {2}other2 .+\nbraid gate: no gate slot after 0\.02 minutes, so nothing was started; run the same command once more\. Still held by:\n {2}other1 .+\n {2}other2 .+\n$/);
  assert.equal(started(dir), false);
  assert.deepEqual([1, 2].map((n) => readFileSync(m.slot(n), "utf8")), before);
});

test("braid gate -- without a command, or with --braid, is a usage error that takes no slot", async (t) => {
  const m = machine(t);
  const dir = m.project("a");
  for (const args of [["--"], ["--braid", "--", "node", "../echo.mjs"], ["npm", "test"]]) {
    const run = m.run(dir, ...args);
    assert.equal(await run.done, 1);
    assert.match(run.out.stderr, /usage: braid gate/);
    assert.equal(run.out.stdout, "");
  }
  assert.equal(started(dir), false);
  assert.equal(existsSync(m.slot(1)), false);
});
