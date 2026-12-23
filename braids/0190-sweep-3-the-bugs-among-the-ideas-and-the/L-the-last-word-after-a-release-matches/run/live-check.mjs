// 0190/L's live check, as the PM ran it on #689: a fake T3 whose sends take 4 to 10 s, the board sending a hold text while
// `braid release` runs in a second process at a random moment of it. The last text the coordinator gets must say the braid is back in
// the line. Run from the repository root after `npm run build`: `node <this file> [runs] [repo root of the code under test]`.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const runs = Number(process.argv[2] ?? 15);
const under = resolve(process.argv[3] ?? ".");
const scratch = mkdtempSync(join(tmpdir(), "braid-live-"));
const home = join(scratch, "home");
mkdirSync(home);
Object.assign(process.env, { HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, BRAID_T3_DB: join(home, "none.sqlite") });
await import(pathToFileURL(resolve("test/support/git-pin.ts")).href);
const { git, world } = await import(pathToFileURL(resolve("test/support/done-fixtures.ts")).href);
const dist = (p) => pathToFileURL(join(under, "dist", p)).href;
const { steerer } = await import(dist("board/steerer.js"));
const { holdBraid } = await import(dist("braids/holds.js"));
const { readInputs, readStartContext } = await import(dist("board/inputs.js"));
const { deriveBoard } = await import(dist("board/model.js"));
const { readPlans } = await import(dist("board/plans.js"));
const { readSignals } = await import(dist("board/signals.js"));
const { loadLiveBraids } = await import(dist("braids/branches.js"));

const CO = "co-0011";
const delay = () => 4000 + Math.random() * 6000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (dir, path, text) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};

function demo() {
  const w = world();
  put(w.root, "braids/0011-b/brief.md", "---\nid: '0011'\ntitle: \"T\"\nstatus: In Progress\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "braid");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", "---\nprogramme: demo\ntitle: Demo\ngoal: G\nthread: 9b3a8157-f696-4f45-8e45-f35a4a90cf9b\nlimit: 2\nstate: running\nrows:\n  - P1 | 0011 | T | running\nqueue:\n---\n\n# Demo\n");
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  return w.root;
}

async function once(n) {
  const root = demo();
  holdBraid(root, "0011", { words: "stop", who: "user", waitsFor: null, thread: "", at: new Date() });
  const got = [];
  const releaseLog = join(scratch, `release-${n}.json`);
  const script = join(scratch, `release-${n}.mjs`);
  writeFileSync(script, `
    import { writeFileSync } from "node:fs";
    const { releaseCommand } = await import(${JSON.stringify(dist("commands/pauses.js"))});
    const got = [];
    const run = async (_root, a, input) => {
      // Every T3 call is slow, the list the release reads after clearing the hold too.
      await new Promise((r) => setTimeout(r, 4000 + Math.random() * 6000));
      if (a[1] !== "send") return a[1] === "list" ? { status: 0, stdout: "[]", stderr: "" } : { status: 1, stdout: "", stderr: "not here" };
      got.push({ at: Date.now(), thread: a[2], input: input ?? "" });
      writeFileSync(${JSON.stringify(releaseLog)}, JSON.stringify(got));
      return { status: 0, stdout: "{}", stderr: "" };
    };
    await releaseCommand(${JSON.stringify(root)}, ["0011"], { t3: run, gh: () => ({ status: 1, stdout: "", stderr: "no gh" }) });
  `);
  let released = null;
  const run = async (_root, args, input) => {
    if (args[1] !== "send") return { status: 1, stdout: "", stderr: "not here" };
    const ms = delay();
    if (released === null && input.startsWith("Hold from ")) {
      released = new Promise((done) => {
        setTimeout(() => spawn(process.execPath, [script], { cwd: root, stdio: "inherit" }).on("exit", done), Math.random() * 2000);
      });
    }
    await sleep(ms);
    got.push({ at: Date.now(), thread: args[2], input });
    return { status: 0, stdout: "{}", stderr: "" };
  };
  const board = steerer({ t3: run, caches: join(scratch, "caches"), warn: () => {} });
  const gh = { status: { state: "ok" }, prs: new Map() };
  const t3 = { status: { state: "ok" }, coordinators: new Map(), idleCoordinators: new Map([["0011", { id: CO, link: null, provider: "claude", model: null }]]), threads: new Map(), idle: new Map(), states: new Map(), links: new Map() };
  const read = await readInputs({ braids: () => loadLiveBraids(root), github: () => gh, t3: async () => t3, signals: (g) => readSignals(root, g), plans: () => readPlans(root), start: () => readStartContext(root) });
  const data = deriveBoard("repo", read.braids, read.github, read.t3, read.sig, read.start).board;
  board.observe({ name: "a", root, repo: "a", folder: () => root }, { braids: read.braids, github: gh, t3, board: data, sig: read.sig });
  await board.idle();
  const code = await released;
  const theirs = JSON.parse(readFileSync(releaseLog, "utf8"));
  const all = [...got, ...theirs].filter((s) => s.thread === CO).sort((a, b) => a.at - b.at);
  const last = all.at(-1)?.input ?? "";
  const ok = code === 0 && /^Go from .*It is back in the queue of pm\/demo at place 1\./.test(last);
  console.log(`run ${n}: ${ok ? "ok" : "WRONG"}: ${all.map((s) => (s.input.startsWith("Hold") ? "hold" : /back in the queue/.test(s.input) ? "go:queued" : /Go on where/.test(s.input) ? "go:on" : "other")).join(", ")}`);
  return ok;
}

let wrong = 0;
for (let n = 1; n <= runs; n++) {
  wrong += (await once(n)) ? 0 : 1;
}
console.log(`${runs} runs, ${wrong} with a wrong last text`);
rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
process.exitCode = wrong === 0 ? 0 : 1;
