// 0184: the board tidies braid's own T3 threads. The decision (settle a Done or Dropped braid's threads, snooze a Not started, Queued
// or Held braid's coordinator, never touch pinned, waiting, asked, PM, live or foreign threads) on rows shaped as T3's list gives
// them; the step with a fake MCP client: once per braid state, a state change acts again, a broken memory reads as empty, signed out
// makes no call. A temporary repository's `.braid/`.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { load } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const T: any = await load("../../dist/board/tidy.js");

const REPO = "demo";
const T0 = new Date("2026-12-22T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);

const scratch = mkdtempSync(join(tmpdir(), "braid-tidy-"));
// No T3 database: these steps never read the user's own (the archive step is test/board-orphans.test.ts).
process.env["BRAID_T3_DB"] = join(scratch, "no-t3.sqlite");
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

function repo(): string {
  const root = mkdtempSync(join(scratch, "r-"));
  execFileSync("git", ["init", "-q", root]);
  return root;
}

/** A row as `t3_thread_list` gives it: idle, unsettled, not snoozed, not pinned. */
function row(id: string, title: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    threadId: id,
    projectId: "p1",
    title,
    createdBy: "agent",
    status: "idle",
    settled: false,
    settledAt: null,
    snoozed: false,
    snoozedUntil: null,
    pinned: false,
    waitingForInput: false,
    pendingBackgroundTasks: [],
    parentThreadId: null,
    relationshipToParent: null,
    ...over,
  };
}

const co = (n: string, over: Record<string, unknown> = {}) => row(`co-${n}`, `🧠 ${REPO} ${n} coordinator: Braid ${n}`, over);
const child = (n: string, role: string, over: Record<string, unknown> = {}) => row(`${role}-${n}`, `💻 ${REPO} ${n} ${role}: Braid ${n}`, { parentThreadId: `co-${n.slice(0, 4)}`, relationshipToParent: "subagent", ...over });

function input(braids: Record<string, { state: string | null; asks?: boolean }>, over: Record<string, unknown> = {}): any {
  return {
    repos: new Set([REPO]),
    braids: new Map(Object.entries(braids).map(([n, f]) => [n, { state: f.state, asks: f.asks === true }])),
    records: [],
    pms: new Set<string>(),
    ...over,
  };
}

const plan = (rows: unknown[], inp: unknown): string[] => T.tidyPlan(rows, inp).steps.map((s: any) => `${s.action} ${s.thread}`);

// The decision, one case per rule.

test("a Done braid's coordinator, worker, reviewer, researcher and sprinter threads are settled", () => {
  const rows = [co("0007"), child("0007", "worker"), child("0007/A", "review"), child("0007", "research"), child("0007", "sprinter")];
  assert.deepEqual(plan(rows, input({ "0007": { state: "Done" } })), ["settle co-0007", "settle worker-0007", "settle review-0007/A", "settle research-0007", "settle sprinter-0007"]);
});

test("a Dropped braid's threads are settled, with the state Dropped", () => {
  const steps = T.tidyPlan([co("0007")], input({ "0007": { state: "Dropped" } })).steps;
  assert.deepEqual(steps, [{ thread: "co-0007", braid: "0007", state: "Dropped", action: "settle" }]);
});

test("a recorded child with no braid title is the braid's (reviews.json)", () => {
  const rows = [row("r1", "Review PR #12"), row("r2", "Review PR #13")];
  const records = [{ id: "0007/B", thread: "r1", at: T0.toISOString(), role: "review" }];
  assert.deepEqual(plan(rows, input({ "0007": { state: "Done" } }, { records })), ["settle r1"]);
});

test("a PM checker is settled only when its title names the braid, and every braid it names is Done", () => {
  const one = row("k1", `🧭 ${REPO} pm check: 0007 merged and live`);
  const two = row("k2", `🧭 ${REPO} pm check: 0007 and 0008 together`);
  const none = row("k3", `🧭 ${REPO} pm check: the board loads`);
  assert.deepEqual(plan([one, two, none], input({ "0007": { state: "Done" }, "0008": { state: null } })), ["settle k1"]);
  assert.deepEqual(plan([one, two, none], input({ "0007": { state: "Done" }, "0008": { state: "Dropped" } })), ["settle k1", "settle k2"]);
});

for (const state of ["Planned", "Queued", "Held"]) {
  test(`a ${state} braid's coordinator is snoozed and its other threads are left`, () => {
    const rows = [co("0007"), child("0007", "worker"), child("0007", "review"), row("co-s", `🧠 ${REPO} 0007/A coordinator: strand`)];
    assert.deepEqual(plan(rows, input({ "0007": { state } })), ["snooze co-0007"]);
  });
}

test("a coordinator already snoozed, or a thread already settled, isn't asked again", () => {
  assert.deepEqual(plan([co("0007", { snoozed: true, snoozedUntil: "9999-12-31T00:00:00.000Z" })], input({ "0007": { state: "Queued" } })), []);
  assert.deepEqual(plan([co("0007", { settled: true })], input({ "0007": { state: "Done" } })), []);
});

test("a Working braid's threads are left", () => {
  assert.deepEqual(plan([co("0007"), child("0007", "worker")], input({ "0007": { state: null } })), []);
});

test("a pinned thread is left", () => {
  assert.deepEqual(plan([co("0007", { pinned: true })], input({ "0007": { state: "Done" } })), []);
  assert.deepEqual(plan([co("0007", { pinned: true })], input({ "0007": { state: "Queued" } })), []);
});

test("a thread waiting for input or with a pending request is left", () => {
  assert.deepEqual(plan([co("0007", { waitingForInput: true })], input({ "0007": { state: "Done" } })), []);
  assert.deepEqual(plan([co("0007", { pendingRequestCount: 1 })], input({ "0007": { state: "Queued" } })), []);
});

test("a braid with a request open to the user keeps its threads", () => {
  assert.deepEqual(plan([co("0007"), child("0007", "worker")], input({ "0007": { state: "Done", asks: true } })), []);
  assert.deepEqual(plan([co("0007")], input({ "0007": { state: "Held", asks: true } })), []);
});

test("a PM thread is left, whatever its title", () => {
  const pm = co("0007", { threadId: "pm-1" });
  assert.deepEqual(plan([pm], input({ "0007": { state: "Done" } }, { pms: new Set(["pm-1"]) })), []);
});

test("a thread with a background task under way, or blocked on a thread wait, is left though its status reads idle", () => {
  const task = { taskId: "t1", kind: "subagent", childThreadId: "c1" };
  assert.deepEqual(plan([co("0007", { status: "completed", pendingBackgroundTasks: [task] })], input({ "0007": { state: "Done" } })), []);
  assert.deepEqual(plan([co("0007", { blockedOnThreadWait: true })], input({ "0007": { state: "Queued" } })), []);
});

test("a PR watch holds a thread only while that PR's checks are pending: a finished or merged one is settled, an unread one left", async () => {
  const root = repo();
  const watch = (n: number) => ({ status: "completed", pendingBackgroundTasks: [{ taskId: "t", kind: "monitor", description: `Watching pull request #${n}` }] });
  const rows = [co("0007", watch(1)), child("0007", "worker", watch(2)), child("0007", "review", watch(3)), child("0007", "research", watch(4))];
  const f: Fake = { rows, calls: [], root };
  const pr = (number: number, state: string, checks: string) => [number, { number, state, checks }] as [number, unknown];
  await step(f)({ root, good: good([card("0007", "Done")], [pr(1, "merged", "passing"), pr(2, "open", "pending"), pr(3, "open", "passing")]) }, T0, () => {});
  assert.deepEqual(organize(f), ["settle co-0007", "settle review-0007"]);
});

test("a titled thread or checker of another T3 project with the same repository name is left; a recorded one is still the braid's", () => {
  const other = { projectId: "p2" };
  const rows = [co("0007", other), child("0007", "worker", other), row("k1", `🧭 ${REPO} pm check: 0007 live`, other), row("r1", "Review PR #12", other), co("0008")];
  const records = [{ id: "0007", thread: "r1", at: T0.toISOString() }];
  assert.deepEqual(plan(rows, input({ "0007": { state: "Done" }, "0008": { state: "Done" } }, { records, projectId: "p1" })), ["settle r1", "settle co-0008"]);
});

for (const status of ["queued", "preparing", "starting", "running", "waiting"]) {
  test(`a live (${status}) thread is left`, () => {
    assert.deepEqual(plan([co("0007", { status })], input({ "0007": { state: "Done" } })), []);
  });
}

test("a thread with no braid title or record is left, also one of another repository or an unknown braid", () => {
  const rows = [row("u1", "Fix the login page"), row("u2", `🧠 other 0007 coordinator: Braid 7`), row("u3", "0007 coordinator: no emoji, no repo"), co("0099")];
  assert.deepEqual(plan(rows, input({ "0007": { state: "Done" } })), []);
});

test("tidyState reads the card: Done, Dropped, Planned (not Backlog), Queued, Held (not for a limit), a switch hold, else none", () => {
  const card = (over: Record<string, unknown>) => ({ lane: "In Progress", dropped: null, section: null, heldByLimit: null, ...over });
  assert.equal(T.tidyState(card({ lane: "Done" })), "Done");
  assert.equal(T.tidyState(card({ lane: "Done", dropped: { why: "x" } })), "Dropped");
  assert.equal(T.tidyState(card({ lane: "To Do", section: "Planned" })), "Planned");
  assert.equal(T.tidyState(card({ lane: "To Do", section: "Backlog" })), null);
  assert.equal(T.tidyState(card({ lane: "Queued" })), "Queued");
  assert.equal(T.tidyState(card({ lane: "Held" })), "Held");
  assert.equal(T.tidyState(card({ lane: "Held", heldByLimit: "Claude_Everix" })), null);
  assert.equal(T.tidyState(card({ lane: "Queued", heldWith: { by: "programme" } })), "Held");
  assert.equal(T.tidyState(card({})), null);
  assert.equal(T.tidyState(card({ lane: "To Do", section: "Planned", need: { kind: "question" } })), null, "one that needs someone keeps its threads");
  const limit = { kind: "limit" };
  for (const more of [{ need: { kind: "checks failed", also: limit } }, { ownNeed: limit }, { strands: [{ need: { kind: "question", also: limit } }] }]) {
    assert.equal(T.tidyState(card({ lane: "Held", ...more })), null, "a failed pause anywhere under the headline");
  }
});

// The step.

interface Fake {
  rows: Record<string, unknown>[];
  /** The workspace root of T3's project p1; none: T3 has no project there. */
  root?: string | null;
  calls: { name: string; args: any }[];
  refuse?: boolean;
}

function client(f: Fake): any {
  return {
    call: async () => ({}),
    callTool: async (name: string, args: any) => {
      f.calls.push({ name, args });
      if (name === "t3_thread_list") {
        return { threads: f.rows, nextCursor: null };
      }
      if (name === "t3_project_list") {
        return { projects: f.root == null ? [] : [{ id: "p1", workspaceRoot: f.root }], nextCursor: null };
      }
      if (f.refuse === true) {
        throw new Error("refused");
      }
      return { ok: true };
    },
  };
}

const card = (id: string, lane: string, over: Record<string, unknown> = {}) => ({ id, lane, dropped: null, section: null, heldByLimit: null, asks: [], strands: [], ...over });
const good = (cards: unknown[], prs: [number, unknown][] = []): any => ({ board: { braids: cards, programmes: [] }, github: { status: { state: "ok" }, prs: new Map(prs) } });
const organize = (f: Fake): string[] => f.calls.filter((c) => c.name === "t3_thread_organize").map((c) => `${c.args.action} ${c.args.threadId}`);

function step(f: Fake | null, logs: string[] = []): any {
  return T.tidier({ mcp: () => (f === null ? null : client(f)), log: (l: string) => void logs.push(l), repos: () => new Set([REPO]) });
}

test("the step acts once per braid state: two full reads with the same states make one call per thread", async () => {
  const root = repo();
  const f: Fake = { rows: [co("0007"), child("0007", "worker"), co("0008")], calls: [], root };
  const logs: string[] = [];
  const s = step(f, logs);
  const cards = [card("0007", "Done"), card("0008", "Queued")];
  await s({ root, good: good(cards) }, T0, () => {});
  assert.deepEqual(organize(f), ["settle co-0007", "settle worker-0007", "snooze co-0008"]);
  assert.match(logs[0] ?? "", /tidied: settled 2, snoozed 1$/);
  // The user un-settles and un-snoozes by hand: T3 lists them as before. The next full read leaves them.
  await s({ root, good: good(cards) }, at(6), () => {});
  assert.equal(organize(f).length, 3);
  assert.equal(f.calls.filter((c) => c.name === "t3_thread_list").length, 2);
  const memory = JSON.parse(readFileSync(join(root, ".braid", "t3-tidy.json"), "utf8"));
  assert.deepEqual(memory["co-0008"], { action: "snooze", state: "Queued", at: T0.toISOString() });
  assert.deepEqual(f.calls.find((c) => c.name === "t3_thread_list")?.args, { allProjects: true, includeSubagents: true, settled: false, limit: 100 });
});

test("a state change acts again: Queued, then Working, then Queued snoozes the coordinator a second time; Queued to Done settles it", async () => {
  const root = repo();
  const f: Fake = { rows: [co("0008")], calls: [], root };
  const s = step(f);
  await s({ root, good: good([card("0008", "Queued")]) }, T0, () => {});
  await s({ root, good: good([card("0008", "In Progress")]) }, at(1), () => {});
  await s({ root, good: good([card("0008", "Queued")]) }, at(2), () => {});
  assert.deepEqual(organize(f), ["snooze co-0008", "snooze co-0008"]);
  await s({ root, good: good([card("0008", "Done")]) }, at(3), () => {});
  assert.deepEqual(organize(f), ["snooze co-0008", "snooze co-0008", "settle co-0008"]);
});

test("between full reads, with the states unchanged, no list is read", async () => {
  const root = repo();
  const f: Fake = { rows: [co("0007")], calls: [], root };
  const s = step(f);
  await s({ root, good: good([card("0007", "In Progress")]) }, T0, () => {});
  await s({ root, good: good([card("0007", "In Progress")]) }, at(1), () => {});
  assert.deepEqual(f.calls.map((c) => c.name), ["t3_thread_list", "t3_project_list"]);
});

test("a missing or broken memory file reads as empty, without throwing", async () => {
  const root = repo();
  assert.deepEqual(T.readTidy(root), {});
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "t3-tidy.json"), "{ not json");
  assert.deepEqual(T.readTidy(root), {});
  writeFileSync(join(root, ".braid", "t3-tidy.json"), JSON.stringify({ a: { action: "archive", state: "Done", at: "x" }, b: { action: "settle", state: "Done", at: T0.toISOString() } }));
  assert.deepEqual(Object.keys(T.readTidy(root)), ["b"]);
  writeFileSync(join(root, ".braid", "t3-tidy.json"), "{ not json");
  const f: Fake = { rows: [co("0007")], calls: [], root };
  await step(f)({ root, good: good([card("0007", "Done")]) }, T0, () => {});
  assert.deepEqual(organize(f), ["settle co-0007"]);
});

test("signed out, the step makes no T3 call and says once that it can't tidy", async () => {
  const root = repo();
  const warned: { line: string; once: string | undefined }[] = [];
  const s = step(null);
  await s({ root, good: good([card("0007", "Done")]) }, T0, (line: string, once?: string) => void warned.push({ line, once }));
  await s({ root, good: good([card("0007", "Done")]) }, at(6), (line: string, once?: string) => void warned.push({ line, once }));
  assert.equal(warned.length, 2);
  assert.equal(warned[0]?.once, "tidy signed out"); // the steerer prints a line with a `once` key one time
  assert.equal(warned[0]?.once, warned[1]?.once);
  assert.match(warned[0]?.line ?? "", /signed out of T3/);
});

test("a refused call is warned, not recorded, and tried again at the next full read", async () => {
  const root = repo();
  const f: Fake = { rows: [co("0007")], calls: [], refuse: true, root };
  const warned: string[] = [];
  const s = step(f);
  await s({ root, good: good([card("0007", "Done")]) }, T0, (line: string) => void warned.push(line));
  assert.match(warned[0] ?? "", /T3 refused to settle a thread of braid 0007/);
  f.refuse = false;
  await s({ root, good: good([card("0007", "Done")]) }, at(6), () => {});
  assert.deepEqual(organize(f), ["settle co-0007", "settle co-0007"]);
});

test("with no T3 project at the main checkout, nothing is tidied and the board says so", async () => {
  const root = repo();
  const f: Fake = { rows: [co("0007")], calls: [], root: null };
  const warned: string[] = [];
  await step(f)({ root, good: good([card("0007", "Done")]) }, T0, (line: string) => void warned.push(line));
  assert.deepEqual(organize(f), []);
  assert.match(warned[0] ?? "", /T3 has no project at .*doesn't tidy its threads/);
});

test("memory entries past 90 days are dropped", () => {
  const old = { action: "settle", state: "Done", at: "2026-01-01T00:00:00.000Z" };
  const fresh = { action: "settle", state: "Done", at: T0.toISOString() };
  assert.deepEqual(Object.keys(T.pruned({ a: old, b: fresh }, [], T0)), ["b"]);
});
