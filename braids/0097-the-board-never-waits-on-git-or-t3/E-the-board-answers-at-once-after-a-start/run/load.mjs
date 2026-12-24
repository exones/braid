// 0097/E: 0097/S's load.mjs with this folder's probe.mjs and board.mjs, and settle 0 so the board's start is measured.
// One run of one side under load: `node load.mjs <work folder> <side: A|B> <label> <settle minutes> <measured minutes> <gates> [block ms]`.
// It resets the data (`saved` over `template`), starts the gates (each loops `npm run verify -- -Tests <the same files>` in its own
// checkout `g1`..`g3` until the end), the board (board.mjs) and the probe, samples the machine every 15 s, and ends what it started.
// `data.mjs` and 0097/D's `setup.mjs` make the work folder; one made otherwise is refused before anything starts. This is 0097/D's
// load.mjs for made-up data: the stubs come first in PATH, the board and the gates get temporary home folders, the gates don't see CI.
// The first `settle` minutes hold the board's start (0097/E's subject) and are not measured. Rows go to `<work folder>/runs/<label>.*`.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [work, side, label, settle, measured, gates, block] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
// The data's paths are absolute. Unless they point into `template`, the board reads and changes other data and the reset below does nothing.
const refuse = (why) => {
  console.error(`${label}: not started: ${why} (see data.mjs)`);
  process.exit(2);
};
const read = (path) => {
  try {
    return JSON.parse(readFileSync(join(work, path), "utf8"));
  } catch (error) {
    return refuse(`${path} can't be read: ${error.message}`);
  }
};
const outside = [
  ...read("saved/map.json").map((m) => m.copy),
  ...read("saved/home/.braid/projects.json").projects.map((p) => p.path),
  read("saved/home/.braid/trace.json").path,
].filter((p) => /^\.\.|^[a-z]:/i.test(relative(resolve(work, "template"), p)));
if (outside.length > 0) {
  refuse(`${outside.length} paths of the saved data don't point into ${join(work, "template")}`);
}
const build = read(`${side}/build.json`);
if (build.uncommitted) {
  refuse(`side ${side} was built from uncommitted changes`);
}
for (const n of Array.from({ length: Number(gates) }, (_, i) => i + 1)) {
  if (!existsSync(join(work, `g${n}`, "node_modules"))) {
    refuse(`checkout g${n} is missing or has no node_modules`);
  }
}
const runs = join(work, "runs");
mkdirSync(runs, { recursive: true });
const file = (ext) => join(runs, `${label}.${ext}`);
for (const ext of ["load.jsonl", "board.jsonl", "board.log", "probe.jsonl", "standin.jsonl", "marks.jsonl"]) {
  rmSync(file(ext), { force: true });
}
const say = (row) => appendFileSync(file("load.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dRun = join(here, "..", "..", "D-the-board-s-event-loop-never-blocks", "run");
const TESTS = readFileSync(join(dRun, "gate-tests.txt"), "utf8").split(/\s+/).filter(Boolean).join(",");

rmSync(join(work, "template"), { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
cpSync(join(work, "saved"), join(work, "template"), { recursive: true });

// The stubs come first in PATH for everything a run starts; no GitHub token reaches it.
const stubbed = { ...process.env, BRAID_STUB_BIN: join(work, "bin"), BRAID_STUB_DIR: join(work, "template", "stub") };
for (const key of ["CI", "GITHUB_ACTIONS", "GH_TOKEN", "GITHUB_TOKEN"]) {
  delete stubbed[key];
}
const pathKey = Object.keys(stubbed).find((k) => k.toUpperCase() === "PATH");
stubbed[pathKey] = `${join(work, "bin")}${delimiter}${stubbed[pathKey]}`;
const homeAt = (dir) => ({ HOME: dir, USERPROFILE: dir, APPDATA: join(dir, "AppData", "Roaming"), LOCALAPPDATA: join(dir, "AppData", "Local") });
const gateHome = join(work, "gatehome");
mkdirSync(join(gateHome, "AppData", "Roaming"), { recursive: true });
mkdirSync(join(gateHome, "AppData", "Local"), { recursive: true });
const gateEnv = { ...stubbed, ...homeAt(gateHome) };

let over = false;
const alive = new Map();
const ended = [];
const kill = (pid) => spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
function gate(n) {
  const began = Date.now();
  const log = openSync(file(`gate${n}.log`), "a");
  const child = spawn("cmd.exe", ["/d", "/s", "/c", `npm run verify -- -Tests ${TESTS}`], { cwd: join(work, `g${n}`), env: gateEnv, windowsHide: true, stdio: ["ignore", log, log] });
  alive.set(n, child.pid);
  child.on("exit", (code) => {
    alive.delete(n);
    if (!over) {
      const row = { gate: n, code, seconds: Math.round((Date.now() - began) / 1000) };
      ended.push(row);
      say(row);
      gate(n);
    }
  });
}
let last = cpus();
const cpu = () => {
  const now = cpus();
  let idle = 0;
  let all = 0;
  now.forEach((c, i) => {
    for (const [k, v] of Object.entries(c.times)) {
      all += v - last[i].times[k];
      idle += k === "idle" ? v - last[i].times[k] : 0;
    }
  });
  last = now;
  return Math.round((1 - idle / all) * 100);
};
const free = () => Math.round((statfsSync(work).bavail * statfsSync(work).bsize) / 2 ** 30);

say({ start: label, side, commit: build.commit, settle, measured, gates, block: block ?? null, cores: cpus().length, memoryGb: Math.round(totalmem() / 2 ** 30), node: process.version, cpuBefore: (await sleep(5000), cpu()), freeGb: free() });
for (let n = 1; n <= Number(gates); n++) {
  gate(n);
}
// The queue of ready threads tells loads apart where the CPU is full on both sides.
const perf = spawn("typeperf", ["\\System\\Processor Queue Length", "\\Memory\\Available MBytes", "-si", "15"], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
let queue = null;
let memory = null;
let said = "";
perf.stdout.on("data", (d) => {
  // A row comes in pieces: read the last whole one.
  said = `${said}${String(d)}`.slice(-400);
  const m = [...said.matchAll(/"[^"]*","([\d.]+)","([\d.]+)"/g)].at(-1);
  if (m !== undefined) {
    queue = Math.round(Number(m[1]));
    memory = Math.round(Number(m[2]));
  }
});
await sleep(20_000);
rmSync(file("stub.log"), { force: true });
const env = { ...stubbed, ...homeAt(join(work, "template", "home")), BRAID_STUB_LOG: file("stub.log"), MEASURE_AFTER_MS: String(Number(settle) * 60_000), ...(block === undefined ? {} : { PROBE_BLOCK_MS: block }) };
const log = openSync(file("board.log"), "a");
// The stand-in for a signed-in T3, in its own process so that its work isn't on the board's loop.
env.BRAID_STANDIN_URL = "http://127.0.0.1:18912/mcp";
const standin = spawn(process.execPath, [join(here, "standin.mjs"), join(work, "template"), "18912", file("standin.jsonl")], { windowsHide: true, stdio: ["ignore", log, log] });
await sleep(2000);
// BOARD_ARGS: Node arguments of a diagnostic run (a profiler to load); no measured run has any.
const board = spawn(process.execPath, [...(process.env.BOARD_ARGS ?? "").split(" ").filter(Boolean), join(here, "board.mjs"), join(work, side, "dist"), join(work, "template"), "18911", file("board.jsonl")], { env, windowsHide: true, stdio: ["ignore", log, log] });
const probe = spawn(process.execPath, [join(here, "probe.mjs"), "18911", file("board.jsonl"), file("probe.jsonl"), String(Number(settle) + Number(measured)), join(work, "template")], { windowsHide: true, stdio: "ignore" });
const done = new Promise((r) => probe.on("exit", r));
let boardExit = null;
const died = new Promise((r) => board.on("exit", (code) => r((boardExit = code ?? 1))));
const sampler = setInterval(() => say({ cpu: cpu(), queue, memory, gates: alive.size, freeGb: free(), board: boardExit === null ? "up" : `exit ${boardExit}` }), 15_000);
// A probe that never ends is stopped, so the run ends inside its one call.
await Promise.race([done, died, sleep((Number(settle) + Number(measured) + 5) * 60_000)]);
clearInterval(sampler);
over = true;
say({ end: label, gatesFinished: ended.length, codes: ended.map((e) => e.code) });
// Each request's "sent" marks for the asking thread, from the record the board wrote, before the next run resets it.
const alpha = join(work, "template", "code", "alpha");
const shown = (args) => {
  const r = spawnSync("git", args, { cwd: alpha, encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  }
  return r.stdout;
};
const marks = shown(["ls-tree", "--name-only", "braid-records", "requests/"]).split("\n").filter(Boolean).map((path) => {
  const r = JSON.parse(shown(["show", `braid-records:${path}`]));
  return { code: r.code, sent: r.events.filter((e) => e.event === "reminded" && e.text === "answer sent to the asking thread").length };
});
writeFileSync(file("marks.jsonl"), marks.filter((m) => m.sent > 0).map((m) => `${JSON.stringify(m)}\n`).join(""));
for (const pid of [board.pid, probe.pid, standin.pid, perf.pid, ...alive.values()]) {
  kill(pid);
}
console.log(`${label}: done, ${ended.length} gates finished (${ended.map((e) => `${e.code} in ${e.seconds} s`).join(", ")})`);
process.exit(0);
