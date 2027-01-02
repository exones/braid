import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Long turns, declared long runs, the quiet around a PR's checks, the growing reminder gaps and the pushes' Thread action (0086/J).
// Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");
const message: any = await load("../dist/notify/message.js");
const notifier: any = await load("../dist/notify/notifier.js");
const sender: any = await load("../dist/notify/sender.js");
const waits: any = await load("../dist/board/waits.js");
const t3read: any = await load("../dist/board/t3.js");
const longruns: any = await load("../dist/braids/longruns.js");
const command: any = await load("../dist/commands/long.js");
const marks_: any = await load("../dist/board/marks.js");

const NOW = new Date("2026-11-29T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

const braid = (status = "In Progress", strands: string[] = []): any => ({
  number: "0001",
  folder: "braids/0001-a",
  brief: { id: "0001", title: "A", status, labels: [], dependencies: [], body: "" },
  strands: strands.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/0001-a/${i}`, brief: { id: `0001/${String.fromCharCode(65 + i)}`, title: "S", status: s, labels: [], dependencies: [], body: "" } })),
});
const gh = (prs: [string, object][] = [], planning: [string, object][] = []): any => ({ status: { state: "ok" }, prs: new Map(prs), planning: new Map(planning) });
const pr = (extra: object = {}): any => ({ number: 7, url: "u", state: "open", checks: "passing", head: "abc", base: "main", ...extra });
const link = (id: string) => `https://t3.example/threads/env/${id}`;
const turn = (id: string, minutes: number | null, extra: object = {}) => [id, { run: `run-${id}`, startedAt: minutes === null ? null : ago(minutes), pending: 0, link: link(id), ...extra }] as const;

/** T3 with a running worker or reviewer on `key`, a coordinator, and the turns given. */
function t3(o: { worker?: string; reviewer?: string; coordinator?: boolean; pending?: number; turns?: (readonly [string, object])[] } = {}): any {
  const agent = (key: string, role: string) => [key, [{ id: role, role, pending: o.pending ?? 0, link: link(role) }]] as const;
  return {
    status: { state: "ok" },
    threads: new Map([...(o.worker === undefined ? [] : [agent(o.worker, "worker")]), ...(o.reviewer === undefined ? [] : [agent(o.reviewer, "reviewer")])]),
    coordinators: new Map(o.coordinator === true ? [["0001", { id: "coordinator", link: link("coordinator"), provider: null, model: null }]] : []),
    states: new Map([["pm", "running"]]),
    turns: new Map(o.turns ?? []),
  };
}
const sig = (requests: any[] = [], pauses: any[] = [], extra: object = {}): any => ({ now: NOW, requests: new Map(requests.map((r) => [r.id, r])), open: requests, pauses: new Map(pauses.map((p) => [p.braid, p])), alarm: signals.brokeClock({}, NOW).alarm, ...extra });
const request = (id: string, kind: string, extra: object = {}): any => ({ id, kind, text: `a ${kind}`, at: ago(5), thread: "t", code: `q-${kind.slice(0, 4)}${id.length}`, state: "open", events: [], ...extra });
const review = (id = "0001") => request(id, "review", { pr: 7 });
const question = (id = "0001") => request(id, "question");
const hold: any = { braid: "0001", reason: "hold", words: "w", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "coordinator", who: "user", at: ago(40) };
const broken: any = { braid: "0001", provider: "claude", window: "seven_day", label: "Weekly", usedPercent: 97, resetsAt: ago(-595), resumeAt: ago(-600), task: null, thread: "t", by: "board", at: ago(90) };
const declared = (until: string, run = "run-worker") => new Map([["worker", { id: "0001", thread: "worker", run, until, what: "the gate", at: ago(60) }]]);

interface Row {
  readonly n: number;
  readonly card: () => any;
  readonly lane: string;
  /** The headline need's kind; null for none. */
  readonly need: string | null;
  /** How many long turns the card and its strands mark. */
  readonly marks: number;
  /** How many other strands the card says have a need ("+N more"). */
  readonly more?: number;
}

const longWorker = (extra: object = {}) => t3({ worker: "0001", turns: [turn("worker", 72)], ...extra });
const longCoordinator = () => t3({ coordinator: true, turns: [turn("coordinator", 72)] });
const story = (read: any, s = sig(), g = gh(), status = "In Progress") => () => model.toCard(braid(status), g, read, s);
const goal = (strands: string[], read: any, s = sig(), g = gh()) => () => model.toCard(braid("In Progress", strands), g, read, s);
/** Running agents per strand, each `[item key, thread id, pending questions]`, beside what `t3` reads. */
const strandsT3 = (agents: readonly (readonly [string, string, number])[], o: Parameters<typeof t3>[0]): any => ({
  ...t3(o),
  threads: new Map(agents.map(([key, id, pending]) => [key, [{ id, role: "worker", pending, link: link(id) }]])),
});
const two = ["In Progress", "In Progress"];
const finalPr = () => gh([["0001", pr()], ["0001/A", pr({ number: 5, state: "merged" })]]);

// The table of the brief's plan.
const TABLE: readonly Row[] = [
  { n: 1, card: story(t3({ worker: "0001", turns: [turn("worker", 59)] })), lane: "In Progress", need: null, marks: 0 },
  { n: 2, card: story(longWorker()), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 3, card: story(longCoordinator()), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 4, card: story(longWorker(), sig([question()])), lane: "In Progress", need: "question", marks: 1 },
  { n: 5, card: story(longWorker(), sig([review()]), gh([["0001", pr()]])), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 6, card: story(longWorker(), sig([review(), question()]), gh([["0001", pr()]])), lane: "In Progress", need: "question", marks: 1 },
  { n: 7, card: story(longWorker(), sig([request("0001", "decision", { to: "pm", pm: "pm" })])), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 8, card: story(longWorker({ pending: 1, turns: [turn("worker", 72, { pending: 1 })] })), lane: "In Progress", need: "question", marks: 0 },
  { n: 9, card: story(longWorker(), sig([], [hold])), lane: "Held", need: null, marks: 0 },
  { n: 10, card: story(longWorker(), sig([review()], [hold]), gh([["0001", pr()]])), lane: "Held", need: "review", marks: 0 },
  { n: 11, card: story(longWorker(), sig([], [broken])), lane: "Held", need: "limit", marks: 0 },
  { n: 12, card: story(longCoordinator(), sig(), gh(), "Done"), lane: "Done", need: null, marks: 0 },
  { n: 13, card: goal(["In Progress"], t3({ worker: "0001/A", turns: [turn("worker", 72)] })), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 14, card: goal(["In Progress"], longCoordinator()), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 15, card: goal(["In Progress"], longCoordinator(), sig([review("0001/A")]), gh([["0001/A", pr()]])), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 16, card: goal(["In Progress"], longCoordinator(), sig([], [hold])), lane: "Held", need: null, marks: 0 },
  { n: 17, card: goal(["Done"], longCoordinator(), sig(), finalPr()), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 18, card: goal(["Done"], longCoordinator(), sig([review()]), finalPr()), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 19, card: goal(["Done"], t3({ reviewer: "0001", turns: [turn("reviewer", 72)] }), sig([review(), question()]), finalPr()), lane: "In Progress", need: "question", marks: 1 },
  { n: 20, card: story(longWorker(), sig([], [], { longRuns: declared(ago(-30)) })), lane: "In Progress", need: null, marks: 0 },
  { n: 21, card: story(longWorker(), sig([], [], { longRuns: declared(ago(2)) })), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 22, card: story(longWorker(), sig([], [], { longRuns: declared(ago(-30), "an-earlier-run") })), lane: "In Progress", need: "long turn", marks: 1 },
  { n: 23, card: goal(["In Progress"], longCoordinator(), sig([question("0001/A")])), lane: "In Progress", need: "question", marks: 1, more: 0 },
  { n: 24, card: goal(two, t3({ worker: "0001/A", turns: [turn("worker", 72)] }), sig([question("0001/B")])), lane: "In Progress", need: "question", marks: 1, more: 0 },
  { n: 25, card: goal(["In Progress"], strandsT3([["0001/A", "asks", 1]], { coordinator: true, turns: [turn("coordinator", 72)] })), lane: "In Progress", need: "question", marks: 1, more: 0 },
  { n: 26, card: goal(two, strandsT3([["0001/A", "worker", 0], ["0001/B", "asks", 1]], { turns: [turn("worker", 72)] })), lane: "In Progress", need: "question", marks: 1, more: 0 },
  { n: 27, card: () => model.toCard(braid("Done", ["In Progress"]), gh(), t3({ worker: "0001/A", turns: [turn("worker", 72)] }), sig()), lane: "Done", need: null, marks: 0 },
  { n: 28, card: goal(["Done", "In Progress"], longCoordinator(), sig([question("0001/A")])), lane: "In Progress", need: "question", marks: 1, more: 0 },
];

/** Every need of a card or strand, the ones under it too. */
const kinds = (need: any): string[] => (need == null ? [] : [need.kind, ...kinds(need.also)]);

test("the lane table: who works, what is open, held or not, by story, goal and wrap-up", () => {
  assert.equal(TABLE.length, 28);
  for (const row of TABLE) {
    const card = row.card();
    const marks = [card, ...card.strands].flatMap((i: any) => i.long);
    assert.equal(card.lane, row.lane, `row ${row.n}: lane`);
    assert.equal(card.need?.kind ?? null, row.need, `row ${row.n}: need`);
    assert.equal(marks.length, row.marks, `row ${row.n}: marks`);
    // A marked turn is on the card exactly once, as the headline or under it; never without a mark.
    assert.equal(kinds(card.need).filter((k) => k === "long turn").length, row.marks, `row ${row.n}: shown`);
    if (row.more !== undefined) {
      // With a question the headline, its icon is the card's, Details off too.
      assert.equal(card.need.more, row.more, `row ${row.n}: more`);
      assert.equal(card.reason, "question", `row ${row.n}: reason`);
      assert.deepEqual(marks_.cardMarks(card, false).reasons.map((r: any) => r.kind), ["question"], `row ${row.n}: icon`);
    }
  }
  assert.equal(TABLE[4]!.card().merge.pr, 7, "row 5: Merge stays");
  assert.equal(TABLE[17]!.card().merge.pr, 7, "row 18: Merge stays");
  assert.match(TABLE[6]!.card().pm.text, /./, "row 7: the PM line stays");
});

test("a question left on a Done strand keeps the headline over a long turn", () => {
  const card = goal(["Done", "In Progress"], longCoordinator(), sig([question("0001/A")]))();
  assert.equal(card.strands[0].lane, "Done");
  assert.deepEqual([card.need.who, card.need.kind, card.need.also?.kind], ["0001/A", "question", "long turn"]);
});

test("another strand's long turn under a question names its strand", () => {
  const card = goal(two, t3({ worker: "0001/B", turns: [turn("worker", 72)] }), sig([question("0001/A")]))();
  assert.deepEqual([card.need.who, card.need.also?.kind, card.need.also?.who], ["0001/A", "long turn", "0001/B"]);
});

test("the mark names the thread, how long and its link; it goes when the turn ends", () => {
  const card = story(longWorker())();
  assert.equal(card.need.text, "Long turn: the 0001 worker, 1 h 12 min on one turn");
  assert.equal(card.need.link, link("worker"));
  assert.equal(card.reason, "long turn");
  assert.equal(story(t3({ worker: "0001", turns: [turn("worker", 60)] }))().lane, "In Progress", "at 60 minutes");
  assert.equal(story(t3({ worker: "0001" }))().lane, "In Progress", "no turn under way");
  assert.match(story(longWorker(), sig([], [], { longRuns: declared(ago(2)) }))().need.text, /\(past its declared run until \d\d:\d\d: the gate\)$/);
});

test("a long turn of a thread that works is marked and told to nobody; once it is quiet for 15 minutes it is", () => {
  const of = (active: number) => story(longWorker({ turns: [turn("worker", 72, { activeAt: ago(active) })] }))();
  const long = (card: any) => card.alarms.find((a: any) => a.reason === "long");
  assert.deepEqual([of(14).need.kind, long(of(14)).holds], ["long turn", null], "works: marked only");
  assert.deepEqual([of(15).need.kind, long(of(15)).holds], ["long turn", true], "quiet: told");
  assert.equal(long(story(longWorker())()).holds, true, "T3 doesn't say");
  const plans = [{ slug: "shop", branch: "pm/shop", error: null, plan: { title: "Shop", goal: "g", state: "running", thread: "pm", hold: null, next: null, digest: null, limit: null, rows: [{ braid: "0001", state: "running", title: "A" }] } }];
  const pm = (active: number) => model.toBoard("shop", [braid()], gh(), t3({ turns: [turn("pm", 90, { activeAt: ago(active) })] }), sig([], [], { plans, ...usersTurn }));
  assert.equal(pm(3).programmes[0].need.kind, "long turn");
  assert.equal(message.pushesOf(pm(3)).filter((p: any) => p.item === "pm/shop").length, 0, "a working PM pushes nothing");
  assert.equal(message.pushesOf(pm(20)).filter((p: any) => p.item === "pm/shop").length, 1);
});

test("without T3's start time the turn counts from the first refresh that saw its run", () => {
  const read = t3({ worker: "0001", turns: [turn("worker", null)] });
  const clock = signals.brokeClock({}, new Date(NOW.getTime() - 61 * 60_000));
  const first = model.toCard(braid(), gh(), read, sig([], [], { turnSeen: clock.turnSeen }));
  assert.equal(first.lane, "In Progress");
  clock.settle(first.alarms);
  const later = signals.brokeClock(clock.seen(), NOW);
  assert.equal(model.toCard(braid(), gh(), read, sig([], [], { turnSeen: later.turnSeen })).lane, "In Progress");
  const next = t3({ worker: "0001", turns: [["worker", { run: "run-2", startedAt: null, pending: 0, link: null }]] });
  assert.equal(model.toCard(braid(), gh(), next, sig([], [], { turnSeen: later.turnSeen })).lane, "In Progress", "a new turn starts again");
});

test("a T3 read gives a running thread's turn only while T3 names an active run", async () => {
  const where = (activeRun: string | null) => ({ status: "running", worktreePath: null, branch: null, pending: 0, relationshipToParent: null, parent: null, provider: null, link: link("a"), error: null, activeRun, runStartedAt: ago(5), updatedAt: ago(2) });
  const read = async (activeRun: string | null) =>
    t3read.snapshotOf({ root: process.cwd(), named: [{ threadId: "a", status: "running", title: "x" }], show: async () => where(activeRun), ask: () => [], seen: () => {}, agents: join(tmpdir(), "no-agents"), reviews: [], now: NOW });
  assert.deepEqual((await read("r1")).turns.get("a"), { run: "r1", startedAt: ago(5), pending: 0, link: link("a"), activeAt: ago(2) });
  assert.equal((await read(null)).turns.size, 0);
});

/** The alarms' climb as it reads once an alarm is the user's: a long turn pushes then, from the panel's row. */
const usersTurn = { climb: () => ({ since: ago(12), told: {}, next: null, userAt: ago(1), user: true, past: true }) };

test("a PM's long turn shows on its programme and pushes; a held programme's doesn't", () => {
  const plan = (state: string) => [{ slug: "shop", branch: "pm/shop", error: null, plan: { title: "Shop", goal: "g", state, thread: "pm", hold: null, next: null, digest: null, limit: null, rows: [{ braid: "0001", state: "running", title: "A" }] } }];
  const read = t3({ turns: [turn("pm", 90)] });
  const of = (state: string) => model.toBoard("shop", [braid()], gh(), read, sig([], [], { plans: plan(state), ...usersTurn }));
  const board = of("running");
  assert.equal(board.programmes[0].need.kind, "long turn");
  assert.equal(board.programmes[0].section, "needs");
  assert.equal(board.programmes[0].long.text, "Long turn: the PM of shop, 1 h 30 min on one turn");
  assert.deepEqual(message.pushesOf(board).filter((p: any) => p.item === "pm/shop").map((p: any) => [p.title, p.thread]), [["shop shop: The PM is on a long turn", "t3code://threads/env/pm"]]);
  assert.equal(of("held").programmes[0].long, null);
});

test("a long turn pushes once while it is the user's, its push goes with the turn, and a later turn pushes again", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "braid-long-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const sent: any[] = [];
  const cleared: number[] = [];
  const notify = notifier.notifier({ file: join(home, "notified.json"), config: () => ({ server: "https://ntfy.sh", topic: "t", enabled: true }), send: async (_c: unknown, p: unknown) => void sent.push(p), clear: async () => void cleared.push(1), token: () => null });
  const refresh = async (read: any) => {
    notify(model.toBoard("shop", [braid()], gh(), read, sig([], [], usersTurn)));
    await notify.idle();
  };
  await refresh(longWorker());
  await refresh(longWorker());
  assert.deepEqual(sent.map((p) => [p.title, p.body, p.priority, p.thread]), [["shop 0001: Long turn", "A\nLong turn: the 0001 worker, 1 h 12 min on one turn", "high", "t3code://threads/env/worker"]]);
  await refresh(t3({ worker: "0001" }));
  assert.equal(cleared.length, 1, "its push goes with the turn");
  await refresh(longWorker());
  await refresh(t3({ worker: "0001" }));
  assert.deepEqual([sent.length, cleared.length], [1, 1], "the same turn");
  await refresh(longWorker({ turns: [turn("worker", 65, { run: "run-2" })] }));
  assert.equal(sent.length, 2, "a later turn");
});

test("a braid waiting on its PR's checks or its handover isn't stalled or nudged; once nothing is open it is", () => {
  const idle = { ...t3(), idleCoordinators: new Map([["0001", { id: "c", link: null, provider: null, model: null }]]) };
  const stalls = (strands: string[], g: any, requests: any[] = []) =>
    model.toCard(braid("In Progress", strands), g, idle, sig(requests)).alarms.filter((a: any) => a.reason === "stalled" && a.holds === true && a.fault !== undefined);
  // Strand B has nobody; strand A's PR or handover is what the coordinator waits on.
  const strands = ["In Progress", "In Progress"];
  assert.equal(stalls(strands, gh([["0001/A", pr({ checks: "pending" })]])).length, 0, "an item PR's checks run");
  assert.equal(stalls(strands, gh([], [["0001", pr({ checks: "pending" })]])).length, 0, "the planning PR's checks run");
  assert.equal(stalls(strands, gh([["0001/A", pr()]]), [review("0001/A")]).length, 0, "its handover is open");
  assert.equal(stalls([], gh(), [review()]).length, 0, "a story's handover");
  assert.ok(stalls(strands, gh()).length > 0, "nothing open: nudged");
  assert.ok(stalls(strands, gh([["0001/A", pr({ state: "merged", checks: "pending" })]])).length > 0, "a merged PR is no wait");
  // Not stalled either, past the ten minutes and the nudge.
  const old = signals.brokeClock({ "0001/B stalled": ago(60), "0001/B stalled nudged": ago(30) }, NOW);
  const card = model.toCard(braid("In Progress", strands), gh([["0001/A", pr({ checks: "pending" })]]), idle, sig([], [], { alarm: old.alarm, nudged: old.nudged }));
  assert.equal(card.strands[1].need, null);
});

test("reminders of one request come after 1 h, 3 h more, then every 6 h; a new estimate starts the gaps again", () => {
  const events: any[] = [];
  const r: any = { id: "0001", kind: "question", text: "t", at: ago(0), eta: null, state: "open", events };
  const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);
  const sentAt: number[] = [];
  for (let m = 0; m <= 24 * 60; m += 30) {
    if (waits.reminderDue(r, at(m / 60))) {
      events.push({ event: "reminded", at: at(m / 60).toISOString(), by: "board" });
      sentAt.push(m / 60);
    }
  }
  assert.deepEqual(sentAt, [1, 4, 10, 16, 22]);
  events.push({ event: "eta", at: at(24).toISOString(), by: "coordinator", text: at(26).toISOString() });
  const eta = { ...r, eta: at(26).toISOString() };
  assert.equal(waits.reminderDue(eta, at(25.5)), false, "the estimate holds it off");
  assert.equal(waits.reminderDue(eta, at(26)), true);
});

test("a push has a Thread action where it has a thread, else none; no click link, no token and no board address", async () => {
  const config = { server: "https://ntfy.sh", topic: "t", enabled: true };
  const pushes = message.pushesOf(model.toBoard("shop", [braid()], gh(), longWorker(), sig([question()], [], usersTurn)));
  assert.equal(pushes.length, 2);
  const bodies: any[] = [];
  const send = sender.ntfySender(async (_url: string, init: any) => (bodies.push(JSON.parse(init.body)), new Response("")), 1000);
  for (const p of [...pushes, { ...pushes[0], thread: null }]) {
    await send(config, p, null);
  }
  assert.deepEqual(bodies[0].actions, [{ action: "view", label: "Thread", url: "t3code://threads/env/worker" }]);
  assert.equal(bodies[2].actions, undefined, "no thread: no action");
  for (const body of bodies) {
    assert.equal(body.click, undefined);
    assert.doesNotMatch(JSON.stringify(body), /token|https?:|"Board"/);
  }
});

test("braid long records the turn under way, and refuses a thread with none", async (t) => {
  const repo = mkdtempSync(join(tmpdir(), "braid-long-repo-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  mkdirSync(join(repo, "braids"));
  execFileSync("git", ["init", "-q"], { cwd: repo });
  const shows = (activeRunId: string | null) => async () => ({ status: 0, stdout: JSON.stringify({ thread: { status: "running", activeRunId } }), stderr: "" });
  const out = await command.longCommand(repo, ["0001/A", "3h", "the full gate", "--thread", "mcp:abc"], { t3: shows("run-9"), now: () => NOW });
  assert.match(out, /^0001\/A: long run declared until /);
  assert.deepEqual(longruns.loadLongRuns(repo).get("mcp:abc"), { id: "0001/A", thread: "mcp:abc", run: "run-9", until: new Date(NOW.getTime() + 3 * 3_600_000).toISOString(), what: "the full gate", at: NOW.toISOString() });
  await assert.rejects(command.longCommand(repo, ["0001", "3h", "--thread", "idle"], { t3: shows(null), now: () => NOW }), /no turn under way/);
  await assert.rejects(command.longCommand(repo, ["0001", "soon", "--thread", "mcp:abc"], { t3: shows("run-9") }), /not a duration/);
});
