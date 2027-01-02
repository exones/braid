// 0171/A: the programme's queue line holds started braids too. A started braid in the line reads Queued (started n/m) while nothing
// of it runs and takes no slot; while something runs it stays Working with the "back to the line after this step" badge. Slots count
// Working braids, waits included, never Queued or Held ones. `braid queue` takes a started braid and a plan row with no braid yet
// (`P<n>`); `braid wait <n> --for pm` writes the line, no record; `braid queue --take` says start or continue, skips a row not
// planned yet, and takes an old-shape record's braid after the line; `braid check --plan` takes started braids and row items.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Q: any = await load("../../dist/commands/queue.js");
const W: any = await load("../../dist/commands/waitfor.js");
const Plan: any = await load("../../dist/braids/plan.js");
const Moves: any = await load("../../dist/board/lane-moves.js");

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const NOW = new Date("2026-12-16T12:00:00Z");
const ago = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";

// ---- The board: lanes and slots, on made-up braids ----

const brief = (id: string, status: string): any => ({ id, title: `T ${id}`, status, labels: [], dependencies: [], body: "" });
const story = (number: string, status = "Working"): any => ({ number, folder: `braids/${number}-x`, brief: brief(number, status), strands: [] });
const goal = (number: string, statuses: string[], status = "Working"): any => ({
  ...story(number, status),
  strands: statuses.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/${number}-x/${i}`, brief: brief(`${number}/${String.fromCharCode(65 + i)}`, s) })),
});
const gh = (prs: [string, any][] = []): any => ({ status: { state: "ok" }, prs: new Map(prs) });
const t3 = (extra: object = {}): any => ({ status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map(), states: new Map([[PM, "idle"]]), ...extra });
const planOf = (rows: (string | null)[], queue: any[], limit = 3): any => ({
  slug: "prog",
  branch: "pm/prog",
  error: null,
  plan: { programme: "prog", title: "Prog", goal: "g", state: "running", thread: PM, hold: null, next: null, digest: null, limit, rows: rows.map((b, i) => ({ row: `P${i + 1}`, braid: b, title: `R${i + 1}`, state: "planned" })), queue },
});
const sig = (plans: any[], extra: object = {}): any => {
  const c = signals.brokeClock({}, NOW);
  return { now: NOW, requests: new Map(), open: [], waits: [], pauses: new Map(), alarm: c.alarm, plans, ...extra };
};
const cardOf = (board: any, id: string) => board.braids.find((b: any) => b.id === id);

test("a started braid in the line reads Queued with its place and progress while nothing of it runs; Working with the line badge while its worker, its review or its pending checks run", () => {
  const braids = [goal("0401", ["Done", "Working", "Planned", "Dropped"]), story("0402")];
  const line = [planOf(["0401", "0402"], [{ braid: "0402", since: ago(30) }, { braid: "0401", since: ago(10) }])];
  const idle = model.toBoard("r", braids, gh(), t3({ idleCoordinators: new Map([["0401", { id: "co1", link: null }]]) }), sig(line));
  const g = cardOf(idle, "0401");
  assert.deepEqual([g.lane, g.status, g.queue.place, g.queue.of, model.progressOf(g), g.waitsOn], ["Queued", "Working", 2, 2, "started 1/3", null], "a dropped strand is not counted");
  const s = cardOf(idle, "0402");
  assert.deepEqual([s.lane, s.queue.place, model.progressOf(s)], ["Queued", 1, "started"]);

  const worker = model.toBoard("r", braids, gh(), t3({ threads: new Map([["0401/B", [{ id: "w", role: "worker", pending: 0, link: null }]]]) }), sig(line));
  const w = cardOf(worker, "0401");
  assert.deepEqual([w.lane, w.waitsOn.reason, w.waitsOn.words, w.queue.place], ["In Progress", "line", "back to the line after this step", 2]);

  const review = model.toBoard("r", braids, gh(), t3({ threads: new Map([["0402", [{ id: "rv", role: "reviewer", pending: 0, link: null }]]]) }), sig(line));
  assert.deepEqual([cardOf(review, "0402").lane, cardOf(review, "0402").waitsOn.reason], ["In Progress", "line"]);

  const pending = model.toBoard("r", braids, gh([["0402", { number: 5, url: "u", state: "open", checks: "pending", head: "h", base: "main" }]]), t3(), sig(line));
  assert.deepEqual([cardOf(pending, "0402").lane, cardOf(pending, "0402").waitsOn.reason], ["In Progress", "line"]);

  // T3 unread: what runs can't be told, so nothing moves to Queued; a hold wins and gives it back to its place.
  assert.equal(cardOf(model.toBoard("r", braids, gh(), t3({ status: { state: "unavailable", reason: "x" } }), sig(line)), "0402").lane, "In Progress");
  const hold = { braid: "0401", ...{ reason: "hold", words: "w", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "pm", who: "user", waitsFor: null, at: ago(5) } };
  const held = cardOf(model.toBoard("r", braids, gh(), t3(), sig(line, { pauses: new Map([["0401", hold]]) })), "0401");
  assert.deepEqual([held.lane, held.heldFrom], ["Held", "Queued"]);
  // Out of the line, the same idle braid is Working (the stall rules decide), as before 0171.
  assert.equal(cardOf(model.toBoard("r", braids, gh(), t3(), sig([planOf(["0401", "0402"], [])])), "0401").lane, "In Progress");
});

test("slots: running counts Working braids, waits included (a time, another braid, the PM), never a Queued or a Held one", () => {
  const braids = ["0411", "0412", "0413", "0414", "0415", "0416"].map((n) => story(n));
  const future = new Date(NOW.getTime() + 3600_000).toISOString();
  const timed = Rec.newRecord({ id: "0412", kind: "question", text: "quota", at: ago(60), thread: "co-0412", to: "self", doneWhen: `time:${future}`, code: "q-t412" });
  const onBraid = Rec.newRecord({ id: "0413", kind: "question", text: "after 0411", at: ago(60), thread: "co-0413", to: "0411", doneWhen: "braid:0411", code: "q-b413" });
  const toPm = { ...Rec.newRecord({ id: "0414", kind: "question", text: "which?", at: ago(5), thread: "co-0414", to: "pm", code: "q-p414" }), pm: PM };
  const hold = { braid: "0416", ...{ reason: "hold", words: "w", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "pm", who: "user", waitsFor: null, at: ago(5) } };
  const t = t3({ threads: new Map([["0411", [{ id: "w", role: "worker", pending: 0, link: null }]]]), idleCoordinators: new Map(["0412", "0413", "0414", "0415", "0416"].map((n) => [n, { id: `co-${n}`, link: null }])) });
  const board = model.toBoard("r", braids, gh(), t, sig([planOf(["0411", "0412", "0413", "0414", "0415", "0416"], [{ braid: "0415", since: ago(20) }], 4)], { waits: [timed, onBraid], open: [toPm], pauses: new Map([["0416", hold]]) }));
  assert.deepEqual(["0411", "0412", "0413", "0414", "0415", "0416"].map((id) => [cardOf(board, id).lane, cardOf(board, id).waitsOn?.reason ?? null]), [
    ["In Progress", null],
    ["In Progress", "time"],
    ["In Progress", "braid"],
    ["In Progress", "pm"],
    ["Queued", null],
    ["Held", null],
  ]);
  const p = board.programmes[0];
  assert.deepEqual([p.running, p.waiting, p.queued, p.onHold], [4, 3, 1, 1]);
});

test("a row with no braid holds a place: the plan reads it, keeps its id when its row names a braid, and the programme row carries its slot", () => {
  const rows = (b: string) => `---\nprogramme: prog\ntitle: P\ngoal: g\nstate: running\nrows:\n  - P1 | 0001 | A | planned\n  - P2 | ${b} | B | planned\nqueue:\n  - 0001\n  - P2 2026-12-16T10:00:00Z\n---\n`;
  const before = Plan.parsePlan(rows("-"), "p.md");
  assert.deepEqual(before.queue, [{ braid: "0001", since: null }, { braid: null, row: "P2", since: "2026-12-16T10:00:00.000Z" }]);
  const after = Plan.parsePlan(rows("0002"), "p.md");
  assert.deepEqual(after.queue[1], { braid: "0002", row: "P2", since: "2026-12-16T10:00:00.000Z" }, "same place, resolved through its row");
  assert.ok(Plan.setQueue(rows("0002"), after.queue).includes("queue:\n  - 0001\n  - P2 2026-12-16T10:00:00.000Z\n---"), "written back as its row");
  assert.throws(() => Plan.parsePlan(rows("0002").replace("  - 0001\n", "  - 0001\n  - 0002\n"), "p.md"), /braid 0002 \(row P2\) is in the queue twice/);
  const board = model.toBoard("r", [story("0001", "Planned")], gh(), t3(), sig([{ ...planOf(["0001", null], []), plan: { ...planOf(["0001", null], []).plan, queue: before.queue } }]));
  assert.deepEqual(board.programmes[0].rows.map((r: any) => r.queue && [r.queue.place, r.queue.of, r.queue.row ?? null]), [[1, 2, null], [2, 2, "P2"]]);
});

test("a braid in the line, started or not, is never stalled or nudged however long nothing of it ran; out of the line the same braid stalls", () => {
  const braids = [goal("0401", ["Done", "Working"]), story("0402")];
  const seen = Object.fromEntries(["0402 stalled", "0401 coordinator stalled", "0401/B stalled"].map((k) => [k, ago(70)]));
  const clocked = (plans: any[]): any => ({ ...sig(plans), alarm: signals.brokeClock(seen, NOW).alarm });
  const inLine = [planOf(["0401", "0402"], [{ braid: "0401", since: ago(80) }, { braid: "0402", since: ago(80) }])];
  const board = model.toBoard("r", braids, gh(), t3(), clocked(inLine));
  for (const id of ["0401", "0402"]) {
    const c = cardOf(board, id);
    assert.deepEqual([c.lane, c.reason, c.need], ["Queued", null, null], id);
  }
  const alarms = braids.flatMap((b) => model.toCard(b, gh(), t3(), clocked(inLine)).alarms);
  assert.ok(alarms.every((a: any) => a.reason !== "stalled" || a.holds !== true), "no stall clock holds, so no nudge starts");
  assert.equal(board.programmes[0].running, 0, "and it takes no slot");
  const out = model.toBoard("r", braids, gh(), t3(), clocked([planOf(["0401", "0402"], [])]));
  assert.deepEqual([cardOf(out, "0402").lane, cardOf(out, "0402").reason], ["In Progress", "stalled"], "out of the line the stall rules decide, as before");
});

test("Start is not offered on a started braid in the line (the PM's continue resumes it); a Planned one in the line keeps Start", () => {
  const line = [planOf(["0401", "0402"], [{ braid: "0401", since: ago(10) }, { braid: "0402", since: ago(10) }])];
  const t = t3({ idleCoordinators: new Map([["0401", { id: "co1", link: null }]]) });
  const board = model.toBoard("r", [story("0401"), story("0402", "Planned")], gh(), t, sig(line));
  assert.deepEqual([cardOf(board, "0401").lane, cardOf(board, "0401").start.reason], ["Queued", "it has started and waits in the line for the PM's continue"]);
  assert.deepEqual([cardOf(board, "0402").lane, cardOf(board, "0402").start.reason], ["Queued", null]);
});
// ---- The CLI, on a temporary repository with a plan branch ----

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const briefText = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const PLAN = (): string =>
  [
    "---",
    "programme: demo",
    "title: Demo",
    "goal: A demo programme",
    `thread: ${PM}`,
    "limit: 2",
    "state: running",
    "rows:",
    "  - P1 | 0001 | Alpha | running",
    "  - P2 | 0003 | Gamma | planned",
    "  - P3 | 0004 | Delta | planned",
    "  - P4 | 0006 | Zeta | done",
    "  - P5 | - | Epsilon | planned",
    "  - P6 | 0007 | Eta | backlog",
    "---",
    "",
    "# Demo",
    "",
  ].join("\n");

/** The fixture world (0001 started, with strand 0001/A not Done) plus 0003, 0004 Planned, 0005 Planned in no programme, 0006 Done, 0007 Backlog; pm/demo on origin. */
function programme() {
  const w = world();
  for (const [n, s] of [["0003", "Planned"], ["0004", "Planned"], ["0005", "Planned"], ["0006", "Done"], ["0007", "Backlog"]] as const) {
    put(w.root, `braids/${n}-b${n}/brief.md`, briefText(n, s));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", PLAN());
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const opts = { gh: w.opts.gh, now: () => NOW, env: {}, limited: () => false };
  const file = (): string => w.show("pm/demo", "pm/demo.md");
  const queueOf = (): string[] => Plan.parsePlan(file(), "pm/demo.md").queue.map((e: any) => (e.row === undefined ? e.braid : `${e.row}:${e.braid ?? "-"}`));
  const subject = (): string => git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "pm/demo").trim();
  const commits = (): string => git(w.root, "--git-dir", w.remote, "rev-list", "--count", "pm/demo").trim();
  /** The PM edits a line of its plan: pull, replace, push. */
  const pmEdit = (from: string, to: string): void => {
    git(pm, "pull", "-q", "--ff-only");
    const path = join(pm, "pm", "demo.md");
    writeFileSync(path, readFileSync(path, "utf8").replace(from, to));
    git(pm, "commit", "-q", "-am", "docs(pm): demo rows");
    git(pm, "push", "-q", "origin", "pm/demo");
  };  return { w, pm, opts, file, queueOf, subject, commits, pmEdit };
}

test("braid queue puts a started braid in the line and still refuses Backlog, Done and a braid in no programme", () => {
  const p = programme();
  const out = Q.queueCommand(p.w.root, ["1"], p.opts);
  assert.match(out.stdout, /^Queued 0001 \(T 0001\) in pm\/demo at place 1 of 1 \(\w+\)\. It has started: its running step finishes, then it waits here for the PM's continue\.\n$/);
  assert.deepEqual(p.queueOf(), ["0001"]);
  assert.throws(() => Q.queueCommand(p.w.root, ["6"], p.opts), /0006 is Done: only a Planned or started braid joins the line; it is Done; nothing changed/);
  assert.throws(() => Q.queueCommand(p.w.root, ["7"], p.opts), /0007 is Backlog: only a Planned or started braid joins the line; plan it first .*or queue its plan row \(P<n>\) to hold a place meanwhile/);
  assert.throws(() => Q.queueCommand(p.w.root, ["5"], p.opts), /no programme runs 0005/);
  assert.match(Q.unqueueCommand(p.w.root, ["1"]).stdout, /^Unqueued 0001 from pm\/demo: back to Working/);
});

test("braid wait --for pm puts the braid in the line (the end, or --at) with a coordinator's commit and no wait record; outside a programme it is refused", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const records = Rec.loadRequests(p.w.root).length;
  const said = W.waitForCommand(p.w.root, ["1", "the build slot", "--for", "pm"], p.opts);
  assert.match(said, /^0001 \(T 0001\) waits in the line of pm\/demo for the PM's go, at place 2 of 2 \(\w+\)/);
  assert.equal(p.subject(), "docs(pm): demo queue 0001 at 2: the build slot (by the coordinator)");
  assert.equal(Rec.loadRequests(p.w.root).length, records, "no new request on braid-records");
  assert.match(W.waitForCommand(p.w.root, ["1", "--for", "pm"], p.opts), /already in the line of pm\/demo, at place 2 of 2: it waits there for the PM's continue; nothing changed/);
  Q.unqueueCommand(p.w.root, ["1"]);
  W.waitForCommand(p.w.root, ["1", "--for", "pm", "--at", "1"], p.opts);
  assert.deepEqual(p.queueOf(), ["0001", "0003"]);
  assert.throws(() => W.waitForCommand(p.w.root, ["5", "--for", "pm"], p.opts), /0005 is in no running programme, so it has no line to wait in for the PM's go: wait on a time \(braid wait 0005 --until <time> --thread <id>\) or ask the PM \(braid ask 0005 "<what>" --to pm --thread <id>\)/);
});

test("braid queue --take names start or continue on standard error, the number alone on standard output; an old-shape record's braid comes after the line and its record is lifted", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  // The record as `braid wait 0001 --for pm` wrote it before 0171.
  Rec.openRequest(p.w.root, { id: "0001", kind: "question", text: "the PM's go", at: NOW.toISOString(), thread: "co-0001", to: "self", doneWhen: Rec.QUEUE_OPEN, queue: { for: "pm", until: null } });
  const listed = Q.queueCommand(p.w.root, [], p.opts).stdout;
  assert.match(listed, /1 started braid waits for the PM's go outside the line \(recorded before 0171\): braid wait lists them; braid queue --take takes them after the line\./);
  const first = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.equal(first.stdout, "0003\n");
  assert.match(first.stderr, /\nstart 0003: send its coordinator "Go: start 0003 \(T 0003\); it was first in the line of pm\/demo\."\n/);
  const second = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.equal(second.stdout, "0001\n");
  assert.match(second.stderr, /^took 0001, waiting outside the line since 2026-12-16 12:00Z \(recorded before 0171\); lifted its wait: \S+\ncontinue 0001 \(started 0\/1\): send its coordinator "Go: continue 0001 \(T 0001\) from where it stopped \(started 0\/1\); it was first in the line of pm\/demo\."\n/);
  assert.equal(Rec.loadRequests(p.w.root).filter((r: any) => r.state === "open" && Rec.isQueued(r)).length, 0, "lifted");
  const r = Rec.loadRecord(p.w.root).requests.find((x: any) => Rec.isQueued(x));
  assert.deepEqual([r.state, r.events.at(-1).by], ["met", "pm"]);
  // A started braid in the numbered line is a continue too.
  Q.queueCommand(p.w.root, ["1"], p.opts);
  const third = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.deepEqual([third.stdout, /\ncontinue 0001 \(started 0\/1\): /.test(third.stderr)], ["0001\n", true]);
});

test("a row with no braid is queued by its id, skipped by the take until its braid is Planned, keeps its place, and is one entry with its braid", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const out = Q.queueCommand(p.w.root, ["P5", "--at", "1"], p.opts);
  assert.match(out.stdout, /^Queued P5 \(Epsilon\) in pm\/demo at place 1 of 2 \(\w+\)\. P5 is not planned yet: launch its coordinator to plan it; it starts from this place once Planned\.\n$/);
  assert.match(p.file(), /\nqueue:\n {2}- P5 2026-12-16T12:00:00\.000Z\n {2}- 0003 /);
  assert.throws(() => Q.queueCommand(p.w.root, ["P5"], p.opts), /P5 is already in the line of pm\/demo, at place 1/);
  assert.match(Q.queueCommand(p.w.root, [], p.opts).stdout, /1 +P5 · not planned yet +Epsilon /);
  // The take passes over it, naming why, and takes the next.
  const take = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.equal(take.stdout, "0003\n");
  assert.match(take.stderr, /^skipped P5 · not planned yet: not planned yet: plan it first \(launch its coordinator to plan P5\); it stays in the line\n/);
  // Its coordinator plans it as 0008 (Backlog meanwhile): the row names it, the place holds.
  put(p.w.root, "braids/0008-b0008/brief.md", briefText("0008", "Backlog"));
  git(p.w.root, "add", "-A");
  git(p.w.root, "commit", "-q", "-m", "0008");
  p.pmEdit("P5 | - | Epsilon", "P5 | 0008 | Epsilon");
  assert.deepEqual(p.queueOf(), ["P5:0008"]);
  assert.match(execFileSync(process.execPath, [CLI, "check", "--plan", join(p.pm, "pm", "demo.md")], { cwd: p.w.root, encoding: "utf8", stdio: "pipe" }), /^plan OK/, "a row item whose braid is still Backlog");
  const early = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.equal(early.stdout, "");
  assert.match(early.stderr, /skipped P5 → 0008: 0008 is Backlog, not planned yet: plan it first/);
  // Planned: one entry with its row, taken in its place.
  writeFileSync(join(p.w.root, "braids/0008-b0008/brief.md"), briefText("0008", "Planned"));
  git(p.w.root, "commit", "-q", "-am", "plan 0008");
  assert.throws(() => Q.queueCommand(p.w.root, ["8"], p.opts), /0008 is already in the line of pm\/demo, at place 1 \(as its row P5\)/);
  assert.match(Q.queueCommand(p.w.root, ["--order", "P5"], p.opts).stdout, /^The line of pm\/demo: 1\. P5 /);
  const taken = Q.queueCommand(p.w.root, ["--take"], p.opts);
  assert.equal(taken.stdout, "0008\n");
  assert.match(taken.stderr, /\nstart 0008: /);
  assert.deepEqual(p.queueOf(), []);
});

test("braid check --plan accepts a started braid and a row item, refuses a Done braid and a row id not in rows", () => {
  const p = programme();
  const file = join(p.pm, "pm", "demo.md");
  const check = (queue: string): { status: number; out: string } => {
    writeFileSync(file, PLAN().replace("---\n\n# Demo", `queue:\n${queue}---\n\n# Demo`));
    try {
      return { status: 0, out: execFileSync(process.execPath, [CLI, "check", "--plan", file], { cwd: p.w.root, encoding: "utf8", stdio: "pipe" }) };
    } catch (error: any) {
      return { status: error.status, out: String(error.stderr) };
    }
  };
  assert.deepEqual(check("  - 0001\n  - P5\n  - 0003\n").status, 0);
  const done = check("  - 0006\n");
  assert.deepEqual([done.status, /queue: braid 0006 is Done: the line holds Planned and started braids only/.test(done.out)], [2, true]);
  const backlog = check("  - 0007\n");
  assert.deepEqual([backlog.status, /braid 0007 is Backlog, not planned yet \(queue its row, P<n>, to hold a place while it is planned\)/.test(backlog.out)], [2, true]);
  assert.equal(check("  - P6\n").status, 0, "a row item whose braid is still Backlog: being planned");
  const missing = check("  - P9\n");
  assert.deepEqual([missing.status, /row P9 is in the queue but not in rows/.test(missing.out)], [2, true]);
});

test("reordering accepts the line's items as written: a row item by its id, a braid waiting outside the line left out; the board's order keeps a row with no braid in its place", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Q.queueCommand(p.w.root, ["P5"], p.opts);
  Q.queueCommand(p.w.root, ["4"], p.opts);
  // 0001 waits for the PM's go in a record from before 0171: Queued on the board, not in the line.
  Rec.openRequest(p.w.root, { id: "0001", kind: "question", text: "the PM's go", at: NOW.toISOString(), thread: "co-0001", to: "self", doneWhen: Rec.QUEUE_OPEN, queue: { for: "pm", until: null } });
  assert.match(Q.queueCommand(p.w.root, ["--order", "4,P5,3"], p.opts).stdout, /^The line of pm\/demo: 1\. 0004, 2\. P5, 3\. 0003 /);
  assert.match(Q.queueCommand(p.w.root, ["--order", "3,P5,4,1"], p.opts).stdout, /^The line of pm\/demo: 1\. 0003, 2\. P5, 3\. 0004 /, "the braid outside the line is left out");
  assert.throws(() => Q.queueCommand(p.w.root, ["--order", "3,4"], p.opts), /the line of pm\/demo is 0003, P5, 0004: --order names each of them once/, "the CLI names every item");
  assert.throws(() => Q.queueCommand(p.w.root, ["--order", "3,P5,4,5"], p.opts), /0005 is in no line of pm\/demo/);
  // The page sends the Queued cards it shows, in their new order: the row with no braid has no card, the outside braid has one.
  const out = await Moves.laneMoveActions(p.w.root).order({ project: "demo", order: ["0004", "0003", "0001"] });
  assert.match(JSON.stringify(out), /The line of pm\/demo: 1\. 0004, 2\. P5, 3\. 0003/);
  assert.deepEqual(p.queueOf(), ["0004", "P5:-", "0003"]);
});