// 0086/F and 0180: Hold all and Go all. One switch over every braid that is not Done, later ones too, with a mark per braid for an older
// braid; a hold of a braid's own and its programme's hold stay beside it, and Go all ends only Hold all. The hold texts, counts and go texts are 0086/E's. The progress view says "held" only when T3 shows none
// of those braids' threads running. And an unreadable .braid/pauses.json is "unknown", never "no hold": nothing is released or sent.
// No test reaches a real T3 or GitHub.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { steerer }: any = await load("../dist/board/steerer.js");
const { loadPauses, setPause, pausesFile, deliveryFile, knownPauses }: any = await load("../dist/braids/pauses.js");
const { holdBraid, holdAll, goAll, goBraid, holdsAt, pausedOrHeld }: any = await load("../dist/braids/holds.js");
const { holdProgramme, releaseProgramme }: any = await load("../dist/board/switch.js");
const { holdAction, goAction }: any = await load("../dist/board/holding.js");
const { holdAllView, startOff }: any = await load("../dist/board/holdall.js");
const { deriveBoard }: any = await load("../dist/board/model.js");
const { readInputs, readStartContext }: any = await load("../dist/board/inputs.js");
const { readPlans }: any = await load("../dist/board/plans.js");
const { readSignals }: any = await load("../dist/board/signals.js");
const { primeHolds }: any = await load("../dist/braids/holdrecord.js");
const { loadLiveBraids }: any = await load("../dist/braids/branches.js");
const { loadRequests, handleOf }: any = await load("../dist/braids/requests.js");
const { pauseAllCommand, resumeAllHoldsCommand, resumeHoldCommand, resumeLimitCommand }: any = await load("../dist/commands/pauses.js");
const { resumeAction, startAction }: any = await load("../dist/commands/board.js");
const { resumePauses }: any = await load("../dist/board/resume.js");
const { pausedNow }: any = await load("../dist/board/wake.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-hold-all-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const MIN = 60_000;
const NOW = new Date("2026-11-30T12:00:00.000Z");
const later = (min: number) => new Date(NOW.getTime() + min * MIN);
const iso = (min: number) => later(min).toISOString();

function git(cwd: string, ...args: string[]): void {
  const r = spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
}
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** 0061 and 0062 In Progress, 0063 Done, 0064 To Do. */
const STATUS: Record<string, string> = { "0061": "In Progress", "0062": "In Progress", "0063": "Done", "0064": "To Do" };

function project(): string {
  const root = mkdtempSync(join(scratch, "p-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(root, "init", "-q", "-b", "main");
  put("BRAID.md", "---\nmain: main\n---\n");
  for (const [n, status] of Object.entries(STATUS)) {
    put(`braids/${n}-a/brief.md`, brief(n, status));
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "x");
  return root;
}

/** 0061 has a coordinator, a worker and a reviewer; 0062 an idle coordinator; ids are the project's own. */
function snapshot(p: string, running: readonly string[] | null = null) {
  const all = { co: `co-${p}`, work: `work-${p}`, rev: `rev-${p}`, co2: `co2-${p}` };
  const on = (id: string) => running === null || running.includes(id);
  return {
    status: { state: "ok" },
    coordinators: new Map(on(all.co) ? [["0061", { id: all.co, link: `https://t3/${all.co}`, provider: "claude", model: null }]] : []),
    idleCoordinators: new Map([["0062", { id: all.co2, link: null, provider: "claude", model: null }], ...(on(all.co) ? [] : [["0061", { id: all.co, link: null, provider: "claude", model: null }] as const])]),
    threads: new Map([["0061/A", [{ id: all.work, role: "worker", pending: 0, link: `https://t3/${all.work}`, provider: "codex" }, { id: all.rev, role: "reviewer", pending: 0, link: null, provider: "cursor" }].filter((t) => on(t.id))]]),
    idle: new Map(),
    states: new Map(),
    links: new Map(),
  };
}

const GH = { status: { state: "ok" }, prs: new Map() };

/** The board's read of a project, as `braid board` derives it. */
async function boardOf(root: string, t3: any, at: Date = NOW) {
  const read = await readInputs({
    braids: () => loadLiveBraids(root),
    github: () => GH,
    t3: () => Promise.resolve(t3),
    signals: (g: any) => readSignals(root, g),
    plans: () => readPlans(root),
    start: () => readStartContext(root),
  });
  return deriveBoard("repo", read.braids, read.github, read.t3, { ...read.sig, now: at }, read.start).board;
}

function fakeT3(o: { shown?: (thread: string) => unknown; fail?: Set<string>; onSend?: (thread: string) => void } = {}) {
  const sends: { thread: string; input: string }[] = [];
  const run = async (_root: string, args: string[], input?: string) => {
    if (args[1] === "show") {
      return { status: 0, stdout: JSON.stringify(o.shown?.(args[2] ?? "") ?? { thread: { status: "running" }, messages: [] }), stderr: "" };
    }
    if (args[1] === "send") {
      o.onSend?.(args[2] ?? "");
      if (o.fail?.has(args[2] ?? "") === true) {
        return { status: 1, stdout: "", stderr: "unknown thread" };
      }
      sends.push({ thread: args[2] ?? "", input: input ?? "" });
      return { status: 0, stdout: "{}", stderr: "" };
    }
    return { status: 1, stdout: "", stderr: "T3 is not running" };
  };
  return { run, sends };
}

/** One steerer over these projects, each with its own T3 read. */
function board(projects: readonly { name: string; root: string; t3: () => any }[], o: NonNullable<Parameters<typeof fakeT3>[0]> & { live?: () => Promise<readonly Record<string, unknown>[]> } = {}) {
  const t3 = fakeT3(o);
  const clock = { now: NOW };
  const woken: string[] = [];
  const warned: string[] = [];
  // With `live`, the board is signed in: T3's live list is what it gives.
  const signed = o.live === undefined ? {} : { mcp: () => ({ callTool: async () => ({}) }), live: o.live };
  const s = steerer({ t3: t3.run, ...signed, now: () => clock.now, caches: join(scratch, "caches"), warn: (l: string) => warned.push(l), wake: async ({ root }: any) => void woken.push(root) });
  const tick = async (at: Date = clock.now) => {
    clock.now = at;
    for (const p of projects) {
      const read = p.t3();
      s.observe({ name: p.name, root: p.root, repo: p.name, folder: () => p.root }, { braids: loadLiveBraids(p.root), github: GH, t3: read, board: await boardOf(p.root, read, at), sig: { plans: await readPlans(p.root) } });
    }
    await s.idle();
  };
  return { t3, tick, woken, warned };
}

const record = (root: string, braid: string) => loadPauses(root).pauses.find((p: any) => p.braid === braid);
const press = (root: string, t3: any, body: object, at: Date = NOW) => holdAction(root, () => at, () => ({ status: 0, stdout: "[]", stderr: "" }))(body, () => boardOf(root, t3, at));
/** GitHub answers, with no PR. */
const noGh = () => ({ status: 0, stdout: "[]", stderr: "" });
const go = (root: string, run: any, t3: any, body: object, at: Date = NOW) => goAction(root, run, () => t3, () => at, noGh)(body, () => boardOf(root, t3, at));
const goAll_ = (root: string, run: any, t3: any) => go(root, run, t3, { all: true });
/** The hold a braid has now, whatever it is read from: its own, its programme's or Hold all's. */
const heldNow = async (root: string, braid = "0061"): Promise<any> => holdsAt(root, await readPlans(root), [braid], NOW).get(braid);
const damage = (root: string) => writeFileSync(pausesFile(root), "[{ not json");

test("Hold all says which braids it stops (started, or with a running thread), and holds every open one (0180)", async () => {
  const root = project();
  const view = (await boardOf(root, snapshot("a"))).holdAll;
  assert.deepEqual(view.braids, ["0061", "0062"], "0063 is Done and 0064 not started");
  assert.deepEqual(view.open, ["0061", "0062", "0064"], "the not started one is held too");
  assert.equal(view.threads, 4, "the coordinator, worker and reviewer of 0061 and 0062's idle coordinator");
  assert.deepEqual(view.held, []);
  assert.equal(view.on, null);
  const t3 = snapshot("a");
  t3.threads.set("0064", [{ id: "late", role: "worker", pending: 0, link: null, provider: "claude" }]);
  assert.deepEqual((await boardOf(root, t3)).holdAll.braids.sort(), ["0061", "0062", "0064"], "a running thread counts for a To Do braid");
});

test("Hold all over two projects records a marked hold per braid and tells every working thread, child threads included; an older hold stays its own", async () => {
  const a = project();
  const b = project();
  holdBraid(b, "0062", { words: "older", who: "user", waitsFor: null, thread: "", at: later(-60) });
  const { t3, tick } = board([{ name: "a", root: a, t3: () => snapshot("a") }, { name: "b", root: b, t3: () => snapshot("b") }]);
  await tick();
  t3.sends.length = 0;
  const out = await press(a, snapshot("a"), { all: true, words: "Restart at 15:00", waitsFor: "the restart" });
  assert.deepEqual(out.braids, ["0061", "0062", "0064"]);
  assert.deepEqual((await press(b, snapshot("b"), { all: true, words: "Restart at 15:00" })).braids, ["0061", "0064"], "0062 keeps its own hold");
  assert.equal(record(a, "0061").all, NOW.toISOString());
  assert.equal(record(b, "0062").all, undefined);
  assert.equal(record(b, "0062").words, "older");
  await tick(later(1));
  const told = t3.sends.filter((s) => s.input.includes("Restart at 15:00")).map((s) => s.thread).sort();
  assert.deepEqual(told, ["co-a", "co-b", "co2-a", "rev-a", "rev-b", "work-a", "work-b"], "b's 0062 is under its older hold, sent before");
  assert.ok(t3.sends.find((s) => s.thread === "rev-a")?.input.startsWith("Hold from the user: braid 0061 is held"));
});

test("a hold waits for the braid's recorded threads T3 wasn't asked about yet: nobody is told and it isn't held until they are read (0097/D)", async () => {
  const root = project();
  // The reviewer runs, but this read left its record for a later one.
  let t3: any = { ...snapshot("a", ["co-a", "work-a"]), unasked: new Set(["0061"]) };
  const { t3: runner, tick } = board([{ name: "a", root, t3: () => t3 }]);
  await press(root, t3, { braid: "0061", words: "stop" });
  await tick(later(1));
  assert.deepEqual([runner.sends, record(root, "0061").replies], [[], undefined], "unacted, as while T3 is unread");
  t3 = snapshot("a");
  await tick(later(2));
  assert.deepEqual(runner.sends.map((s) => s.thread).sort(), ["co-a", "rev-a", "work-a"]);
  await press(root, t3, { all: true, words: "stop all" }, later(3));
  await tick(later(4));
  const none = snapshot("a", []);
  assert.notEqual((await boardOf(root, none, later(5))).holdAll.on.state, "unknown");
  assert.equal((await boardOf(root, { ...none, unasked: new Set(["0062"]) }, later(5))).holdAll.on.state, "unknown");
});

test("a hold never goes by a remembered 'no such thread': it waits for the read that asks T3 again, told already or not, and Hold all doesn't say held (0097/D)", async () => {
  const root = project();
  let t3: any = { ...snapshot("a", ["co-a", "work-a"]), remembered: new Set(["0061"]) };
  const { t3: runner, tick } = board([{ name: "a", root, t3: () => t3 }]);
  await press(root, t3, { braid: "0061", words: "stop" });
  await tick(later(1));
  assert.deepEqual([runner.sends, record(root, "0061").replies], [[], undefined], "the reviewer may run");
  t3 = snapshot("a", ["co-a", "rev-a"]);
  await tick(later(2));
  assert.deepEqual(runner.sends.map((s) => s.thread).sort(), ["co-a", "rev-a"]);
  t3 = { ...snapshot("a"), remembered: new Set(["0061"]) };
  await tick(later(3));
  assert.deepEqual(runner.sends.map((s) => s.thread).sort(), ["co-a", "rev-a"], "told already: it goes by no such snapshot either");
  t3 = snapshot("a");
  await tick(later(4));
  assert.deepEqual(runner.sends.map((s) => s.thread).sort(), ["co-a", "rev-a", "work-a"], "asked again: the late thread joins");
  await press(root, t3, { all: true, words: "stop all" }, later(5));
  await tick(later(6));
  const none = snapshot("a", []);
  assert.notEqual((await boardOf(root, none, later(7))).holdAll.on.state, "unknown");
  assert.equal((await boardOf(root, { ...none, remembered: new Set(["0062"]) }, later(7))).holdAll.on.state, "unknown");
});

test("Go of a braid and Go all are refused, and release nothing, while a remembered 'no such thread' may hide the coordinator they would tell (0097/D)", async () => {
  const root = project();
  const known = { ...snapshot("a"), remembered: new Set(["0062"]) };
  const hidden = { ...known, idleCoordinators: new Map() };
  await press(root, known, { braid: "0062", words: "stop" });
  const { run } = fakeT3();
  await assert.rejects(go(root, run, hidden, { braid: "0062" }, later(1)), /nothing was released.*every thread of 0062 .*after the next refresh/);
  assert.equal(record(root, "0062").words, "stop");
  await go(root, run, known, { braid: "0062" }, later(2));
  assert.equal(record(root, "0062"), undefined, "its coordinator is listed: nothing hangs on the memory");
  await press(root, known, { all: true, words: "stop all" }, later(3));
  await assert.rejects(go(root, run, hidden, { all: true }, later(4)), /Go all: nothing was released.*0062/);
  assert.notEqual((await boardOf(root, known, later(4))).holdAll.on, null);
  await go(root, run, known, { all: true }, later(5));
  assert.equal((await boardOf(root, known, later(5))).holdAll.on, null);
});

test("the progress view counts Held replies, lists who still works and says held only when T3 shows nothing of those braids running", async () => {
  const root = project();
  let t3 = snapshot("a");
  const answered = new Set<string>();
  const fail = new Set(["rev-a"]);
  const { tick } = board([{ name: "a", root, t3: () => t3 }], {
    shown: (thread) => (answered.has(thread) ? { thread: { status: "completed" }, messages: [{ role: "user", text: "Hold from the user: braid" }, { role: "assistant", text: "Held: x 1a2b3c4" }] } : { thread: { status: "running" }, messages: [] }),
    fail,
  });
  await press(root, t3, { all: true, words: "stop" });
  let view = (await boardOf(root, t3)).holdAll.on;
  assert.equal(view.state, "working", "not sent yet, and threads run");
  await tick(later(1));
  answered.add("co-a").add("co2-a");
  await tick(later(2));
  t3 = snapshot("a", ["work-a"]);
  view = (await boardOf(root, t3, later(2))).holdAll.on;
  assert.deepEqual([view.asked, view.answered, view.state], [4, 2, "working"]);
  assert.deepEqual(view.still.map((t: any) => [t.thread, t.link]), [["work-a", "https://t3/work-a"]], "the thread that keeps working is listed");
  assert.deepEqual(view.failed.map((t: any) => t.thread), ["rev-a"]);
  t3 = snapshot("a", []);
  view = (await boardOf(root, t3, later(3))).holdAll.on;
  assert.deepEqual([view.state, view.answered, view.still], ["sending", 2, []], "nothing runs, but one thread was never told: not held");
  fail.clear();
  await tick(later(4));
  view = (await boardOf(root, t3, later(4))).holdAll.on;
  assert.deepEqual([view.state, view.answered, view.still, view.failed], ["held", 2, [], []], "every text went and nothing runs: held, whatever the replies say");
  const down = (await boardOf(root, { status: { state: "unavailable", reason: "down" }, threads: new Map() }, later(3))).holdAll.on;
  assert.equal(down.state, "unknown", "T3 not read: who runs isn't known");
});

test("a Hold all with nothing running but a hold not sent yet is not held yet", () => {
  const root = project();
  holdAll(root, ["0061"], { words: "stop", who: "user", waitsFor: null, thread: "", at: NOW });
  const pauses = holdsAt(root, [], ["0061"], NOW);
  const card = { id: "0061", status: "In Progress", lane: "Held", strands: [] };
  assert.equal(holdAllView([card], pauses, { status: { state: "ok" }, threads: new Map() }, NOW).on.state, "sending");
});

test("Hold all whose every send failed, or is still going, is not held", async () => {
  const root = project();
  const idle = { ...snapshot("a", []), idleCoordinators: new Map([["0061", { id: "co-a", link: null, provider: "claude", model: null }]]) };
  const during: unknown[] = [];
  const fail = new Set(["co-a"]);
  const { tick } = board([{ name: "a", root, t3: () => idle }], { fail, onSend: () => during.push(holdAllView([{ id: "0061", status: "In Progress", lane: "Held", strands: [] }], holdsAt(root, [], ["0061"], NOW), idle, NOW).on.state) });
  await press(root, idle, { all: true, words: "stop" });
  await tick(later(1));
  assert.ok(during.length > 0 && during.every((s) => s === "sending"), `while the texts go: ${during.join(", ")}`);
  let on = (await boardOf(root, idle, later(2))).holdAll.on;
  assert.deepEqual([on.state, on.answered, on.failed.length], ["sending", 0, 1]);
  during.length = 0;
  fail.clear();
  await tick(later(2));
  assert.deepEqual(during, ["sending"], "a retry under way too");
  on = (await boardOf(root, idle, later(3))).holdAll.on;
  assert.deepEqual([on.state, on.failed], ["held", []]);
  assert.equal(record(root, "0061").replies.sending, undefined);
});

for (const first of ["still running", "answered at once"] as const) {
  test(`signed in, a delegated child only the live list shows keeps Hold all from "All held", however old the stop (parents ${first})`, async () => {
    const root = project();
    let t3 = snapshot("a");
    let live: Record<string, unknown>[] = [{ threadId: "work-a", parentThreadId: null }, { threadId: "child-1", parentThreadId: "work-a" }];
    let down = false;
    let done = first === "answered at once";
    const { tick } = board([{ name: "a", root, t3: () => t3 }], {
      live: async () => {
        if (down) {
          throw new Error("T3 didn't answer");
        }
        return live;
      },
      shown: () => (done ? { thread: { status: "completed" }, messages: [{ role: "user", text: "Hold from the user: braid" }, { role: "assistant", text: "Held: x 1a2b3c4" }] } : { thread: { status: "running" }, messages: [] }),
    });
    const on = async (min: number) => (await boardOf(root, t3, later(min))).holdAll.on;
    await press(root, t3, { all: true, words: "stop" });
    await tick(later(0));
    t3 = snapshot("a", []);
    live = [{ threadId: "child-1", parentThreadId: "work-a" }];
    assert.notEqual((await on(0.2)).state, "held", "stopped, not looked since");
    for (const m of [0.5, 1, 9.9, 10.1, 11, 30]) {
      await tick(later(m));
      done = true;
      const view = await on(m);
      assert.deepEqual([view.state, view.still.map((x: any) => [x.thread, x.kind])], ["working", [["child-1", "child"]]], `+${m} min`);
    }
    down = true;
    await tick(later(40));
    assert.equal((await on(40)).state, "unknown", "the look that saw the child can't be renewed");
    down = false;
    live = [];
    await tick(later(41));
    assert.equal((await on(41)).state, "held");
  });
}

for (const how of ["a programme Hold", "braid pause --hold"] as const) {
  test(`${how} given while Hold all is on is not lost to Go all, nor Hold all to its release`, async () => {
    const h = { words: "PM: until Monday", who: "user", waitsFor: null, thread: "", at: later(5) };
    const give = (root: string) => (how === "a programme Hold" ? assert.equal(holdProgramme(root, "p", h, { gh: noGh }).done, "held") : void holdBraid(root, "0061", h));
    const lift = (root: string) => (how === "a programme Hold" ? releaseProgramme(root, "p", { now: later(6), gh: noGh }) : goBraid(root, "0061"));
    const make = async () => {
      const root = withPlan(project());
      setPause(root, { braid: "0061", provider: "claude", window: "five_hour", label: "Session", usedPercent: 99, resetsAt: iso(600), resumeAt: iso(605), task: null, thread: "x-thread-1", by: "coordinator", at: iso(-5) });
      await press(root, snapshot("a"), { all: true, words: "restart" });
      give(root);
      assert.deepEqual([(await heldNow(root)).words, (await heldNow(root)).heldAll.words], ["PM: until Monday", "restart"]);
      return root;
    };
    // Go all first: the later hold stays, and its braid gets no go text.
    let root = await make();
    const on = (await boardOf(root, snapshot("a"))).holdAll.on;
    assert.deepEqual([on.also, on.planHeld], how === "a programme Hold" ? [[], ["0061"]] : [["0061"], []]);
    const t3 = fakeT3();
    const out = await goAll_(root, t3.run, snapshot("a"));
    assert.deepEqual([out.braids, out.stillHeld], [["0062", "0064"], ["0061"]]);
    assert.deepEqual(t3.sends.map((s) => s.thread), ["co2-a"]);
    const held = await heldNow(root);
    assert.deepEqual([held.words, held.heldAll, held.limit.provider], ["PM: until Monday", undefined, "claude"], "the limit pause stays with the braid");
    // The later hold's release first: Hold all still holds, with its limit pause, and Go all then frees the braid.
    root = await make();
    lift(root);
    const all = await heldNow(root);
    assert.deepEqual([all.words, all.via, all.limit.provider], ["restart", "all", "claude"]);
    goAll(root);
    assert.equal(await heldNow(root), undefined);
    assert.equal(record(root, "0061").provider, "claude");
    assert.equal(record(root, "0061").reason, undefined);
  });
}

const HELD_LINE = () => ({ thread: { status: "completed" }, messages: [{ role: "user", text: "Hold from the user: braid" }, { role: "assistant", text: "Held: x 1a2b3c4" }] });
/** A programme p listing 0061, with its PM thread, on its plan branch. */
function withPlan(root: string, state = "state: running"): string {
  git(root, "switch", "-q", "-c", "pm/p");
  mkdirSync(join(root, "pm"), { recursive: true });
  writeFileSync(join(root, "pm/p.md"), ["---", "programme: p", "title: P", "goal: G", "thread: pm-a", state, "rows:", "  - P1 | 0061 | One | running", "---", ""].join("\n"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  return root;
}
const programmeHold = (root: string, min: number) => holdProgramme(root, "p", { words: "PM: until Monday", who: "user", waitsFor: null, thread: "", at: later(min) }, { gh: noGh });

for (const first of ["Hold all", "the programme"] as const) {
  for (const release of ["Go all, then the programme's Go", "the programme's Go, then Go all"] as const) {
    test(`${first} first, ${release}: one hold of the braid; the go texts go only with the last release, to every thread it ever told`, async () => {
      const root = project();
      if (first === "the programme") {
        // Hold all joins the programme's hold as the second holder.
        withPlan(root);
      }
      let t3 = snapshot("a", ["co-a", "work-a"]);
      const b = board([{ name: "a", root, t3: () => t3 }], { shown: HELD_LINE });
      const holdAllNow = (at: Date) => press(root, t3, { all: true, words: "restart" }, at);
      if (first === "Hold all") {
        await holdAllNow(NOW);
      } else {
        programmeHold(root, 0);
      }
      await b.tick(later(1));
      // The worker answers and goes idle; then the second holder comes, and a reviewer starts under both.
      t3 = snapshot("a", []);
      await b.tick(later(2));
      if (first === "Hold all") {
        withPlan(root);
        programmeHold(root, 3);
      } else {
        await holdAllNow(later(3));
      }
      assert.ok((await heldNow(root)).heldAll, "one hold, two holders");
      t3 = snapshot("a", ["rev-a"]);
      await b.tick(later(4));
      if (first === "Hold all") {
        assert.ok(b.t3.sends.some((s) => s.thread === "pm-a" && s.input.includes("PM: until Monday")), "the PM of the joining programme is told");
      }
      t3 = snapshot("a", []);
      await b.tick(later(5));
      const told = ["co-a", "rev-a", "work-a"];
      assert.deepEqual([...new Set(b.t3.sends.map((s) => s.thread))].filter((t) => told.includes(t)).sort(), told);
      const run = fakeT3();
      const act = (body: object) => go(root, run.run, t3, body, later(6));
      const steps = [{ all: true }, { programme: "p" }];
      if (release === "the programme's Go, then Go all") {
        steps.reverse();
      }
      await act(steps[0] as object);
      assert.ok(await heldNow(root), "still held by the other holder");
      assert.equal((await heldNow(root)).heldAll, undefined);
      assert.deepEqual(run.sends.filter((s) => told.includes(s.thread)), [], "no go text yet");
      await act(steps[1] as object);
      assert.equal(await heldNow(root), undefined);
      for (const thread of told) {
        assert.equal(run.sends.filter((s) => s.thread === thread && s.input.startsWith("Go from")).length, 1, `${thread} is told it is free`);
      }
    });
  }
}

test("signed in, a hold joining a Hold all keeps its threads looked up: a delegated child still blocks \"All held\"", async () => {
  const root = withPlan(project());
  let t3 = snapshot("a", ["work-a"]);
  let live: Record<string, unknown>[] = [{ threadId: "work-a", parentThreadId: null }, { threadId: "child-1", parentThreadId: "work-a" }];
  const { tick } = board([{ name: "a", root, t3: () => t3 }], { live: async () => live, shown: HELD_LINE });
  await press(root, t3, { all: true, words: "stop" });
  await tick(later(0));
  t3 = snapshot("a", []);
  live = [{ threadId: "child-1", parentThreadId: "work-a" }];
  await tick(later(1));
  for (const [how, min] of [["programme", 2], ["pause --hold", 20]] as const) {
    if (how === "programme") {
      programmeHold(root, min);
    } else {
      holdBraid(root, "0061", { words: "mine", who: "coordinator", waitsFor: null, thread: "other-thread-1", at: later(min) });
    }
    for (const m of [min + 0.5, min + 1, min + 12]) {
      await tick(later(m));
      const on = (await boardOf(root, t3, later(m))).holdAll.on;
      assert.deepEqual([on.state, on.still.map((x: any) => x.thread)], ["working", ["child-1"]], `${how} +${m - min}`);
    }
  }
});

test("a hold's `sending` left by a board that stopped mid-send, or by a holder that joined mid-send, doesn't stick", async () => {
  // The board stops while the texts go out: its record keeps `sending`; the next board sends again to who hasn't answered.
  let root = project();
  let t3 = snapshot("a", ["co-a", "work-a"]);
  await press(root, t3, { all: true, words: "stop" });
  // What the board did for a hold is kept on the machine, beside the hold record on braid-records (0162/C).
  const stuck = { targets: [{ thread: "co-a", kind: "coordinator", item: "0061" }, { thread: "work-a", kind: "worker", item: "0061/A" }], replies: { sent: NOW.toISOString(), outcome: "pausing", answered: 0, total: 2, got: [], failed: [], noAnswer: [], reason: null, sending: true } };
  // It belongs to the hold's run: the time of its first event on the record branch.
  const run = JSON.parse(spawnSync("git", ["show", "braid-records:holds/0061.json"], { cwd: root, encoding: "utf8" }).stdout).events[0].at;
  writeFileSync(deliveryFile(root), JSON.stringify({ "0061": { ...stuck, run } }));
  t3 = snapshot("a", []);
  assert.notEqual((await boardOf(root, t3, later(1))).holdAll.on.state, "held");
  const next = board([{ name: "a", root, t3: () => t3 }]);
  await next.tick(later(2));
  // 0062's Hold all hold has no delivery state on this machine (only 0061's was left stuck), so its coordinator is told as well.
  assert.deepEqual(next.t3.sends.map((s) => s.thread).sort(), ["co-a", "co2-a", "work-a"]);
  assert.equal((await heldNow(root)).replies.sending, undefined);
  assert.equal((await boardOf(root, t3, later(3))).holdAll.on.state, "held");
  // A programme Hold arrives while the sends go out, then its Go: every thread is told and the mark goes.
  root = project();
  withPlan(root);
  let running = snapshot("a", ["co-a", "work-a", "rev-a"]);
  let once = true;
  const b = board([{ name: "a", root, t3: () => running }], { shown: HELD_LINE, onSend: () => { if (once) { once = false; programmeHold(root, 0.1); } } });
  await press(root, running, { all: true, words: "stop" });
  await b.tick(later(0));
  await b.tick(later(1));
  releaseProgramme(root, "p", { now: later(2), gh: noGh });
  running = snapshot("a", []);
  await b.tick(later(3));
  for (const thread of ["co-a", "work-a", "rev-a"]) {
    assert.ok(b.t3.sends.some((s) => s.thread === thread && s.input.startsWith("Hold from")), thread);
  }
  assert.equal((await heldNow(root)).replies.sending, undefined);
  assert.equal((await boardOf(root, running, later(30))).holdAll.on.state, "held");
});

for (const how of ["the board", "braid pause --all"] as const) {
  test(`${how}: a braid held only by a plan has its threads told and counted, keeps the plan's hold and gets no go text`, async () => {
    const root = withPlan(project(), "state: held");
    let t3 = snapshot("a");
    assert.deepEqual((await boardOf(root, t3)).holdAll.braids, ["0061", "0062"]);
    const run = fakeT3();
    if (how === "the board") {
      await press(root, t3, { all: true, words: "restart" });
    } else {
      const out = await pauseAllCommand(root, ["--all", "--hold", "restart"], { gh: () => ({ status: 0, stdout: "[]", stderr: "" }), t3: run.run, now: NOW });
      assert.match(out, /held by their programme too: 0061: that hold stays after Go all/);
    }
    const answered = new Set<string>();
    const b = board([{ name: "a", root, t3: () => t3 }], { shown: (thread) => (answered.has(thread) ? HELD_LINE() : { thread: { status: "running" }, messages: [] }) });
    await b.tick(later(1));
    for (const thread of ["co-a", "work-a", "rev-a"]) {
      assert.ok(b.t3.sends.some((s) => s.thread === thread && s.input.startsWith("Hold from")), `${thread} is told`);
    }
    let on = (await boardOf(root, t3, later(1))).holdAll.on;
    assert.deepEqual([on.braids, on.planHeld, on.asked, on.state], [["0061", "0062", "0064"], ["0061"], 4, "working"], "counted, and All held waits for them");
    for (const thread of ["co-a", "work-a", "rev-a", "co2-a"]) {
      answered.add(thread);
    }
    await b.tick(later(2));
    t3 = snapshot("a", []);
    on = (await boardOf(root, t3, later(3))).holdAll.on;
    assert.deepEqual([on.answered, on.state, on.told], [4, "held", 1], "only 0062's coordinator would get a go");
    if (how === "the board") {
      const out = await goAll_(root, run.run, t3);
      assert.deepEqual((out as any).stillHeld, ["0061"]);
    } else {
      const out = await resumeAllHoldsCommand(root, ["--all-holds"], { t3: run.run, gh: noGh, now: later(4) });
      assert.match(out, /released: 0062, 0064\nstays held with its programme, nothing sent: 0061\n/);
    }
    assert.deepEqual(run.sends.filter((s) => ["co-a", "work-a", "rev-a", "pm-a"].includes(s.thread)), [], "nothing to 0061's threads");
    assert.equal(record(root, "0061"), undefined);
    assert.equal((await heldNow(root)).fromPlan, true, "the plan still holds it");
  });
}

test("a card's Go or a Go during a send tells a plan-held braid nothing either", async () => {
  const root = withPlan(project(), "state: held");
  const t3 = snapshot("a");
  await press(root, t3, { all: true, words: "restart" });
  let once = true;
  const b = board([{ name: "a", root, t3: () => t3 }], { onSend: () => { if (once) { once = false; goAll(root); } } });
  await b.tick(later(1));
  assert.deepEqual(b.t3.sends.filter((s) => s.input.startsWith("Go from") && ["co-a", "work-a", "rev-a", "pm-a"].includes(s.thread)), []);
  await press(root, t3, { all: true, words: "again" }, later(2));
  const run = fakeT3();
  await assert.rejects(go(root, run.run, t3, { braid: "0061" }), /0061 .*pm\/p/s, "held by its programme and Hold all: a plain Go asks which (0180)");
  assert.deepEqual(run.sends, []);
});

test("a hold-file write that fails during the first send leaves nobody untold: the next refresh sends again", async () => {
  const root = withPlan(project());
  const t3 = snapshot("a", ["co-a"]);
  const blocker = () => `${deliveryFile(root)}.${process.pid}.tmp`;
  const fail = new Set(["co-a"]);
  const b = board([{ name: "a", root, t3: () => t3 }], {
    fail,
    onSend: (thread) => {
      // The write of the `failed` list after co-a's send fails, and every later one of this refresh.
      if (thread === "co-a" && fail.has(thread)) {
        mkdirSync(blocker(), { recursive: true });
      }
    },
  });
  holdAll(root, ["0061"], { words: "stop", who: "user", waitsFor: null, thread: "", at: NOW });
  await b.tick(later(1));
  rmSync(blocker(), { recursive: true, force: true });
  assert.ok(b.warned.some((w) => w.includes("the next refresh sends again")), b.warned.join("; "));
  assert.equal(record(root, "0061").replies.sending, true);
  assert.notEqual((await boardOf(root, snapshot("a", []), later(1))).holdAll.on.state, "held");
  fail.clear();
  await b.tick(later(2));
  assert.ok(b.t3.sends.some((s) => s.thread === "co-a" && s.input.startsWith("Hold from")), "co-a gets its hold text");
  assert.equal(record(root, "0061").replies.sending, undefined);
});

test("Go all releases only what Hold all held, puts a limit pause back and sends the go texts", async () => {
  const root = project();
  holdBraid(root, "0064", { words: "older", who: "user", waitsFor: null, thread: "", at: later(-60) });
  setPause(root, { braid: "0062", provider: "claude", window: "five_hour", label: "Session", usedPercent: 99, resetsAt: iso(60), resumeAt: iso(65), task: null, thread: "x-thread-1", by: "coordinator", at: iso(-5) });
  const { t3, tick } = board([{ name: "a", root, t3: () => snapshot("a") }]);
  await press(root, snapshot("a"), { all: true, words: "stop" });
  assert.equal(record(root, "0062").limit.provider, "claude");
  await tick(later(1));
  const view = (await boardOf(root, snapshot("a"))).holdAll;
  assert.deepEqual(view.on.braids, ["0061", "0062", "0064"]);
  assert.deepEqual(view.on.limited, ["0062"]);
  assert.deepEqual(view.held, ["0061", "0062", "0064"]);
  assert.deepEqual(view.on.also, ["0064"]);
  t3.sends.length = 0;
  const out = await goAll_(root, t3.run, snapshot("a"));
  assert.deepEqual(out.braids.sort(), ["0061", "0062"]);
  assert.equal(record(root, "0064").words, "older", "the older hold stays");
  assert.equal(record(root, "0061"), undefined);
  assert.equal(record(root, "0062").provider, "claude", "the limit pause is back");
  assert.equal(record(root, "0062").reason, undefined);
  assert.deepEqual(t3.sends.map((s) => s.thread).sort(), ["co-a", "co2-a", "rev-a", "work-a"]);
  assert.ok(t3.sends.every((s) => s.input.startsWith("Go from the user")));
  await assert.rejects(goAll_(root, t3.run, snapshot("a")), /no hold made by Hold all/);
});

test("a braid under Hold all is never resumed, woken or nudged, and Start is off while it is on", async () => {
  const root = project();
  setPause(root, { braid: "0062", provider: "claude", window: "five_hour", label: "Session", usedPercent: 99, resetsAt: iso(1), resumeAt: iso(2), task: null, thread: "x-thread-1", by: "board", at: iso(-5), targets: [{ thread: "co2-a", kind: "coordinator", item: "0062" }] });
  await press(root, snapshot("a"), { all: true, words: "stop" });
  const { t3, tick } = board([{ name: "a", root, t3: () => snapshot("a") }]);
  await tick(later(60));
  await tick(later(120));
  assert.deepEqual(t3.sends.filter((s) => !s.input.startsWith("Hold from")), [], "the limit's resume time passed: no resume");
  assert.equal(await pausedNow(root, { id: "0062" }), true, "the wake is held back");
  const quiet = { status: { state: "ok" }, threads: new Map(), states: new Map(), links: new Map() };
  const data = await boardOf(root, quiet, later(120));
  const card = data.braids.find((c: any) => c.id === "0061");
  assert.deepEqual([card.lane, card.heldWith.by, card.heldWith.stopping], ["Queued", "all", false], "nothing runs: it waits in Queued (0180)");
  assert.equal(card.reason, null);
  const todo = data.braids.find((c: any) => c.id === "0064");
  assert.match(todo.start.reason, /Hold all is on/);
  const src = { repo: "repo", braids: () => loadLiveBraids(root), github: () => GH, t3: () => Promise.resolve(quiet), signals: (g: any) => readSignals(root, g), plans: () => readPlans(root), start: () => readStartContext(root) };
  await assert.rejects(startAction(src, root, t3.run)({ id: "0064" }), /Start: Hold all is on/);
  // A hold needs no PR: it is named before GitHub's silence (0097/M).
  const silent = { ...src, github: () => ({ status: { state: "unavailable", reason: "gh failed: HTTP 502" }, prs: new Map() }) };
  await assert.rejects(startAction(silent, root, t3.run)({ id: "0064" }), /Start: Hold all is on/);
  goAll(root);
  assert.equal((await boardOf(root, quiet)).braids.find((c: any) => c.id === "0064").start.reason, null);
  holdBraid(root, "0064", { words: "stop", who: "user", waitsFor: null, thread: "", at: later(130) });
  await assert.rejects(startAction(silent, root, t3.run)({ id: "0064" }), /Start: 0064 is held; Go releases it/);
});

test("braid pause --all holds what the board would and braid resume --all-holds releases only that", async () => {
  const root = project();
  holdBraid(root, "0062", { words: "older", who: "user", waitsFor: null, thread: "", at: later(-60) });
  const t3 = fakeT3();
  const opts = { t3: t3.run, gh: () => ({ status: 0, stdout: "[]", stderr: "" }), now: NOW };
  const out = await pauseAllCommand(root, ["--all", "--hold", "restart", "--waits-for", "T3"], opts);
  assert.match(out, /Hold all: held 0061, 0064 \(“restart”; waits for T3\)/);
  assert.match(out, /already held, they keep their own hold and Hold all holds them too: 0062/);
  assert.equal(record(root, "0061").who, "user");
  assert.equal(record(root, "0061").all, NOW.toISOString());
  await assert.rejects(pauseAllCommand(root, ["--all"], opts), /usage: braid pause --all/);
  const back = await resumeAllHoldsCommand(root, ["--all-holds"], opts);
  assert.match(back, /released: 0061, 0064\n/);
  assert.equal(record(root, "0061"), undefined);
  assert.equal(record(root, "0062").words, "older");
  assert.match(await resumeAllHoldsCommand(root, ["--all-holds"], opts), /nothing changed/);
});

test("braid resume <number> and braid resume --programme send the go texts once (0086/H), and nothing without a hold", async () => {
  const root = withPlan(project());
  const t3 = snapshot("a", ["co-a", "work-a"]);
  const b = board([{ name: "a", root, t3: () => t3 }], { shown: HELD_LINE });
  const goes = (sends: readonly { thread: string; input: string }[]) => sends.filter((s) => s.input.startsWith("Go from")).map((s) => s.thread).sort();
  // A braid's hold, told by the board, released from the CLI.
  await press(root, t3, { braid: "0061", words: "freeze" });
  await b.tick(later(1));
  assert.deepEqual(b.t3.sends.filter((s) => s.input.startsWith("Hold from")).map((s) => s.thread).sort(), ["co-a", "pm-a", "work-a"]);
  const one = fakeT3();
  const out = await resumeHoldCommand(root, ["0061"], { t3: one.run, now: later(2) });
  assert.match(out, /^0061 resumed: cleared /);
  assert.match(out, /sent the go text to 3 threads\n$/);
  assert.deepEqual(goes(one.sends), ["co-a", "pm-a", "work-a"], "each told thread once, the PM included");
  assert.equal(record(root, "0061"), undefined);
  const again = fakeT3();
  assert.match(await resumeHoldCommand(root, ["0061"], { t3: again.run, now: later(3) }), /^0061 was not paused; nothing changed\n$/);
  assert.deepEqual(again.sends, [], "no hold: nothing sent");
  // A programme's hold, the same way.
  programmeHold(root, 4);
  await b.tick(later(5));
  const prog = fakeT3();
  const back = await resumeHoldCommand(root, ["--programme", "p"], { t3: prog.run, gh: noGh, now: later(6) });
  assert.match(back, /^p released: 0061; a braid's own hold stays\n/);
  assert.deepEqual(goes(prog.sends), ["co-a", "pm-a", "work-a"]);
  assert.ok(prog.sends.some((s) => s.thread === "pm-a" && /programme p and braid 0061 are released/.test(s.input)), "the PM's text names the programme");
  const none = fakeT3();
  assert.match(await resumeHoldCommand(root, ["--programme", "p"], { t3: none.run, now: later(7) }), /nothing changed/);
  assert.deepEqual(none.sends, []);
});

test("a hold file damaged while a hold is sent: no go text goes, and the hold texts go on", async () => {
  const root = project();
  let sends = 0;
  const { t3, tick } = board([{ name: "a", root, t3: () => snapshot("a") }], { onSend: () => { if (sends++ === 0) { damage(root); } } });
  await press(root, snapshot("a"), { all: true, words: "stop" });
  await tick(later(1));
  assert.ok(t3.sends.length >= 3, "every thread of 0061 gets its hold text");
  assert.deepEqual(t3.sends.filter((s) => s.input.startsWith("Go from")), []);
  assert.equal(readFileSync(pausesFile(root), "utf8"), "[{ not json", "never overwritten");
});

test("an unreadable hold file: Go, Go all, the resumes and Hold all refuse and change nothing; the board leaves the project alone until it reads", async () => {
  for (const bad of ["[{ not json", '{"a":1}', '[{"braid":"0061","provider":"x"}]']) {
    const root = project();
    holdAll(root, ["0061"], { words: "stop", who: "user", waitsFor: null, thread: "", at: NOW });
    // The hold is on braid-records (0162/C); an unreadable .braid/pauses.json still makes every hold unknown.
    const good = existsSync(pausesFile(root)) ? readFileSync(pausesFile(root), "utf8") : "[]";
    writeFileSync(pausesFile(root), bad);
    assert.equal(knownPauses(root).pauses, null);
    const t3 = fakeT3();
    const press1 = (body: object) => go(root, t3.run, snapshot("a"), body);
    await assert.rejects(press1({ all: true }), /Go all: the hold file is unreadable, so nothing changed/);
    await assert.rejects(press1({ braid: "0061" }), /Go: the hold file is unreadable/);
    await assert.rejects(press(root, snapshot("a"), { all: true, words: "again" }), /Hold: the hold file is unreadable/);
    await assert.rejects(resumeAction(root)({ braid: "0061" }), /Resume now: the hold file is unreadable/);
    await assert.rejects(resumeHoldCommand(root, ["0061"], { t3: t3.run, gh: noGh }), /hold file is unreadable/);
    await assert.rejects(resumeLimitCommand(root, ["0061", "--limit"], { t3: t3.run }), /hold file is unreadable/);
    await assert.rejects(resumeAllHoldsCommand(root, ["--all-holds"], { t3: t3.run }), /hold file is unreadable/);
    const limit = { braid: "0061", provider: "claude", resumeAt: iso(1), by: "board", at: NOW.toISOString(), thread: "", targets: [{ thread: "work-a", kind: "worker", item: "0061/A" }] };
    await resumePauses([{ root, pause: limit }], { t3: t3.run, now: NOW, why: "timer" });
    assert.deepEqual(t3.sends, [], "no go or resume text");
    assert.equal(await pausedNow(root, { id: "0061" }), true);
    assert.equal(pausedOrHeld(root, "0061", []), true);
    assert.equal(readFileSync(pausesFile(root), "utf8"), bad);
    const marked = await boardOf(root, snapshot("a"));
    assert.ok(marked.braids.filter((c: any) => c.lane !== "Done").every((c: any) => typeof c.holdFile === "string"), "every open card says so");
    assert.equal(marked.braids.find((c: any) => c.id === "0064").start.reason, "the hold file is unreadable");
    assert.deepEqual(marked.holdAll, { braids: [], open: [], threads: 0, held: [], under: [], on: null });
    assert.ok(marked.pausesNote);
    const b = board([{ name: "a", root, t3: () => snapshot("a") }]);
    await b.tick();
    assert.deepEqual([b.t3.sends, b.woken], [[], []], "no send and no wake, nudge or reminder");
    assert.ok(b.warned.some((w) => w.includes("unreadable")));
    // Repaired: the next refresh goes on as usual.
    writeFileSync(pausesFile(root), good);
    await b.tick(later(1));
    assert.equal(b.woken.length, 1);
    assert.ok(b.t3.sends.some((s) => s.input.startsWith("Hold from")));
  }
});

test("a Go whose hold file stops reading between two go texts sends no further one and says so", async () => {
  const root = project();
  const { tick } = board([{ name: "a", root, t3: () => snapshot("a") }]);
  await press(root, snapshot("a"), { all: true, words: "stop" });
  await tick(later(1));
  const t3 = fakeT3({ onSend: () => damage(root) });
  const out = await goAll_(root, t3.run, snapshot("a"));
  assert.equal(t3.sends.length, 1);
  assert.ok(out.failed.length >= 2 && out.failed.every((f: any) => f.reason === "the hold file is unreadable"));
});

for (const kind of ["Hold all", "a card's Hold"] as const) {
  test(`${kind}: a thread that starts on a held braid after the texts went gets its hold text at the next refresh, once`, async () => {
    const root = project();
    let t3 = snapshot("a", ["co-a"]);
    const answered = new Set<string>();
    const fail = new Set<string>();
    const b = board([{ name: "a", root, t3: () => t3 }], {
      fail,
      shown: (thread) => (answered.has(thread) ? { thread: { status: "completed" }, messages: [{ role: "user", text: "Hold from the user: braid" }, { role: "assistant", text: "Held: x 1a2b3c4" }] } : { thread: { status: "running" }, messages: [] }),
    });
    const hold = (words: string, at: Date) =>
      kind === "Hold all" ? press(root, t3, { all: true, words }, at) : holdAction(root, () => at)({ braid: "0061", words }, () => boardOf(root, t3, at));
    const to = (thread: string) => b.t3.sends.filter((s) => s.thread === thread && s.input.startsWith("Hold from"));
    await hold("stop", NOW);
    await b.tick(later(1));
    assert.equal(to("co-a").length, 1);
    assert.equal(to("work-a").length, 0, "not running yet");
    // The worker and the reviewer start; the reviewer's send fails once.
    t3 = snapshot("a");
    fail.add("rev-a");
    await b.tick(later(2));
    assert.equal(to("work-a").length, 1);
    assert.match(to("work-a")[0]?.input ?? "", /braid 0061 is held \(“stop”\).*Held: 0061\/A <head>/);
    assert.deepEqual(record(root, "0061").replies.failed, ["rev-a"]);
    fail.clear();
    await b.tick(later(3));
    assert.equal(to("rev-a").length, 1, "the failed one is tried again");
    assert.equal(to("co-a").length, 1, "the coordinator isn't told twice");
    answered.add("co-a").add("work-a").add("rev-a");
    await b.tick(later(4));
    await b.tick(later(20));
    assert.equal(to("work-a").length, 1, "once, also after it answered Held and while it runs again");
    const data = await boardOf(root, t3, later(20));
    if (kind === "Hold all") {
      // 0062's idle coordinator too; the card has no hold of its own to count (0180).
      assert.deepEqual([data.holdAll.on.asked, data.holdAll.on.answered], [4, 3]);
    } else {
      const holding = data.braids.find((c: any) => c.id === "0061").pause.hold.holding;
      assert.deepEqual([holding.total, holding.answered], [3, 3], "counted like the others");
    }
    // A new coordinator thread (the old one gone) is told too.
    t3 = { ...snapshot("a"), coordinators: new Map([["0061", { id: "co-new", link: "https://t3/co-new", provider: "claude", model: null }]]) };
    await b.tick(later(21));
    assert.equal(to("co-new").length, 1);
    assert.match(to("co-new")[0]?.input ?? "", /Held: 0061`/);
    // A new hold tells everyone again.
    if (kind === "Hold all") {
      goAll(root);
    } else {
      goBraid(root, "0061");
    }
    holdBraid(root, "0061", { words: "again", who: "user", waitsFor: null, thread: "", at: later(22) });
    await b.tick(later(23));
    assert.equal(to("work-a").filter((s) => s.input.includes("again")).length, 1);
  });
}

test("Start off: only while Hold all is on or the file can't be read", () => {
  const none = { braids: [], threads: 0, held: [], under: [], on: null };
  assert.equal(startOff(none, null), null);
  assert.match(startOff({ ...none, on: {} }, null), /Hold all is on/);
  assert.match(startOff(none, "bad"), /unreadable/);
});

/** A go to one held braid's three threads (0156): `fail` says what each thread's send answers. */
async function goWith(fail: (thread: string, nth: number) => { status: number; stderr: string; queued?: true } | null) {
  const root = withPlan(project());
  const t3 = snapshot("a", ["co-a", "work-a"]);
  const b = board([{ name: "a", root, t3: () => t3 }], { shown: HELD_LINE });
  await press(root, t3, { braid: "0061", words: "freeze" });
  await b.tick(later(1));
  const sends: { thread: string; input: string }[] = [];
  const tries = new Map<string, number>();
  const run = async (_root: string, args: string[], input?: string) => {
    const thread = args[2] ?? "";
    const nth = (tries.get(thread) ?? 0) + 1;
    tries.set(thread, nth);
    const bad = fail(thread, nth);
    if (bad !== null) {
      return { status: bad.status, stdout: "", stderr: bad.stderr, ...(bad.queued === true ? { queued: true } : {}) };
    }
    sends.push({ thread, input: input ?? "" });
    return { status: 0, stdout: "{}", stderr: "" };
  };
  const call = () => resumeHoldCommand(root, ["0061"], { t3: run, now: later(2) });
  return { call, sends, tries, root };
}
const ARCHIVED = { status: 1, stderr: "Thread work-a is archived and cannot receive messages." };

test("0156: a go that fails once is retried; a thread that stays unreachable (archived) is named to the coordinator, and the exit stays 0", async () => {
  const flaky = await goWith((t, n) => (t === "work-a" && n === 1 ? { status: 1, stderr: "provider event stream closed" } : null));
  assert.match(await flaky.call(), /sent the go text to 3 threads\n$/);
  assert.equal(flaky.tries.get("work-a"), 2, "one retry");

  const gone = await goWith((t) => (t === "work-a" ? ARCHIVED : null));
  const out = await gone.call();
  assert.match(out, /sent the go text to 3 threads\n/, "pm, coordinator and the coordinator's note");
  assert.match(out, /not told: 0061\/A worker \(work-a\): Thread work-a is archived and cannot receive messages\.; its coordinator was told instead/);
  assert.equal(gone.tries.get("work-a"), 2, "tried twice, then given up");
  const note = gone.sends.filter((s) => s.thread === "co-a" && s.input.includes("work-a"));
  assert.equal(note.length, 1);
  assert.match(note[0]?.input ?? "", /^Go from the user: braid 0061's hold is released, but the go text could not reach 0061\/A \(thread work-a\)/);
  assert.doesNotMatch(out, /the board shows it as an FYI/, "nobody works in an archived thread, so the user is told nothing");
  assert.deepEqual(loadRequests(gone.root).filter((r: any) => r.kind === "look"), []);
});

test("0156: a queued go counts as delivered, and resume fails (exit 1) only when no thread got the go", async () => {
  const queued = await goWith(() => ({ status: 1, stderr: "queued", queued: true }));
  assert.match(await queued.call(), /sent the go text to 3 threads\n$/, "queued is delivered, not a failure");
  const none = await goWith(() => ({ status: 1, stderr: "connect ECONNREFUSED" }));
  await assert.rejects(none.call(), /no thread got the go text:[\s\S]*not told: /);
  const left = await goWith(() => ARCHIVED);
  assert.match(await left.call(), /not told: 0061 coordinator \(co-a\)[\s\S]*\nNobody works there any more; a new agent goes on with it\.\n$/, "an archived thread is the normal end of an older agent, no failure");
  const co = await goWith((t) => (t === "co-a" ? ARCHIVED : null));
  const out = await co.call();
  assert.match(out, /not told: 0061 coordinator \(co-a\)/);
  assert.doesNotMatch(out, /coordinator was told instead/, "a coordinator that can't be reached has no fallback");
});

test("0156: an unreachable thread shows on the board as an FYI with ids and fixed words only; T3's own reason stays in the output", async () => {
  const secret = "Thread work-a failed at C:\\Users\\someone\\.t3 on host-box.tailnet.ts.net";
  const g = await goWith((t) => (t === "work-a" ? { status: 1, stderr: secret } : null));
  const out = await g.call();
  assert.match(out, /not told: 0061\/A worker \(work-a\): Thread work-a failed at C:\\Users\\someone/, "the raw reason is in the command output");
  const handle = /the board shows it as an FYI \(([a-z0-9-]+)\)/.exec(out)?.[1];
  assert.ok(handle !== undefined, `the output names the FYI: ${out}`);
  const fyi = loadRequests(g.root).filter((r: any) => r.kind === "look" && r.id === "0061");
  assert.equal(fyi.length, 1, "one FYI request was opened (it would be 0 had openRequest failed silently)");
  assert.equal(handleOf(fyi[0]), handle);
  const said = `${fyi[0].text}\n${fyi[0].context}`;
  assert.match(said, /0061\/A worker \(thread work-a\): its coordinator was told instead \(thread co-a\)[\s\S]*\*\*What to do:\*\* nothing/);
  assert.doesNotMatch(said, /Users|someone|tailnet|host-box|failed at/, "no path or host name from T3's reason reaches the public request");
});

/** Commands in a second process, with its own fake T3 (never the real one): the texts they sent. `body` uses `root`, `run` and `gh`. */
function elsewhere(root: string, body: string): { thread: string; input: string }[] {
  const home = mkdtempSync(join(scratch, "home-"));
  const out = join(home, "sends.json");
  const at = (path: string) => JSON.stringify(new URL(path, import.meta.url).href);
  const script = `
    const { releaseCommand } = await import(${at("../dist/commands/pauses.js")});
    const { backlogAny } = await import(${at("../dist/board/held-moves.js")});
    const { dropCommand } = await import(${at("../dist/commands/moves.js")});
    const { writeFileSync } = await import("node:fs");
    const root = ${JSON.stringify(root)};
    const sends = [];
    const run = async (_root, a, input) => {
      if (a[1] === "send") { sends.push({ thread: a[2], input: input ?? "" }); return { status: 0, stdout: "{}", stderr: "" }; }
      return a[1] === "list" ? { status: 0, stdout: "[]", stderr: "" } : { status: 1, stdout: "", stderr: "not here" };
    };
    const gh = () => ({ status: 0, stdout: "[]", stderr: "" });
    ${body}
    writeFileSync(${JSON.stringify(out)}, JSON.stringify(sends));
  `;
  // A file, not `-e --input-type=module`: a worker thread braid starts from source would inherit that flag and fail.
  writeFileSync(join(home, "elsewhere.mjs"), script);
  const r = spawnSync(process.execPath, [join(home, "elsewhere.mjs")], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home, BRAID_T3_DB: join(home, "none.sqlite") } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(readFileSync(out, "utf8"));
}

/** `braid release …` in a second process. */
const releaseElsewhere = (root: string, args: readonly string[]) => elsewhere(root, `await releaseCommand(root, ${JSON.stringify(args)}, { t3: run, gh });`);
/** `braid backlog 0061` of the held braid in a second process. */
const backlogElsewhere = (root: string) => elsewhere(root, `await backlogAny(root, ["0061"], { t3: run, gh });`);

/** Each thread told of a hold ends with a go text, and nothing is held. */
async function allGoOn(root: string, sends: readonly { thread: string; input: string }[]): Promise<void> {
  await primeHolds(root); // this process still has the tick's read
  assert.deepEqual([...holdsAt(root, [], Object.keys(STATUS), later(1)).keys()], [], "nothing is held");
  const last = new Map(sends.map((s) => [s.thread, s.input]));
  assert.ok(last.size > 0);
  for (const [thread, input] of last) {
    assert.match(input, /^Go from /, `${thread} ends with: ${input.slice(0, 60)}`);
  }
}

for (const how of ["release --all", "release 0061"] as const) {
  test(`1hjd: ${how} in another process during the board's sending pass leaves every released agent going`, async () => {
    const root = project();
    const t3 = snapshot("a");
    let release = false;
    const run = board([{ name: "a", root, t3: () => t3 }], {
      onSend: () => {
        if (release) {
          release = false;
          run.t3.sends.push(...releaseElsewhere(root, how === "release --all" ? ["--all"] : ["0061"]));
        }
      },
    });
    if (how === "release --all") {
      await press(root, t3, { all: true, words: "stop" });
    } else {
      holdBraid(root, "0061", { words: "stop", who: "user", waitsFor: null, thread: "", at: NOW });
    }
    release = true;
    await run.tick(later(0));
    await allGoOn(root, run.t3.sends);
    const told = run.t3.sends.length;
    await run.tick(later(1));
    assert.equal(run.t3.sends.length, told, "nothing more to say");
  });
}

test("1hjd: a release in another process while the board stops the threads: no thread stays stopped", async () => {
  const root = project();
  const t3 = snapshot("a");
  const stopped: string[] = [];
  let released: { thread: string; input: string }[] = [];
  const live = async () => ["co-a", "work-a", "rev-a"].map((threadId) => ({ threadId, parentThreadId: null }));
  const fake = fakeT3();
  const s = steerer({
    t3: fake.run,
    live,
    mcp: () => ({
      callTool: async (_name: string, args: any) => {
        if (stopped.length === 0) {
          released = releaseElsewhere(root, ["0061"]);
          fake.sends.push(...released);
        }
        stopped.push(args.threadId);
      },
    }),
    now: () => NOW,
    caches: join(scratch, "caches"),
    warn: () => undefined,
  });
  holdBraid(root, "0061", { words: "stop", who: "user", waitsFor: null, thread: "", at: NOW });
  s.observe({ name: "a", root, repo: "a", folder: () => root }, { braids: loadLiveBraids(root), github: GH, t3, board: await boardOf(root, t3), sig: { plans: [] } });
  await s.idle();
  assert.ok(stopped.length > 0);
  for (const thread of stopped) {
    const after = fake.sends.slice(released.length).filter((x) => x.thread === thread);
    assert.match(after.at(-1)?.input ?? "", /^Go from /, `${thread} was stopped and got its go after the release's own`);
  }
  assert.ok(!fake.sends.some((x) => x.input.startsWith("Hold from")), "no hold text after the release");
});

test("kkky(5): Go all during the sending pass tells a never started braid's coordinator to start nothing", async () => {
  const root = project();
  const base = snapshot("a");
  const t3 = { ...base, idleCoordinators: new Map([...base.idleCoordinators, ["0064", { id: "co4-a", link: null, provider: "claude", model: null }]]) };
  let release = false;
  const run = board([{ name: "a", root, t3: () => t3 }], {
    onSend: (thread) => {
      if (release && thread === "co4-a") {
        release = false;
        run.t3.sends.push(...releaseElsewhere(root, ["--all"]));
      }
    },
  });
  await press(root, t3, { all: true, words: "stop" });
  release = true;
  await run.tick(later(0));
  const last = run.t3.sends.filter((x) => x.thread === "co4-a").at(-1)?.input ?? "";
  assert.match(last, /never started: start none of its items until your PM's or the user's Start\. Go on with any planning you were doing; otherwise end your turn/);
  assert.doesNotMatch(run.t3.sends.filter((x) => x.thread === "co4-a").map((x) => x.input).join("\n"), /Go on where you left off/);
});

/** One refresh of a signed-in board over `root`; `onSend` and `onStop` run as each send or stop goes. The sends, in order. */
async function signedPass(root: string, t3: any, o: { onSend?: (sends: { thread: string; input: string }[]) => void; onStop?: (sends: { thread: string; input: string }[]) => void; prime?: (root: string) => Promise<void> } = {}) {
  const stopped: string[] = [];
  const fake = fakeT3({ onSend: () => o.onSend?.(fake.sends) });
  const s = steerer({
    t3: fake.run,
    live: async () => ["co-a", "work-a", "rev-a"].map((threadId) => ({ threadId, parentThreadId: null })),
    mcp: () => ({
      callTool: async (_name: string, args: any) => {
        o.onStop?.(fake.sends);
        stopped.push(args.threadId);
      },
    }),
    ...(o.prime === undefined ? {} : { prime: o.prime }),
    now: () => NOW,
    caches: join(scratch, "caches"),
    warn: () => undefined,
  });
  s.observe({ name: "a", root, repo: "a", folder: () => root }, { braids: loadLiveBraids(root), github: GH, t3, board: await boardOf(root, t3), sig: { plans: [] } });
  await s.idle();
  return { sends: fake.sends, stopped };
}

const once = <A extends unknown[]>(f: (...a: A) => void): ((...a: A) => void) => {
  let done = false;
  return (...a) => {
    if (!done) {
      done = true;
      f(...a);
    }
  };
};
const held61 = () => {
  const root = project();
  holdBraid(root, "0061", { words: "stop", who: "user", waitsFor: null, thread: "", at: NOW });
  return root;
};

for (const when of ["sends", "stops"] as const) {
  test(`backlog of a held braid in another process during the ${when}: no go follows "Don't resume its work"`, async () => {
    const root = held61();
    const move = once((sends: { thread: string; input: string }[]) => void sends.push(...backlogElsewhere(root)));
    const { sends, stopped } = await signedPass(root, snapshot("a"), when === "sends" ? { onSend: move } : { onStop: move });
    assert.ok(stopped.length > 0);
    assert.ok(!sends.some((x) => x.input.startsWith("Go from ")), sends.map((x) => `${x.thread}: ${x.input.slice(0, 40)}`).join("\n"));
    for (const thread of new Set(sends.map((x) => x.thread))) {
      assert.match(sends.filter((x) => x.thread === thread).at(-1)?.input ?? "", /^Backlog/, thread);
    }
  });
}

test("a braid dropped and released in another process during the sends gets no late go from the board", async () => {
  const root = held61();
  let own = 0;
  const drop = once((sends: { thread: string; input: string }[]) => {
    const theirs = elsewhere(root, `await dropCommand(root, ["0061", "--why", "gone", "--force"], { gh, t3: run }); await releaseCommand(root, ["0061"], { t3: run, gh });`);
    own = theirs.length;
    sends.push(...theirs);
  });
  const { sends } = await signedPass(root, snapshot("a"), { onSend: drop });
  // The release's own texts, then at most the one hold text that was being sent.
  assert.deepEqual(sends.slice(own).filter((x) => !x.input.startsWith("Hold from ")), []);
});

test("a failed read of the holds right after a release in another process is read again, so the go still follows", async () => {
  const root = held61();
  const { primeHolds: real } = await load("../dist/braids/holdrecord.js");
  let fail = false;
  const ref = join(root, ".git", "refs", "heads", "braid-records");
  const prime = async (r: string): Promise<void> => {
    if (!fail) {
      return real(r);
    }
    fail = false;
    const was = readFileSync(ref, "utf8");
    writeFileSync(ref, `${"1".repeat(40)}\n`);
    try {
      await real(r);
    } finally {
      writeFileSync(ref, was);
    }
  };
  const release = once((sends: { thread: string; input: string }[]) => {
    sends.push(...releaseElsewhere(root, ["0061"]));
    fail = true;
  });
  const { sends } = await signedPass(root, snapshot("a"), { onSend: release, prime });
  await allGoOn(root, sends);
});

for (const when of ["sends", "stops"] as const) {
  test(`a new hold placed during the ${when} gets no go`, async () => {
    const root = held61();
    const again = once(() => {
      goBraid(root, "0061");
      holdBraid(root, "0061", { words: "again", who: "user", waitsFor: null, thread: "", at: later(1) });
    });
    const { sends } = await signedPass(root, snapshot("a"), when === "sends" ? { onSend: again } : { onStop: again });
    assert.ok(!sends.some((x) => x.input.startsWith("Go from ")));
  });
}

test("a braid started only on the record gets a go on, not \"never started\", when released during the sends", async () => {
  const root = project();
  const base = snapshot("a");
  const t3 = { ...base, idleCoordinators: new Map([...base.idleCoordinators, ["0064", { id: "co4-a", link: null, provider: "claude", model: null }]]) };
  const { recordEvent } = await load("../dist/braids/lifecycle.js");
  recordEvent(root, "0064", { kind: "started", at: iso(-10), thread: null, branch: "braid/0064-a" });
  let release = false;
  const run = board([{ name: "a", root, t3: () => t3 }], {
    onSend: (thread) => {
      if (release && thread === "co4-a") {
        release = false;
        run.t3.sends.push(...releaseElsewhere(root, ["--all"]));
      }
    },
  });
  await press(root, t3, { all: true, words: "stop" });
  release = true;
  await run.tick(later(0));
  const mine = run.t3.sends.filter((x) => x.thread === "co4-a").map((x) => x.input);
  assert.doesNotMatch(mine.join("\n"), /never started/);
  assert.match(mine.at(-1) ?? "", /Go on where you left off/);
});

for (const started of [true, false]) {
  const then = started ? "a strand started only on the record: the go" : "no strand started: \"never started\"";
  test(`a braid with a strand, ${then} is its coordinator's last word after a release during the sends`, async () => {
    const root = project();
    mkdirSync(join(root, "braids/0064-a/A-s"), { recursive: true });
    writeFileSync(join(root, "braids/0064-a/A-s/brief.md"), brief("0064/A", "To Do"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "strand");
    if (started) {
      const { recordEvent } = await load("../dist/braids/lifecycle.js");
      recordEvent(root, "0064/A", { kind: "started", at: iso(-10), thread: null, branch: "braid/0064/A-s" });
    }
    const base = snapshot("a");
    const t3 = { ...base, idleCoordinators: new Map([...base.idleCoordinators, ["0064", { id: "co4-a", link: null, provider: "claude", model: null }]]) };
    let release = false;
    const run = board([{ name: "a", root, t3: () => t3 }], {
      onSend: (thread) => {
        if (release && thread === "co4-a") {
          release = false;
          run.t3.sends.push(...releaseElsewhere(root, ["--all"]));
        }
      },
    });
    await press(root, t3, { all: true, words: "stop" });
    release = true;
    await run.tick(later(0));
    const last = run.t3.sends.filter((x) => x.thread === "co4-a").at(-1)?.input ?? "";
    assert.match(last, started ? /^Go from .*Go on where you left off/s : /^Go from .*never started/s);
  });
}
