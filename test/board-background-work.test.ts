// 0136: a pending background task counts as work only while it lives. A subagent counts while its child thread works, a PR watch while that PR's
// checks are pending; any other task (or a child or PR the board can't read) counts as before.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { readT3, working, watchedPr }: any = await load("../../dist/board/t3.js");
const { nudger }: any = await load("../../dist/board/nudge.js");
const { titleRepoName }: any = await load("../../dist/braids/title.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");
const demo: any = await load("../../dist/board/demo.js");

const T0 = new Date("2026-11-24T04:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const CMD = { taskId: "c1", kind: "command", description: "gate" };
const WATCH = (n: number) => ({ taskId: "m1", kind: "monitor", description: `Watching pull request #${n}` });
const CHILD = (id: string) => ({ taskId: "s1", kind: "subagent", childThreadId: id });
const idle = (extra: object = {}) => ({ status: "completed", pendingBackgroundTasks: [], blockedOnThreadWait: false, ...extra });

test("a subagent task counts only while its child thread works", () => {
  const threads = (child: object) => new Map([["kid", child]]);
  const parent = idle({ pendingBackgroundTasks: [CHILD("kid")] });
  assert.equal(working(parent, { threads: threads({ status: "running" }) }), true, "child runs");
  assert.equal(working(parent, { threads: threads({ status: "completed", pendingBackgroundTasks: [] }) }), false, "child completed");
  assert.equal(working(parent, { threads: threads({ status: "idle" }) }), false, "child idle");
  assert.equal(working(parent, { threads: threads(idle({ pendingBackgroundTasks: [CMD] })) }), true, "child works in the background");
  assert.equal(working(parent, { threads: new Map() }), true, "an unreadable child counts, as before");
});

test("a chain of subagents is followed to a bounded depth", () => {
  const chain = new Map<string, object>([
    ["a", idle({ pendingBackgroundTasks: [CHILD("b")] })],
    ["b", idle({ pendingBackgroundTasks: [CHILD("c")] })],
    ["c", idle({ pendingBackgroundTasks: [CHILD("d")] })],
    ["d", { status: "running" }],
  ]);
  assert.equal(working(idle({ pendingBackgroundTasks: [CHILD("a")] }), { threads: chain }), false, "the running thread is past the bound");
  assert.equal(working(idle({ pendingBackgroundTasks: [CHILD("c")] }), { threads: chain }), true);
  const loop = new Map<string, object>([["a", idle({ pendingBackgroundTasks: [CHILD("a")] })]]);
  assert.equal(working(loop.get("a") as object, { threads: loop }), false, "a cycle ends");
});

test("a PR watch counts only while that PR's checks are pending", () => {
  const t = idle({ pendingBackgroundTasks: [WATCH(1851)] });
  assert.equal(watchedPr(WATCH(1851)), 1851);
  assert.equal(watchedPr(CMD), null);
  assert.equal(working(t, { prs: new Map([[1851, true]]) }), true, "checks pending");
  assert.equal(working(t, { prs: new Map([[1851, false]]) }), false, "checks finished");
  assert.equal(working(t, { prs: new Map([[7, false]]) }), true, "a PR the board doesn't read counts, as before");
});

test("any other pending task counts as before, however old the thread", () => {
  const t = idle({ pendingBackgroundTasks: [CMD], updatedAt: "2020-01-01T00:00:00.000Z" });
  assert.equal(working(t), true);
  assert.equal(working(idle({ pendingBackgroundTasks: [{ taskId: "r1", kind: "subagent" }] })), true, "a subagent without a child id");
  assert.equal(working(idle()), false);
  assert.equal(working({ status: "running" }), true);
  assert.equal(working(idle({ blockedOnThreadWait: true })), true);
});

test("a coordinator whose only sign of work is a PR watch on a finished PR is nudged, then reads stalled", async () => {
  const w = world();
  const repo = titleRepoName(w.root);
  const base = demo.demoBraids().find((b: any) => b.number === "0007");
  const lone = { ...base, brief: { ...base.brief, status: "In Progress" }, strands: [] };
  const GH = { status: { state: "ok" }, prs: new Map() };
  const CO = "c0007777-aaaa-4bbb-8ccc-333333333333";
  const agents = mkdtempSync(join(scratch, "agents-"));
  const sent: { thread: string; text: string }[] = [];
  const step = nudger((_root: string, args: readonly string[], input?: string) => {
    sent.push({ thread: args[2] as string, text: args[3] === "-" ? (input as string) : (args[3] as string) });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  });
  const readAt = (now: Date, pending: boolean) => {
    const list = [{ threadId: CO, status: "completed", pendingBackgroundTasks: [WATCH(1851)], blockedOnThreadWait: false, title: `🧠 ${repo} 0007 coordinator: Seven` }];
    const run = (_r: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? { status: 0, stdout: JSON.stringify(list), stderr: "" } : { status: 1, stdout: "", stderr: "no thread" });
    return readT3(w.root, { run, agents, project: w.root, reviews: [], now, prs: () => Promise.resolve(new Map([[1851, pending]])) });
  };
  // Checks pending: it runs, nobody is nudged and nothing reads stalled.
  let t3 = await readAt(at(0), true);
  assert.equal(t3.coordinators.has("0007"), true);
  let sig = signals.readSignals(w.root, GH, at(0));
  assert.equal(model.toCard(lone, GH, t3, sig).reason, null);
  // The checks finished: the watch can't fire, the coordinator is idle, the stall clock starts and the nudge goes out.
  const reasons: (string | null)[] = [];
  for (const m of [10, 20, 30, 60, 90, 120]) {
    t3 = await readAt(at(m), false);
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
