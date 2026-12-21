// 0086/E: Hold and Go from the board. A hold is recorded through 0086/C's functions; the acting board tells every thread of the
// braid on every provider, its coordinator even when idle, and its PM through one delivery seam, and counts the `Held:` replies;
// the card says who answered, who still works and who couldn't be told. Go clears only that hold (a limit pause kept under it goes
// back) and sends go texts to those told, the coordinator and the PM. No test reaches a real T3: the `t3` command line is faked.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { steerer }: any = await load("../dist/board/steerer.js");
const { loadPauses, setPause }: any = await load("../dist/braids/pauses.js");
const { holdBraid, goBraid, holdsAt, holdAll }: any = await load("../dist/braids/holds.js");
const { holdTargets, holdText, pmHoldText, goText, pmGoText }: any = await load("../dist/board/steer.js");
const { holdingOf, holdingSum, holdOnCard, pauseView }: any = await load("../dist/board/pause.js");
const { holdAction, goAction, limitReaches }: any = await load("../dist/board/holding.js");
const { readPlans }: any = await load("../dist/board/plans.js");
const { holdProgramme }: any = await load("../dist/board/switch.js");
const { resumeHoldCommand, releaseCommand }: any = await load("../dist/commands/pauses.js");
const { tagHold }: any = await load("./support/tagged-holds.ts");

const scratch = mkdtempSync(join(tmpdir(), "braid-hold-go-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const MIN = 60_000;
const NOW = new Date("2026-11-30T12:00:00.000Z");
const later = (min: number) => new Date(NOW.getTime() + min * MIN);
const iso = (min: number) => later(min).toISOString();

const CO = "co-61";
const WORK = "work-61";
const REV = "rev-61";
const PM = "pm-1";
const CO2 = "co-62";

function git(cwd: string, ...args: string[]): void {
  const r = spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
}
const brief = (id: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: In Progress\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const planText = (extra: string[] = []) =>
  ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, ...(extra.some((l) => l.startsWith("state:")) ? [] : ["state: running"]), ...extra, "rows:", "  - P1 | 0061 | One | running", "  - P2 | 0062 | Two | running", "  - P3 | - | Later | planned", "---", ""].join("\n");

/** A repository with braids 0061 and 0062, and programme p's plan (both braids) on its branch pm/p. */
function project(plan = planText()): string {
  const root = mkdtempSync(join(scratch, "p-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(root, "init", "-q", "-b", "main");
  put("BRAID.md", "---\nmain: main\n---\n");
  put("braids/0061-a/brief.md", brief("0061"));
  put("braids/0062-b/brief.md", brief("0062"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "x");
  git(root, "switch", "-q", "-c", "pm/p");
  put("pm/p.md", plan);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  return root;
}

/** T3 as the board reads it: 0061's coordinator on claude, its worker on codex and its reviewer on cursor; 0062's coordinator idle. */
function snapshot() {
  return {
    status: { state: "ok" },
    coordinators: new Map([["0061", { id: CO, link: "https://t3/co-61", provider: "claude", model: null }]]),
    idleCoordinators: new Map([["0062", { id: CO2, link: "https://t3/co-62", provider: "claude", model: null }]]),
    threads: new Map([["0061/A", [{ id: WORK, role: "worker", pending: 0, link: "https://t3/work-61", provider: "codex" }, { id: REV, role: "reviewer", pending: 0, link: null, provider: "cursor" }]]]),
    idle: new Map(),
    states: new Map(),
    links: new Map([[PM, "https://t3/pm-1"]]),
  };
}

const braids = () =>
  ["0061", "0062"].map((n) => ({ number: n, folder: `braids/${n}-x`, brief: { id: n, title: `T ${n}`, status: "In Progress", labels: [], dependencies: [], body: "" }, strands: [], source: null, logs: [], hasReport: false }));
const programmes = (pm = true) => (pm ? [{ slug: "p", thread: PM, link: "https://t3/pm-1", section: "working", braids: ["0061", "0062"] }] : []);

function good(pm = true, down = false) {
  // T3 down (0086/E review): the board's read is still good, with T3 unavailable and no threads.
  const t3 = down ? { status: { state: "unavailable", reason: "T3 is not running" }, threads: new Map() } : snapshot();
  return { braids: braids(), t3, board: { braids: [], limits: null, programmes: programmes(pm) }, sig: {} as object };
}

/** A fake `t3` command line: `show` answers `shown(thread)`; sends to `fail` threads fail; `onSend` runs before each send goes. */
function fakeT3(o: { shown?: (thread: string) => unknown; fail?: Set<string>; onSend?: (thread: string) => Promise<void> } = {}) {
  const sends: { thread: string; input: string }[] = [];
  const shows: string[] = [];
  const run = async (_root: string, args: string[], input?: string) => {
    if (args[1] === "show") {
      shows.push(args[2] ?? "");
      return { status: 0, stdout: JSON.stringify(o.shown?.(args[2] ?? "") ?? { thread: { status: "running" }, messages: [] }), stderr: "" };
    }
    if (args[1] === "send") {
      await o.onSend?.(args[2] ?? "");
      if (o.fail?.has(args[2] ?? "") === true) {
        return { status: 1, stdout: "", stderr: "unknown thread" };
      }
      sends.push({ thread: args[2] ?? "", input: input ?? "" });
      return { status: 0, stdout: "{}", stderr: "" };
    }
    return { status: 1, stdout: "", stderr: "unexpected" };
  };
  return { run, sends, shows };
}

function setup(o: { shown?: (thread: string) => unknown; fail?: Set<string>; pm?: boolean; onSend?: (thread: string) => Promise<void> } = {}) {
  const root = project();
  const t3 = fakeT3(o);
  const clock = { now: NOW };
  const s = steerer({ t3: t3.run, now: () => clock.now, caches: join(root, "caches"), warn: () => {} });
  const tick = async (at: Date = clock.now, down = false) => {
    clock.now = at;
    s.observe({ name: "p", root, repo: "repo", folder: () => root }, { ...good(o.pm ?? true, down), sig: { plans: await readPlans(root) } });
    await s.idle();
  };
  const record = (braid = "0061") => loadPauses(root).pauses.find((p: any) => p.braid === braid);
  return { root, t3, tick, record };
}

const noGh = () => ({ status: 1, stdout: "", stderr: "offline" });
/** Every hold of the repository now, as [braid, held with its programme]. */
const heldNow = async (root: string): Promise<any[]> => [...holdsAt(root, await readPlans(root), [], later(60))].map(([n, p]: any) => [n, p.via === "programme"]).sort();

const ANSWERED = (item: string) => ({ thread: { status: "completed" }, messages: [{ role: "user", text: "Hold from the user: braid 0061 is held" }, { role: "assistant", text: `Committed.\n\nHeld: ${item} 1a2b3c4` }] });
const board = (_root: string) => async () => ({ braids: [{ id: "0061", lane: "In Progress", status: "In Progress" }, { id: "0062", lane: "In Progress", status: "In Progress" }], programmes: programmes() });

test("the targets of a braid's hold: every provider, the coordinator even when idle, nothing archived", () => {
  const t3 = snapshot();
  assert.deepEqual(holdTargets("0061", t3, "f").map((t: any) => [t.thread, t.kind, t.item]), [[CO, "coordinator", "0061"], [WORK, "worker", "0061/A"], [REV, "reviewer", "0061/A"]], "claude, codex and cursor alike");
  assert.deepEqual(holdTargets("0062", t3, "f").map((t: any) => [t.thread, t.kind, t.link]), [[CO2, "coordinator", "https://t3/co-62"]], "nothing works: the idle coordinator still");
  const archived = { ...t3, states: new Map([[CO2, "archived"], [REV, "archived"]]) };
  assert.deepEqual(holdTargets("0062", archived, "f"), []);
  assert.deepEqual(holdTargets("0061", archived, "f").map((t: any) => t.thread), [CO, WORK]);
});

test("the hold and go texts", () => {
  const h = { who: "user", words: "Freeze for the restart", waitsFor: "the T3 restart" };
  assert.equal(
    holdText({ kind: "worker", item: "0061/A" }, "0061", h),
    "Hold from the user: braid 0061 is held (“Freeze for the restart”; waits for the T3 restart). Stop at a clean point: finish or undo the current step, commit and push, log a checkpoint, start nothing new, and end the turn with the line `Held: 0061/A <head>` (your head commit) as the last line of your message. Until Go, note any wake and end the turn.",
  );
  assert.match(holdText({ kind: "coordinator", item: "0061" }, "0061", { ...h, who: "pm", waitsFor: null }, true), /^Hold from the PM: braid 0061 is held \(“Freeze for the restart”\)\. The board stopped your running turn and tasks: don't restart them until Go\. .*Start, launch and merge nothing.*`Held: 0061`/);
  assert.match(pmHoldText(["0061", "0062"], "p", h), /^Hold from the user: programme p and braids 0061, 0062 are held .*start no planned row until Go.*No reply is needed\.$/);
  assert.match(pmHoldText(["0061"], null, h), /^Hold from the user: braid 0061 is held /);
  assert.equal(goText({ kind: "worker", item: "0061/A" }, "0061", "user"), "Go from the user: braid 0061's hold is released. Continue 0061/A from your checkpoint.");
  assert.equal(goText({ kind: "coordinator", item: "0061" }, "0061", "user"), "Go from the user: braid 0061's hold is released. Go on where you left off.");
  assert.equal(goText({ kind: "worker", item: "0061/A" }, "0061", "user", "claude"), "Go from the user: braid 0061's hold is released. It stays paused for claude until its resume message; start nothing yet.");
  assert.match(pmGoText(["0061"], null, "user"), /^Go from the user: braid 0061 is released from the hold; .*No reply is needed\.$/);
});

test("Hold from the board: recorded as the user's, every thread and the PM told once through the seam, a Held: reply counted, who still works listed", async () => {
  let answered = new Set<string>();
  const x = setup({ shown: (t) => (answered.has(t) ? ANSWERED(t === WORK ? "0061/A" : "0061") : { thread: { status: "running" }, messages: [] }) });
  const out = await holdAction(x.root, () => NOW)({ braid: "0061", words: "Freeze for the restart", waitsFor: "the T3 restart" }, board(x.root));
  assert.deepEqual(out.braids, ["0061"]);
  let r = x.record();
  assert.deepEqual([r.reason, r.who, r.by, r.thread, r.waitsFor, r.replies], ["hold", "user", "coordinator", "", "the T3 restart", undefined]);
  assert.equal(holdingOf(r).sent, null, "not sent yet: the card says so");
  await x.tick();
  assert.deepEqual(x.t3.sends.map((s) => s.thread), [CO, WORK, REV, PM], "each thread once, then the PM");
  assert.ok(x.t3.sends.slice(0, 3).every((s) => s.input.startsWith("Hold from the user: braid 0061 is held")));
  assert.match(x.t3.sends[3]?.input ?? "", /^Hold from the user: braid 0061 is held .*No reply is needed\.$/);
  r = x.record();
  assert.deepEqual([r.replies.outcome, r.replies.total, r.targets.map((t: any) => t.kind)], ["pausing", 3, ["coordinator", "worker", "reviewer", "pm"]]);
  answered = new Set([WORK]);
  await x.tick(later(1));
  r = x.record();
  assert.deepEqual(r.replies.got, [WORK], "the worker's Held: line counted");
  const h = holdingOf(r);
  assert.deepEqual([h.answered, h.total, h.counting, h.pm, h.untold], [1, 3, true, true, []]);
  assert.deepEqual(h.still.map((t: any) => [t.item, t.kind, t.link]), [["0061", "coordinator", "https://t3/co-61"], ["0061/A", "reviewer", null]], "still working, with links");
  assert.equal(pauseView(r, later(1)).hold.holding.answered, 1, "the card's view carries it");
  // A thread that never answers stays listed as still working when the count ends.
  await x.tick(later(11));
  r = x.record();
  assert.equal(r.replies.outcome, "partial");
  assert.deepEqual(holdingOf(r).still.map((t: any) => t.thread), [CO, REV]);
  assert.equal(x.t3.sends.length, 4, "nothing sent twice");
});

test("a send that fails, or T3 down: the hold is still recorded and the card says who wasn't told", async () => {
  const x = setup({ fail: new Set([WORK, PM]) });
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  const r = x.record();
  assert.equal(r.reason, "hold", "still recorded");
  const h = holdingOf(r);
  assert.deepEqual(h.untold.map((t: any) => [t.item, t.kind]), [["0061/A", "worker"], ["0061", "pm"]]);
  assert.deepEqual(h.still.map((t: any) => t.thread), [CO, REV]);
  assert.equal(h.pm, false);

  const down = setup({ fail: new Set([CO, WORK, REV, PM]) });
  await holdAction(down.root, () => NOW)({ braid: "0061", words: "freeze" }, board(down.root));
  await down.tick();
  const d = down.record();
  assert.deepEqual([d.reason, d.replies.outcome, d.replies.reason], ["hold", "failed", "every send failed"]);
  assert.equal(holdingOf(d).untold.length, 4);
});

test("Go clears only that hold and sends the go texts to those told, the coordinator and the PM", async () => {
  const x = setup({ fail: new Set([REV]) });
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await holdAction(x.root, () => NOW)({ braid: "0062", words: "other" }, board(x.root));
  await x.tick();
  x.t3.sends.length = 0;
  const out = await goAction(x.root, x.t3.run, () => snapshot(), () => later(2))({ braid: "0061" }, board(x.root));
  assert.equal(x.record("0061"), undefined, "0061's hold is cleared");
  assert.equal(x.record("0062").reason, "hold", "0062's hold stays");
  assert.deepEqual(x.t3.sends.map((s) => s.thread), [CO, WORK, PM], "the reviewer was never told, so it gets no go text");
  assert.equal(x.t3.sends[1]?.input, "Go from the user: braid 0061's hold is released. Continue 0061/A from your checkpoint.");
  assert.deepEqual([out.told.length, out.failed, out.braids], [3, [], ["0061"]]);
  await assert.rejects(goAction(x.root, x.t3.run, () => snapshot(), () => later(3))({ braid: "0061" }, board(x.root)), /Go: 0061 is not held/);
});

test("Go while the holding count runs: the count stops, the record is cleared, go texts to those already told", async () => {
  const x = setup();
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  assert.equal(x.record().replies.outcome, "pausing");
  x.t3.sends.length = 0;
  const out = await goAction(x.root, x.t3.run, () => snapshot(), () => later(1))({ braid: "0061" }, board(x.root));
  assert.deepEqual(out.told.map((t: any) => t.thread), [CO, WORK, REV, PM]);
  assert.equal(x.record(), undefined);
  const shows = x.t3.shows.length;
  await x.tick(later(2));
  assert.equal(x.t3.shows.length, shows, "nothing left to count");
});

test("a go text that fails is in the reply, never hidden", async () => {
  const x = setup({ fail: new Set([WORK]) });
  holdBraid(x.root, "0061", { words: "freeze", who: "user", waitsFor: null, thread: "", at: NOW });
  setPause(x.root, { ...x.record(), targets: [{ thread: CO, kind: "coordinator", item: "0061" }, { thread: WORK, kind: "worker", item: "0061/A" }], replies: { sent: iso(0), outcome: "paused", answered: 2, total: 2, got: [CO, WORK], failed: [], noAnswer: [], reason: null } });
  const out = await goAction(x.root, x.t3.run, () => snapshot(), () => later(1))({ braid: "0061" }, board(x.root));
  assert.deepEqual(out.failed.map((f: any) => [f.thread, f.reason]), [[WORK, "unknown thread"]]);
  assert.equal(x.record(), undefined, "released all the same");
});

test("a hold over a limit pause keeps it under the hold; Go clears the hold only and the limit pause stays (braid resume too)", async () => {
  const limit = { braid: "0061", reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 98, resetsAt: iso(50), resumeAt: iso(55), task: null, thread: "", by: "board", at: NOW.toISOString(), targets: [{ thread: WORK, kind: "worker", item: "0061/A" }], replies: { sent: NOW.toISOString(), outcome: "paused", answered: 1, total: 1, got: [WORK], failed: [], noAnswer: [], reason: null } };
  const x = setup();
  setPause(x.root, limit);
  await holdAction(x.root, () => later(1))({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick(later(1));
  x.t3.sends.length = 0;
  let r = x.record();
  assert.deepEqual([r.reason, r.limit?.reason, r.limit?.provider, r.limit?.resumeAt], ["hold", "limit", "claude", limit.resumeAt]);
  assert.equal(holdingOf(r).limit, "claude");
  const raw = JSON.parse(readFileSync(join(x.root, ".braid", "pauses.json"), "utf8"));
  assert.equal(raw.length, 1, "one record per braid, as an older braid reads it");
  const out = await goAction(x.root, x.t3.run, () => snapshot(), () => later(2))({ braid: "0061" }, board(x.root));
  r = x.record();
  assert.deepEqual([r.reason, r.provider, r.resumeAt, r.by], ["limit", "claude", limit.resumeAt, "board"], "the limit pause is back, as it was");
  assert.deepEqual(out.limits, ["claude"]);
  // Only the thread the limit's own resume reaches waits for it; the coordinator (claude, not in the limit's targets) and the cursor
  // reviewer go on, or they would wait for a resume message that never comes (review of 0086/E).
  const textOf = (thread: string) => x.t3.sends.find((s) => s.thread === thread)?.input ?? "";
  assert.match(textOf(WORK), /stays paused for claude until its resume message/);
  assert.equal(textOf(CO), "Go from the user: braid 0061's hold is released. It is back in the queue of pm/p at place 1. Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.");
  assert.equal(textOf(REV), "Go from the user: braid 0061's hold is released. Continue 0061/A from your checkpoint.");
  assert.match(textOf(PM), /0061 stays paused for claude until its resume\./);
  assert.deepEqual([...limitReaches({ ...limit, by: "coordinator", thread: "co-x", targets: undefined })], ["co-x"], "a braid pause --provider record: its pausing thread");

  // braid resume lifts the hold the same way.
  const y = setup();
  setPause(y.root, limit);
  holdBraid(y.root, "0061", { words: "freeze", who: "user", waitsFor: null, thread: "", at: later(1) });
  await resumeHoldCommand(y.root, ["0061"], { t3: y.t3.run, gh: noGh, now: later(2) });
  assert.equal(y.record().reason, "limit");
  assert.equal(goBraid(y.root, "0061"), null, "a limit pause is no hold");
});

test("a programme's Hold is one switch over its open braids and tells the PM once; its Go releases them (0180)", async () => {
  const x = setup();
  const out = await holdAction(x.root, () => NOW, noGh)({ programme: "p", words: "Wait for the pricing call" }, board(x.root));
  assert.deepEqual(out.braids, ["0061", "0062"]);
  assert.deepEqual(loadPauses(x.root).pauses, [], "no record on a braid");
  assert.deepEqual(await heldNow(x.root), [["0061", true], ["0062", true]]);
  await x.tick();
  const pm = x.t3.sends.filter((s) => s.thread === PM);
  assert.equal(pm.length, 1, "one text for the PM");
  assert.match(pm[0]?.input ?? "", /^Hold from the user: programme p and braids 0061, 0062 are held \(“Wait for the pricing call”\)\./);
  assert.deepEqual(x.t3.sends.filter((s) => s.thread !== PM).map((s) => s.thread), [CO, WORK, REV, CO2], "0062's idle coordinator is told too");
  await x.tick(later(0.5));
  assert.equal(x.t3.sends.length, 5, "nobody is told twice");
  await assert.rejects(holdAction(x.root, () => NOW, noGh)({ programme: "p", words: "again" }, board(x.root)), /already held/);
  x.t3.sends.length = 0;
  const go = await goAction(x.root, x.t3.run, () => snapshot(), () => later(1), noGh)({ programme: "p" }, board(x.root));
  assert.deepEqual(go.braids, ["0061", "0062"]);
  assert.deepEqual(await heldNow(x.root), []);
  assert.deepEqual(x.t3.sends.filter((s) => s.thread !== PM).map((s) => s.thread).sort(), [CO, WORK, REV, CO2].sort(), "every thread told of the hold is told to go on");
  assert.equal(x.t3.sends.filter((s) => s.thread === PM).length, 1);
  assert.match(x.t3.sends.find((s) => s.thread === PM)?.input ?? "", /^Go from the user: programme p and braids 0061, 0062 are released/);
});

test("a programme's Go releases a hold its PM wrote in the plan by hand; a braid's plain Go under it asks which is meant (0180)", async () => {
  const root = project(planText(["state: held", "hold: 2026-11-30T11:00:00Z wait for the account"]));
  const t3 = fakeT3();
  assert.deepEqual(await heldNow(root), [["0061", true], ["0062", true]], "the plan's hold reads");
  await assert.rejects(goAction(root, t3.run, () => snapshot(), () => NOW, noGh)({ braid: "0061" }, board(root)), /0061 .*pm\/p.*0061/s);
  assert.deepEqual([(await heldNow(root)).length, t3.sends], [2, []], "nothing changed, nobody told");
  await goAction(root, t3.run, () => snapshot(), () => NOW, noGh)({ programme: "p" }, board(root));
  assert.deepEqual(await heldNow(root), [], "released");
  assert.ok(t3.sends.some((s) => s.thread === PM), "the PM is told");
});

test("a braid held with its programme: `only` lets this braid run while the programme stays held (0180)", async () => {
  const x = setup();
  await holdAction(x.root, () => NOW, noGh)({ programme: "p", words: "freeze" }, board(x.root));
  await x.tick();
  x.t3.sends.length = 0;
  const go = goAction(x.root, x.t3.run, () => snapshot(), () => later(1), noGh);
  const out = await go({ braid: "0061", only: true }, board(x.root));
  assert.deepEqual([out.braids, out.line], [["0061"], undefined], "it runs: no place in the line");
  assert.deepEqual(await heldNow(x.root), [["0062", true]]);
  assert.deepEqual(x.t3.sends.filter((s) => s.thread !== PM).map((s) => s.thread).sort(), [CO, WORK, REV].sort(), "its threads go on, 0062's doesn't");
  assert.doesNotMatch(x.t3.sends.find((s) => s.thread === CO)?.input ?? "", /back in the queue/);
  await assert.rejects(go({ braid: "0061" }, board(x.root)), /0061 is not held/);
});

test("Hold refuses what it can't hold, with the reason", async () => {
  const x = setup();
  const hold = holdAction(x.root, () => NOW);
  await assert.rejects(hold({ braid: "0061", words: "  " }, board(x.root)), /give a reason/);
  await assert.rejects(hold({ words: "x" }, board(x.root)), /hold needs \{ braid \}/);
  await assert.rejects(hold({ braid: "0099", words: "x" }, board(x.root)), /no braid 0099/);
  await hold({ braid: "0061", words: "x" }, board(x.root));
  await assert.rejects(hold({ braid: "0061", words: "y" }, board(x.root)), /0061 is already held by you/);
  await assert.rejects(goAction(x.root, x.t3.run, () => snapshot(), () => NOW)({ braid: "0062" }, board(x.root)), /0062 is not held/);
});

test("Hold on a card: braids with a thread in Needs You, To Review and Working, or paused for a limit; never held, To Do or Done", () => {
  const limit = { record: {} };
  const held = { record: {}, hold: {} };
  const rows: [string, unknown, boolean, boolean][] = [
    ["Waiting", null, true, true],
    ["Waiting", null, true, true],
    ["In Progress", null, true, true],
    ["In Progress", null, false, false],
    ["Held", limit, true, true],
    ["Held", held, true, false],
    ["Waiting", held, true, false],
    ["To Do", null, true, false],
    ["Done", null, true, false],
  ];
  for (const [lane, pause, threaded, want] of rows) {
    assert.equal(holdOnCard(pause, lane, threaded), want, `${lane} ${pause === null ? "none" : pause === held ? "hold" : "limit"} ${threaded}`);
  }
  assert.equal(holdingSum([]), null);
});

test("the seam is the only sender of hold, go, pause and limit-resume texts: every `thread send` in src/ is named", () => {
  // Every caller of `t3 thread send` in the product code. Only deliver.ts sends a hold, go, pause or limit-resume text; the others
  // send other messages (a merge asked from the board, a request's wake, a reminder, a nudge). A new sender fails here until named.
  const allowed: Record<string, string> = {
    "board/deliver.ts": "the seam itself",
    "commands/board.ts": "Merge on request: the merge message to a coordinator",
    "board/wake.ts": "a request's wake",
    "board/remind.ts": "a reminder",
    "board/nudge.ts": "a nudge",
    "board/queuewake.ts": "the queue wake: the PM hears a braid queued while a slot is free (0162/H)",
    "board/autonomywake.ts": "the autonomy message: the PM hears a change of its programme's autonomy and a passed until-time (0173/B)",
    "board/notices.ts": "the notice gate: its combined send of the notices it queued",
    "board/valve.ts": "the size valve's ask and fresh start",
    "board/t3-requests.ts": "the PM's FYI of a thread waiting on the user in T3 (0086/K)",
  };
  const root = fileURLToPath(new URL("../src/", import.meta.url));
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = dir === "" ? e.name : `${dir}/${e.name}`;
      if (e.isDirectory()) {
        walk(rel);
      } else if (/\.tsx?$/.test(e.name) && /"thread",\s*"send"/.test(readFileSync(join(root, rel), "utf8"))) {
        found.push(rel);
      }
    }
  };
  walk("");
  assert.deepEqual(found.sort(), Object.keys(allowed).sort());
  const src = (f: string) => readFileSync(join(root, f), "utf8");
  for (const f of ["board/steerer.ts", "board/holding.ts", "board/resume.ts"]) {
    assert.match(src(f), /await deliver\(/, `${f} sends through deliver`);
  }
});

test("T3 down at the board's refresh: the hold stays unacted and says so, and goes out at the first refresh that reads T3", async () => {
  const x = setup({ pm: false });
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick(NOW, true);
  assert.equal(x.t3.sends.length, 0);
  assert.equal(x.record().replies, undefined, "not marked as handled");
  assert.equal(holdingOf(x.record()).sent, null, "the card says no thread is told yet");
  await x.tick(later(1));
  assert.deepEqual(x.t3.sends.map((s) => s.thread), [CO, WORK, REV]);
  assert.equal(x.record().replies.outcome, "pausing");
});

test("a send that failed is tried again at each refresh while the hold lasts; a thread reached late is counted", async () => {
  const fail = new Set([WORK, CO, REV, PM]);
  const x = setup({ fail });
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  assert.deepEqual([x.record().replies.outcome, holdingOf(x.record()).untold.length], ["failed", 4]);
  await x.tick(later(1));
  assert.equal(x.t3.sends.length, 0, "still failing");
  fail.clear();
  await x.tick(later(2));
  assert.deepEqual(x.t3.sends.map((s) => s.thread).sort(), [CO, PM, REV, WORK].sort(), "each told once it can be");
  const r = x.record();
  assert.deepEqual([r.replies.failed, r.replies.outcome, r.replies.sent], [[], "pausing", iso(2)], "the count opens again from the late send");
  assert.match(x.t3.sends.find((s) => s.thread === PM)?.input ?? "", /^Hold from the user: braid 0061 is held/);
  await x.tick(later(3));
  assert.equal(x.t3.sends.length, 4, "nothing sent twice");
});

test("Go while the hold texts are still going out: no hold text after the Go, the PM's neither", async () => {
  let fired = false;
  const box: { x?: ReturnType<typeof setup> } = {};
  box.x = setup({
    onSend: async (thread) => {
      const x = box.x;
      if (!fired && thread === CO && x !== undefined) {
        fired = true;
        await goAction(x.root, x.t3.run, () => snapshot(), () => later(0.1))({ braid: "0061" }, board(x.root));
      }
    },
  });
  const x = box.x;
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  assert.equal(x.record(), undefined);
  // Go came while the coordinator's hold text was on its way (that one send can't be called back); no other hold text went after it.
  const holds = x.t3.sends.filter((s) => s.input.startsWith("Hold")).map((s) => s.thread);
  assert.deepEqual(holds, [CO], "the worker, the reviewer and the PM get no hold text after the Go");
  // A go text to each target (one not told yet only hears it's free); the coordinator, whose hold was on its way, gets one more once
  // that send returns, so its last text is the go text.
  assert.deepEqual(x.t3.sends.filter((s) => s.input.startsWith("Go")).map((s) => s.thread), [CO, WORK, REV, PM, CO]);
  assert.equal(x.t3.sends.filter((s) => s.thread === CO).at(-1)?.input.slice(0, 2), "Go");
});

test("two Holds at once: the second is refused under the lock, the first reason stays; the same hold again keeps what the board sent", async () => {
  const x = setup();
  const slow = async () => {
    await new Promise((r) => setTimeout(r, 30));
    return board(x.root)();
  };
  const out = await Promise.allSettled([holdAction(x.root, () => NOW)({ braid: "0061", words: "first" }, slow), holdAction(x.root, () => NOW)({ braid: "0061", words: "second" }, slow)]);
  assert.deepEqual(out.map((o) => o.status).sort(), ["fulfilled", "rejected"]);
  assert.match(String((out.find((o) => o.status === "rejected") as PromiseRejectedResult).reason), /already held by you/);
  // Whichever reached the lock first wins (on Windows it can be the second call); the refused one changed nothing.
  assert.equal(x.record().words, out[0]?.status === "fulfilled" ? "first" : "second");

  const y = setup();
  const h = { words: "freeze", who: "pm", waitsFor: null, thread: "pm-thread", at: NOW };
  holdBraid(y.root, "0061", h);
  await y.tick();
  const sent = y.t3.sends.length;
  assert.equal(holdBraid(y.root, "0061", { ...h, at: later(1) }).done, "unchanged");
  await y.tick(later(1));
  assert.equal(y.t3.sends.length, sent, "nothing sent twice");
  assert.equal(y.record().replies.sent, NOW.toISOString());
});

test("Go during a retry: a thread whose retry is going out counts as told and gets its go text", async () => {
  const fail = new Set([WORK, REV]);
  let fired = false;
  const box: { x?: ReturnType<typeof setup> } = {};
  box.x = setup({
    fail,
    onSend: async (thread) => {
      const x = box.x;
      // The second refresh retries the worker, then the reviewer; Go is pressed while the reviewer's retry runs.
      if (!fired && thread === REV && fail.size === 0 && x !== undefined) {
        fired = true;
        await goAction(x.root, x.t3.run, () => snapshot(), () => later(1.5))({ braid: "0061" }, board(x.root));
      }
    },
  });
  const x = box.x;
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  assert.deepEqual(x.record().replies.failed, [WORK, REV]);
  fail.clear();
  await x.tick(later(1));
  assert.ok(fired);
  assert.equal(x.record(), undefined);
  const gos = x.t3.sends.filter((s) => s.input.startsWith("Go")).map((s) => s.thread);
  for (const t of [WORK, REV]) {
    assert.ok(gos.includes(t), `${t} got a hold text, so it gets a go text`);
  }
  await x.tick(later(2));
  assert.equal(x.t3.sends.filter((s) => s.input.startsWith("Hold") && s.thread === WORK).length, 1, "no hold text after the record is gone");
});

test("Go over a half-done limit resume: agents the resume already reached get the plain go", async () => {
  const limit = { braid: "0061", reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 98, resetsAt: iso(50), resumeAt: iso(-5), task: null, thread: "", by: "board", at: NOW.toISOString(), targets: [{ thread: CO, kind: "coordinator", item: "0061" }, { thread: WORK, kind: "worker", item: "0061/A" }], replies: { sent: NOW.toISOString(), outcome: "paused", answered: 2, total: 2, got: [CO, WORK], failed: [], noAnswer: [], reason: null }, resumed: [CO], resuming: { why: "timer", at: iso(-5), direct: true, askedAt: null, failedSince: iso(-5), lastTry: iso(-1), error: "unknown thread" } };
  assert.deepEqual([...limitReaches(limit)], [WORK], "the coordinator was resumed already");
  const x = setup();
  setPause(x.root, limit);
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  x.t3.sends.length = 0;
  await goAction(x.root, x.t3.run, () => snapshot(), () => later(1))({ braid: "0061" }, board(x.root));
  const textOf = (thread: string) => x.t3.sends.find((s) => s.thread === thread)?.input ?? "";
  assert.equal(textOf(CO), "Go from the user: braid 0061's hold is released. It is back in the queue of pm/p at place 1. Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.");
  assert.match(textOf(WORK), /stays paused for claude until its resume message/);
});

test("the PM's retry is one text for its braids", async () => {
  const pmDown = new Set([PM]);
  const y = setup({ fail: pmDown });
  await holdAction(y.root, () => NOW, noGh)({ programme: "p", words: "freeze" }, board(y.root));
  await y.tick();
  pmDown.clear();
  await y.tick(later(1));
  const pm = y.t3.sends.filter((s) => s.thread === PM);
  assert.equal(pm.length, 1, "one text");
  assert.match(pm[0]?.input ?? "", /^Hold from the user: programme p and braids 0061, 0062 are held/);
  assert.deepEqual([...holdsAt(y.root, await readPlans(y.root), [], later(1)).values()].map((p: any) => p.replies.failed), [[], []]);
});
test("a second hold after Held:, Go and a failed send is still sent: an earlier hold's Held: line doesn't count for it", async () => {
  // The worker answered the first hold; its thread keeps that pair. The second hold's send to it fails once.
  const old = { thread: { status: "completed" }, messages: [{ role: "user", text: "Hold from the user: braid 0061 is held (“first”)." }, { role: "assistant", text: "Held: 0061/A 1a2b3c4" }, { role: "user", text: "Go from the user: braid 0061's hold is released. Continue 0061/A from your checkpoint." }] };
  const fail = new Set<string>();
  const x = setup({ shown: (t) => (t === WORK ? old : { thread: { status: "running" }, messages: [] }), fail });
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "first" }, board(x.root));
  await x.tick();
  await goAction(x.root, x.t3.run, () => snapshot(), () => later(1))({ braid: "0061" }, board(x.root));
  await holdAction(x.root, () => later(2))({ braid: "0061", words: "second" }, board(x.root));
  fail.add(WORK);
  await x.tick(later(2));
  assert.deepEqual(x.record().replies.failed, [WORK]);
  fail.clear();
  await x.tick(later(3));
  const second = x.t3.sends.filter((s) => s.thread === WORK && s.input.includes("“second”"));
  assert.equal(second.length, 1, "the new hold reaches the worker");
  assert.deepEqual(x.record().replies.failed, []);
});

test("Go while a hold send runs: once the send returns the thread gets its go text after the hold", async () => {
  let fired = false;
  const box: { x?: ReturnType<typeof setup> } = {};
  box.x = setup({
    onSend: async (thread) => {
      const x = box.x;
      if (!fired && thread === WORK && x !== undefined) {
        fired = true;
        await goAction(x.root, x.t3.run, () => snapshot(), () => later(0.1))({ braid: "0061" }, board(x.root));
      }
    },
  });
  const x = box.x;
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  assert.equal(x.record(), undefined);
  for (const t of [CO, WORK, REV, PM]) {
    const mine = x.t3.sends.filter((s) => s.thread === t).map((s) => s.input.slice(0, 2));
    if (mine.includes("Ho")) {
      assert.equal(mine.at(-1), "Go", `${t}: its last text is a go text`);
    }
  }
  assert.ok(x.t3.sends.some((s) => s.thread === WORK && s.input.startsWith("Hold")), "the worker's hold was on its way");
});

test("Go between a hold send's two tries: the second try's hold is followed by the go text", async () => {
  const fail = new Set([REV]);
  let tries = 0;
  const box: { x?: ReturnType<typeof setup> } = {};
  box.x = setup({
    fail,
    onSend: async (thread) => {
      const x = box.x;
      if (thread !== REV || x === undefined || !x.record()) {
        return;
      }
      tries++;
      if (tries === 2) {
        // The first try failed; Go is pressed before the second, which gets through.
        fail.clear();
        await goAction(x.root, x.t3.run, () => snapshot(), () => later(0.1))({ braid: "0061" }, board(x.root));
      }
    },
  });
  const x = box.x;
  await holdAction(x.root, () => NOW)({ braid: "0061", words: "freeze" }, board(x.root));
  await x.tick();
  assert.equal(x.record(), undefined);
  const rev = x.t3.sends.filter((s) => s.thread === REV).map((s) => s.input.slice(0, 2));
  assert.ok(rev.includes("Ho"), "the second try delivered the hold");
  assert.equal(rev.at(-1), "Go", "and the go text came after it");
});
test("0182: an upgrade stops no working thread of a hold from before 0180; the PM is told once which braids it concerns, and the hold still goes to an idle one", async () => {
  const x = setup();
  tagHold(x.root, "p", ["0061", "0062"], { words: "usage pause", who: "pm", waitsFor: null, thread: PM, at: NOW });
  await x.tick();
  assert.deepEqual(x.t3.sends.map((s) => s.thread).sort(), [CO2, PM].sort(), "0061 works: no Hold to its threads; 0062 idles: held as today");
  const told = x.t3.sends.find((s) => s.thread === PM)?.input ?? "";
  assert.match(told, /0061 is working and was never told of it.*braid release <n> --only/s);
  assert.doesNotMatch(told, /0062 is working/);
  await x.tick(later(1));
  await x.tick(later(11));
  assert.equal(x.t3.sends.length, 2, "nothing twice");
});

const NEW = { words: "stop everything", who: "user", waitsFor: null, thread: "", at: later(2) };
for (const [what, again] of [
  ["Hold all", (root: string) => holdAll(root, ["0061", "0062"], NEW)],
  ["the programme held again with new words", (root: string) => holdProgramme(root, "p", NEW, { gh: noGh })],
] as const) {
  test(`0182: ${what} reaches the working threads of a braid the board had left untold`, async () => {
    const x = setup();
    tagHold(x.root, "p", ["0061"], { words: "usage pause", who: "pm", waitsFor: null, thread: PM, at: NOW });
    await x.tick();
    const to = () => x.t3.sends.map((s) => s.thread);
    assert.ok(!to().includes(CO) && !to().includes(WORK), "left alone by the hold from before the upgrade");
    again(x.root);
    await x.tick(later(3));
    for (const thread of [CO, WORK, REV]) {
      assert.ok(to().includes(thread), `${thread} told`);
      // Hold all joins the hold that is there, whose words the text quotes; new words are told as they are.
      assert.match(x.t3.sends.find((s) => s.thread === thread)?.input ?? "", what === "Hold all" ? /^Hold from .*braid 0061 is held/ : /stop everything/);
    }
  });
}

test("0182: an old local record of a programme that isn't held stops nothing and says so to the PM, with a command that works", async () => {
  const x = setup();
  mkdirSync(join(x.root, ".braid"), { recursive: true });
  writeFileSync(join(x.root, ".braid", "pauses.json"), JSON.stringify([{ braid: "0061", reason: "hold", words: "stop", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: PM, by: "pm", who: "pm", programme: "p", at: iso(-60) }]));
  await x.tick();
  await x.tick(later(1));
  assert.deepEqual(x.t3.sends.map((s) => s.thread), [PM], "once, and nothing to the braid's threads");
  const told = x.t3.sends[0]?.input ?? "";
  assert.match(told, /programme pm\/p is not held by them.*To let one run: braid release <n>\.$/s);
  assert.doesNotMatch(told, /reads held|--only/);
  assert.match(await releaseCommand(x.root, ["61"], { t3: x.t3.run, now: later(2) }), /^0061 resumed: cleared /);
  assert.deepEqual(await heldNow(x.root), []);
});

/** Programme p held from before the upgrade, 30 minutes on: 0061 works and was left untold, 0062 idled and was told. */
async function untoldSetup() {
  const x = setup();
  tagHold(x.root, "p", ["0061", "0062"], { words: "usage pause", who: "pm", waitsFor: null, thread: PM, at: NOW });
  await x.tick();
  await x.tick(later(30));
  const records = async (): Promise<any[]> => {
    const holds = holdsAt(x.root, await readPlans(x.root), [], later(30));
    return ["0061", "0062"].map((n) => holds.get(n));
  };
  return { ...x, records };
}

// The page's box draws nothing for a hold the board sends nothing for (`fromPlan`); `sent: null` alone reads "not sent yet".
test("0182: the card of a braid left untold shows no Holding box", async () => {
  const [quiet] = await (await untoldSetup()).records();
  assert.equal(pauseView(quiet, later(30)).hold.holding.fromPlan, true);
});

test("0182: a braid left untold doesn't hide the programme card's progress of the braids that were told", async () => {
  const sum = holdingSum((await (await untoldSetup()).records()).map(holdingOf));
  assert.deepEqual([sum.fromPlan, sum.sent === null, sum.still.map((t: any) => t.thread)], [false, false, [CO2]]);
});

test("0182: a later Hold all shows a braid left untold in the box as usual", async () => {
  const x = await untoldSetup();
  holdAll(x.root, ["0061", "0062"], { words: "stop everything", who: "user", waitsFor: null, thread: "", at: later(31) });
  assert.equal(holdingOf((await x.records())[0]).fromPlan, false, "not sent yet: true now, the board tells it at the next refresh");
  await x.tick(later(32));
  const holding = pauseView((await x.records())[0], later(32)).hold.holding;
  assert.deepEqual([holding.fromPlan, holding.sent !== null, holding.still.map((t: any) => t.thread).sort()], [false, true, [CO, REV, WORK].sort()]);
});
