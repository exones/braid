// 0136: a pending background task counts as work only while it lives. A subagent counts while its child thread works, a PR watch while that PR's
// checks are pending, any other task (or one nothing can check) while the thread's `updatedAt` is within an hour; after that the usual stall runs.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { readT3, working, watchedPr, TASK_FRESH_MS }: any = await load("../../dist/board/t3.js");
const { nudger }: any = await load("../../dist/board/nudge.js");
const { titleRepoName }: any = await load("../../dist/braids/title.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const demo: any = await load("../../dist/board/demo.js");

const T0 = new Date("2026-11-24T04:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const ago = (minutes: number, now: Date = T0): string => new Date(now.getTime() - minutes * 60_000).toISOString();
const CMD = { taskId: "c1", kind: "command", description: "gate" };
const WATCH = (n: number) => ({ taskId: "m1", kind: "monitor", description: `Watching pull request #${n}` });
const CHILD = (id: string) => ({ taskId: "s1", kind: "subagent", childThreadId: id });
const idle = (extra: object = {}) => ({ status: "completed", pendingBackgroundTasks: [], blockedOnThreadWait: false, ...extra });

test("a subagent task counts only while its child thread works", () => {
  const threads = (child: object) => new Map([["kid", child]]);
  const parent = idle({ pendingBackgroundTasks: [CHILD("kid")], updatedAt: ago(5) });
  assert.equal(working(parent, { now: T0, threads: threads({ status: "running" }) }), true, "child runs");
  assert.equal(working(parent, { now: T0, threads: threads({ status: "completed", pendingBackgroundTasks: [] }) }), false, "child completed");
  assert.equal(working(parent, { now: T0, threads: threads({ status: "idle" }) }), false, "child idle");
  assert.equal(working(parent, { now: T0, threads: threads(idle({ pendingBackgroundTasks: [CMD], updatedAt: ago(5) })) }), true, "child works in the background");
  assert.equal(working(parent, { now: T0, threads: new Map() }), true, "an unreadable child counts by the time bound");
  assert.equal(working(idle({ pendingBackgroundTasks: [CHILD("kid")], updatedAt: ago(90) }), { now: T0, threads: new Map() }), false, "and no longer after it");
});

test("a chain of subagents is followed to a bounded depth", () => {
  const chain = new Map<string, object>([
    ["a", idle({ pendingBackgroundTasks: [CHILD("b")] })],
    ["b", idle({ pendingBackgroundTasks: [CHILD("c")] })],
    ["c", idle({ pendingBackgroundTasks: [CHILD("d")] })],
    ["d", { status: "running" }],
  ]);
  assert.equal(working(idle({ pendingBackgroundTasks: [CHILD("a")] }), { now: T0, threads: chain }), false, "the running thread is past the bound");
  assert.equal(working(idle({ pendingBackgroundTasks: [CHILD("c")] }), { now: T0, threads: chain }), true);
  const loop = new Map<string, object>([["a", idle({ pendingBackgroundTasks: [CHILD("a")] })]]);
  assert.equal(working(loop.get("a") as object, { now: T0, threads: loop }), false, "a cycle ends");
});

test("a PR watch counts only while that PR's checks are pending", () => {
  const t = idle({ pendingBackgroundTasks: [WATCH(1851)], updatedAt: ago(5) });
  assert.equal(watchedPr(WATCH(1851)), 1851);
  assert.equal(watchedPr(CMD), null);
  assert.equal(working(t, { now: T0, prs: new Map([[1851, true]]) }), true, "checks pending");
  assert.equal(working(t, { now: T0, prs: new Map([[1851, false]]) }), false, "checks finished");
  assert.equal(working(t, { now: T0, prs: new Map([[7, false]]) }), true, "a PR the board doesn't read: the time bound");
  assert.equal(working({ ...t, updatedAt: ago(61) }, { now: T0, prs: new Map() }), false, "and no longer after it");
});

test("any other pending task counts for an hour from the thread's last update", () => {
  const t = (minutes: number) => idle({ pendingBackgroundTasks: [CMD], updatedAt: ago(minutes) });
  assert.equal(TASK_FRESH_MS, 60 * 60_000);
  assert.equal(working(t(59), { now: T0 }), true);
  assert.equal(working(t(61), { now: T0 }), false);
  assert.equal(working(idle({ pendingBackgroundTasks: [CMD] }), { now: T0 }), true, "no update time: counted");
  assert.equal(working({ ...t(61), status: "running" }, { now: T0 }), true, "T3's own running always counts");
  assert.equal(working({ ...t(61), blockedOnThreadWait: true }, { now: T0 }), true, "a thread wait always counts");
});

test("a coordinator whose only sign of work is a stale pending task is nudged, then reads stalled", async () => {
  const w = world();
  const repo = titleRepoName(w.root);
  const base = demo.demoBraids().find((b: any) => b.number === "0007");
  const lone = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: [] };
  const GH = { status: { state: "ok" }, prs: new Map() };
  const CO = "c0007777-aaaa-4bbb-8ccc-333333333333";
  const agents = mkdtempSync(join(scratch, "agents-"));
  const sent: { thread: string; text: string }[] = [];
  const step = nudger((_root: string, args: readonly string[]) => {
    sent.push({ thread: args[2] as string, text: args[3] as string });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  });
  const readAt = (now: Date, updatedAt: string) => {
    const list = [{ threadId: CO, status: "completed", pendingBackgroundTasks: [{ ...CMD, description: "gate 2" }], blockedOnThreadWait: false, updatedAt, title: `🧠 ${repo} 0007 coordinator: Seven` }];
    const run = (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? { status: 0, stdout: JSON.stringify(list), stderr: "" } : { status: 1, stdout: "", stderr: "no thread" });
    return readT3(w.root, { run, agents, project: w.root, reviews: [], now });
  };
  const born = ago(0);
  // Fresh: it runs, nobody is nudged and nothing reads stalled.
  let t3 = await readAt(at(0), born);
  assert.equal(t3.coordinators.has("0007"), true);
  let sig = signals.readSignals(w.root, GH, at(0));
  assert.equal(model.toCard(lone, GH, t3, sig).reason, null);
  // The task outlives the hour: the coordinator is idle, the stall clock starts and the nudge goes out.
  const reasons: (string | null)[] = [];
  for (const m of [61, 71, 81, 91, 120, 150]) {
    t3 = await readAt(at(m), at(0).toISOString());
    assert.equal(t3.coordinators.has("0007"), false, `minute ${m}`);
    assert.equal(t3.idleCoordinators.has("0007"), true, `minute ${m}`);
    sig = signals.readSignals(w.root, GH, at(m));
    const card = model.toCard(lone, GH, t3, sig);
    sig.commit(card.alarms);
    await step({ root: w.root, good: { sig } }, at(m), () => undefined);
    reasons.push(card.reason);
  }
  assert.ok(sent.length > 0, "the idle coordinator is nudged");
  assert.ok(reasons.some((r) => r !== null), `it reads stalled: ${JSON.stringify(reasons)}`);
});
