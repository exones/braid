// 0190/L: the last word after a release matches the braid's place in the line. A release in a second process while the board's hold
// texts are on their way; a go lost with a killed process, delivered by the restarted board or a second release; a late go T3 refuses;
// the wake; and one go per thread for an ordinary release. No test reaches a real T3 or GitHub.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { steerer }: any = await load("../../dist/board/steerer.js");
const { holdBraid }: any = await load("../../dist/braids/holds.js");
const { owedGoes }: any = await load("../../dist/braids/pauses.js");
const { readInputs, readStartContext }: any = await load("../../dist/board/inputs.js");
const { deriveBoard }: any = await load("../../dist/board/model.js");
const { readPlans }: any = await load("../../dist/board/plans.js");
const { readSignals }: any = await load("../../dist/board/signals.js");
const { loadLiveBraids }: any = await load("../../dist/braids/branches.js");
const { loadRequests, handleOf }: any = await load("../../dist/braids/requests.js");
const { releaseCommand }: any = await load("../../dist/commands/pauses.js");
const { waker }: any = await load("../../dist/board/wake.js");
const Cmd: any = await load("../../dist/commands/requests.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-last-word-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = (min: number): Date => new Date(NOW.getTime() + min * 60_000);
const CO = "co-0011";
const dist = (path: string): string => new URL(`../dist/${path}`, import.meta.url).href;

/** 0011 is started and nothing of it runs; 0015 never started; 0012 is in the line. */
const BRAIDS: Record<string, string> = { "0011": "In Progress", "0012": "Planned", "0015": "Planned" };

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

function demo(): string {
  const w = world();
  for (const [n, s] of Object.entries(BRAIDS)) {
    put(w.root, `braids/${n}-b/brief.md`, brief(n, s));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  const rows = Object.keys(BRAIDS).map((n, i) => `  - P${i + 1} | ${n} | T ${n} | ${BRAIDS[n] === "Planned" ? "planned" : "running"}`);
  put(pm, "pm/demo.md", ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "rows:", ...rows, "queue:", "  - 0012", "---", "", "# Demo", ""].join("\n"));
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  return w.root;
}

const GH = { status: { state: "ok" }, prs: new Map() };
// GitHub answers, with no PR: a release decides from that answer, and is refused without one (0097/M).
const noGh = () => ({ status: 0, stdout: "[]", stderr: "" });
const offline = () => ({ status: 1, stdout: "", stderr: "offline" });
/** `gh` that fails only its `n`th call, as a rate limit or a timeout would, and answers every other. */
const failsOnce = (n: number) => {
  let calls = 0;
  return () => (++calls === n ? offline() : noGh());
};

/** 0011's coordinator is idle. */
const snapshot = () => ({
  status: { state: "ok" },
  coordinators: new Map(),
  idleCoordinators: new Map([[ "0011", { id: CO, link: null, provider: "claude", model: null }]]),
  threads: new Map(),
  idle: new Map(),
  states: new Map(),
  links: new Map(),
});

type Sent = { thread: string; input: string };

/** A board over one project; `send` may delay or refuse a text (false). */
function board(root: string, send: (thread: string, input: string) => Promise<boolean> | boolean = () => true) {
  const sends: Sent[] = [];
  const run = async (_root: string, args: string[], input?: string) => {
    if (args[1] !== "send") {
      return { status: 1, stdout: "", stderr: "not here" };
    }
    if (!(await send(args[2] ?? "", input ?? ""))) {
      return { status: 1, stdout: "", stderr: "unknown thread" };
    }
    sends.push({ thread: args[2] ?? "", input: input ?? "" });
    return { status: 0, stdout: "{}", stderr: "" };
  };
  const s = steerer({ t3: run, now: () => at(0), caches: join(scratch, "caches"), warn: () => {} });
  const tick = async () => {
    const t3 = snapshot();
    const read = await readInputs({
      braids: () => loadLiveBraids(root),
      github: () => GH,
      t3: async () => t3,
      signals: (g: any) => readSignals(root, g, at(0)),
      plans: () => readPlans(root),
      start: () => readStartContext(root),
    });
    const data = deriveBoard("repo", read.braids, read.github, read.t3, { ...read.sig, now: at(0) }, read.start).board;
    s.observe({ name: "a", root, repo: "a", folder: () => root }, { braids: loadLiveBraids(root), github: GH, t3, board: data, sig: { ...read.sig, plans: await readPlans(root) } });
    await s.idle();
  };
  return { sends, run, tick };
}

const hold = (root: string, braid = "0011") => holdBraid(root, braid, { words: "stop", who: "user", waitsFor: null, thread: "", at: at(-1) });

/**
 * `braid release 0011` in a second process, with its own fake T3. `pause`: it stops at its first `gh` read until the file `resume`
 * appears. `die`: it exits at its first send, before the text leaves. `boardGo`: the board's Go on the card instead of the command.
 */
function elsewhere(root: string, o: { pause?: boolean; die?: boolean; boardGo?: boolean } = {}) {
  const home = mkdtempSync(join(scratch, "home-"));
  const file = (name: string) => join(home, name);
  writeFileSync(file("run.mjs"), `
    import { existsSync, writeFileSync } from "node:fs";
    const { releaseCommand } = await import(${JSON.stringify(dist("commands/pauses.js"))});
    const { goAction } = await import(${JSON.stringify(dist("board/holding.js"))});
    const sends = [];
    let paused = false;
    const run = async (_root, a, input) => {
      if (a[1] === "send") {
        if (${o.die === true}) process.exit(0);
        sends.push({ thread: a[2], input: input ?? "" });
        writeFileSync(${JSON.stringify(file("sends.json"))}, JSON.stringify(sends));
        return { status: 0, stdout: "{}", stderr: "" };
      }
      return a[1] === "list" ? { status: 0, stdout: "[]", stderr: "" } : { status: 1, stdout: "", stderr: "not here" };
    };
    const gh = () => {
      if (${o.pause === true} && !paused) {
        paused = true;
        writeFileSync(${JSON.stringify(file("paused"))}, "");
        const wait = new Int32Array(new SharedArrayBuffer(4));
        while (!existsSync(${JSON.stringify(file("resume"))})) Atomics.wait(wait, 0, 0, 20);
      }
      return { status: 0, stdout: "[]", stderr: "" };
    };
    if (${o.boardGo === true}) await goAction(${JSON.stringify(root)}, run, () => undefined, () => new Date(), gh)({ braid: "0011" });
    else await releaseCommand(${JSON.stringify(root)}, ["0011"], { t3: run, gh });
  `);
  const env = { ...process.env, HOME: home, USERPROFILE: home, BRAID_T3_DB: join(home, "none.sqlite") };
  const sends = (): Sent[] => (existsSync(file("sends.json")) ? JSON.parse(readFileSync(file("sends.json"), "utf8")) : []);
  return {
    sends,
    env,
    script: file("run.mjs"),
    now: (): Sent[] => {
      const r = spawnSync(process.execPath, [file("run.mjs")], { cwd: root, encoding: "utf8", env });
      assert.equal(r.status, 0, r.stderr);
      return sends();
    },
    start: () => {
      const child = spawn(process.execPath, [file("run.mjs")], { cwd: root, env, stdio: ["ignore", "ignore", "pipe"] });
      let err = "";
      child.stderr.on("data", (d) => (err += d));
      const exited = new Promise<void>((done) => child.on("exit", (code) => (assert.equal(code, 0, err), done())));
      return { paused: () => until(() => existsSync(file("paused"))), resume: () => writeFileSync(file("resume"), ""), exited };
    },
  };
}

async function until(ok: () => boolean): Promise<void> {
  for (const end = Date.now() + 60_000; !ok(); ) {
    assert.ok(Date.now() < end, "timed out");
    await new Promise((r) => setTimeout(r, 20));
  }
}

const gate = () => {
  let open = () => {};
  const closed = new Promise<void>((r) => (open = r));
  return { open, closed };
};
const last = (sends: readonly Sent[], thread = CO): string => sends.filter((s) => s.thread === thread).at(-1)?.input ?? "";
const QUEUED = /^Go from .*braid 0011's hold is released\. Braid 0011 is back in the queue of pm\/demo at place 1\./;

test("finding 1: the board's late go, read while a release in another process is between the hold and the line, is not the last word", async () => {
  const root = demo();
  hold(root);
  const held = gate();
  const lateGo = gate();
  let holding = false;
  let late = false;
  const b = board(root, async (_thread, input) => {
    if (input.startsWith("Hold from ")) {
      holding = true;
      await held.closed;
    } else if (input.startsWith("Go from ")) {
      late = true;
      await lateGo.closed;
    }
    return true;
  });
  const ticked = b.tick();
  await until(() => holding);
  const release = elsewhere(root, { pause: true });
  const child = release.start();
  await child.paused();
  held.open();
  let done = false;
  void ticked.then(() => (done = true));
  await until(() => late || done);
  child.resume();
  await child.exited;
  b.sends.push(...release.sends());
  lateGo.open();
  await ticked;
  assert.match(last(b.sends), QUEUED);
});

test("finding 2: a go lost with a process killed before its texts left is sent by the restarted board, once", async () => {
  const root = demo();
  hold(root);
  const before = board(root);
  await before.tick();
  assert.match(last(before.sends), /^Hold from /);
  assert.deepEqual(elsewhere(root, { die: true }).now(), []);
  const restarted = board(root);
  await restarted.tick();
  assert.match(last(restarted.sends), QUEUED);
  await restarted.tick();
  assert.equal(restarted.sends.filter((s) => s.thread === CO).length, 1);
  assert.deepEqual(owedGoes(root), []);
});

test("finding 2: the board's Go, killed after it is recorded and before its texts left, is sent by the restarted board", async () => {
  const root = demo();
  hold(root);
  await board(root).tick();
  assert.deepEqual(elsewhere(root, { die: true, boardGo: true }).now(), []);
  const restarted = board(root);
  await restarted.tick();
  assert.match(last(restarted.sends), QUEUED);
});

test("finding 2: a second release sends the go a killed one lost, and only that once", async () => {
  const root = demo();
  hold(root);
  const b = board(root);
  await b.tick();
  elsewhere(root, { die: true }).now();
  const said = await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
  assert.match(said, /^0011 was not paused; nothing changed\nsent the go text to 2 threads it had not reached\n$/);
  assert.match(last(b.sends), QUEUED);
  assert.equal(await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh }), "0011 was not paused; nothing changed\n");
});

test("finding 2: a hold text in flight that the release's go overtakes, then the board is killed: the restarted board sends the go", async () => {
  const root = demo();
  hold(root);
  const release = elsewhere(root);
  writeFileSync(join(scratch, "killed.mjs"), `
    import { spawnSync } from "node:child_process";
    import { writeFileSync } from "node:fs";
    const { steerer } = await import(${JSON.stringify(dist("board/steerer.js"))});
    const { readInputs, readStartContext } = await import(${JSON.stringify(dist("board/inputs.js"))});
    const { deriveBoard } = await import(${JSON.stringify(dist("board/model.js"))});
    const { readPlans } = await import(${JSON.stringify(dist("board/plans.js"))});
    const { readSignals } = await import(${JSON.stringify(dist("board/signals.js"))});
    const { loadLiveBraids } = await import(${JSON.stringify(dist("braids/branches.js"))});
    const root = ${JSON.stringify(root)};
    const run = async (_root, a, input) => {
      if (a[1] !== "send") return { status: 1, stdout: "", stderr: "not here" };
      // The release runs whole while this hold text is on its way; the text then arrives, and the board dies.
      const r = spawnSync(process.execPath, [${JSON.stringify(release.script)}], { cwd: root, encoding: "utf8", env: ${JSON.stringify(release.env)} });
      writeFileSync(${JSON.stringify(join(scratch, "killed.json"))}, JSON.stringify({ status: r.status, stderr: r.stderr, hold: input }));
      process.exit(0);
    };
    const c = { id: ${JSON.stringify(CO)}, link: null, provider: "claude", model: null };
    const t3 = { status: { state: "ok" }, coordinators: new Map(), idleCoordinators: new Map([["0011", c]]), threads: new Map(), idle: new Map(), states: new Map(), links: new Map() };
    const gh = { status: { state: "ok" }, prs: new Map() };
    const s = steerer({ t3: run, warn: () => {} });
    const read = await readInputs({ braids: () => loadLiveBraids(root), github: () => gh, t3: async () => t3, signals: (g) => readSignals(root, g), plans: () => readPlans(root), start: () => readStartContext(root) });
    const board = deriveBoard("repo", read.braids, read.github, read.t3, read.sig, read.start).board;
    s.observe({ name: "a", root, repo: "a", folder: () => root }, { braids: read.braids, github: gh, t3, board, sig: read.sig });
    await s.idle();
  `);
  const r = spawnSync(process.execPath, [join(scratch, "killed.mjs")], { cwd: root, encoding: "utf8", env: release.env });
  assert.equal(r.status, 0, r.stderr);
  const killed = JSON.parse(readFileSync(join(scratch, "killed.json"), "utf8"));
  assert.equal(killed.status, 0, killed.stderr);
  assert.match(killed.hold, /^Hold from /);
  assert.match(last(release.sends()), QUEUED, "the release's own go left before the hold text arrived");
  const restarted = board(root);
  await restarted.tick();
  assert.match(last(restarted.sends), QUEUED);
});

test("finding 3: a late go T3 refuses twice shows as an FYI on the board", async () => {
  const root = demo();
  hold(root);
  const release = elsewhere(root);
  let tries = 0;
  const b = board(root, (_thread, input) => {
    if (input.startsWith("Hold from ")) {
      release.now();
      return true;
    }
    tries += 1;
    return false;
  });
  await b.tick();
  assert.equal(tries, 2);
  const fyi = loadRequests(root).filter((r: any) => r.kind === "look");
  assert.equal(fyi.length, 1);
  assert.match(fyi[0].context, /0011 coordinator thread co-0011 couldn't be reached \(the send failed twice\)/);
  await b.tick();
  assert.equal(tries, 2, "reported once, not tried again");
});

test("an ordinary release sends each agent one go, from the command and then from the board", async () => {
  const root = demo();
  hold(root);
  const b = board(root);
  await b.tick();
  await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
  await b.tick();
  await b.tick();
  const goes = b.sends.filter((s) => s.input.startsWith("Go from "));
  assert.deepEqual(goes.map((s) => s.thread).sort(), [...new Set(goes.map((s) => s.thread))].sort());
  assert.deepEqual(goes.filter((s) => s.thread === CO).length, 1);
  assert.deepEqual(owedGoes(root), []);
});

/** What the waker reads of a refresh. */
const good = (root: string, paused: string[] = []) => ({
  braids: loadLiveBraids(root),
  sig: { pauses: new Map(paused.map((n) => [n, { braid: n }])) },
  start: { main: "main", expected: null },
  github: GH,
  t3: { states: new Map() },
});

function waking(root: string) {
  const sent: Sent[] = [];
  const t3 = async (_root: string, args: readonly string[]) => {
    sent.push({ thread: args[2] ?? "", input: args[3] ?? "" });
    return { status: 0, stdout: "", stderr: "" };
  };
  return { sent, wake: (paused: string[] = []) => waker(t3)({ root, good: good(root, paused) }, at(5), () => {}) };
}

test("finding 4: a wake tells nobody to go on whose braid never started or is in the line; a running braid's says go on", async () => {
  const root = demo();
  const ask = (id: string) => Cmd.askCommand(root, ["--context", "Why.", id, `Look at ${id}`, "--done-when", `time:${at(1).toISOString()}`, "--thread", `co-${id}-thread`]);
  for (const id of ["0011", "0012", "0015"]) {
    ask(id);
  }
  // 0012 is started here, so only its place in the line keeps it put.
  const { recordEvent } = await load("../../dist/braids/lifecycle.js");
  recordEvent(root, "0012", { kind: "started", at: at(-5).toISOString(), thread: null, branch: "braid/0012-b" });
  const w = waking(root);
  await w.wake();
  const told = (id: string) => last(w.sent, `co-${id}-thread`);
  assert.match(told("0011"), /Go on where you left off\.$/);
  assert.match(told("0012"), /Braid 0012 is back in the queue of pm\/demo at place 1\..*start nothing new/);
  // The old wake said "It is back in the queue", naming no braid.
  assert.doesNotMatch(told("0012"), /It is back/);
  assert.match(told("0015"), /is not started yet, and this wake is no Start/);
  assert.doesNotMatch(told("0012") + told("0015"), /Go on where you left off/);
});

test("finding 4: an answer a hold kept back says the same to a coordinator that must stay put", async () => {
  const root = demo();
  const out = Cmd.askCommand(root, ["--context", "Why.", "0015", "Which colour?", "--thread", "co-0015-thread"]);
  const code = loadRequests(root).find((r: any) => out.includes(handleOf(r))).code;
  Cmd.answerCommand(root, root, [code, "blue", "--from", "pm", "--reason", "the default"], { env: {} });
  const w = waking(root);
  await w.wake(["0015"]);
  assert.deepEqual(w.sent, []);
  await w.wake();
  assert.match(last(w.sent, "co-0015-thread"), /held back until now by a hold or pause.*this wake is no Start/s);
});

const { settleOwed }: any = await load("../../dist/braids/pauses.js");
const { goBraid }: any = await load("../../dist/braids/holds.js");
const { sendOwed }: any = await load("../../dist/board/released.js");
const { recordEvent }: any = await load("../../dist/braids/lifecycle.js");
const { holdCommand }: any = await load("../../dist/commands/pauses.js");

/** 0011 held, its hold texts sent, then released by a process killed before any go left: both its threads are owed one. */
async function owedAfterKill(): Promise<string> {
  const root = demo();
  hold(root);
  await board(root).tick();
  elsewhere(root, { die: true }).now();
  return root;
}
const goes = (sends: readonly Sent[]): Sent[] => sends.filter((s) => s.input.startsWith("Go from "));

test("a second release counts only the go texts T3 took, names the others, and fails when it took none", async () => {
  const some = await owedAfterKill();
  const said = await releaseCommand(some, ["0011"], { t3: board(some, (thread) => thread === CO).run, gh: noGh });
  assert.match(said, /sent the go text to 1 thread it had not reached\nnot told: 0011 pm \(.*\nthe board shows it as an FYI/);
  const none = await owedAfterKill();
  await assert.rejects(releaseCommand(none, ["0011"], { t3: board(none, () => false).run, gh: noGh }), /^UsageError: no thread got the go text:\n0011 was not paused; nothing changed\n[\s\S]*not told: 0011 coordinator \(co-0011\)/);
});

test("plans that can't be read send no owed go, and the entries stay", async () => {
  const root = await owedAfterKill();
  const b = board(root);
  const plans = async () => {
    throw new Error("no refs");
  };
  await sendOwed({ t3: b.run, plans }, root, null, () => ({ braids: loadLiveBraids(root), prs: new Map() }));
  assert.deepEqual(b.sends, []);
  assert.notDeepEqual(owedGoes(root), []);
  await assert.rejects(readPlans(mkdtempSync(join(scratch, "no-git-")), true), /pm\/\*/);
});

test("an owed go of a braid that is Done by then tells nobody to go on, and is cleared", async () => {
  const root = await owedAfterKill();
  recordEvent(root, "0011", { kind: "done", at: at(1).toISOString(), pr: 1, merge: null, thread: null });
  const restarted = board(root);
  await restarted.tick();
  assert.deepEqual(goes(restarted.sends), []);
  assert.deepEqual(owedGoes(root), []);
});

test("a release on another machine: the public release leaves the owed entry, and this board sends the go once", async () => {
  const root = demo();
  hold(root);
  await board(root).tick();
  goBraid(root, "0011");
  assert.notDeepEqual(owedGoes(root), []);
  const b = board(root);
  await b.tick();
  await b.tick();
  assert.equal(goes(b.sends).filter((s) => s.thread === CO).length, 1);
  assert.deepEqual(owedGoes(root), []);
});

test("a thread whose hold text failed stays owed through the release, and gets its go", async () => {
  const root = demo();
  hold(root);
  await board(root, (_thread, input) => !input.startsWith("Hold from ")).tick();
  const b = board(root);
  await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
  await b.tick();
  assert.match(last(b.sends), /^Go from /);
});

test("a lock left by a killed process costs no write of the owed entries", async () => {
  const root = demo();
  hold(root);
  await board(root).tick();
  assert.notDeepEqual(owedGoes(root), []);
  // Fresh: it reads as stale only after 30 s.
  writeFileSync(join(root, ".braid", "pauses.json.lock"), "a killed process");
  settleOwed(root, ["0011"]);
  assert.deepEqual(owedGoes(root), []);
});

test("--only that can't let the braid run says it is still held and how to go on", async () => {
  const root = demo();
  const b = board(root);
  await holdCommand(root, ["--all", "stop", "--thread", "thread-of-the-user"], { t3: b.run, gh: noGh });
  writeFileSync(join(root, ".git", "refs", "heads", "braid-requests.lock"), "");
  await assert.rejects(releaseCommand(root, ["0012", "--only"], { t3: b.run, gh: noGh }), /0012: it was not let run and is still held[\s\S]*braid release 0012 --only/);
});

test("0190/N: releasing the own hold of a braid that is Done tells nobody to go on; one that is not Done gets its go", async () => {
  const { goAction } = await load("../../dist/board/holding.js");
  for (const viaBoard of [false, true]) {
    for (const status of ["Done", "In Progress"]) {
      const root = demo();
      const b = board(root);
      hold(root);
      await b.tick();
      assert.match(last(b.sends), /^Hold from /);
      put(root, "braids/0011-b/brief.md", brief("0011", status));
      b.sends.length = 0;
      let said = "";
      if (viaBoard) {
        await goAction(root, b.run, () => snapshot(), () => at(0), noGh)({ braid: "0011" });
      } else {
        said = await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
      }
      const what = `${viaBoard ? "the board's Go" : "braid release"}, ${status}`;
      assert.deepEqual(owedGoes(root), [], what);
      if (!viaBoard) {
        // The old output of a Done braid said only "sent the go text to 0 threads".
        const why = /0011 is done: its hold is cleared, nothing to start/;
        (status === "Done" ? assert.match : assert.doesNotMatch)(said, why);
      }
      if (status === "Done") {
        await b.tick();
        assert.deepEqual(b.sends.filter((s) => /^Go from /.test(s.input)), [], what);
      } else {
        assert.match(last(b.sends), QUEUED, what);
      }
    }
  }
});

test("0097/M and 0190/L: a release GitHub doesn't answer for lifts nothing and leaves no go claimed or newly owed", async () => {
  const { goAction } = await load("../../dist/board/holding.js");
  const root = demo();
  const b = board(root);
  hold(root);
  await b.tick();
  const owed = owedGoes(root);
  const line = git(root, "rev-parse", "origin/pm/demo");
  b.sends.length = 0;
  const refused = /GitHub could not be read.*; nothing changed/;
  await assert.rejects(releaseCommand(root, ["0011"], { t3: b.run, gh: offline }), refused);
  await assert.rejects(goAction(root, b.run, () => snapshot(), () => at(0), offline)({ braid: "0011" }), refused);
  assert.deepEqual(owedGoes(root), owed);
  assert.equal(git(root, "rev-parse", "origin/pm/demo"), line);
  await b.tick();
  assert.deepEqual(b.sends, [], "still held");
  await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
  assert.match(last(b.sends), QUEUED);
  assert.deepEqual(owedGoes(root), []);
});

test("0097/M and 0190/L: a second release GitHub doesn't answer for keeps the lost go owed and unclaimed", async () => {
  const root = await owedAfterKill();
  // Which goes are owed; the killed process's own claim is not part of it.
  const due = (): string[] => owedGoes(root).map((o: any) => `${o.braid} ${o.thread}`).sort();
  const owed = due();
  assert.notDeepEqual(owed, []);
  const b = board(root);
  await assert.rejects(releaseCommand(root, ["0011"], { t3: b.run, gh: offline }), /GitHub could not be read.*; nothing changed/);
  assert.deepEqual([b.sends, due()], [[], owed]);
  await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
  assert.match(last(b.sends), QUEUED);
  assert.deepEqual(owedGoes(root), []);
});

const { loadPauses }: any = await load("../../dist/braids/pauses.js");

test("0097/M and 0190/L: GitHub silent only for the line's own read refuses one braid's release, though it answers next", async () => {
  const { goAction } = await load("../../dist/board/holding.js");
  const root = demo();
  const b = board(root);
  hold(root);
  await b.tick();
  const state = () => [git(root, "rev-parse", "origin/pm/demo"), loadPauses(root).pauses, owedGoes(root)];
  const before = state();
  b.sends.length = 0;
  const refused = /GitHub could not be read.*; nothing changed/;
  // The line's read is the first call of both.
  await assert.rejects(releaseCommand(root, ["0011"], { t3: b.run, gh: failsOnce(1) }), refused);
  await assert.rejects(goAction(root, b.run, () => undefined, () => at(0), failsOnce(1))({ braid: "0011" }), refused);
  assert.deepEqual(state(), before);
  await b.tick();
  assert.deepEqual(b.sends, [], "no go text");
  await releaseCommand(root, ["0011"], { t3: b.run, gh: noGh });
  assert.match(last(b.sends), QUEUED);
});

test("0097/M and 0190/L: GitHub silent only for the line's own read refuses Go all, though it answers next", async () => {
  const { goAction } = await load("../../dist/board/holding.js");
  const root = demo();
  const b = board(root);
  await holdCommand(root, ["--all", "stop", "--thread", "thread-of-the-user"], { t3: b.run, gh: noGh });
  await b.tick();
  const state = () => [git(root, "rev-parse", "origin/pm/demo"), loadPauses(root).pauses, owedGoes(root)];
  const before = state();
  b.sends.length = 0;
  const refused = /GitHub could not be read.*; nothing changed/;
  // The first call asks which braids are open, or decides; the second is the line's read.
  await assert.rejects(releaseCommand(root, ["--all"], { t3: b.run, gh: failsOnce(2) }), refused);
  await assert.rejects(goAction(root, b.run, () => undefined, () => at(0), failsOnce(2))({ all: true }), refused);
  assert.deepEqual(state(), before);
  await b.tick();
  assert.deepEqual(b.sends.filter((s) => s.input.startsWith("Go from ")), [], "no go text");
  await releaseCommand(root, ["--all"], { t3: b.run, gh: noGh });
  assert.match(last(b.sends), QUEUED);
});
