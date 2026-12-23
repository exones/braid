// 0097/D: the board's processes start from a worker thread (src/braids/offthread.ts) and come back as `execFile` gives them; the log line
// of the event-loop delay (src/board/loop-delay.ts).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, mock, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string): Promise<any> => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { processesOffThread, offThread, runProcess } = await load("../dist/braids/offthread.js");
const { gitAsync } = await load("../dist/braids/gitio.js");
const { logLoopDelay } = await load("../dist/board/loop-delay.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-offthread-"));
// `braid board` keeps its address in the home folder: a scratch one here.
process.env["HOME"] = scratch;
process.env["USERPROFILE"] = scratch;
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
afterEach(() => {
  processesOffThread(false);
  mock.restoreAll();
  syncBuiltinESMExports();
});

const run = (script: string, options: object = {}, input?: string, file = process.execPath) =>
  new Promise<any>((done) =>
    runProcess(file, ["-e", script], { encoding: "utf8", maxBuffer: 1024 * 1024, timeout: 60_000, windowsHide: true, ...options }, input, (error: any, stdout: any, stderr: any) =>
      done({ code: error === null ? 0 : error.code, killed: error?.killed ?? false, stdout, stderr }),
    ),
  );

test("a process run from the worker thread gives what the main thread gives: output, input, exit code, timeout, too much output, no such file", async () => {
  const cases: [string, () => Promise<any>][] = [
    ["output and input", () => run("process.stdin.on('data', (d) => process.stdout.write('got ' + d)); process.stderr.write('é')", {}, "ünï\n")],
    ["bytes", () => run("process.stdout.write(Buffer.from([0, 255, 10]))", { encoding: "buffer" })],
    ["exit code", () => run("process.exit(3)")],
    ["folder and environment", () => run("process.stdout.write(process.cwd() + process.env.LOOP_TEST)", { cwd: scratch, env: { ...process.env, LOOP_TEST: "x" } })],
    ["timeout", () => run("setInterval(() => {}, 1000)", { timeout: 500 })],
    ["too much output", () => run("process.stdout.write('x'.repeat(5000))", { maxBuffer: 1000 })],
    ["no such file", () => run("", {}, undefined, join(scratch, "nothing-here"))],
  ];
  for (const [name, call] of cases) {
    processesOffThread(false);
    const here = await call();
    processesOffThread();
    const there = await call();
    assert.deepEqual(there, here, name);
  }
  // This thread's environment as it is at the call, not as it was when the worker started.
  process.env["LOOP_TEST"] = "late";
  assert.equal((await run("process.stdout.write(String(process.env.LOOP_TEST))")).stdout, "late");
  delete process.env["LOOP_TEST"];
});

test("with it on, the main thread starts no process for git; without it, it does", async () => {
  const started: string[] = [];
  const original = childProcess.execFile as any;
  mock.method(childProcess as any, "execFile", (...args: any[]) => {
    started.push(String(args[0]));
    return original(...args);
  });
  syncBuiltinESMExports();
  assert.equal((await gitAsync(scratch, ["--version"])).status, 0);
  assert.deepEqual(started, ["git"]);
  processesOffThread();
  const out = await gitAsync(scratch, ["--version"]);
  assert.match(out.stdout, /^git version/);
  assert.deepEqual(started, ["git"], "started elsewhere");
});

test("a worker thread that stops fails what it ran, and the next call starts another", async () => {
  processesOffThread();
  await run("");
  const { Worker } = await import("node:worker_threads");
  let hit: any;
  const post = Worker.prototype.postMessage;
  mock.method(Worker.prototype, "postMessage", function (this: any, ...args: any[]) {
    hit = this;
    return (post as any).apply(this, args);
  });
  const pidFile = join(scratch, "pid");
  const lost = run(`require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000)`, { timeout: 60_000 });
  while (!existsSync(pidFile) || readFileSync(pidFile, "utf8") === "") {
    await new Promise((done) => setTimeout(done, 20));
  }
  await hit.terminate();
  assert.equal((await lost).code, undefined);
  // Its process went with it: the thread held its timeout, so nothing else would end it.
  const alive = () => {
    const pid = Number(readFileSync(pidFile, "utf8"));
    try {
      process.kill(pid, 0);
      // On Linux a killed process stays a zombie here, because the thread that would have collected it is gone.
      return process.platform !== "linux" || !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8"));
    } catch {
      return false;
    }
  };
  for (let i = 0; i < 100 && alive(); i++) {
    await new Promise((done) => setTimeout(done, 50));
  }
  assert.equal(alive(), false, "killed");
  assert.equal(offThread(), true, "it had worked, so the next call starts another worker");
  assert.equal((await run("process.stdout.write('again')")).stdout, "again");
});

test("`braid board` turns it on; the demo, which runs no process, doesn't", async () => {
  const board = await load("../dist/commands/board.js");
  const root = join(scratch, "repo");
  mkdirSync(join(root, "braids"), { recursive: true });
  childProcess.spawnSync("git", ["init", "-q", "-b", "main", root]);
  writeFileSync(join(root, "BRAID.md"), "---\nmain: main\n---\n");
  // The start lines stay out of the report; the runner's own messages (bytes) go through.
  const write = process.stdout.write.bind(process.stdout) as (...args: any[]) => boolean;
  const quiet = mock.method(process.stdout, "write", (...args: any[]) => typeof args[0] === "string" || write(...args));
  try {
    const none = () => Promise.resolve({ status: 0, stdout: "[]", stderr: "" });
    const demo = await board.runBoard(scratch, ["--no-open", "--demo"], undefined, {});
    await demo.close();
    assert.equal(offThread(), false);
    const real = await board.runBoard(root, ["--no-open", "--no-pause"], undefined, { gh: none, t3: none, projects: () => [], notifier: () => () => {} });
    await real.close();
    assert.equal(offThread(), true);
  } finally {
    quiet.mock.restore();
  }
});

test("the log line: once a minute, with the p99 and the longest delay of that minute, which a blocking step raises", async () => {
  mock.timers.enable({ apis: ["setInterval"] });
  const lines: string[] = [];
  const stop = logLoopDelay((line: string) => void lines.push(line), () => new Date("2026-12-22T10:00:00.000Z"));
  // The delays are the process's real ones; only the minute is mocked.
  const turn = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const maxOf = (line: string | undefined): number => Number(/^braid board: 2026-12-22T10:00:00\.000Z event loop delay: p99 \d+ ms, max (\d+) ms\n$/.exec(line ?? "")?.[1]);
  try {
    await turn(100);
    const until = Date.now() + 700;
    while (Date.now() < until);
    await turn(100);
    mock.timers.tick(59_999);
    assert.deepEqual(lines, []);
    mock.timers.tick(1);
    assert.equal(lines.length, 1);
    assert.ok(maxOf(lines[0]) >= 600, lines[0]);
    // The next minute starts from nothing.
    await turn(100);
    mock.timers.tick(60_000);
    assert.equal(lines.length, 2);
    assert.ok(maxOf(lines[1]) < maxOf(lines[0]), lines.join(""));
  } finally {
    stop();
    mock.timers.reset();
  }
  assert.equal(lines.length, 2);
});
